import assert from "node:assert/strict"
import {mkdir, mkdtemp, readFile, rm, stat, writeFile} from "node:fs/promises"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {Readable} from "node:stream"
import {describe, it} from "node:test"
import {parseEnv} from "node:util"
import {publicKeyOf} from "../jwt/jwt-sign.ts"
import {PNG_SIGNATURE, createFakeServer} from "../test-utils/fake-server.ts"
import type {CLIIO, Env} from "./cli-io.ts"
import {runCLI} from "./cli.ts"

const TITLE = "client/cli.test.ts"

describe(TITLE, () => {
    const server = createFakeServer()

    const run = async (args: string[], env: Env = {WAYUSE_JWT: server.jwt}, load?: CLIIO["load"]) => {
        const out: (string | Uint8Array)[] = []
        const err: string[] = []
        const code = await runCLI(args, {env, stdout: {write: data => out.push(data)}, stderr: {write: data => err.push(String(data))}, fetch: server.fetch, load})
        return {code, out, stdout: out.join(""), stderr: err.join("")}
    }

    it("never prints a key or creates directories for an invalid output path", async () => {
        const dir = await mkdtemp(join(tmpdir(), "wayuse-"))
        try {
            const missing = join(dir, "missing")
            for (const file of ["", join(missing, "sign.env")]) {
                const result = await run(["jwt", "keygen", "-o", file], {})
                assert.notEqual(result.code, 0)
                assert.equal(result.stdout, "")
            }
            await assert.rejects(stat(missing), {code: "ENOENT"})
        } finally {
            await rm(dir, {recursive: true})
        }
    })

    it("writes a key pair, the public key and a token to separate new profiles", async () => {
        const config = await mkdtemp(join(tmpdir(), "wayuse-"))
        try {
            const dir = join(config, "wayuse")
            await mkdir(dir)
            const env = {XDG_CONFIG_HOME: config}
            const sign = ["--profile", "sign", "jwt"]
            const save = async (args: string[], name: string, mode: number) => {
                const path = join(dir, name)
                const first = await run([...args, "--output", path], env)
                assert.equal(first.code, 0, first.stderr)
                assert.equal(first.stdout, "")
                const data = await readFile(path, "utf8")
                if (process.platform !== "win32") assert.equal((await stat(path)).mode & 0o777, mode & ~process.umask())
                const again = await run([...args, "-o", path], env)
                assert.notEqual(again.code, 0)
                assert.match(again.stderr, /EEXIST/)
                assert.equal(again.stdout, "")
                assert.equal(await readFile(path, "utf8"), data)
                return parseEnv(data)
            }
            const pair = await save(["jwt", "keygen"], "sign.env", 0o600)
            const pub = await save([...sign, "public-key"], "server.env", 0o644)
            assert.deepEqual(pub, {WAYUSE_JWT_PUBLIC_KEY: publicKeyOf(pair.WAYUSE_JWT_PRIVATE_KEY!)})
            assert.equal(pair.WAYUSE_JWT_PUBLIC_KEY, pub.WAYUSE_JWT_PUBLIC_KEY)
            const token = await save([...sign, "sign", "--sub", "alice", "--format", "env"], "default.env", 0o600)
            assert.match(token.WAYUSE_JWT!, /^[^.]+\.[^.]+\.[^.]+$/)
        } finally {
            await rm(config, {recursive: true})
        }
    })

    it("keeps the requested format for files and accepts - for stdout", async () => {
        const dir = await mkdtemp(join(tmpdir(), "wayuse-"))
        try {
            const env = parseEnv((await run(["jwt", "keygen", "-o", "-"], {})).stdout)
            const args = ["jwt", "public-key", "--format", "json"]
            const file = join(dir, "key.env")
            assert.equal((await run([...args, "-o", file], env)).code, 0)
            assert.equal(await readFile(file, "utf8"), (await run([...args, "-o", "-"], env)).stdout)
            assert.equal(JSON.parse(await readFile(file, "utf8")), env.WAYUSE_JWT_PUBLIC_KEY)
        } finally {
            await rm(dir, {recursive: true})
        }
    })

    it("hands what follows build to the package of that name, and returns its exit code", async () => {
        const seen: unknown[] = []
        const err: string[] = []
        const io = {env: {}, stdout: {write: () => 0}, stderr: {write: (data: string) => err.push(data)}}
        const load = async (name: string) => ({CLI: async ({args}: {args: string[]}) => seen.push(name, args) + 5})
        assert.equal(await runCLI(["build", "-c", "my.config.ts", "-o", "out"], {...io, load}), 7)
        assert.deepEqual(seen, ["@wayuse/build", ["-c", "my.config.ts", "-o", "out"]])
        assert.deepEqual(err, [])
    })

    // The option is the other package's too, and the file is for it to read, not for this one.
    it("hands --env-file after the command to the package, and reads no file of its own", async () => {
        const seen: unknown[] = []
        const env: Env = {}
        const missing = join(tmpdir(), "wayuse-nosuch", ".env")
        const load = async (name: string) => ({CLI: async ({args}: {args: string[]}) => seen.push(name, args)})
        await runCLI(["build", "--env-file", missing, "-d", "out"], {env, stdout: {write: () => 0}, stderr: {write: () => 0}, load})
        assert.deepEqual(seen, ["@wayuse/build", ["--env-file", missing, "-d", "out"]])
        assert.deepEqual(env, {})
    })

    it("takes a command it does not have as the package of that name", async () => {
        const seen: unknown[] = []
        const io = {env: {}, stdout: {write: () => 0}, stderr: {write: () => 0}}
        const load = async (name: string) => ({CLI: async ({args}: {args: string[]}) => seen.push(name, args)})
        assert.equal(await runCLI(["firefox", "open", "--new"], {...io, load}), 2)
        assert.deepEqual(seen, ["@wayuse/firefox", ["open", "--new"]])
    })

    it("names the package that is not installed, and prints the usage", async () => {
        const {code, stderr} = await run(["build"], {}, async name => {
            throw Object.assign(new Error(`Cannot find package '${name}' imported from /app/wayuse.js`), {code: "ERR_MODULE_NOT_FOUND"})
        })
        assert.equal(code, 95)
        assert.match(stderr, /^@wayuse\/build is not installed\nUsage: wayuse <command> /)
    })

    // Node.js itself looks for the package here, and finds none of that name.
    it("takes a misspelled command the same way", async () => {
        const {code, stderr} = await run(["slto", "list"])
        assert.equal(code, 95)
        assert.match(stderr, /^@wayuse\/slto is not installed\nUsage: wayuse <command> /)
    })

    it("says so when the package has no CLI()", async () => {
        const {code, stderr} = await run(["build"], {}, async () => ({}) as never)
        assert.equal(code, 95)
        assert.equal(stderr, "@wayuse/build has no CLI()\n")
    })

    // The package is there, so telling to install it would hide what is missing.
    it("leaves the failure of a package that cannot load a module of its own as it is", async () => {
        const failure = Object.assign(new Error("Cannot find package 'rollup' imported from /app/node_modules/@wayuse/build/dist/wayuse-build.js"), {code: "ERR_MODULE_NOT_FOUND"})
        const {code, stderr} = await run(["build"], {}, async () => {
            throw failure
        })
        assert.equal(code, 95)
        assert.ok(stderr.includes(String(failure.stack)), stderr)
    })

    it("takes no path for a command", async () => {
        for (const command of ["../build", "./build", "@wayuse/build", "Build", "build/x"]) {
            const {code, stderr} = await run([command])
            assert.equal(code, 95, command)
            assert.match(stderr, /^unknown command: /, command)
        }
    })

    it("prints what an API returns as indented JSON", async () => {
        const {code, stdout} = await run(["slot", "list"])
        assert.equal(code, 0)
        assert.match(stdout, /^\[\n  \{\n    "id": "HEADLESS-1",/)
        assert.deepEqual(JSON.parse((await run(["config"])).stdout), server.config)
        assert.equal(JSON.parse((await run(["auth", "me"])).stdout).sub, "user@example.test")
        assert.equal(JSON.parse((await run(["slot", "show", "--slot", "HEADLESS-2"])).stdout).id, "HEADLESS-2")
    })

    it("writes a capture to STDOUT as bytes, or to the file -o names", async () => {
        const {out} = await run(["slot", "capture", "--slot", "HEADLESS-1"])
        assert.deepEqual(Buffer.from(out[0] as Uint8Array), PNG_SIGNATURE)
        assert.deepEqual((await run(["slot", "capture", "-o", "-"])).out, out)

        const dir = await mkdtemp(join(tmpdir(), "wayuse-"))
        try {
            const file = join(dir, "shot.png")
            await writeFile(file, "old")
            const saved = await run(["slot", "capture", "--slot", "HEADLESS-1", "-o", file])
            assert.equal(saved.stdout, "")
            assert.deepEqual(await readFile(file), PNG_SIGNATURE)
        } finally {
            await rm(dir, {recursive: true, force: true})
        }
    })

    it("writes Chrome captures and HTML to stdout for -o -", async () => {
        for (const command of ["capture", "html"]) {
            const out: (string | Uint8Array)[] = []
            const io = {env: {}, stdout: {write: (data: string | Uint8Array) => out.push(data)}, stderr: {write: () => 0}, fetch: async () => new Response("body")}
            assert.equal(await runCLI(["chrome", command, "--tab", "T", "-o", "-"], io), 0)
            assert.equal(Buffer.from(out[0]!).toString(), "body")
        }
    })

    it("takes the first screen when no slot is named", async () => {
        assert.equal(JSON.parse((await run(["slot", "show"])).stdout).id, "HEADLESS-1")
        assert.deepEqual(Buffer.from((await run(["slot", "capture"])).out[0] as Uint8Array), PNG_SIGNATURE)
    })

    // The ticket says nothing of the screen, so the command is what names it, and only in the URL.
    it("prints a ticket beside the WebSocket's URL of the screen", async () => {
        const {code, stdout} = await run(["slot", "vnc"])
        assert.equal(code, 0)

        const {url, protocols, expires_in: expiresIn} = JSON.parse(stdout) as {url: string, protocols: string[], expires_in: number}
        assert.equal(url, "ws://127.0.0.1:9580/wayvnc/HEADLESS-1")
        assert.equal(JSON.parse((await run(["slot", "vnc", "--slot", "HEADLESS-2"])).stdout).url, "ws://127.0.0.1:9580/wayvnc/HEADLESS-2")
        assert.equal(expiresIn, 30)
        assert.match(protocols.join(" "), /^v1\.wayuse ticket\.[0-9a-f-]{36}$/)
    })

    it("checks the arguments of a command before it calls the server", async () => {
        for (const args of [["chrome", "open"], ["chrome", "open", "about:blank", "--size", "1280"], ["chrome", "click", "10"], ["chrome", "click", "a", "b", "--tab", "x"], ["chrome", "eval", "--tab", "x"], ["slot", "click", "1"], ["slot", "key"], ["clipboard", "set"]]) {
            const {code, stderr} = await run(args)
            assert.equal(code, 95, args.join(" "))
            assert.match(stderr, /^(chrome \w+|slot \w+|clipboard set|--size) takes /, args.join(" "))
        }
    })

    it("puts STDIN on the clipboard as it is, with its line breaks", async () => {
        const sent: unknown[] = []
        const fetch: CLIIO["fetch"] = async (_url, init) => Response.json({sent: sent.push(JSON.parse(String(init?.body)))})
        const code = await runCLI(["clipboard", "set"], {env: {}, stdin: Readable.from(["two\n", "lines\n"]), stdout: {write: () => 0}, stderr: {write: () => 0}, fetch})
        assert.equal(code, 0)
        assert.deepEqual(sent, [{text: "two\nlines\n"}])
    })

    it("opens over the slot with PUT, and one more window with POST for --new-window", async () => {
        const sent: unknown[] = []
        const fetch: CLIIO["fetch"] = async (_url, init) => Response.json({sent: sent.push(init?.method)})
        const io = {env: {}, stdout: {write: () => 0}, stderr: {write: () => 0}, fetch}
        assert.equal(await runCLI(["chrome", "open", "about:blank"], io), 0)
        assert.equal(await runCLI(["chrome", "open", "about:blank", "--new-window"], io), 0)
        assert.deepEqual(sent, ["PUT", "POST"])
    })

    it("sends the event of chrome open --wait under its own name", async () => {
        const sent: unknown[] = []
        const fetch: CLIIO["fetch"] = async (_url, init) => Response.json({sent: sent.push(JSON.parse(String(init?.body)))})
        const io = {env: {}, stdout: {write: () => 0}, stderr: {write: () => 0}, fetch}
        assert.equal(await runCLI(["chrome", "open", "about:blank", "--wait", "networkAlmostIdle"], io), 0)
        assert.deepEqual(sent, [{url: "about:blank", wait: "networkAlmostIdle"}])
    })

    it("sends --wait in the query of what reads a tab, and in the body of a click and an eval", async () => {
        const sent: unknown[] = []
        const fetch: CLIIO["fetch"] = async (url, init) => {
            sent.push([init?.method ?? "GET", new URL(String(url)).pathname.split("/").pop() + new URL(String(url)).search, init?.body ? JSON.parse(String(init.body)) : undefined])
            return Response.json({result: {type: "undefined"}})
        }
        const io = {env: {}, stdout: {write: () => 0}, stderr: {write: () => 0}, fetch}
        for (const args of [["show"], ["capture"], ["html"], ["click", "1", "2"], ["eval", "go()"]]) {
            assert.equal(await runCLI(["chrome", ...args, "--tab", "T", "--wait", "networkIdle"], io), 0, args.join(" "))
        }
        assert.deepEqual(sent, [
            ["GET", "T?wait=networkIdle", undefined],
            ["GET", "capture.jpg?wait=networkIdle", undefined],
            ["GET", "capture.html?wait=networkIdle", undefined],
            ["POST", "click", {x: 1, y: 2, wait: "networkIdle"}],
            ["POST", "evaluate", {expression: "go()", wait: "networkIdle"}],
        ])
    })

    it("evaluates what STDIN gives for an expression of -, as it is", async () => {
        const sent: unknown[] = []
        const fetch: CLIIO["fetch"] = async (_url, init) => Response.json({result: {type: "number", value: sent.push(JSON.parse(String(init?.body)))}})
        const io = {env: {}, stdout: {write: () => 0}, stderr: {write: () => 0}, fetch}
        assert.equal(await runCLI(["chrome", "eval", "-", "--tab", "T"], {...io, stdin: Readable.from(["const a = 1\n", "a + 1\n"])}), 0)
        assert.deepEqual(sent, [{expression: "const a = 1\na + 1\n"}])
        assert.equal(await runCLI(["chrome", "eval", "-", "--tab", "T"], {...io, stdin: Readable.from([])}), 95)
        assert.equal(sent.length, 1)
    })

    it("refuses a text for the clipboard as an argument, and a terminal to read it from", async () => {
        const fetch = async (): Promise<Response> => {
            throw new Error("the server was called")
        }
        for (const [args, stdin] of [[["clipboard", "set", "text"], Readable.from(["piped"])], [["clipboard", "set"], Object.assign(Readable.from([]), {isTTY: true})]] as const) {
            const err: string[] = []
            const code = await runCLI([...args], {env: {}, stdin, stdout: {write: () => 0}, stderr: {write: data => err.push(String(data))}, fetch})
            assert.equal(code, 95, args.join(" "))
            assert.match(err.join(""), /^clipboard set takes the text on STDIN/, args.join(" "))
        }
    })

    it("reports the server's refusal in one line, with exit code 95", async () => {
        assert.deepEqual(await run(["slot", "list"], {}), {code: 95, out: [], stdout: "", stderr: "401 invalid token\n"})
        assert.equal((await run(["slot", "show", "--slot", "HEADLESS-9"])).stderr, "404 Slot not found: HEADLESS-9\n")
        assert.equal((await run(["slot", "vnc", "--slot", "HEADLESS-9"])).stderr, "404 Slot not found: HEADLESS-9\n")
    })

    it("reports a server it cannot reach in one line, with exit code 95", async () => {
        const out: string[] = []
        const fetch = async (): Promise<Response> => {
            throw new TypeError("fetch failed", {cause: new Error("connect ECONNREFUSED 127.0.0.1:9580")})
        }
        const code = await runCLI(["slot", "list"], {env: {}, stdout: {write: () => undefined}, stderr: {write: data => out.push(String(data))}, fetch})
        assert.deepEqual({code, out}, {code: 95, out: ["connect ECONNREFUSED 127.0.0.1:9580\n"]})
    })

    it("ends wrong arguments in the reason, the usage and exit code 95", async () => {
        for (const args of [[], ["nosuch"], ["slot", "nosuch"], ["jwt", "nosuch"], ["jwt", "sign"], ["--nosuch"]]) {
            const {code, stdout, stderr} = await run(args)
            assert.equal(code, 95, args.join(" "))
            assert.equal(stdout, "")
            assert.match(stderr, /Usage: wayuse <command>/)
        }
    })

    it("makes a key pair and signs a token without reaching the server", async () => {
        const env: Env = Object.fromEntries((await run(["jwt", "keygen"], {})).stdout.trim().split("\n").map(line => line.split(/=(.*)/s).slice(0, 2)))
        assert.deepEqual(Object.keys(env), ["WAYUSE_JWT_PRIVATE_KEY", "WAYUSE_JWT_PUBLIC_KEY"])
        assert.equal(publicKeyOf(env.WAYUSE_JWT_PRIVATE_KEY!), env.WAYUSE_JWT_PUBLIC_KEY)
        assert.equal((await run(["jwt", "public-key"], env)).stdout, `WAYUSE_JWT_PUBLIC_KEY=${env.WAYUSE_JWT_PUBLIC_KEY}\n`)

        const jwt = (await run(["jwt", "sign", "--sub", "alice", "--claim", "admin", "--claim", "team=dev", "--claim", "aud=other"], env)).stdout.trim()
        const {iat, ...claims} = JSON.parse(Buffer.from(jwt.split(".")[1]!, "base64url").toString())
        assert.equal(typeof iat, "number")
        assert.deepEqual(claims, {admin: true, team: "dev", aud: "wayuse", sub: "alice"})
    })

    it("signs for the audience --aud names", async () => {
        const env: Env = Object.fromEntries((await run(["jwt", "keygen"], {})).stdout.trim().split("\n").map(line => line.split(/=(.*)/s).slice(0, 2)))
        const jwt = (await run(["jwt", "sign", "--sub", "alice", "--aud", "other"], env)).stdout.trim()
        assert.equal(JSON.parse(Buffer.from(jwt.split(".")[1]!, "base64url").toString()).aud, "other")

        const empty = await run(["jwt", "sign", "--sub", "alice", "--aud", ""], env)
        assert.equal(empty.code, 95)
        assert.match(empty.stderr, /^--aud must not be empty\n/)
    })

    it("takes what the environment lacks from the file --env-file names", async () => {
        const dir = await mkdtemp(join(tmpdir(), "wayuse-"))
        try {
            const file = join(dir, ".env")
            await writeFile(file, `WAYUSE_JWT=${server.jwt}\n`)

            // Nothing is exported here, so the token comes from the file alone.
            const env: Env = {}
            const {code, stdout} = await run(["auth", "me", "--env-file", file], env)
            assert.equal(code, 0)
            assert.equal(JSON.parse(stdout).sub, "user@example.test")

            // The environment it was given is the caller's: the token of the file is not written back into it.
            assert.deepEqual(env, {})

            // What the environment carries wins, and this token the server refuses.
            const {code: refused} = await run(["auth", "me", "--env-file", file], {WAYUSE_JWT: "nonsense"})
            assert.equal(refused, 95)
        } finally {
            await rm(dir, {recursive: true, force: true})
        }
    })

    // The arguments are well formed, so the usage would only bury the one line that matters.
    it("ends a file it cannot read in that line alone, with exit code 95", async () => {
        const missing = join(tmpdir(), "wayuse-nosuch", ".env")
        const {code, stdout, stderr} = await run(["auth", "me", "--env-file", missing], {})
        assert.deepEqual({code, stdout, stderr}, {code: 95, stdout: "", stderr: `${missing}: not found\n`})
    })

    it("prints the usage and the version", async () => {
        assert.match((await run(["--help"])).stdout, /^Usage: wayuse <command>/)
        assert.match((await run(["-v"])).stdout, /^wayuse \d+\.\d+\.\d+\n$/)
    })
})
