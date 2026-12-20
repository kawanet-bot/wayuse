import type {IncomingMessage} from "node:http"
import type {Duplex} from "node:stream"
import {type RawData, WebSocket} from "ws"
import type {AuthOptions} from "../../jwt/jwt-verify.ts"
import {createOutputFlow} from "../../terminal/output-flow.ts"
import type {AuthTickets} from "../auth/auth-ticket.ts"
import {createWss, refusalOf, refuse} from "../auth/auth-upgrade.ts"
import {keepAlive} from "../utils/keep-alive.ts"
import {browserUrlOf} from "./cdp.ts"

export interface DevtoolsProxyOptions {
    auth: AuthOptions
    tickets: AuthTickets
    /** Where Chrome listens inside the container. */
    cdpOrigin: string
    log(message: string): void
    /** The milliseconds between the pings of each WebSocket. */
    keepAliveMsec?: number
    /** The milliseconds to wait for Chrome to answer /json/version and open its WebSocket. */
    connectTimeoutMsec?: number
}

// Match Puppeteer's 256 MiB frame limit so large screenshots do not trip ws's 100 MiB default.
const CHROME_MAX_PAYLOAD = 256 * 1024 * 1024

// Pause the sender once 4 MiB wait to be written, and resume at 2 MiB so a stalled peer cannot exhaust memory.
const HIGH_WATER_BYTES = 4 * 1024 * 1024

const CONNECT_TIMEOUT_MSEC = 5_000

const byteLengthOf = (data: RawData): number =>
    Buffer.isBuffer(data) ? data.length : Array.isArray(data) ? data.reduce((sum, chunk) => sum + chunk.length, 0) : data.byteLength

// RFC 6455 forbids sending reserved codes (1004, 1005, 1006, 1015, etc.) in a Close frame.
const isForwardableCloseCode = (code: number): boolean =>
    (code >= 1000 && code <= 1014 && code !== 1004 && code !== 1005 && code !== 1006) || (code >= 3000 && code <= 4999)

const closePeer = (peer: WebSocket, code: number, reason: Buffer): void => {
    if (peer.readyState === WebSocket.CLOSING || peer.readyState === WebSocket.CLOSED) return
    if (peer.readyState === WebSocket.CONNECTING) return peer.terminate()
    if (code === 1005) return peer.close()
    if (isForwardableCloseCode(code)) return peer.close(code, reason)
    peer.terminate()
}

const openChrome = (url: string, signal: AbortSignal): Promise<WebSocket> => new Promise((resolve, reject) => {
    // Pass no client headers so Authorization, ticket and Origin never reach Chrome.
    const ws = new WebSocket(url, {perMessageDeflate: false, maxPayload: CHROME_MAX_PAYLOAD})

    const swallow = () => undefined
    const cleanup = () => {
        signal.removeEventListener("abort", onAbort)
        ws.off("open", onOpen)
        ws.off("error", onError)
        ws.off("unexpected-response", onUnexpected)
    }
    const onAbort = () => {
        cleanup()
        // terminate() while connecting emits an error event that must stay handled.
        ws.on("error", swallow)
        ws.terminate()
        reject(new Error("aborted"))
    }
    const onOpen = () => {
        cleanup()
        resolve(ws)
    }
    const onError = (error: Error) => {
        cleanup()
        reject(error)
    }
    const onUnexpected = (_req: unknown, res: IncomingMessage) => {
        res.resume()
        cleanup()
        ws.on("error", swallow)
        ws.terminate()
        reject(new Error(`HTTP ${res.statusCode}`))
    }

    if (signal.aborted) return onAbort()
    signal.addEventListener("abort", onAbort, {once: true})
    ws.once("open", onOpen)
    ws.once("error", onError)
    ws.once("unexpected-response", onUnexpected)
})

/**
 * The handler of the HTTP server's "upgrade" at /app/chrome/devtools/browser: relays a WebSocket to Chrome's browser CDP endpoint.
 */
export const createDevtoolsProxy = ({auth, tickets, cdpOrigin, log, keepAliveMsec, connectTimeoutMsec = CONNECT_TIMEOUT_MSEC}: DevtoolsProxyOptions) => {
    const wss = createWss()

    return (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
        const refusal = refusalOf(req, tickets, auth)
        if (refusal) return refuse(socket, refusal)

        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), connectTimeoutMsec)
        let upgraded = false
        let clientGone = false

        const onClientGone = () => {
            if (upgraded) return
            clientGone = true
            clearTimeout(timer)
            controller.abort()
            socket.destroy()
        }
        const stopWatchingSocket = () => {
            socket.off("close", onClientGone)
            socket.off("end", onClientGone)
            socket.off("error", onClientGone)
        }

        // An upgrade socket may emit "end" before "close" when the client drops mid-handshake.
        socket.once("close", onClientGone)
        socket.once("end", onClientGone)
        socket.once("error", onClientGone)

        // Connect to Chrome first so an unavailable browser answers 503 instead of upgrading and closing at once.
        void (async () => {
            let upstream: WebSocket | undefined
            try {
                const url = await browserUrlOf(cdpOrigin, controller.signal)
                upstream = await openChrome(url, controller.signal)
            } catch (error) {
                clearTimeout(timer)
                stopWatchingSocket()
                upstream?.terminate()
                if (!clientGone && !upgraded && !socket.destroyed) {
                    log(`chrome devtools ${error}`)
                    refuse(socket, "503 Service Unavailable")
                }
                return
            }

            clearTimeout(timer)
            stopWatchingSocket()
            if (clientGone || socket.destroyed || socket.readableEnded) {
                upstream.terminate()
                return
            }

            const releaseUpstream = () => upstream.terminate()
            // Release Chrome if ws rejects the handshake and closes the socket without calling the callback.
            socket.once("close", releaseUpstream)
            upstream.once("error", releaseUpstream)

            wss.handleUpgrade(req, socket, head, client => {
                upgraded = true
                socket.off("close", releaseUpstream)
                upstream.off("error", releaseUpstream)
                keepAlive(client, keepAliveMsec)
                const started = Date.now()
                let bytes = 0
                let logged = false
                const logClose = () => {
                    if (logged) return
                    logged = true
                    log(`chrome devtools closed ${bytes} bytes ${Date.now() - started} ms`)
                }

                if (upstream.readyState !== WebSocket.OPEN) {
                    client.close(1011)
                    logClose()
                    return
                }

                const forward = (from: WebSocket, to: WebSocket) => {
                    const flow = createOutputFlow({
                        high: HIGH_WATER_BYTES,
                        low: HIGH_WATER_BYTES / 2,
                        pause: () => from.pause(),
                        resume: () => {
                            if (from.readyState === WebSocket.OPEN) from.resume()
                        },
                    })
                    from.on("message", (data, isBinary) => {
                        if (to.readyState !== WebSocket.OPEN) return
                        const length = byteLengthOf(data)
                        bytes += length
                        const done = flow(length)
                        to.send(data, {binary: isBinary}, () => done())
                    })
                }

                forward(client, upstream)
                forward(upstream, client)

                // A broken frame emits an error event that would otherwise crash the server.
                client.on("error", error => {
                    log(`chrome devtools client ${error}`)
                    upstream.terminate()
                })
                upstream.on("error", error => {
                    log(`chrome devtools upstream ${error}`)
                    client.terminate()
                })

                client.once("close", (code, reason) => {
                    closePeer(upstream, code, reason)
                    logClose()
                })
                upstream.once("close", (code, reason) => {
                    closePeer(client, code, reason)
                    logClose()
                })
            })
        })()
    }
}
