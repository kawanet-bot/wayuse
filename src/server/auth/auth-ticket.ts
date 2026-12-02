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
    /** A ticket to connect once to the wayvnc of HEADLESS-n. */
    issue(n: number): string
    /** Uses a ticket up and returns its n, or undefined for one that is unknown, used or expired. */
    take(id: string): number | undefined
}

/**
 * The tickets of one server, in memory alone, so the server that issues one must be the one that takes it.
 */
export const createAuthTickets = (now: () => number = Date.now): AuthTickets => {
    const tickets = new Map<string, {n: number, expires: number}>()

    return {
        issue: n => {
            // One that was never used is dropped here, when the next is issued.
            for (const [id, ticket] of tickets) {
                if (ticket.expires <= now()) tickets.delete(id)
            }

            const id = randomUUID()
            tickets.set(id, {n, expires: now() + TICKET_TTL * 1000})
            return id
        },

        take: id => {
            const ticket = tickets.get(id)
            tickets.delete(id)
            return ticket && now() < ticket.expires ? ticket.n : undefined
        },
    }
}
