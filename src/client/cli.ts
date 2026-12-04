import {inspect, parseArgs} from "node:util"
import type * as declared from "wayuse"
import {ApiError} from "../api/api-client.ts"
import {EnvFileError, loadEnvFiles} from "../utils/env-file.ts"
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

// The options of every command. Those of exec end where its command starts.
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
    version: {type: "boolean", short: "v"},
    help: {type: "boolean", short: "h"},
} as const

/**
 * The command line with everything it touches passed in. CLI() below fills in the process's own.
 */
export const runCLI = async (args: string[], io: CLIIO): Promise<number> => {
    try {
        // What follows the command is for the other package, whose options the parser below would refuse.
        const other = COMMANDS.includes(args[0]!) ? undefined : packageOf(args[0])
        if (other) return await runPackage(other, args.slice(1), io)

        const at = commandAt(args, OPTIONS)
        const {positionals, values} = parseArgs({args: args.slice(0, at), allowPositionals: true, options: OPTIONS})

        // help X, --help X and X --help all print the usage of X. A command of another package has its own.
        const help = positionals[0] === "help"
        if (help || values.help) {
            const topic = positionals[help ? 1 : 0]
            if (topic == null || COMMANDS.includes(topic)) {
                io.stdout.write(CLIENT_USAGE)
            } else {
                const other = packageOf(topic)
                if (!other) throw new UsageError(`unknown command: ${topic}`)
                return await runPackage(other, ["--help"], io)
            }
        } else if (values.version) {
            io.stdout.write(`wayuse ${VERSION}\n`)
        } else {
            // Ahead of every command that reads the environment, and never for --help, which names no file.
            // A copy of it: whoever calls CLI() with an environment of their own is given no secret back in it.
            const env = {...io.env}
            loadEnvFiles(values["env-file"], env)
            if (positionals[0] === "exec") return await runExec(args.slice(at), values, {...io, env})

            const format = formatOf(positionals.slice(0, 2).join(" "), values.format)
            if (positionals[0] === "jwt") io.stdout.write(runJwt(positionals[1], {...values, format}, env))
            else await runApi(positionals, {...values, format}, {...io, env})
        }

        return 0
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
