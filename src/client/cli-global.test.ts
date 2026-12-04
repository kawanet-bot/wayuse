import assert from "node:assert/strict"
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

    // The package reads them all in their order, so its own after the command still win.
    it("hands --env-file before a command of another package to it, ahead of what follows, and reads no file of its own", async () => {
        const seen: unknown[] = []
        const missing = join(tmpdir(), "wayuse-nosuch", ".env")
        const load = async (name: string) => ({CLI: async ({args}: {args: string[]}) => seen.push(name, args)})
        const {code} = await run(["--env-file", missing, "--env-file=-x.env", "build", "--env-file", "later.env", "-d", "out"], load)
        assert.equal(code, 2)
        assert.deepEqual(seen, ["@wayuse/build", [`--env-file=${missing}`, "--env-file=-x.env", "--env-file", "later.env", "-d", "out"]])
    })
})
