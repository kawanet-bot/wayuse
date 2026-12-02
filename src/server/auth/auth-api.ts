import {Hono} from "hono"
import type {WayuseClient} from "wayuse"
import type {AuthEnv} from "../../jwt/jwt-check-hono.ts"
import type {ServerDeps} from "../deps.ts"
import {TICKET_TTL, ticketProtocolsOf} from "./auth-ticket.ts"

/**
 * The routes of /auth/: what the token says of whoever sent it, and the ticket that stands in for it.
 */
export const createAuthApp = (deps: ServerDeps): Hono<AuthEnv> => {
    const app = new Hono<AuthEnv>()

    // Without the check there are no claims, and a token that comes anyway is not read.
    app.get("/auth/me", c => c.json({me: c.get("jwt") ?? {}}))

    // A WebSocket carries no token, so one is taken here instead, and offered there as a subprotocol.
    app.post("/auth/ticket", c => c.json({protocols: ticketProtocolsOf(deps.tickets.issue()), expires_in: TICKET_TTL} satisfies WayuseClient.AuthTicket))

    return app
}
