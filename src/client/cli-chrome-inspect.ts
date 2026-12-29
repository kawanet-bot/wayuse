import {writeFileSync} from "node:fs"
import {join} from "node:path"
import type {WayuseClient} from "wayuse"
import {bodyNameOf} from "../api/body-name.ts"
import {isDirectory} from "../utils/is-directory.ts"
import {pathFrom} from "../utils/path-from.ts"
import {webSocketOf} from "./cli-api.ts"
import {type CLIIO, EXIT_FAILURE, EXIT_SIGPIPE, UsageError} from "./cli-io.ts"
import {messageBlockOf} from "./inspect-lines.ts"

/** The options of chrome inspect besides --tab. */
export interface InspectValues {
    "max-time"?: string
    "max-count"?: string
    url?: string[]
    header?: string[]
    query?: string[]
    req?: string[]
    res?: string[]
    /** The directory to save the bodies in. */
    output?: string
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
    const {url, header, query, req, res, output} = values
    if (output != null) {
        if (!req && !res) throw new UsageError("-o saves the bodies that --req and --res choose")
        if (!output || !isDirectory(pathFrom(io.cwd, output))) throw new UsageError(`${output}: no such directory`)
    }
    const maxTime = numberOf(values["max-time"], "--max-time takes milliseconds")
    const maxCount = numberOf(values["max-count"], "--max-count takes a number")
    const request: WayuseClient.ChromeInspectRequest = {tab: await tabIdOf(), url, header, query, req, res, maxTime, maxCount}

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
    const urls = new Map<number, string>()
    ws.addEventListener("message", ({data}) => {
        if (typeof data === "string") {
            head = JSON.parse(data) as WayuseClient.ChromeInspectMessage
            if (head.request) urls.set(head.no, head.request.url)
            if (!head.body) write(messageBlockOf(head))
        } else if (head) {
            const bytes = new Uint8Array(data as ArrayBuffer)
            if (output == null) return write(messageBlockOf(head, bytes))

            const name = bodyNameOf(head, bytes, urls.get(head.no))
            try {
                // Not in the background, so the file is there once its line is out, and the lines keep their order.
                writeFileSync(join(pathFrom(io.cwd, output), name), bytes)
            } catch (error) {
                return fail(error as Error)
            }
            write(messageBlockOf(head, bytes, name))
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
