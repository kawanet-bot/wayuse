import assert from "node:assert/strict"
import {describe, it} from "node:test"
import type {CLIIO} from "./cli-io.ts"
import {runCLI} from "./cli.ts"

const TITLE = "client/cli-help.test.ts"

describe(TITLE, () => {
    // No server: help asks none.
    const run = async (args: string[], load?: CLIIO["load"]) => {
        const out: (string | Uint8Array)[] = []
        const err: string[] = []
        const code = await runCLI(args, {env: {}, stdout: {write: data => out.push(data)}, stderr: {write: data => err.push(String(data))}, load})
        return {code, stdout: out.join(""), stderr: err.join("")}
    }

    it("prints for help what --help prints", async () => {
        const usage = await run(["--help"])
        assert.equal(usage.code, 0)
        assert.deepEqual(await run(["help"]), usage)
    })

    // This package has one usage for all its commands.
    it("prints for help and a command of this package what --help prints", async () => {
        const usage = await run(["--help"])
        assert.deepEqual(await run(["help", "exec"]), usage)
        assert.deepEqual(await run(["help", "chrome"]), usage)
    })

    it("hands help or --help and a command of another package to that package as --help", async () => {
        const seen: unknown[] = []
        const load = async (name: string) => ({CLI: async ({args}: {args: string[]}) => seen.push(name, args)})
        await run(["help", "build"], load)
        await run(["--help", "build"], load)
        assert.deepEqual(seen, ["@wayuse/build", ["--help"], "@wayuse/build", ["--help"]])
    })

    it("refuses the help of a word that no command has", async () => {
        const help = await run(["help", "NOSUCH"])
        assert.equal(help.code, 95)
        assert.equal(help.stdout, "")
        assert.match(help.stderr, /^unknown command: NOSUCH\nUsage: wayuse <command>/)
        assert.deepEqual(await run(["--help", "NOSUCH"]), help)
        assert.deepEqual(await run(["NOSUCH", "--help"]), help)
    })

    // The words after exec would run in the container.
    it("prints the usage for help and more than one word, and runs none", async () => {
        assert.deepEqual(await run(["help", "exec", "ls"]), await run(["--help"]))
    })
})
