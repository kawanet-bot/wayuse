// A browser cannot send a token with a WebSocket, so a one-time ticket stands in for it, whatever it opens.

import {randomUUID} from "node:crypto"

/** How long a ticket may wait to be used, in seconds. A connection made in time is not cut when it passes. */
export const TICKET_TTL = 30

/** The subprotocol the relay answers with. Its version is that of the form the ticket is offered in. */
export const WAYUSE_PROTOCOL = "v1.wayuse"

const TICKET_PREFIX = "ticket."

/** What a WebSocket offers to use a ticket, as the server hands it out. */
export const ticketProtocolsOf = (id: string): string[] => [WAYUSE_PROTOCOL, TICKET_PREFIX + id]

/** The ticket among what a WebSocket offers, in the form ticketProtocolsOf() gives it. */
export const ticketOf = (offered: string[]): string | undefined => offered.find(name => name.startsWith(TICKET_PREFIX))?.slice(TICKET_PREFIX.length)

export interface AuthTickets {
    /** A ticket that stands in for the token once, wherever the token itself would have been taken. */
    issue(): string
    /** Uses a ticket up: true for one this server issued, that was not used and has not expired. */
    take(id: string): boolean
}

/**
 * The tickets of one server, in memory alone, so the server that issues one must be the one that takes it.
 * A ticket says no more than the token does: what it opens is read where it is taken, not where it is issued.
 */
export const createAuthTickets = (now: () => number = Date.now): AuthTickets => {
    const expiries = new Map<string, number>()

    return {
        issue: () => {
            // One that was never used is dropped here, when the next is issued.
            for (const [id, expires] of expiries) {
                if (expires <= now()) expiries.delete(id)
            }

            const id = randomUUID()
            expiries.set(id, now() + TICKET_TTL * 1000)
            return id
        },

        take: id => {
            const expires = expiries.get(id)
            expiries.delete(id)
            return expires != null && now() < expires
        },
    }
}
