import type {IncomingMessage} from "node:http"
import type {Duplex} from "node:stream"
import {WebSocketServer} from "ws"
import {type AuthOptions, bearerOf, verifyJwt} from "../../jwt/jwt-verify.ts"
import {type AuthTickets, WAYUSE_PROTOCOL, ticketOf} from "./auth-ticket.ts"

/** Answers the upgrade with the status, such as "404 Not Found", and no WebSocket. */
export const refuse = (socket: Duplex, status: string): void => {
    const challenge = status === "401 Unauthorized" ? "WWW-Authenticate: Bearer\r\n" : ""
    socket.end(`HTTP/1.1 ${status}\r\n${challenge}Connection: close\r\n\r\n`)
}

/** Browsers offer a one-use ticket in place of the Authorization header. */
export const refusalOf = (req: IncomingMessage, tickets: AuthTickets, auth: AuthOptions): string | undefined => {
    const offered = req.headers["sec-websocket-protocol"]?.split(",").map(name => name.trim()).filter(Boolean) ?? []
    if (offered.length && !offered.includes(WAYUSE_PROTOCOL)) return "400 Bad Request"

    const header = req.headers.authorization
    const ticket = ticketOf(offered)
    if (ticket != null) {
        if (/^Bearer(?:\s|$)/i.test(header ?? "")) return "400 Bad Request"
        if (!tickets.take(ticket)) return "403 Forbidden"
        return
    }

    const jwt = bearerOf(header)
    if (!jwt || !verifyJwt(jwt, auth)) return "401 Unauthorized"
}

// By default ws echoes the first protocol, which could expose the ticket.
export const createWss = (): WebSocketServer => new WebSocketServer({noServer: true, perMessageDeflate: false, handleProtocols: () => WAYUSE_PROTOCOL})
