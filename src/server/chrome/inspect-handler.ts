import type {IncomingMessage} from "node:http"
import type {Duplex} from "node:stream"
import type {WayuseClient} from "wayuse"
import type {AuthOptions} from "../../jwt/jwt-verify.ts"
import type {AuthTickets} from "../auth/auth-ticket.ts"
import {createWss, refusalOf, refuse} from "../auth/auth-upgrade.ts"
import {HttpError} from "../http-error.ts"
import {keepAlive} from "../utils/keep-alive.ts"
import {checkTabId} from "./chrome-request.ts"
import {runInspect} from "./inspect-run.ts"

type InspectRequest = WayuseClient.ChromeInspectRequest

export interface InspectHandlerOptions {
    auth: AuthOptions
    tickets: AuthTickets
    cdpOrigin: string
    log(message: string): void
    /** The milliseconds between the pings of each WebSocket. */
    keepAliveMsec?: number
}

// As long as the other commands of Chrome wait, so that one left alone comes to its end too.
const TIME_DEFAULT_MSEC = 10000

// setTimeout takes no more.
const TIME_MAX_MSEC = 2 ** 31 - 1

const checkPatterns = (name: string, value: unknown): string[] | undefined => {
    if (value == null) return
    if (!Array.isArray(value) || !value.every(pattern => typeof pattern === "string")) throw new HttpError(400, `Invalid ${name}`)
    return value
}

const checkInteger = (name: string, value: unknown, max: number): number | undefined => {
    if (value == null) return
    if (!Number.isInteger(value) || (value as number) < 1 || (value as number) > max) throw new HttpError(400, `Invalid ${name}: ${value} (1 to ${max})`)
    return value as number
}

export const requestOf = (text: string): InspectRequest & {time: number} => {
    let body: Partial<Record<keyof InspectRequest, unknown>>
    try {
        body = {...JSON.parse(text)}
    } catch {
        throw new HttpError(400, "Invalid request")
    }
    const {tab, url, header, query, req, res, time, maxCount} = body
    return {
        tab: checkTabId(String(tab)),
        url: checkPatterns("url", url),
        header: checkPatterns("header", header),
        query: checkPatterns("query", query),
        req: checkPatterns("req", req),
        res: checkPatterns("res", res),
        time: checkInteger("time", time, TIME_MAX_MSEC) ?? TIME_DEFAULT_MSEC,
        maxCount: checkInteger("maxCount", maxCount, Number.MAX_SAFE_INTEGER),
    }
}

// A WebSocket takes a reason of up to 123 bytes, and a character cut in two grows by up to two bytes.
const reasonOf = (error: Error): string => Buffer.from(error.message).subarray(0, 120).toString()

/**
 * The handler of the HTTP server's "upgrade" at /app/chrome/inspect. The first message of the client says what to send.
 */
export const createInspectHandler = ({auth, tickets, cdpOrigin, log, keepAliveMsec}: InspectHandlerOptions) => {
    const wss = createWss()

    return (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
        const refusal = refusalOf(req, tickets, auth)
        if (refusal) return refuse(socket, refusal)

        wss.handleUpgrade(req, socket, head, ws => {
            // A frame that breaks the protocol is an error event. Without a listener, it would end the server.
            ws.on("error", error => log(`chrome inspect ${error}`))
            keepAlive(ws, keepAliveMsec)

            ws.once("message", async (data, isBinary) => {
                try {
                    await runInspect(ws, requestOf(isBinary ? "" : String(data)), cdpOrigin)
                    ws.close(1000)
                } catch (error) {
                    // A request that is wrong is the client's to mend, and the rest is on this side.
                    const wrong = error instanceof HttpError && error.status < 500
                    if (!wrong) log(`chrome inspect ${error}`)
                    ws.close(wrong ? 1008 : 1011, reasonOf(error as Error))
                }
            })
        })
    }
}
