import type {WayuseClient} from "wayuse"
import {matcherOf} from "../utils/wildcard.ts"
import {webSocketOf} from "./cli-api.ts"
import {type CLIIO, EXIT_FAILURE, EXIT_SIGPIPE, UsageError} from "./cli-io.ts"
import {messageBlockOf} from "./inspect-lines.ts"

/** The options of chrome inspect besides --tab. */
export interface InspectValues {
    time?: string
    "max-count"?: string
    url?: string[]
    header?: string[]
    query?: string[]
    req?: string[]
    res?: string[]
}

const numberOf = (value: string | undefined, usage: string): number | undefined => {
    if (value == null) return
    // Of more digits, a number may be Infinity, which JSON does not have.
    if (!/^\d{1,15}$/.test(value)) throw new UsageError(`${usage}: ${value}`)
    return Number(value)
}

/**
 * Prints the requests of a tab and their responses as they come. The page goes on as it would without it.
 */
export const runInspect = async (client: WayuseClient.Client, tabIdOf: () => Promise<string>, values: InspectValues, io: CLIIO): Promise<number> => {
    const {url, header, req, res} = values
    const query = matcherOf(values.query ?? [])
    const time = numberOf(values.time, "--time takes milliseconds")
    const maxCount = numberOf(values["max-count"], "--max-count takes a number")
    const request: WayuseClient.ChromeInspectRequest = {tab: await tabIdOf(), url, header, req, res, time, maxCount}

    let end: (reason?: string) => void
    const ended = new Promise<string | undefined>(resolve => {
        end = resolve
    })

    const wsUrl = client.wsUrlOf("app/chrome/inspect")
    const ws = webSocketOf(io, wsUrl)
    ws.binaryType = "arraybuffer"
    let opened = false
    // Node.js's WebSocket tells no status of a refusal. An error after the open has a close event to tell of it.
    ws.addEventListener("error", () => {
        if (!opened) end(`${wsUrl} refused the WebSocket`)
    })
    ws.addEventListener("close", ({code, reason}) => end(code === 1000 ? undefined : `${wsUrl} closed: ${code} ${reason}`.trimEnd()))
    ws.addEventListener("open", () => {
        opened = true
        ws.send(JSON.stringify(request))
    })

    // A pipe tells its error for every write that was on its way, and the first one tells why.
    let broken: Error | undefined
    const fail = (error: Error) => {
        broken ??= error
        ws.close()
        end()
    }
    const write = (block: string, done?: () => void) => void io.stdout.write(block, error => {
        if (error) fail(error)
        done?.()
    })
    io.stdout.on?.("error", fail)

    // The body comes in the message after the one that tells of it, and is printed with it.
    let head: WayuseClient.ChromeInspectMessage | undefined
    ws.addEventListener("message", ({data}) => {
        if (typeof data === "string") {
            head = JSON.parse(data) as WayuseClient.ChromeInspectMessage
            if (!head.body) write(messageBlockOf(head, query))
        } else if (head) {
            write(messageBlockOf(head, query, new Uint8Array(data as ArrayBuffer)))
        }
    })

    const reason = await ended
    // The reader may leave until the last line is out.
    if (!broken) await new Promise<void>(resolve => write("", resolve))
    if (!broken) io.stdout.off?.("error", fail)

    // An output closed first, as by `head`, ends it as SIGPIPE ends a command.
    if ((broken as NodeJS.ErrnoException | undefined)?.code === "EPIPE") return EXIT_SIGPIPE
    const message = broken?.message ?? reason
    if (!message) return 0
    io.stderr.write(`${message}\n`)
    return EXIT_FAILURE
}
