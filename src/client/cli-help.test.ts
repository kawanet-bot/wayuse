import assert from "node:assert/strict"
import {describe, it} from "node:test"
import type {CLIIO} from "./cli-io.ts"
import {runCLI} from "./cli.ts"

const TITLE = "client/cli-help.test.ts"

const COMMANDS = ["auth", "chrome", "clipboard", "config", "exec", "jwt", "run", "slot", "ssh", "ssh-key", "ssh-proxy", "status"]

describe(TITLE, () => {
    // No server: help asks none.
    const run = async (args: string[], load?: CLIIO["load"]) => {
        const out: (string | Uint8Array)[] = []
        const err: string[] = []
        const code = await runCLI(args, {env: {}, stdout: {write: data => out.push(data)}, stderr: {write: data => err.push(String(data))}, load})
        return {code, stdout: out.join(""), stderr: err.join("")}
    }

    // Stands in for every package, and keeps what each is given.
    const createLoad = () => {
        const seen: [string, string[]][] = []
        const load = async (name: string) => ({CLI: async ({args}: {args: string[]}) => seen.push([name, args]) && 0})
        return {seen, load}
    }

    it("prints the help of all commands for --help, -h and help", async () => {
        const usage = await run(["--help"])
        assert.equal(usage.code, 0)
        assert.equal(usage.stderr, "")
        assert.match(usage.stdout, /^Usage: wayuse <command>/)
        for (const args of [["-h"], ["help"], ["help", "--help"], ["help", "-h"]]) {
            assert.deepEqual(await run(args), usage, args.join(" "))
        }
    })

    it("prints the help of a command for --help and -h after it", async () => {
        const all = (await run(["--help"])).stdout
        for (const command of COMMANDS) {
            const help = await run([command, "--help"])
            assert.equal(help.code, 0, command)
            assert.equal(help.stderr, "", command)
            assert.ok(help.stdout.startsWith(`Usage: wayuse ${command} `), command)
            assert.deepEqual(await run([command, "-h"]), help, command)

            // The help of all commands has the lines of each.
            const lines = help.stdout.split("\n\n")[1]!
            assert.ok(lines.startsWith(`  ${command} `), command)
            assert.ok(all.includes(`${lines}\n`), command)
        }
    })

    it("takes --help and --version of a command alone", async () => {
        for (const args of [["chrome", "open", "--help"], ["chrome", "--tab", "T", "--help"], ["chrome", "--help", "open"], ["exec", "-t", "--help"]]) {
            const {code, stdout, stderr} = await run(args)
            assert.equal(code, 95, args.join(" "))
            assert.equal(stdout, "", args.join(" "))
            assert.match(stderr, new RegExp(`^Unknown option '--help'.*\\nwayuse \\S+\\. Run "wayuse ${args[0]} --help" for its usage\\.\\n$`), args.join(" "))
        }
        assert.match((await run(["chrome", "help"])).stderr, /^unknown command: chrome help\n/)
    })

    it("prints the help of a command on STDERR when its subcommand is missing", async () => {
        for (const args of [["auth"], ["chrome"], ["chrome", "--tab", "T"], ["chrome", "cookie"], ["clipboard"], ["jwt"], ["slot"], ["ssh-key"]]) {
            const {stdout} = await run([args[0]!, "--help"])
            assert.deepEqual(await run(args), {code: 95, stdout: "", stderr: stdout}, args.join(" "))
        }
    })

    // What is missing fits in one line, which the help would push off the screen.
    it("prints the reason alone when a value is missing", async () => {
        const cases: [string[], string][] = [
            [["chrome", "open"], "chrome open takes a URL"],
            [["chrome", "cookie", "get"], "chrome cookie get takes one name"],
            [["jwt", "sign"], "--sub is required"],
            [["ssh-key", "add"], "ssh-key add takes one public key file"],
            [["exec"], "exec takes a command"],
        ]
        for (const [args, reason] of cases) {
            const {code, stderr} = await run(args)
            assert.equal(code, 95, reason)
            assert.match(stderr, new RegExp(`^${reason}\\nwayuse \\S+\\. Run "wayuse ${args[0]} --help" for its usage\\.\\n$`))
        }
    })

    // The version of a command of this package is that of wayuse.
    it("takes no --version after a command of this package", async () => {
        assert.match((await run(["chrome", "--version"])).stderr, /^Unknown option '--version'/)
        assert.match((await run(["exec", "-v"])).stderr, /^Unknown option '-v'/)
    })

    it("takes no command after --help and --version, and runs none", async () => {
        const {seen, load} = createLoad()

        const help = await run(["--help", "build"], load)
        assert.equal(help.code, 95)
        assert.equal(help.stdout, "")
        assert.match(help.stderr, /^--help takes no command\nwayuse \S+\. Run "wayuse --help"/)
        assert.deepEqual(await run(["-h", "build"], load), help)
        assert.match((await run(["--help", "chrome"])).stderr, /^--help takes no command\nwayuse \S+\. Run "wayuse chrome --help"/)

        const version = await run(["-v", "build"], load)
        assert.equal(version.code, 95)
        assert.match(version.stderr, /^--version takes no command\nwayuse \S+\. Run "wayuse --help"/)

        const both = await run(["--help", "--version"])
        assert.equal(both.code, 95)
        assert.equal(both.stdout, "")
        assert.match(both.stderr, /^--help takes no --version\n/)
        assert.deepEqual(seen, [])
    })

    it("takes nothing after help, and runs nothing", async () => {
        const {seen, load} = createLoad()
        for (const rest of [["build"], ["chrome"], ["chrome", "open"], ["help"], ["exec", "ls"], ["--env-file", ".env"], ["--version"], ["--help", "chrome"]]) {
            const {code, stdout, stderr} = await run(["help", ...rest], load)
            assert.equal(code, 95, rest.join(" "))
            assert.equal(stdout, "", rest.join(" "))
            assert.match(stderr, new RegExp(`^help takes no argument: ${rest.join(" ")}\\nwayuse \\S+\\. Run "wayuse <command> --help" for one command\\.\\n$`))
        }
        assert.deepEqual(seen, [])
    })

    it("answers --help and --version without the file of a profile", async () => {
        const profile = ["--profile", "nosuch"]
        const usage = await run(["--help"])
        assert.deepEqual(await run([...profile, "--help"]), usage)
        assert.deepEqual(await run([...profile, "help"]), usage)
        assert.deepEqual(await run([...profile, "chrome", "--help"]), await run(["chrome", "--help"]))
        assert.deepEqual(await run([...profile, "--version"]), await run(["--version"]))
    })

    it("hands --help and --version to a package without the file of a profile", async () => {
        const {seen, load} = createLoad()
        for (const option of ["--help", "-h", "--version", "-v"]) await run(["--profile", "nosuch", "build", option], load)
        assert.deepEqual(seen, [["@wayuse/build", ["--help"]], ["@wayuse/build", ["-h"]], ["@wayuse/build", ["--version"]], ["@wayuse/build", ["-v"]]])
    })

    // Such a package has a rule of its own for that.
    it("hands --help beside another argument to a package as it is", async () => {
        const {seen, load} = createLoad()
        await run(["firefox", "open", "--help"], load)
        assert.deepEqual(seen, [["@wayuse/firefox", ["open", "--help"]]])
    })

    it("refuses the help of a word that no command has", async () => {
        const help = await run(["NOSUCH", "--help"])
        assert.equal(help.code, 95)
        assert.equal(help.stdout, "")
        assert.match(help.stderr, /^unknown command: NOSUCH\nwayuse \S+\. Run "wayuse --help" for the commands\.\n$/)
    })
})
