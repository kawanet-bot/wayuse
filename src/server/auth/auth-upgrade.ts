// What every WebSocket of the server shares: the ticket that admits it, and the answer to one that has none.

import type {IncomingMessage} from "node:http"
import type {Duplex} from "node:stream"
import {WebSocketServer} from "ws"
import {type AuthTickets, WAYUSE_PROTOCOL, ticketOf} from "./auth-ticket.ts"

/** Answers the upgrade with the status, such as "404 Not Found", and no WebSocket. */
export const refuse = (socket: Duplex, status: string): void => {
    socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`)
}

/**
 * The status to refuse the upgrade with, or none for one that offers a valid ticket, which is then used up.
 * A browser's WebSocket cannot carry an Authorization header, so a one-time ticket offered as a subprotocol stands in for the token.
 */
export const refusalOf = (req: IncomingMessage, tickets: AuthTickets): string | undefined => {
    const offered = req.headers["sec-websocket-protocol"]?.split(",").map(name => name.trim()) ?? []
    // A WebSocket made by hand in a form of its own is refused rather than misread.
    if (!offered.includes(WAYUSE_PROTOCOL)) return "400 Bad Request"
    const ticket = ticketOf(offered)
    if (ticket == null || !tickets.take(ticket)) return "403 Forbidden"
}

// ws would answer with the first name offered, and that could be the ticket.
export const createTicketWss = (): WebSocketServer => new WebSocketServer({noServer: true, perMessageDeflate: false, handleProtocols: () => WAYUSE_PROTOCOL})
