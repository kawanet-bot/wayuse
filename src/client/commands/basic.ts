import {parseArgs} from "node:util"
import {formatOf} from "../cli-format.ts"
import {type CommandHandler, ENV_FILE_OPTION, UsageError, clientOf, printJson, withEnvFiles} from "../cli-io.ts"

const OPTIONS = {
    ...ENV_FILE_OPTION,
    format: {type: "string"},
} as const

/** The auth commands: inspecting the token claims and issuing WebSocket tickets. */
export const authCommand: CommandHandler = async (args, io) => {
    const {positionals, values} = parseArgs({args, allowPositionals: true, options: OPTIONS})
    const [command] = positionals
    const client = clientOf(withEnvFiles(io, values["env-file"]))
    formatOf(["auth", command].filter(Boolean).join(" "), values.format)

    if (command === "me") printJson(io, await client.getMe())
    else if (command === "ticket") printJson(io, await client.createAuthTicket())
    else throw new UsageError(`unknown command: auth ${command ?? ""}`)
    return 0
}

/** Prints the configuration the image was built from. */
export const configCommand: CommandHandler = async (args, io) => {
    const {positionals, values} = parseArgs({args, allowPositionals: true, options: OPTIONS})
    const client = clientOf(withEnvFiles(io, values["env-file"]))
    formatOf(["config", ...positionals].slice(0, 2).join(" "), values.format)
    if (positionals.length) throw new UsageError(`unknown command: ${["config", ...positionals].join(" ")}`)

    printJson(io, await client.getConfig())
    return 0
}

/** Prints the load and memory status of the host. */
export const statusCommand: CommandHandler = async (args, io) => {
    const {positionals, values} = parseArgs({args, allowPositionals: true, options: OPTIONS})
    const client = clientOf(withEnvFiles(io, values["env-file"]))
    formatOf(["status", ...positionals].slice(0, 2).join(" "), values.format)
    if (positionals.length) throw new UsageError(`unknown command: ${["status", ...positionals].join(" ")}`)

    printJson(io, await client.getStatus())
    return 0
}
