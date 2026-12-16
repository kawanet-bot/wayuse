import type {WayuseBuild} from "@wayuse/build"
import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {consoleTerserOf, consoleVarsOf, outputDirOf, resolveConfig, runnerOf} from "./config.ts"
import {ConfigError} from "./config/config-check.ts"
import {DEFAULT_POLICIES} from "./config/config-chrome.ts"
import {dockerOf} from "./config/config-docker.ts"

const TITLE = "build/config.test.ts"

describe(TITLE, () => {
    it("fills in every default", () => {
        const config = resolveConfig({}, "wayuse.config.ts")
        assert.match(config.wayuse.build.version, /^\d+\.\d+\.\d+/)
        assert.equal(config.node.version, process.versions.node)
        assert.deepEqual(config.apps, {})
        assert.deepEqual(config.screen, {outputs: 1, width: 1280, height: 960, minWidth: 768, minHeight: 768, maxWidth: 1920, maxHeight: 1920})
        assert.deepEqual(config.packages, [])
        assert.deepEqual(config.auth, {audience: "wayuse"})
        assert.deepEqual(config.console, {})
        assert.equal(config.terminal, undefined)
    })

    it("keeps the file name of the configuration", () => {
        assert.equal(resolveConfig({}, "chrome.config.ts").wayuse.build.config, "chrome.config.ts")
    })

    it("installs Chrome only when its key is present", () => {
        assert.deepEqual(resolveConfig({apps: {chrome: {}}}, "wayuse.config.ts").apps, {chrome: {channel: "stable", env: {}, policies: DEFAULT_POLICIES}})
        assert.deepEqual(resolveConfig({apps: {chrome: {userAgent: ""}}}, "wayuse.config.ts").apps, {chrome: {channel: "stable", env: {}, policies: DEFAULT_POLICIES}})
        assert.equal(resolveConfig({apps: {chrome: {userAgent: "Test/1.0"}}}, "wayuse.config.ts").apps.chrome?.userAgent, "Test/1.0")
        assert.deepEqual(resolveConfig({apps: {}}, "wayuse.config.ts").apps, {})
    })

    it("installs redir only when its key is present, with the ports as given", () => {
        const ports = {9223: "127.0.0.1:9222", 18081: "host.docker.internal:18081"}
        assert.deepEqual(resolveConfig({apps: {redir: {ports}}}, "wayuse.config.ts").apps, {redir: {ports}})
    })

    it("leaves redir out without a port", () => {
        assert.deepEqual(resolveConfig({apps: {redir: {ports: {}}}}, "wayuse.config.ts").apps, {})
        assert.deepEqual(resolveConfig({apps: {redir: {}}}, "wayuse.config.ts").apps, {})
    })

    it("keeps what is given", () => {
        const config = resolveConfig({
            node: {version: "24.11.1"},
            apps: {chrome: {channel: "beta", env: {LANGUAGE: "ja"}, policies: {AutoplayAllowlist: ["https://www.youtube.com"]}}},
            timezone: "Asia/Tokyo",
            screen: {outputs: 3, width: 1600, height: 900, minWidth: 800, minHeight: 600, maxWidth: 2048, maxHeight: 1536},
            packages: ["fonts-noto-cjk"],
            console: {signIn: "../../sign-in/?next=", vars: {title: "my-wayuse"}},
        }, "wayuse.config.ts")
        assert.equal(config.node.version, "24.11.1")
        // The policies given are all there is: the defaults are not kept beside them.
        assert.deepEqual(config.apps.chrome, {channel: "beta", env: {LANGUAGE: "ja"}, policies: {AutoplayAllowlist: ["https://www.youtube.com"]}})
        assert.equal(config.timezone, "Asia/Tokyo")
        assert.deepEqual(config.screen, {outputs: 3, width: 1600, height: 900, minWidth: 800, minHeight: 600, maxWidth: 2048, maxHeight: 1536})
        assert.deepEqual(config.packages, ["fonts-noto-cjk"])
        // The values of vars go into the pages alone. The server would show this object to a client.
        assert.deepEqual(config.console, {signIn: "../../sign-in/?next="})
    })

    it("gives Chrome no policy for an empty object, and the defaults for no value", () => {
        assert.deepEqual(resolveConfig({apps: {chrome: {policies: {}}}}, "wayuse.config.ts").apps.chrome?.policies, {})
        const policies = null as unknown as undefined
        assert.deepEqual(resolveConfig({apps: {chrome: {policies}}}, "wayuse.config.ts").apps.chrome?.policies, DEFAULT_POLICIES)
    })

    // The sample names the defaults for a reader to change, so it has to name them as they are.
    it("has in the sample the defaults it would fill in", async () => {
        const {default: sample} = await import("../../packages/build/samples/quickstart/wayuse.config.ts")
        assert.deepEqual(sample.apps?.chrome?.policies, DEFAULT_POLICIES)
        assert.deepEqual(sample.screen, resolveConfig({}, "wayuse.config.ts").screen)
        assert.deepEqual(sample.docker?.ports, dockerOf({}).ports)
        assert.equal(sample.user?.name, resolveConfig({}, "wayuse.config.ts").user.name)
    })

    // A configuration that imports the sample gets the .mjs, as the package exports it.
    it("ships the sample as .mjs too, with what the .ts has", async () => {
        const {default: sample} = await import("../../packages/build/samples/quickstart/wayuse.config.ts")
        const {default: shipped} = await import("@wayuse/build/samples/quickstart/wayuse.config.mjs")
        assert.deepEqual(shipped, sample)
    })

    it("takes the values of the pages as given, an empty one among them, and the defaults for the rest", () => {
        assert.deepEqual(consoleVarsOf({}), {icon: "🖥️", title: "wayuse"})
        assert.deepEqual(consoleVarsOf({console: {vars: {title: "my-wayuse"}}}), {icon: "🖥️", title: "my-wayuse"})
        assert.deepEqual(consoleVarsOf({console: {vars: {icon: "", notice: "<b>"}}}), {icon: "", title: "wayuse", notice: "<b>"})
        const title = null as unknown as string
        assert.deepEqual(consoleVarsOf({console: {vars: {title}}}), {icon: "🖥️", title: "wayuse"})
    })

    it("refuses a value of the pages that is not a string", () => {
        const vars = {title: 1} as unknown as Record<string, string>
        assert.throws(() => consoleVarsOf({console: {vars}}), ConfigError)
        const list = ["my-wayuse"] as unknown as Record<string, string>
        assert.throws(() => consoleVarsOf({console: {vars: list}}), ConfigError)
    })

    it("makes the console's scripts small unless the configuration says not to", () => {
        assert.equal(consoleTerserOf({}), true)
        assert.equal(consoleTerserOf({console: {terser: false}}), false)
        assert.equal(consoleTerserOf({console: {terser: true}}), true)
        const terser = "no" as unknown as boolean
        assert.throws(() => consoleTerserOf({console: {terser}}), ConfigError)
    })

    it("opens the APIs for false alone", () => {
        assert.equal(resolveConfig({auth: false}, "wayuse.config.ts").auth, false)
        const auth = true as unknown as false
        assert.deepEqual(resolveConfig({auth}, "wayuse.config.ts").auth, {audience: "wayuse"})
    })

    it("takes the audience of a token from auth.audience", () => {
        assert.deepEqual(resolveConfig({}, "wayuse.config.ts").auth, {audience: "wayuse"})
        assert.deepEqual(resolveConfig({auth: {}}, "wayuse.config.ts").auth, {audience: "wayuse"})
        assert.deepEqual(resolveConfig({auth: {audience: "https://example.com/"}}, "wayuse.config.ts").auth, {audience: "https://example.com/"})
    })

    it("leaves the console out of an image that says false for it", () => {
        assert.equal(resolveConfig({console: false}, "wayuse.config.ts").console, undefined)
        const console = null as unknown as undefined
        assert.deepEqual(resolveConfig({console}, "wayuse.config.ts").console, {})
    })

    it("lets the server run commands only when a shell is given", () => {
        assert.deepEqual(resolveConfig({terminal: {shell: "/usr/bin/bash"}}, "wayuse.config.ts").terminal, {shell: "/usr/bin/bash", sudo: false})
        assert.deepEqual(resolveConfig({terminal: {shell: "/usr/bin/bash", sudo: true}}, "wayuse.config.ts").terminal, {shell: "/usr/bin/bash", sudo: true})
        const terminal = null as unknown as undefined
        assert.equal(resolveConfig({terminal}, "wayuse.config.ts").terminal, undefined)
    })

    it("leaves out a package without a value", () => {
        const packages = ["curl", null, undefined, "git"] as string[]
        assert.deepEqual(resolveConfig({packages}, "wayuse.config.ts").packages, ["curl", "git"])
    })

    it("takes the build directory from the configuration", () => {
        assert.equal(outputDirOf({output: {dir: "my-wayuse"}}), "my-wayuse")
    })

    it("takes the build directory of the command line ahead of the configuration's", () => {
        assert.equal(outputDirOf({output: {dir: "my-wayuse"}}, "other"), "other")
        assert.equal(outputDirOf({}, "other"), "other")
    })

    it("does not take an empty build directory of the command line for none", () => {
        assert.throws(() => outputDirOf({output: {dir: "my-wayuse"}}, ""), /--dir must not be empty/)
    })

    it("refuses to build where neither gives the build directory", () => {
        assert.throws(() => outputDirOf({}), /config\.output\.dir is not set, and --dir is not given/)
        assert.throws(() => outputDirOf({output: {}}), ConfigError)
    })

    it("refuses an empty build directory of the configuration, with one of the command line or without", () => {
        assert.throws(() => outputDirOf({output: {dir: ""}}), /config\.output\.dir must not be empty/)
        assert.throws(() => outputDirOf({output: {dir: ""}}, "other"), /config\.output\.dir must not be empty/)
    })

    it("takes Docker Compose for the runner unless output.runner names the scripts, and refuses any other", () => {
        assert.equal(runnerOf({}), "compose")
        assert.equal(runnerOf({output: {dir: "my-wayuse"}}), "compose")
        assert.equal(runnerOf({output: {runner: "compose"}}), "compose")
        assert.equal(runnerOf({output: {runner: "sh"}}), "sh")
        assert.throws(() => runnerOf({output: {runner: "docker"}} as unknown as WayuseBuild.Config), /config\.output\.runner takes "compose" or "sh": "docker"/)
        assert.throws(() => runnerOf({output: {runner: ["sh"]}} as unknown as WayuseBuild.Config), ConfigError)
    })

    it("refuses a build directory that is not a string, and an item of output it does not know", () => {
        assert.throws(() => outputDirOf({output: {dir: 1}} as unknown as WayuseBuild.Config, "other"), ConfigError)
        assert.throws(() => outputDirOf({output: {file: "my-wayuse"}} as unknown as WayuseBuild.Config, "other"), ConfigError)
    })

    it("keeps the build directory out of the resolved configuration", () => {
        assert.deepEqual(resolveConfig({output: {dir: "my-wayuse"}}, "wayuse.config.ts"), resolveConfig({}, "wayuse.config.ts"))
    })

    // Each case is a value that would otherwise reach a Dockerfile or a shell script.
    const refused: [string, unknown][] = [
        ["a misspelled key", {timezome: "Asia/Tokyo"}],
        ["a version range", {node: {version: "^24"}}],
        ["a version with a prefix", {node: {version: "v24.11.1"}}],
        ["an unknown application", {apps: {firefox: {}}}],
        ["an unknown channel", {apps: {chrome: {channel: "canary"}}}],
        ["an environment name with a space", {apps: {chrome: {env: {"A B": "1"}}}}],
        ["an environment value that is not a string", {apps: {chrome: {env: {A: 1}}}}],
        ["policies in a list", {apps: {chrome: {policies: ["AutoplayAllowlist"]}}}],
        ["a User-Agent that is not a string", {apps: {chrome: {userAgent: 1}}}],
        ["a User-Agent on two lines", {apps: {chrome: {userAgent: "Test/1.0\nX-Other: 1"}}}],
        ["policies as the name of a file", {apps: {chrome: {policies: "./chrome-policies.json"}}}],
        ["a redir port that is not a number", {apps: {redir: {ports: {cdp: "127.0.0.1:9222"}}}}],
        ["a redir port below 1024", {apps: {redir: {ports: {80: "127.0.0.1:8080"}}}}],
        ["a redir target with shell syntax", {apps: {redir: {ports: {9223: "127.0.0.1:9222; id"}}}}],
        ["a redir target with an option after it", {apps: {redir: {ports: {9223: "127.0.0.1:9222 -t 3"}}}}],
        ["a redir target that starts with a hyphen", {apps: {redir: {ports: {9223: "-t:3"}}}}],
        ["a redir target without a port", {apps: {redir: {ports: {9223: "127.0.0.1"}}}}],
        ["a redir target that is not a string", {apps: {redir: {ports: {9223: 9222}}}}],
        ["a time zone with shell syntax", {timezone: "Asia/Tokyo; rm -rf /"}],
        ["a time zone that climbs out of zoneinfo", {timezone: "../../etc/passwd"}],
        ["a package with shell syntax", {packages: ["curl && true"]}],
        ["packages that are not an array", {packages: "fonts-noto-cjk"}],
        ["a console that is only said to be there", {console: true}],
        ["an auth that is a word", {auth: "off"}],
        ["an auth that is a number", {auth: 0}],
        ["an empty audience", {auth: {audience: ""}}],
        ["an audience that is not a string", {auth: {audience: 1}}],
        ["an unknown item of auth", {auth: {aud: "wayuse"}}],
        ["a sign-in address on another origin", {console: {signIn: "https://example.com/sign-in/?next="}}],
        ["a sign-in address that starts with two slashes", {console: {signIn: "//example.com/sign-in/?next="}}],
        ["a sign-in address that runs a script", {console: {signIn: "javascript:alert(1)//"}}],
        ["a sign-in address with a space", {console: {signIn: "/sign in/?next="}}],
        ["a sign-in address that is not a string", {console: {signIn: true}}],
        ["a screen with a fraction", {screen: {width: 1280.5}}],
        ["a terminal that is only said to be there", {terminal: true}],
        ["a terminal without a shell", {terminal: {}}],
        ["a shell by its name alone", {terminal: {shell: "bash"}}],
        ["a shell with an argument", {terminal: {shell: "/usr/bin/bash -l"}}],
        ["a shell with a NUL", {terminal: {shell: "/usr/bin/bash\0"}}],
        ["a shell that is not a string", {terminal: {shell: true}}],
        ["sudo that is not true or false", {terminal: {shell: "/usr/bin/bash", sudo: "yes"}}],
        ["a terminal in an image that checks no token", {auth: false, terminal: {shell: "/usr/bin/bash"}}],
        ["a Chrome variable that the container sets itself", {apps: {chrome: {env: {PATH: "/usr/bin"}}}}],
        ["a Chrome variable of the image's sway", {apps: {chrome: {env: {WAYLAND_DISPLAY: "wayland-0"}}}}],
        ["a Chrome variable that its start script sets", {apps: {chrome: {env: {DBUS_SESSION_BUS_ADDRESS: "unix:path=/tmp/bus"}}}}],
        ["a screen too large", {screen: {height: 100000}}],
        ["no screen", {screen: {outputs: 0}}],
        ["more screens than sway is placed for", {screen: {outputs: 9}}],
        ["a screen wider than its bound", {screen: {width: 1300, maxWidth: 1280}}],
        ["a bound that leaves the default size out", {screen: {maxWidth: 1024}}],
        ["a lower bound above the upper one", {screen: {width: 1280, minWidth: 1300, maxWidth: 1280}}],
        ["a lower bound of zero", {screen: {minHeight: 0}}],
        ["a bound with a fraction", {screen: {maxHeight: 1920.5}}],
    ]

    for (const [name, input] of refused) {
        it(`refuses ${name}`, () => {
            assert.throws(() => resolveConfig(input as WayuseBuild.Config, "wayuse.config.ts"), ConfigError)
        })
    }
})
