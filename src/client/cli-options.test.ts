import assert from "node:assert/strict"
import {mkdtemp, rm, writeFile} from "node:fs/promises"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {describe, it} from "node:test"
import {generateKeyPair} from "../jwt/jwt-sign.ts"
import {runCLI} from "./cli.ts"

const TITLE = "client/cli-options.test.ts"

describe(TITLE, () => {
    const run = async (args: string[], env: Record<string, string | undefined> = {}) => {
        const out: (string | Uint8Array)[] = []
        const err: string[] = []
        const fetch = () => Promise.reject(new Error("the server was called"))
        const code = await runCLI(args, {env, fetch, stdout: {write: data => out.push(data)}, stderr: {write: data => err.push(String(data))}})
        return {code, stdout: out.join(""), stderr: err.join("")}
    }

    it("rejects options belonging to other subcommands before calling the server", async () => {
        const cases: [string[], string][] = [
            [["auth", "me", "--tab", "T"], "--tab"],
            [["config", "--slot", "HEADLESS-2"], "--slot"],
            [["status", "--sub", "alice"], "--sub"],
            [["clipboard", "get", "--output", "out.png"], "--output"],
            [["slot", "list", "--tab", "T"], "--tab"],
            [["slot", "show", "--size", "800x600"], "--size"],
            [["slot", "capture", "-t"], "-t"],
            [["chrome", "list", "--tty"], "--tty"],
            [["chrome", "open", "https://example.com", "--sub", "alice"], "--sub"],
            [["jwt", "keygen", "--tab", "T"], "--tab"],
            [["jwt", "sign", "--slot", "HEADLESS-2"], "--slot"],
            [["exec", "--slot", "HEADLESS-2", "ls"], "--slot"],
            [["exec", "--tab=T", "ls"], "--tab"],
        ]

        for (const [args, option] of cases) {
            const {code, stdout, stderr} = await run(args)
            assert.equal(code, 95, args.join(" "))
            assert.equal(stdout, "", args.join(" "))
            assert.match(stderr, new RegExp(`^Unknown option '${option}'`), args.join(" "))
            assert.match(stderr, /\nUsage: wayuse <command>/, args.join(" "))
        }
    })

    it("rejects Object.prototype property names as unknown commands", async () => {
        const {code, stdout, stderr} = await run(["toString"])
        assert.equal(code, 95)
        assert.equal(stdout, "")
        assert.match(stderr, /^unknown command: toString\nUsage: wayuse <command>/)
    })

    it("applies global and subcommand --env-file in order, including names starting with -", async () => {
        const dir = await mkdtemp(join(tmpdir(), "wayuse-cli-options-"))
        const {privateKey} = generateKeyPair()
        const first = join(dir, "first.env")
        const second = "-second.env"
        const third = join(dir, "third.env")
        const prev = process.cwd()

        try {
            await writeFile(first, `WAYUSE_JWT_PRIVATE_KEY=${privateKey}\nWAYUSE_JWT_AUDIENCE=first-aud\n`)
            await writeFile(join(dir, second), "WAYUSE_JWT_AUDIENCE=second-aud\n")
            await writeFile(third, "WAYUSE_JWT_AUDIENCE=third-aud\n")
            process.chdir(dir)

            const callerEnv: Record<string, string | undefined> = {}
            const dashFirst = await run(["--env-file", first, `--env-file=${second}`, "jwt", "sign", "--sub", "alice"], callerEnv)
            assert.equal(dashFirst.code, 0)
            assert.equal(dashFirst.stderr, "")
            assert.equal("WAYUSE_JWT_PRIVATE_KEY" in callerEnv, false)

            const secondPayload = JSON.parse(Buffer.from(dashFirst.stdout.trim().split(".")[1]!, "base64url").toString()) as Record<string, unknown>
            assert.equal(secondPayload.sub, "alice")
            assert.equal(secondPayload.aud, "second-aud")

            const afterWins = await run(["--env-file", first, `--env-file=${second}`, "jwt", "sign", "--env-file", third, "--sub", "alice"], callerEnv)
            assert.equal(afterWins.code, 0)
            assert.equal(afterWins.stderr, "")
            const thirdPayload = JSON.parse(Buffer.from(afterWins.stdout.trim().split(".")[1]!, "base64url").toString()) as Record<string, unknown>
            assert.equal(thirdPayload.aud, "third-aud")
        } finally {
            process.chdir(prev)
            await rm(dir, {recursive: true, force: true})
        }
    })
})
