import {parseArgs} from "node:util"
import {formatOf} from "../cli-format.ts"
import {type CommandHandler, ENV_FILE_OPTION, UsageError, clientOf, printJson, withEnvFiles} from "../cli-io.ts"

const OPTIONS = {
    ...ENV_FILE_OPTION,
    format: {type: "string"},
} as const

/** The clipboard commands: reading and writing the host clipboard text. */
export const clipboardCommand: CommandHandler = async (args, io) => {
    const {positionals: [command, ...rest], values} = parseArgs({args, allowPositionals: true, options: OPTIONS})
    const client = clientOf(withEnvFiles(io, values["env-file"]))
    const format = formatOf(["clipboard", command].filter(Boolean).join(" "), values.format)

    // By default the text itself rather than JSON: it is what a shell pipes on.
    if (command === "get") {
        const text = await client.getClipboard()
        if (format === "json") printJson(io, text)
        else io.stdout.write(text)
        return 0
    }

    if (command === "set") {
        const [text] = rest
        if (text == null) throw new UsageError("clipboard set takes the text")
        await client.setClipboard(text)
        return 0
    }

    throw new UsageError(`unknown command: clipboard ${command ?? ""}`)
}
