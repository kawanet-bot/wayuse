import assert from "node:assert/strict"
import http from "node:http"
import type net from "node:net"
import {Writable} from "node:stream"
import {after, before, describe, it} from "node:test"
import type {WayuseClient} from "wayuse"
import {resolveConfig} from "../build/config.ts"
import {createAuthTickets} from "../server/auth/auth-ticket.ts"
import {createUpgradeHandler} from "../server/upgrade.ts"
import {createFakeServer} from "../test-utils/fake-server.ts"
import {commandAt} from "./cli-exec.ts"
import type {Output} from "./cli-io.ts"
import {runCLI} from "./cli.ts"

const TITLE = "client/cli-exec.test.ts"

// A command every host of the tests has: the Node.js that runs them.
const node = (script: string): string[] => [process.execPath, "-e", script]

const errorOf = (code: string) => Object.assign(new Error(`write ${code}`), {code})

// An output that fails at its first write. Node.js tells it to the callback, and then as an error event.
const failingOutput = (code: string) => new Writable({write: (_chunk, _encoding, callback) => callback(errorOf(code))})

// The application answers the ticket, and a server of its own beside it the WebSocket, with the same tickets.
const listen = async (config: WayuseClient.Config) => {
    const tickets = createAuthTickets()
    const fake = createFakeServer({config, tickets})
    const lines: string[] = []
    const server = http.createServer().on("upgrade", createUpgradeHandler({config, tickets, vncPort: () => 9, log: line => lines.push(line)}))
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve))
    const {port} = server.address() as net.AddressInfo

    // An output that writes out at once, unless the test gives one of its own.
    const run = async (args: string[], output?: Output) => {
        const decoder = new TextDecoder()
        let stdout = ""
        let stderr = ""
        const io = {
            env: {WAYUSE_URL: `http://127.0.0.1:${port}/`, WAYUSE_JWT: fake.jwt},
            stdout: output ?? {
                write: (data: string | Uint8Array, callback?: () => void) => {
                    stdout += typeof data === "string" ? data : decoder.decode(data)
                    callback?.()
                },
            },
            stderr: {
                write: (data: string | Uint8Array, callback?: () => void) => {
                    stderr += typeof data === "string" ? data : decoder.decode(data)
                    callback?.()
                },
            },
            fetch: fake.fetch,
        }
        const code = await runCLI(args, io)
        return {code, stdout, stderr}
    }

    const close = () => new Promise(resolve => server.close(resolve))
    return {run, close, lines}
}

describe(TITLE, () => {
    describe("in an image that names a shell", () => {
        let server: Awaited<ReturnType<typeof listen>>

        before(async () => {
            server = await listen(resolveConfig({terminal: {shell: "/bin/sh"}}, "wayuse.config.ts"))
        })

        after(() => server.close())

        it("writes the output of the command to its own, and exits with its exit code", async () => {
            const {code, stdout, stderr} = await server.run(["exec", ...node(`process.stdout.write("out\\n"); process.stderr.write("err\\n"); process.exitCode = 3`)])
            assert.equal(code, 3)
            assert.equal(stdout, "out\n")
            assert.equal(stderr, "err\n")
        })

        it("ends the stdin of the command when it has none to send", async () => {
            const {code, stdout} = await server.run(["exec", ...node(`process.stdin.on("end", () => process.stdout.write("end")).resume()`)])
            assert.equal(code, 0)
            assert.equal(stdout, "end")
        })

        it("leaves the options after the command to that command", async () => {
            // The first -- ends the options of Node.js itself.
            const {code, stdout} = await server.run(["exec", ...node(`console.log(JSON.stringify(process.argv.slice(1)))`), "--", "--help", "-o", "x", "--", "y"])
            assert.equal(code, 0)
            assert.deepEqual(JSON.parse(stdout), ["--help", "-o", "x", "--", "y"])
        })

        it("says a command it cannot find, and exits as a shell does", async () => {
            const {code, stdout, stderr} = await server.run(["exec", "wayuse-no-such-command"])
            assert.equal(code, 127)
            assert.equal(stdout, "")
            assert.equal(stderr, "wayuse-no-such-command: command not found\n")
        })

        it("asks the server for a pause while its own output is slow", async () => {
            const size = 8 * 1024 * 1024
            let bytes = 0
            let held: (() => void)[] | undefined = []
            const output = {
                write: (data: string | Uint8Array, callback?: () => void) => {
                    bytes += data.length
                    if (held) held.push(() => callback?.())
                    else callback?.()
                },
            }
            const done = server.run(["exec", ...node(`process.stdout.write("x".repeat(${size}))`)], output)

            const until = Date.now() + 5000
            while (bytes < 1024 * 1024 && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 12))
            // A command left free writes it all and exits well within this.
            await new Promise(resolve => setTimeout(resolve, 300))
            assert.ok(bytes >= 1024 * 1024 && bytes < size, `${bytes} bytes`)

            for (const callback of held) callback()
            held = undefined
            assert.equal((await done).code, 0)
            assert.equal(bytes, size)
        })

        it("ends as SIGPIPE ends a command when its output closes first, and hangs up on the command", async () => {
            const from = server.lines.length
            const {code, stderr} = await server.run(["exec", ...node(`setInterval(() => process.stdout.write("x"), 1)`)], failingOutput("EPIPE"))
            assert.equal(code, 141)
            assert.equal(stderr, "")

            const until = Date.now() + 5000
            while (!server.lines.slice(from).some(line => / exited /.test(line)) && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 12))
            assert.match(server.lines.slice(from).join("\n"), /^exec .+ exited SIGHUP \d+ ms$/m)
        })

        it("waits for its output to be out, and exits with 141 when the reader leaves before then", async () => {
            const held: ((error?: Error) => void)[] = []
            const output = new Writable({write: (_chunk, _encoding, callback) => void held.push(callback)})
            let ended = false
            const done = server.run(["exec", ...node(`process.stdout.write("x")`)], output).finally(() => (ended = true))

            const until = Date.now() + 5000
            while (!held.length && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 12))
            // The command exits, and the WebSocket closes, well within this.
            await new Promise(resolve => setTimeout(resolve, 300))
            assert.equal(ended, false)

            held[0]!(errorOf("EPIPE"))
            assert.equal((await done).code, 141)
        })

        it("leaves no listener on its output once it ends", async () => {
            const output = new Writable({write: (_chunk, _encoding, callback) => callback()})
            assert.equal((await server.run(["exec", ...node(`process.stdout.write("x")`)], output)).code, 0)
            assert.equal(output.listenerCount("error"), 0)
        })

        it("says any other failure of its output, and exits with 95", async () => {
            const {code, stderr} = await server.run(["exec", ...node(`process.stdout.write("x")`)], failingOutput("ENOSPC"))
            assert.equal(code, 95)
            assert.equal(stderr, "write ENOSPC\n")
        })

        it("ends without a command in the reason, the usage and exit code 95", async () => {
            const {code, stderr} = await server.run(["exec"])
            assert.equal(code, 95)
            assert.match(stderr, /^exec takes a command\nUsage: wayuse <command> /)
        })
    })

    it("says so when the image runs no command", async () => {
        const server = await listen(resolveConfig({}, "wayuse.config.ts"))
        try {
            const {code, stderr} = await server.run(["exec", "hostname"])
            assert.equal(code, 95)
            assert.equal(stderr, "the image runs no command: its configuration has no terminal.shell\n")
        } finally {
            await server.close()
        }
    })

    it("finds where the command of exec starts, after the options of wayuse", () => {
        const options = {"env-file": {type: "string"}, help: {type: "boolean", short: "h"}} as const
        assert.equal(commandAt(["exec", "ls", "-l"], options), 1)
        assert.equal(commandAt(["--env-file", ".env", "exec", "ls"], options), 3)
        assert.equal(commandAt(["exec", "--env-file", ".env", "ls", "--env-file", "x"], options), 3)
        assert.equal(commandAt(["exec", "--", "--help"], options), 2)

        // Without a command, every argument is for wayuse, as for any other command.
        assert.equal(commandAt(["exec", "--help"], options), 2)
        assert.equal(commandAt(["chrome", "eval", "1", "--tab", "x"], options), 5)
    })
})
