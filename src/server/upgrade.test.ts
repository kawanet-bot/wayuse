import assert from "node:assert/strict"
import http from "node:http"
import net from "node:net"
import {after, before, describe, it} from "node:test"
import {resolveConfig} from "../build/config.ts"
import {socketOf, statusOf} from "../test-utils/ws-client.ts"
import {createAuthTickets} from "./auth/auth-ticket.ts"
import {createUpgradeHandler} from "./upgrade.ts"

const TITLE = "server/upgrade.test.ts"

describe(TITLE, () => {
    const tickets = createAuthTickets()
    const config = resolveConfig({terminal: {shell: "/bin/sh"}}, "wayuse.config.ts")
    const lines: string[] = []
    // A wayvnc that never speaks, so nothing but the pings reaches the WebSocket.
    const wayvnc = net.createServer()
    let server: http.Server
    let origin: string

    before(async () => {
        await new Promise<void>(resolve => wayvnc.listen(0, "127.0.0.1", resolve))
        const vncPort = () => (wayvnc.address() as net.AddressInfo).port
        // A ping every half second rather than every 30, so a test waits a second at most.
        server = http.createServer().on("upgrade", await createUpgradeHandler({config, tickets, vncPort, log: line => lines.push(line), keepAliveMsec: 500}))
        await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve))
        origin = `127.0.0.1:${(server.address() as net.AddressInfo).port}`
    })

    after(async () => {
        server.closeAllConnections()
        await new Promise(resolve => server.close(resolve))
        await new Promise(resolve => wayvnc.close(resolve))
    })

    it("answers 404 for a path of neither /exec nor /wayvnc/, and leaves the ticket unused", async () => {
        const ticket = tickets.issue()
        for (const path of ["/", "/nosuch", "/exec/", "/wayvnc"]) {
            assert.equal(await statusOf(`http://${origin}${path}`, `v1.wayuse, ticket.${ticket}`), 404, path)
        }
        const socket = await socketOf(`http://${origin}/exec`, `v1.wayuse, ticket.${ticket}`)
        socket.destroy()
    })

    it("pings a WebSocket at /exec that carries nothing", async () => {
        const socket = await socketOf(`http://${origin}/exec`, `v1.wayuse, ticket.${tickets.issue()}`)
        const ping = await new Promise<Buffer>(resolve => socket.once("data", resolve))
        // A ping with nothing in it, unmasked as the server's frames are.
        assert.deepEqual(ping, Buffer.from([0x89, 0x00]))
        socket.destroy()
    })

    it("closes a WebSocket at /exec that answers no ping", async () => {
        const socket = await socketOf(`http://${origin}/exec`, `v1.wayuse, ticket.${tickets.issue()}`)
        socket.resume()
        await new Promise(resolve => socket.once("close", resolve))
    })

    it("pings a WebSocket to a wayvnc that carries nothing", async () => {
        const socket = await socketOf(`http://${origin}/wayvnc/HEADLESS-1`, `v1.wayuse, ticket.${tickets.issue()}`)
        const ping = await new Promise<Buffer>(resolve => socket.once("data", resolve))
        assert.deepEqual(ping, Buffer.from([0x89, 0x00]))
        socket.destroy()
    })

    it("closes a WebSocket to a wayvnc that answers no ping, and logs the end of the relay", async () => {
        const socket = await socketOf(`http://${origin}/wayvnc/HEADLESS-2`, `v1.wayuse, ticket.${tickets.issue()}`)
        socket.resume()
        await new Promise(resolve => socket.once("close", resolve))

        const until = Date.now() + 2000
        while (!lines.some(line => line.startsWith("wayvnc HEADLESS-2 closed")) && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 12))
        assert.match(lines.join("\n"), /^wayvnc HEADLESS-2 closed /m)
    })
})
