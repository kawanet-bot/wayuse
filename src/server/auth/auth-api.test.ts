import assert from "node:assert/strict"
import {describe, it} from "node:test"
import type {WayuseClient} from "wayuse"
import {createFakeServer} from "../../test-utils/fake-server.ts"
import {createAuthTickets} from "./auth-ticket.ts"

const TITLE = "server/auth/auth-api.test.ts"

const post = (server: ReturnType<typeof createFakeServer>, headers?: Record<string, string>) =>
    server.fetch(new URL("http://wayuse.test/auth/ticket"), {method: "POST", headers})

describe(TITLE, () => {
    // The form on the wire, which a browser offers as it is: the ticket is read from here by no one else.
    it("issues a ticket the relay takes once, and says how long it waits", async () => {
        const tickets = createAuthTickets()
        const server = createFakeServer({tickets})

        const res = await post(server, {authorization: `Bearer ${server.jwt}`})
        assert.equal(res.status, 200)

        const {protocols, expires_in: expiresIn} = await res.json() as WayuseClient.AuthTicket
        assert.equal(expiresIn, 30)
        const [name, offered = ""] = protocols
        assert.equal(name, "v1.wayuse")
        assert.match(offered, /^ticket\.[0-9a-f-]{36}$/)

        const id = offered.slice("ticket.".length)
        assert.equal(tickets.take(id), true)
        assert.equal(tickets.take(id), false)
    })

    // It stands in for the token, so it is not had without one.
    it("refuses one asked for without a token", async () => {
        assert.equal((await post(createFakeServer())).status, 401)
    })
})
