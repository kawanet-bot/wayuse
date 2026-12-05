import assert from "node:assert/strict"
import {mkdir, mkdtemp, rm, writeFile} from "node:fs/promises"
import {homedir, tmpdir} from "node:os"
import {join} from "node:path"
import {after, before, describe, it} from "node:test"
import type {CLIIO, Env} from "./cli-io.ts"
import {profileFileOf} from "./cli-profile.ts"
import {runCLI} from "./cli.ts"

const TITLE = "client/cli-profile.test.ts"

describe(TITLE, () => {
    let config: string

    before(async () => {
        config = await mkdtemp(join(tmpdir(), "wayuse-profile-"))
        await mkdir(join(config, "wayuse", "keys"), {recursive: true})
        await writeFile(join(config, "wayuse", "first.env"), "WAYUSE_URL=http://first.test/\n")
        await writeFile(join(config, "wayuse", "second.env"), "WAYUSE_URL=http://second.test/\n")
        await writeFile(join(config, "other.env"), "WAYUSE_URL=http://other.test/\n")

        const {stdout} = await run(["jwt", "keygen"])
        await writeFile(join(config, "wayuse", "keys", "first.env"), stdout)
    })

    after(() => rm(config, {recursive: true}))

    // No server: jwt sign makes its link from WAYUSE_URL and the private key alone.
    const run = async (args: string[], env: Env = {}, load?: CLIIO["load"]) => {
        const out: (string | Uint8Array)[] = []
        const err: string[] = []
        const code = await runCLI(args, {env: {XDG_CONFIG_HOME: config, ...env}, stdout: {write: data => out.push(data)}, stderr: {write: data => err.push(String(data))}, load})
        return {code, stdout: out.join(""), stderr: err.join("")}
    }

    const SIGN = ["jwt", "sign", "--sub", "alice", "--format", "url"]

    it("finds the file under XDG_CONFIG_HOME, or under .config of the home directory", () => {
        assert.equal(profileFileOf("first", {XDG_CONFIG_HOME: "/xdg", HOME: "/home/alice"}), join("/xdg", "wayuse", "first.env"))
        assert.equal(profileFileOf("first", {HOME: "/home/alice"}), join("/home/alice", ".config", "wayuse", "first.env"))
        assert.equal(profileFileOf("first", {XDG_CONFIG_HOME: "relative", HOME: "/home/alice"}), join("/home/alice", ".config", "wayuse", "first.env"))
        assert.equal(profileFileOf("first", {}), join(homedir(), ".config", "wayuse", "first.env"))
    })

    it("takes a / in the name for a directory, and no path from the root", () => {
        assert.equal(profileFileOf("keys/first", {XDG_CONFIG_HOME: "/xdg"}), join("/xdg", "wayuse", "keys", "first.env"))
        assert.throws(() => profileFileOf("/keys/first", {XDG_CONFIG_HOME: "/xdg"}), /^Error: --profile takes a name: \/keys\/first$/)
        assert.throws(() => profileFileOf("", {XDG_CONFIG_HOME: "/xdg"}), /^Error: --profile takes a name: $/)
    })

    it("reads the variables of each profile, and the last one named wins", async () => {
        const one = await run(["--profile", "keys/first", "--profile", "first", ...SIGN])
        assert.equal(one.stderr, "")
        assert.match(one.stdout, /^http:\/\/first\.test\/console\//)

        const two = await run(["--profile", "keys/first", "--profile", "first", "--profile", "second", ...SIGN])
        assert.match(two.stdout, /^http:\/\/second\.test\/console\//)
    })

    it("gives way to --env-file and to the environment", async () => {
        const other = join(config, "other.env")
        const before = await run(["--env-file", other, "--profile", "keys/first", "--profile", "first", ...SIGN])
        assert.match(before.stdout, /^http:\/\/other\.test\/console\//)

        const after = await run(["--profile", "keys/first", "--profile", "first", ...SIGN, "--env-file", other])
        assert.match(after.stdout, /^http:\/\/other\.test\/console\//)

        const env = await run(["--profile", "keys/first", "--profile", "first", ...SIGN], {WAYUSE_URL: "http://env.test/"})
        assert.match(env.stdout, /^http:\/\/env\.test\/console\//)
    })

    it("hands the file to a command of another package as --env-file", async () => {
        const seen: unknown[] = []
        const load = async (name: string) => ({CLI: async ({args}: {args: string[]}) => seen.push(name, args)})
        await run(["--env-file", "x.env", "--profile", "first", "build", "-d", "out"], {}, load)
        assert.deepEqual(seen, ["@wayuse/build", [`--env-file=${join(config, "wayuse", "first.env")}`, "--env-file=x.env", "-d", "out"]])
    })

    it("ends in the name of the file when there is none, and in the usage for a path or after the command", async () => {
        const missing = await run(["--profile", "nosuch", ...SIGN])
        assert.equal(missing.code, 95)
        assert.equal(missing.stderr, `${join(config, "wayuse", "nosuch.env")}: not found\n`)

        const path = await run(["--profile", join(config, "other"), ...SIGN])
        assert.equal(path.code, 95)
        assert.match(path.stderr, /^--profile takes a name: .*\nUsage: wayuse <command> /)

        const late = await run([...SIGN, "--profile", "first"])
        assert.equal(late.code, 95)
        assert.match(late.stderr, /^Unknown option '--profile'/)
    })
})
