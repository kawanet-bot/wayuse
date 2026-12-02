import type {WayuseClient} from "wayuse"
import {createClient} from "../api/api-client.ts"
import {runChrome} from "./cli-chrome.ts"
import {type ApiValues, type CLIIO, UsageError, pointOf, printJson, writeOutput} from "./cli-io.ts"

type Client = WayuseClient.Client

// The port @wayuse/server listens on, published on the same host: what the sample container gives.
export const DEFAULT_URL = "http://127.0.0.1:9580/"

// As the server does for a window it opens: without a name, the first screen.
const slotIdOf = async (client: Client, id: string | undefined): Promise<string> => {
    if (id) return id
    const first = (await client.getSlots())[0]
    if (!first) throw new UsageError("the server has no screen")
    return first.id
}

const runSlot = async (client: Client, command: string | undefined, args: string[], values: ApiValues, io: CLIIO): Promise<void> => {
    if (command === "list") return printJson(io, await client.getSlots())

    const id = () => slotIdOf(client, values.slot)
    if (command === "show") return printJson(io, await client.getSlot(await id()))
    if (command === "capture") return writeOutput(io, values.output, await client.captureSlot(await id()))
    if (command === "clear") return printJson(io, await client.clearSlot(await id()))
    if (command === "click") return printJson(io, await client.clickSlot(await id(), {...pointOf(args, "slot click takes <x> <y>"), button: values.button}))

    // The ticket names no screen, so the URL of the WebSocket is what says which one.
    // A screen named here is asked for first, as the commands above ask for theirs, so one that is not there spends no ticket.
    if (command === "vnc") {
        const slot = values.slot ? (await client.getSlot(values.slot)).id : await id()
        return printJson(io, {url: client.wsUrlOf(`wayvnc/${encodeURIComponent(slot)}`), ...await client.createAuthTicket()})
    }

    if (command === "key") {
        const [keys] = args
        if (!keys) throw new UsageError("slot key takes the keys as one argument")
        return printJson(io, await client.keySlot(await id(), keys))
    }

    throw new UsageError(`unknown command: slot ${command ?? ""}`)
}

const runClipboard = async (client: Client, command: string | undefined, args: string[], values: ApiValues, io: CLIIO): Promise<void> => {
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

/** The client of the server the environment names. */
export const clientOf = (io: CLIIO): Client => createClient({url: io.env.WAYUSE_URL || DEFAULT_URL, token: io.env.WAYUSE_JWT, fetch: io.fetch})

/**
 * The commands that call the server, each printing what its API returns.
 */
export const runApi = async (positionals: string[], values: ApiValues, io: CLIIO): Promise<void> => {
    const [group, command, ...args] = positionals
    const client = clientOf(io)

    if (group === "auth" && command === "me") return printJson(io, await client.getMe())
    if (group === "auth" && command === "ticket") return printJson(io, await client.createAuthTicket())
    if (group === "config" && command == null) return printJson(io, await client.getConfig())
    if (group === "status" && command == null) return printJson(io, await client.getStatus())
    if (group === "slot") return runSlot(client, command, args, values, io)
    if (group === "clipboard") return runClipboard(client, command, args, values, io)
    if (group === "chrome") return runChrome(client, command, args, values, io)

    throw new UsageError(group ? `unknown command: ${positionals.join(" ")}` : "")
}
