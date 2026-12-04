import assert from "node:assert/strict"
import {tmpdir} from "node:os"
import {join} from "node:path"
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

    it("takes no command after -h or -v, and runs none", async () => {
        const seen: string[] = []
        const load = async (name: string) => ({CLI: async () => seen.push(name)})

        const help = await run(["--help", "build"], load)
        assert.equal(help.code, 95)
        assert.equal(help.stdout, "")
        assert.match(help.stderr, /^--help takes no command\nUsage: wayuse <command>/)
        assert.deepEqual(await run(["-h", "chrome"], load), help)

        const version = await run(["-v", "build"], load)
        assert.equal(version.code, 95)
        assert.match(version.stderr, /^--version takes no command\nUsage: wayuse <command>/)
        assert.deepEqual(seen, [])
    })

    // This package has one usage for all its commands, and none of them takes -h or -v.
    it("takes no -h or -v after a command of this package", async () => {
        const chrome = await run(["chrome", "--help"])
        assert.equal(chrome.code, 95)
        assert.equal(chrome.stdout, "")
        assert.match(chrome.stderr, /^Unknown option '--help'/)
        assert.match((await run(["exec", "-h"])).stderr, /^Unknown option '-h'/)
        assert.match((await run(["chrome", "-v"])).stderr, /^Unknown option '-v'/)
    })

    it("runs help and a command as that command with --help", async () => {
        assert.deepEqual(await run(["help", "chrome"]), await run(["chrome", "--help"]))
    })

    it("hands help and a command of another package to that package as --help", async () => {
        const seen: unknown[] = []
        const load = async (name: string) => ({CLI: async ({args}: {args: string[]}) => seen.push(name, args)})
        await run(["help", "build"], load)
        assert.deepEqual(seen, ["@wayuse/build", ["--help"]])
    })

    it("refuses the help of a word that no command has", async () => {
        const help = await run(["help", "NOSUCH"])
        assert.equal(help.code, 95)
        assert.equal(help.stdout, "")
        assert.match(help.stderr, /^unknown command: NOSUCH\nUsage: wayuse <command>/)
        assert.deepEqual(await run(["NOSUCH", "--help"]), help)

        const flag = await run(["help", "--", "-v"])
        assert.equal(flag.code, 95)
        assert.match(flag.stderr, /^unknown command: -v\nUsage: wayuse <command>/)

        const envFlag = await run(["help", "--", "--env-file"])
        assert.equal(envFlag.code, 95)
        assert.match(envFlag.stderr, /^unknown command: --env-file\nUsage: wayuse <command>/)
    })

    it("refuses help with more than one command, and runs none", async () => {
        const {code, stdout, stderr} = await run(["help", "exec", "ls"])
        assert.equal(code, 95)
        assert.equal(stdout, "")
        assert.match(stderr, /^help takes one command at most\nUsage: wayuse <command>/)
    })

    it("ignores --env-file with help", async () => {
        const missing = join(tmpdir(), "wayuse-nosuch", ".env")
        const usage = await run(["--help"])
        assert.deepEqual(await run(["--help", "--env-file", missing]), usage)
        assert.deepEqual(await run(["--env-file", missing, "help"]), usage)
        assert.deepEqual(await run(["help", "--env-file", missing]), usage)

        const seen: unknown[] = []
        const load = async (name: string) => ({CLI: async ({args}: {args: string[]}) => seen.push(name, args)})
        await run(["--env-file", missing, "help", "build"], load)
        assert.deepEqual(seen, ["@wayuse/build", ["--help"]])
    })
})
