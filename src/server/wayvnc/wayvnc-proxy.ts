import type {IncomingMessage} from "node:http"
import net from "node:net"
import type {Duplex} from "node:stream"
import {pipeline} from "node:stream/promises"
import {createWebSocketStream} from "ws"
import type {AuthOptions} from "../../jwt/jwt-verify.ts"
import {MAX_OUTPUTS} from "../../screen/outputs.ts"
import type {AuthTickets} from "../auth/auth-ticket.ts"
import {createWss, refusalOf, refuse} from "../auth/auth-upgrade.ts"
import {keepAlive} from "../utils/keep-alive.ts"

export interface WayvncProxyOptions {
    auth: AuthOptions
    tickets: AuthTickets
    /** The port the wayvnc of HEADLESS-n listens on. */
    vncPort(n: number): number
    log(message: string): void
    /** The milliseconds between the pings of each WebSocket. */
    keepAliveMsec?: number
}

// The screen is named here as it is named everywhere else, so HEADLESS-01 is no second name for the first one.
const SLOT_PATH = /^\/wayvnc\/HEADLESS-([1-9]\d*)$/

/**
 * The handler of the HTTP server's "upgrade": relays a WebSocket at /wayvnc/HEADLESS-n to the TCP of that wayvnc.
 */
export const createWayvncProxy = ({auth, tickets, vncPort, log, keepAliveMsec}: WayvncProxyOptions) => {
    const wss = createWss()

    return (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
        const slot = SLOT_PATH.exec(req.url ?? "")?.[1]
        if (slot == null) return refuse(socket, "404 Not Found")

        // The ticket says nothing of the screen, so the path is read here as the number of a screen there may be.
        // Of a larger number, 5900 + n is a port of something else, or one net.connect() refuses outright.
        const n = Number(slot)
        if (n > MAX_OUTPUTS) return refuse(socket, "404 Not Found")

        const refusal = refusalOf(req, tickets, auth)
        if (refusal) return refuse(socket, refusal)

        const name = `wayvnc HEADLESS-${n}`

        // wayvnc is connected first, so one that cannot be reached is a 502 rather than a WebSocket that closes at once.
        let upgraded = false
        const tcp = net.connect(vncPort(n), "127.0.0.1")
        tcp.on("error", error => {
            log(`${name} ${error}`)
            if (!upgraded) refuse(socket, "502 Bad Gateway")
        })

        // The browser may leave before the upgrade, and then wayvnc is not left with a client that never speaks.
        socket.once("close", () => {
            if (!upgraded) tcp.destroy()
        })

        tcp.once("connect", () => {
            wss.handleUpgrade(req, socket, head, ws => {
                upgraded = true
                keepAlive(ws, keepAliveMsec)
                const started = Date.now()
                const stream = createWebSocketStream(ws)
                const close = () => {
                    tcp.destroy()
                    stream.destroy()
                }

                // Both ways at once, and when either side closes the other goes too.
                void Promise.all([
                    pipeline(tcp, stream).catch(close),
                    // A WebSocket that is terminated ends this way with no error, and the other way would wait for it forever.
                    pipeline(stream, tcp).then(close, close),
                ]).finally(() => log(`${name} closed ${tcp.bytesRead} bytes ${Date.now() - started} ms`))
            })
        })
    }
}
