import type * as declared from "@wayuse/build"
import type {WayuseBuild} from "@wayuse/build"
import type {WayuseClient} from "wayuse"
import {outputsProblemOf} from "../screen/outputs.ts"
import {terminalProblemOf} from "../terminal/terminal-problem.ts"
import {RUNTIME_ENV} from "./dockerfile.ts"
import {CHROME_START_ENV} from "./start-scripts.ts"
import {VERSION} from "./version.ts"

type Input = WayuseBuild.Config
type Resolved = WayuseClient.Config

// The Node.js that runs @wayuse/build: the one the image's owner already develops and tests with.
const DEFAULT_NODE_VERSION = process.versions.node

const CHANNELS = ["stable", "beta", "unstable"] as const

// What the pages show where their HTML has {{icon}} and {{title}}, for an image that names neither.
export const DEFAULT_VARS: Record<string, string> = {icon: "🖥️", title: "wayuse"}

// They keep Chrome to its one profile. Policies given in a configuration replace them.
export const DEFAULT_POLICIES: Record<string, unknown> = {BrowserGuestModeEnabled: false, BrowserAddPersonEnabled: false}

// Every value below ends up in a Dockerfile or a shell script, so each takes only what its syntax allows.
const NODE_VERSION = /^\d+\.\d+\.\d+$/
const TIMEZONE = /^[A-Za-z0-9_+-]+(\/[A-Za-z0-9_+-]+)*$/
const APT_PACKAGE = /^[a-z0-9][a-z0-9+.-]+$/
const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/
// A host name or an address, then the port there. One that starts with a hyphen would be read as an option of redir.
const REDIR_TARGET = /^[A-Za-z0-9][A-Za-z0-9.-]*:\d+$/

// The entry comes back from there by a path alone, so the address has no scheme and no host of its own.
// A path of the host that builds. It reaches no Dockerfile and no script, so any that is not empty will do.
const OUTPUT_DIR = /^[^\0]+$/

const SIGN_IN = /^(?![A-Za-z][A-Za-z0-9+.-]*:|[\/\\]{2})\S+$/

// The server runs it as it is. A path of the image, so it does not depend on the PATH of the server.
const SHELL = /^\/[^\s\0]+$/

// From 1024x768 to 1920x1080, turned either way. A larger screen takes more of /dev/shm.
const DEFAULT_SCREEN = {outputs: 1, width: 1280, height: 960, minWidth: 768, minHeight: 768, maxWidth: 1920, maxHeight: 1920}

// The container's user cannot listen on a port below 1024.
const PORT_MIN = 1024
const PORT_MAX = 65535

// Chrome has these before its start script sets apps.chrome.env. A value given for one would be ignored. Docker and bash set the last six.
const TAKEN_ENV = [...RUNTIME_ENV.map(line => line.split("=")[0]), ...Object.keys(CHROME_START_ENV), "PATH", "HOME", "HOSTNAME", "PWD", "SHLVL", "_"]

export class ConfigError extends Error {
}

export const defineConfig: typeof declared.defineConfig = config => config

const isRecord = (value: unknown): value is Record<string, unknown> =>
    value != null && typeof value === "object" && !Array.isArray(value)

// A misspelled key would otherwise be dropped in silence and the default taken.
const recordOf = (value: unknown, path: string, keys: readonly string[]): Record<string, unknown> => {
    if (value == null) return {}
    if (!isRecord(value)) throw new ConfigError(`${path} must be an object`)
    for (const key of Object.keys(value)) {
        if (!keys.includes(key)) throw new ConfigError(`${path}.${key} is not a known item`)
    }
    return value
}

const stringOf = (value: unknown, path: string, pattern: RegExp, fallback: string): string => {
    if (value == null) return fallback
    if (typeof value !== "string" || !pattern.test(value)) throw new ConfigError(`${path} is not valid: ${JSON.stringify(value)}`)
    return value
}

// The default is checked like a given value. A bound given alone may leave it outside.
const integerOf = (value: unknown, path: string, min: number, max: number, fallback: number): number => {
    const n = value ?? fallback
    if (Number.isInteger(n) && (n as number) >= min && (n as number) <= max) return n as number
    const range = max === Infinity ? `of ${min} or more` : `from ${min} to ${max}`
    throw new ConfigError(`${path} must be an integer ${range}: ${JSON.stringify(n)}`)
}

const screenOf = (value: unknown): Resolved["screen"] => {
    const screen = recordOf(value, "config.screen", Object.keys(DEFAULT_SCREEN))
    const of = (key: keyof typeof DEFAULT_SCREEN, min: number, max: number): number =>
        integerOf(screen[key], `config.screen.${key}`, min, max, DEFAULT_SCREEN[key])

    // The server holds WAYUSE_SCREEN_OUTPUTS to the same rule.
    const outputs = screen.outputs ?? DEFAULT_SCREEN.outputs
    const problem = outputsProblemOf("config.screen.outputs", outputs)
    if (problem) throw new ConfigError(problem)

    const minWidth = of("minWidth", 1, Infinity)
    const minHeight = of("minHeight", 1, Infinity)
    const maxWidth = of("maxWidth", minWidth, Infinity)
    const maxHeight = of("maxHeight", minHeight, Infinity)
    return {
        outputs: outputs as number,
        width: of("width", minWidth, maxWidth),
        height: of("height", minHeight, maxHeight),
        minWidth, minHeight, maxWidth, maxHeight,
    }
}

const chromeOf = (value: unknown): WayuseClient.ChromeConfig => {
    const chrome = recordOf(value, "config.apps.chrome", ["channel", "env", "policies"])

    const channel = chrome.channel ?? "stable"
    if (!CHANNELS.includes(channel as typeof CHANNELS[number])) {
        throw new ConfigError(`config.apps.chrome.channel must be one of ${CHANNELS.join(", ")}: ${JSON.stringify(channel)}`)
    }

    const env: Record<string, string> = {}
    for (const [name, text] of Object.entries(recordOf(chrome.env, "config.apps.chrome.env", Object.keys(chrome.env ?? {})))) {
        if (!ENV_NAME.test(name)) throw new ConfigError(`config.apps.chrome.env has an invalid name: ${JSON.stringify(name)}`)
        if (TAKEN_ENV.includes(name)) throw new ConfigError(`config.apps.chrome.env cannot set ${name}, which the container sets itself`)
        if (typeof text !== "string") throw new ConfigError(`config.apps.chrome.env.${name} must be a string`)
        env[name] = text
    }

    // Chrome's own names and values, written to its file as given. Only Chrome can tell a wrong one.
    const policies = chrome.policies ?? DEFAULT_POLICIES
    if (!isRecord(policies)) throw new ConfigError("config.apps.chrome.policies must be an object")

    return {channel: channel as typeof CHANNELS[number], env, policies: {...policies}}
}

const redirOf = (value: unknown): WayuseClient.RedirConfig => {
    const redir = recordOf(value, "config.apps.redir", ["ports"])

    const ports: Record<number, string> = {}
    for (const [port, target] of Object.entries(recordOf(redir.ports, "config.apps.redir.ports", Object.keys(redir.ports ?? {})))) {
        if (!/^\d+$/.test(port) || +port < PORT_MIN || +port > PORT_MAX) {
            throw new ConfigError(`config.apps.redir.ports takes a port from ${PORT_MIN} to ${PORT_MAX}: ${JSON.stringify(port)}`)
        }
        if (typeof target !== "string" || !REDIR_TARGET.test(target)) {
            throw new ConfigError(`config.apps.redir.ports.${port} is not valid: ${JSON.stringify(target)}`)
        }
        ports[+port] = target
    }

    // With no port there is no redir to keep running, and the start script would end at once.
    if (!Object.keys(ports).length) throw new ConfigError("config.apps.redir.ports is required")

    return {ports}
}

const terminalOf = (value: unknown): WayuseClient.TerminalConfig => {
    const terminal = recordOf(value, "config.terminal", ["shell"])
    if (terminal.shell == null) throw new ConfigError("config.terminal.shell is required")
    return {shell: stringOf(terminal.shell, "config.terminal.shell", SHELL, "")}
}

/**
 * The values the pages are written with. They go into the HTML alone, and the resolved configuration does not have them.
 */
export const consoleVarsOf = (input: Input): Record<string, string> => {
    const given = isRecord(input) && isRecord(input.console) ? input.console.vars : undefined
    if (given != null && !isRecord(given)) throw new ConfigError("config.console.vars must be an object")

    const vars = {...DEFAULT_VARS}
    for (const [name, value] of Object.entries(given ?? {})) {
        // An empty string is a value. Only no value at all leaves the default.
        if (value == null) continue
        if (typeof value !== "string") throw new ConfigError(`config.console.vars.${name} must be a string`)
        vars[name] = value
    }
    return vars
}

/**
 * Whether the console's scripts are made small. It decides how the files are written, and the resolved configuration does not have it.
 */
export const consoleTerserOf = (input: Input): boolean => {
    const given = isRecord(input) && isRecord(input.console) ? input.console.terser : undefined
    if (given != null && typeof given !== "boolean") throw new ConfigError("config.console.terser must be true or false")
    return given ?? true
}

const optionalDir = (value: unknown, name: string): string | undefined => {
    if (value == null) return undefined
    if (value === "") throw new ConfigError(`${name} must not be empty`)
    if (typeof value !== "string" || !OUTPUT_DIR.test(value)) throw new ConfigError(`${name} is not valid: ${JSON.stringify(value)}`)
    return value
}

/**
 * Where the build directory is written: the one the command line gives, or else config.output.dir.
 * It is a path of the host that builds, and the resolved configuration does not have it.
 */
export const outputDirOf = (input: Input, given?: string): string => {
    const output = recordOf(isRecord(input) ? input.output : undefined, "config.output", ["dir"])
    // Checked even where the command line gives the directory, so a mistake does not wait for the day it is used.
    const set = optionalDir(output.dir, "config.output.dir")
    const dir = optionalDir(given, "--dir") ?? set
    if (!dir) throw new ConfigError("config.output.dir is not set, and --dir is not given")
    return dir
}

/**
 * Fills in every default and refuses what the generated files could not carry.
 * file is the file name of the configuration, given without its directory.
 */
export const resolveConfig = (input: Input, file: string): Resolved => {
    const config = recordOf(input ?? {}, "config", ["output", "node", "apps", "timezone", "screen", "packages", "auth", "console", "terminal"])
    const node = recordOf(config.node, "config.node", ["version"])
    const apps = recordOf(config.apps, "config.apps", ["chrome", "redir"])
    // false alone leaves the console out. Its other items say how it is written, and take an object.
    const pages = config.console === false ? undefined : recordOf(config.console, "config.console", ["signIn", "vars", "terser"])
    const signIn = stringOf(pages?.signIn, "config.console.signIn", SIGN_IN, "")

    const installed: Resolved["apps"] = {}
    if (apps.chrome != null) installed.chrome = chromeOf(apps.chrome)
    if (apps.redir != null) installed.redir = redirOf(apps.redir)

    if (config.auth != null && typeof config.auth !== "boolean") throw new ConfigError("config.auth must be false, or left out")

    const given = config.packages ?? []
    if (!Array.isArray(given)) throw new ConfigError("config.packages must be an array")

    // An element without a value names no package. It is left out, where it would reach the Dockerfile as a word.
    const packages: string[] = []
    given.forEach((name, i) => {
        if (name != null) packages.push(stringOf(name, `config.packages[${i}]`, APT_PACKAGE, ""))
    })

    const resolved: Resolved = {
        wayuse: {build: {version: VERSION, config: file}},
        // The default is checked like a given value: a nightly build of Node.js has no release to download.
        node: {version: stringOf(node.version ?? DEFAULT_NODE_VERSION, "config.node.version", NODE_VERSION, "")},
        apps: installed,
        timezone: stringOf(config.timezone, "config.timezone", TIMEZONE, "Etc/UTC"),
        screen: screenOf(config.screen),
        packages,
        // Written out either way, so the server opens its APIs for false alone and never for a missing item.
        auth: config.auth !== false,
        ...(pages && {console: signIn ? {signIn} : {}}),
        // Present only when given, so an image runs no command unless its owner says so.
        ...(config.terminal != null && {terminal: terminalOf(config.terminal)}),
    }

    const problem = terminalProblemOf(resolved)
    if (problem) throw new ConfigError(problem)
    return resolved
}
