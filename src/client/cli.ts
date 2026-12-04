import {inspect, parseArgs} from "node:util"
import type * as declared from "wayuse"
import {ApiError} from "../api/api-client.ts"
import {EnvFileError, loadEnvFiles} from "../utils/env-file.ts"
import {optionsLength} from "../utils/options-length.ts"
import {runApi} from "./cli-api.ts"
import {commandAt, runExec} from "./cli-exec.ts"
import {formatOf} from "./cli-format.ts"
import {type CLIIO, EXIT_FAILURE, UsageError} from "./cli-io.ts"
import {runJwt} from "./cli-jwt.ts"
import {packageOf, runPackage} from "./cli-package.ts"
import {CLIENT_USAGE} from "./usage.ts"
import {VERSION} from "./version.ts"

// The commands this package has. Any other belongs to a package of its own, which a project installs by itself.
const COMMANDS = ["auth", "config", "status", "slot", "clipboard", "chrome", "jwt", "exec", "help"]

// The options before the command. -h and -v take no command, and --env-file may also follow it.
const GLOBAL = {
    "env-file": {type: "string", multiple: true},
    version: {type: "boolean", short: "v"},
    help: {type: "boolean", short: "h"},
} as const

// The options after a command of this package. Those of exec end where its command starts.
const OPTIONS = {
    sub: {type: "string"},
    claim: {type: "string", multiple: true},
    format: {type: "string"},
    output: {type: "string", short: "o"},
    slot: {type: "string"},
    size: {type: "string"},
    context: {type: "string"},
    add: {type: "boolean"},
    tab: {type: "string"},
    button: {type: "string"},
    tty: {type: "boolean", short: "t"},
    "env-file": {type: "string", multiple: true},
} as const

// The command line apart from its errors, which runCLI() reports. help runs it again.
const runCommand = async (args: string[], io: CLIIO): Promise<number> => {
    // Read ahead of a package, which is given only what follows its command.
    const at = optionsLength(args, GLOBAL)
    const global = parseArgs({args: args.slice(0, at), options: GLOBAL}).values
    const [command, ...rest] = args.slice(at)

    // A command that has its own -h or -v takes it after itself.
    if (global.help) {
        if (command != null) throw new UsageError("--help takes no command")
        io.stdout.write(CLIENT_USAGE)
        return 0
    }

    if (global.version) {
        if (command != null) throw new UsageError("--version takes no command")
        io.stdout.write(`wayuse ${VERSION}\n`)
        return 0
    }

    if (command == null) throw new UsageError("")
    if (command === "help") return await runHelp(rest, io)

    if (!COMMANDS.includes(command)) {
        const other = packageOf(command)
        if (!other) throw new UsageError(`unknown command: ${command}`)

        // The package reads them all itself, so the last one named wins. With =, a name that starts with - stays a value.
        const envFiles = (global["env-file"] ?? []).map(file => `--env-file=${file}`)
        return await runPackage(other, [...envFiles, ...rest], io)
    }

    const end = command === "exec" ? commandAt(rest, OPTIONS) : rest.length
    const {positionals, values} = parseArgs({args: rest.slice(0, end), allowPositionals: true, options: OPTIONS})

    // A copy of it: whoever calls CLI() with an environment of their own is given no secret back in it.
    const env = {...io.env}
    loadEnvFiles([...global["env-file"] ?? [], ...values["env-file"] ?? []], env)
    if (command === "exec") return await runExec(rest.slice(end), values, {...io, env})

    const words = [command, ...positionals]
    const format = formatOf(words.slice(0, 2).join(" "), values.format)
    if (command === "jwt") io.stdout.write(runJwt(words[1], {...values, format}, env))
    else await runApi(words, {...values, format}, {...io, env})
    return 0
}

// help X runs X --help, which X answers if it has its own.
const runHelp = async (args: string[], io: CLIIO): Promise<number> => {
    const {positionals} = parseArgs({args, allowPositionals: true, options: {}})
    if (positionals.length > 1) throw new UsageError("help takes one command at most")
    if (positionals[0] != null) return await runCommand([positionals[0], "--help"], io)

    io.stdout.write(CLIENT_USAGE)
    return 0
}

/**
 * The command line with everything it touches passed in. CLI() below fills in the process's own.
 */
export const runCLI = async (args: string[], io: CLIIO): Promise<number> => {
    try {
        return await runCommand(args, io)
    } catch (error) {
        // The file is named on the command line, so its own message is the whole story.
        if (error instanceof EnvFileError) {
            io.stderr.write(`${error.message}\n`)
            return EXIT_FAILURE
        }

        // The server's refusal is the whole story: a stack trace would bury it.
        if (error instanceof ApiError) {
            io.stderr.write(`${error.status} ${error.message}\n`)
            return EXIT_FAILURE
        }

        // fetch() hides why it could not connect in the cause, which is the line worth showing.
        if (error instanceof TypeError && error.cause instanceof Error) {
            io.stderr.write(`${error.cause.message}\n`)
            return EXIT_FAILURE
        }

        // parseArgs reports an unknown option as a TypeError with a code of its own.
        if (error instanceof UsageError || (error instanceof TypeError && "code" in error)) {
            if (error.message) io.stderr.write(`${error.message}\n`)
            io.stderr.write(CLIENT_USAGE)
            return EXIT_FAILURE
        }

        // Anything else is unforeseen, and is shown whole. Thrown on, it would end Node.js in 1, as a command run by exec may.
        io.stderr.write(`${inspect(error)}\n`)
        return EXIT_FAILURE
    }
}

export const CLI: typeof declared.CLI = ({args, env = process.env}) =>
    runCLI(args, {env, stdin: process.stdin, stdout: process.stdout, stderr: process.stderr})
