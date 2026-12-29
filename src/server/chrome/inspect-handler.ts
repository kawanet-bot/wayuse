import type {WayuseClient} from "wayuse"
import {checkInteger, checkMaxTime, checkTabId} from "./chrome-request.ts"
import {checkPatterns} from "./inspect-patterns.ts"
import {runInspect} from "./inspect-run.ts"
import {type RequestSocketOptions, createRequestSocket, requestBodyOf} from "./request-socket.ts"

type InspectRequest = WayuseClient.ChromeInspectRequest

export interface InspectHandlerOptions extends RequestSocketOptions {
    cdpOrigin: string
}

// As long as the other commands of Chrome wait, so that one left alone comes to its end too.
const TIME_DEFAULT_MSEC = 10000

export const requestOf = (text: string): InspectRequest & {maxTime: number} => {
    const {tab, url, header, query, req, res, maxTime, maxCount} = requestBodyOf(text)
    return {
        tab: checkTabId(String(tab)),
        url: checkPatterns("url", url),
        header: checkPatterns("header", header),
        query: checkPatterns("query", query),
        req: checkPatterns("req", req),
        res: checkPatterns("res", res),
        maxTime: checkMaxTime(maxTime) ?? TIME_DEFAULT_MSEC,
        maxCount: maxCount == null ? undefined : checkInteger("maxCount", maxCount, 1, Number.MAX_SAFE_INTEGER),
    }
}

/**
 * The handler of the HTTP server's "upgrade" at /app/chrome/inspect. The first message of the client says what to send.
 */
export const createInspectHandler = ({cdpOrigin, ...options}: InspectHandlerOptions) =>
    createRequestSocket("chrome inspect", options, (ws, text) => runInspect(ws, requestOf(text), cdpOrigin))
