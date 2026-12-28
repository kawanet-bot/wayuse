import type {WayuseClient} from "wayuse"
import {type CDP, createCDP} from "../api/cdp.ts"
import {matcherOf} from "../utils/wildcard.ts"
import {webSocketOf} from "./cli-api.ts"
import {type CLIIO, EXIT_FAILURE, EXIT_SIGPIPE, UsageError} from "./cli-io.ts"
import {type Exchange, type ExchangeResponse, type HeaderMap, createExchanges} from "./inspect-exchanges.ts"
import {blockOf, bodyBlockOf, headerLinesOf, mediaTypeOf, queryLinesOf, requestLineOf, statusLineOf} from "./inspect-lines.ts"

/** The options of chrome inspect besides --tab. */
export interface InspectValues {
    time?: string
    url?: string[]
    header?: string[]
    query?: string[]
    req?: string[]
    res?: string[]
}

// setTimeout takes no more.
const TIME_MAX_MSEC = 2 ** 31 - 1

// Chrome forgets the bodies of a page once the tab leaves it, unless they are kept outside of the page.
const KEEP_BODIES = {enableDurableMessages: true, maxTotalBufferSize: 100_000_000, maxResourceBufferSize: 20_000_000}

const timeOf = (time: string | undefined): number | undefined => {
    if (time == null) return
    const msec = /^\d+$/.test(time) ? Number(time) : 0
    if (msec < 1 || msec > TIME_MAX_MSEC) throw new UsageError(`--time takes milliseconds from 1 to ${TIME_MAX_MSEC}: ${time}`)
    return msec
}

const bytesOf = (body: string, base64Encoded: boolean): Buffer => Buffer.from(body, base64Encoded ? "base64" : "utf8")

const requestBodyOf = async (cdp: CDP, {request, requestId, sessionId}: Exchange): Promise<Buffer | undefined> => {
    const {hasPostData, postDataEntries} = request
    if (!hasPostData) return Buffer.alloc(0)

    // The body that comes with the request is the only one left after a redirect.
    if (postDataEntries?.length && postDataEntries.every(({bytes}) => bytes)) {
        return Buffer.concat(postDataEntries.map(({bytes}) => bytesOf(bytes!, true)))
    }
    return cdp.send("Network.getRequestPostData", {requestId}, sessionId)
        .then(({postData, base64Encoded}) => bytesOf(postData, base64Encoded), () => undefined)
}

const responseBodyOf = async (cdp: CDP, {requestId}: Exchange, sessionId: string | undefined): Promise<Buffer | undefined> =>
    cdp.send("Network.getResponseBody", {requestId}, sessionId)
        .then(({body, base64Encoded}) => bytesOf(body, base64Encoded), () => undefined)

/** Writes the exchanges that the options choose. */
const createPrinter = (cdp: CDP, values: InspectValues, write: (block: string) => void) => {
    const url = matcherOf(values.url ?? ["*"])
    const [header, query, req, res] = [matcherOf(values.header ?? []), matcherOf(values.query ?? []), matcherOf(values.req ?? []), matcherOf(values.res ?? [])]

    // A body takes a while to come, and the lines of one exchange keep their order all the same.
    const tasks = new Map<Exchange, Promise<void>>()
    const print = (exchange: Exchange, load: () => string | Promise<string>) => {
        if (!url(exchange.request.url)) return
        const block = load()
        const before = tasks.get(exchange)
        if (!before && typeof block === "string") return write(block)

        const task = Promise.all([block, before]).then(([block]) => {
            write(block)
            if (tasks.get(exchange) === task) tasks.delete(exchange)
        })
        tasks.set(exchange, task)
    }

    return {
        onRequest: (exchange: Exchange, headers: HeaderMap) => print(exchange, () => {
            const {no, time, request: {method, url}} = exchange
            const lines = blockOf(time, no, [requestLineOf(method, url), ...queryLinesOf(url, query), ...headerLinesOf(">", headers, header)])
            if (!req(mediaTypeOf(headers))) return lines
            return requestBodyOf(cdp, exchange).then(bytes => lines + bodyBlockOf(time, no, ">", bytes))
        }),
        onResponse: (exchange: Exchange, response: ExchangeResponse) => print(exchange, () => {
            const {no, finished} = exchange
            const {time, headers} = response
            const lines = blockOf(time, no, [statusLineOf(response), ...headerLinesOf("<", headers, header)])
            if (!res(mediaTypeOf(headers))) return lines
            return finished.then(async end => (end ? lines + bodyBlockOf(time, no, "<", await responseBodyOf(cdp, exchange, end.sessionId)) : lines))
        }),
        onFailure: (exchange: Exchange, time: number, reason: string) => print(exchange, () => blockOf(time, exchange.no, [`< ${reason}`])),
        flush: async (): Promise<void> => void await Promise.all(tasks.values()),
    }
}

// Node.js's WebSocket tells no status of a refusal.
const connectCDP = (io: CLIIO, url: string, onClose: (error: Error) => void) => new Promise<CDP | undefined>(resolve => {
    const ws = webSocketOf(io, url)
    ws.addEventListener("open", () => resolve(createCDP(ws)))
    ws.addEventListener("error", () => resolve(undefined))
    ws.addEventListener("close", ({code, reason}) => onClose(new Error(`${url} closed: ${code} ${reason}`.trimEnd())))
})

// The commands of a session run in their order, so none has to wait for the answer to another.
const watch = (cdp: CDP, sessionId: string): Promise<unknown>[] => [
    cdp.send("Network.enable", KEEP_BODIES, sessionId),
    // A worker and a frame of another site have sessions of their own. Each is held until it is watched, or its first requests would be missed.
    cdp.send("Target.setAutoAttach", {autoAttach: true, waitForDebuggerOnStart: true, flatten: true}, sessionId),
]

/**
 * Prints the requests of a tab and their responses as they come. The page goes on as it would without it.
 */
export const runInspect = async (client: WayuseClient.Client, tabIdOf: () => Promise<string>, values: InspectValues, io: CLIIO): Promise<number> => {
    const time = timeOf(values.time)
    const tab = await client.getChromeTab(await tabIdOf())

    let end: (error?: Error) => void
    const ended = new Promise<Error | undefined>(resolve => {
        end = resolve
    })

    const url = client.wsUrlOf("app/chrome/devtools/browser")
    const cdp = await connectCDP(io, url, error => end(error))
    if (!cdp) {
        io.stderr.write(`${url} refused the WebSocket\n`)
        return EXIT_FAILURE
    }

    // A pipe tells its error for every write that was on its way, and the first one tells why.
    let broken: Error | undefined
    const fail = (error: Error) => {
        broken ??= error
        end(broken)
    }
    const write = (block: string, done?: () => void) => void io.stdout.write(block, error => {
        if (error) fail(error)
        done?.()
    })
    io.stdout.on?.("error", fail)

    let timer: NodeJS.Timeout | undefined
    try {
        const printer = createPrinter(cdp, values, write)
        const exchanges = createExchanges(printer)
        const stops = exchanges.names.map(name => cdp.on(`Network.${name}`, (params, sessionId) => exchanges.event(name, params, sessionId)))

        const {sessionId: page} = await cdp.send<{sessionId: string}>("Target.attachToTarget", {targetId: tab.id, flatten: true})
        cdp.on("Target.detachedFromTarget", ({sessionId}) => sessionId === page && end())
        // A frame may be gone by now, and a worker has less of the protocol.
        cdp.on("Target.attachedToTarget", ({sessionId}) => void Promise.allSettled([...watch(cdp, sessionId), cdp.send("Runtime.runIfWaitingForDebugger", {}, sessionId)]))
        await Promise.all(watch(cdp, page))

        // Whoever waits for this line may go on to open a page or to click.
        write(blockOf(Date.now() / 1000, 0, [requestLineOf("(start)", tab.target.url)]))
        if (time) timer = setTimeout(() => end(), time)

        const reason = await ended
        for (const stop of stops) stop()
        if (!broken) {
            exchanges.end()
            await printer.flush()
            // The reader may leave until the last line is out.
            await new Promise<void>(resolve => write("", resolve))
        }

        const error = broken ?? reason
        if (!error) return 0
        // An output closed first, as by `head`, ends it as SIGPIPE ends a command.
        if ((error as NodeJS.ErrnoException).code === "EPIPE") return EXIT_SIGPIPE
        io.stderr.write(`${error.message}\n`)
        return EXIT_FAILURE
    } finally {
        clearTimeout(timer)
        cdp.close()
        if (!broken) io.stdout.off?.("error", fail)
    }
}
