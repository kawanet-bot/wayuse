import {parseArgs} from "node:util"
import type {WayuseClient} from "wayuse"
import {clientOf} from "./cli-api.ts"
import {type Format, formatOf} from "./cli-format.ts"
import {type CLIIO, type CommandHandler, ENV_FILE_OPTION, UsageError, printJson} from "./cli-io.ts"
import {withEnvFiles} from "./cli-profile.ts"

const OPTIONS = {
    ...ENV_FILE_OPTION,
    format: {type: "string"},
} as const

const runClipboard = async (client: WayuseClient.Client, command: string | undefined, args: string[], values: {format?: Format}, io: CLIIO): Promise<void> => {
    // By default the text itself rather than JSON: it is what a shell pipes on.
    if (command === "get") {
        const text = await client.getClipboard()
        return values.format === "json" ? printJson(io, text) : void io.stdout.write(text)
    }

    if (command === "set") {
        const [text] = args
        if (text == null) throw new UsageError("clipboard set takes the text")
        return void await client.setClipboard(text)
    }

    throw new UsageError(`unknown command: clipboard ${command ?? ""}`)
}

/** The clipboard commands: reading and writing the host clipboard text. */
export const clipboardCommand: CommandHandler = async (args, io) => {
    const {positionals: [command, ...rest], values} = parseArgs({args, allowPositionals: true, options: OPTIONS})
    const client = clientOf(withEnvFiles(io, values["env-file"]))
    const format = formatOf(["clipboard", command].filter(Boolean).join(" "), values.format)
    await runClipboard(client, command, rest, {format}, io)
    return 0
}
