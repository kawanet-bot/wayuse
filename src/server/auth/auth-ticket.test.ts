import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {TICKET_TTL, createAuthTickets, ticketOf, ticketProtocolsOf} from "./auth-ticket.ts"

const TITLE = "server/auth/auth-ticket.test.ts"

describe(TITLE, () => {
    it("issues a ticket that is taken once, and not after it expires", () => {
        let now = 1000
        const tickets = createAuthTickets(() => now)

        const first = tickets.issue(2)
        assert.match(first, /^[0-9a-f-]{36}$/)
        assert.equal(tickets.take(first), 2)
        assert.equal(tickets.take(first), undefined)
        assert.equal(tickets.take("nosuch"), undefined)

        const late = tickets.issue(1)
        now += TICKET_TTL * 1000
        assert.equal(tickets.take(late), undefined)
    })

    it("puts a ticket among the subprotocols, and finds it there in any order", () => {
        assert.deepEqual(ticketProtocolsOf("abc"), ["v1.wayuse", "ticket.abc"])
        assert.equal(ticketOf(["v1.wayuse", "ticket.abc"]), "abc")
        assert.equal(ticketOf(["ticket.abc", "v1.wayuse"]), "abc")
        assert.equal(ticketOf(["v1.wayuse"]), undefined)
    })
})
