import assert from "node:assert/strict"
import {mkdtemp, rm, writeFile} from "node:fs/promises"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {describe, it} from "node:test"
import type {CLIIO} from "./cli-io.ts"
import {runCLI} from "./cli.ts"

const TITLE = "client/cli-global.test.ts"

describe(TITLE, () => {
    // No server: each of these ends before a command would ask one.
    const run = async (args: string[], load?: CLIIO["load"]) => {
        const out: (string | Uint8Array)[] = []
        const err: string[] = []
        const code = await runCLI(args, {env: {}, stdout: {write: data => out.push(data)}, stderr: {write: data => err.push(String(data))}, load})
        return {code, stdout: out.join(""), stderr: err.join("")}
    }

    it("takes no option of a command before the command", async () => {
        const format = await run(["--format", "json", "jwt", "keygen"])
        assert.equal(format.code, 95)
        assert.equal(format.stdout, "")
        assert.match(format.stderr, /^Unknown option '--format'/)
        assert.match((await run(["--slot", "HEADLESS-2", "slot", "show"])).stderr, /^Unknown option '--slot'/)
        assert.match((await run(["-t", "exec", "ls"])).stderr, /^Unknown option '-t'/)
    })

    // A package runs on process.env, and its configuration reads it there.
    it("reads --env-file before a command of another package into process.env, and hands on what follows", async () => {
        const dir = await mkdtemp(join(tmpdir(), "wayuse-"))
        try {
            const file = join(dir, ".env")
            await writeFile(file, "WAYUSE_CLI_GLOBAL_TEST=from the file\n")

            const seen: unknown[] = []
            const load = async (name: string) => ({CLI: async ({args}: {args: string[]}) => seen.push(name, args, process.env.WAYUSE_CLI_GLOBAL_TEST)})
            const {code} = await run(["--env-file", file, "build", "-d", "out"], load)
            assert.equal(code, 3)
            assert.deepEqual(seen, ["@wayuse/build", ["-d", "out"], "from the file"])
        } finally {
            delete process.env.WAYUSE_CLI_GLOBAL_TEST
            await rm(dir, {recursive: true, force: true})
        }
    })
})
