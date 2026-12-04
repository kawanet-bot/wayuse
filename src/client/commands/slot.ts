import {parseArgs} from "node:util"
import type {WayuseClient} from "wayuse"
import {formatOf} from "../cli-format.ts"
import {type CommandHandler, ENV_FILE_OPTION, UsageError, clientOf, pointOf, printJson, withEnvFiles, writeOutput} from "../cli-io.ts"

const OPTIONS = {
    ...ENV_FILE_OPTION,
    format: {type: "string"},
    output: {type: "string", short: "o"},
    slot: {type: "string"},
    button: {type: "string"},
} as const

// As the server does for a window it opens: without a name, the first screen.
const slotIdOf = async (client: WayuseClient.Client, id: string | undefined): Promise<string> => {
    if (id) return id
    const first = (await client.getSlots())[0]
    if (!first) throw new UsageError("the server has no screen")
    return first.id
}

/** The slot commands, for inspecting and interacting with screens. */
export const slotCommand: CommandHandler = async (args, io) => {
    const {positionals: [command, ...rest], values} = parseArgs({args, allowPositionals: true, options: OPTIONS})
    const client = clientOf(withEnvFiles(io, values["env-file"]))
    formatOf(["slot", command].filter(Boolean).join(" "), values.format)

    if (command === "list") {
        printJson(io, await client.getSlots())
        return 0
    }

    const id = () => slotIdOf(client, values.slot)
    if (command === "show") {
        printJson(io, await client.getSlot(await id()))
        return 0
    }
    if (command === "capture") {
        await writeOutput(io, values.output, await client.captureSlot(await id()))
        return 0
    }
    if (command === "clear") {
        printJson(io, await client.clearSlot(await id()))
        return 0
    }
    if (command === "click") {
        printJson(io, await client.clickSlot(await id(), {...pointOf(rest, "slot click takes <x> <y>"), button: values.button}))
        return 0
    }

    // The ticket names no screen, so the URL of the WebSocket is what says which one.
    // A screen named here is asked for first, as the commands above ask for theirs, so one that is not there spends no ticket.
    if (command === "vnc") {
        const slot = values.slot ? (await client.getSlot(values.slot)).id : await id()
        printJson(io, {url: client.wsUrlOf(`wayvnc/${encodeURIComponent(slot)}`), ...await client.createAuthTicket()})
        return 0
    }

    if (command === "key") {
        const [keys] = rest
        if (!keys) throw new UsageError("slot key takes the keys as one argument")
        printJson(io, await client.keySlot(await id(), keys))
        return 0
    }

    throw new UsageError(`unknown command: slot ${command ?? ""}`)
}
