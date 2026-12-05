import assert from "node:assert/strict"
import http from "node:http"
import net from "node:net"
import {after, before, describe, it, mock} from "node:test"
import {resolveConfig} from "../build/config.ts"
import {socketOf} from "../test-utils/ws-client.ts"
import {createAuthTickets} from "./auth/auth-ticket.ts"
import {createUpgradeHandler} from "./upgrade.ts"
import {KEEPALIVE_MSEC} from "./utils/keep-alive.ts"

const TITLE = "server/upgrade.test.ts"

// A file apart from the other WebSockets: one that closes while the timers are mocked would leave its real interval behind.
describe(TITLE, () => {
    const tickets = createAuthTickets()
    const config = resolveConfig({terminal: {shell: "/bin/sh"}}, "wayuse.config.ts")
    // A wayvnc that never speaks, so nothing but the pings reaches the WebSocket.
    const wayvnc = net.createServer()
    let server: http.Server
    let origin: string

    before(async () => {
        // Mocked for the whole file: a WebSocket of one test may close during the next, and clears its interval there.
        mock.timers.enable({apis: ["setInterval"]})
        await new Promise<void>(resolve => wayvnc.listen(0, "127.0.0.1", resolve))
        const vncPort = () => (wayvnc.address() as net.AddressInfo).port
        server = http.createServer().on("upgrade", await createUpgradeHandler({config, tickets, vncPort, log: () => 0}))
        await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve))
        origin = `127.0.0.1:${(server.address() as net.AddressInfo).port}`
    })

    after(async () => {
        server.closeAllConnections()
        await new Promise(resolve => server.close(resolve))
        await new Promise(resolve => wayvnc.close(resolve))
        mock.timers.reset()
    })

    it("pings a WebSocket at /exec that carries nothing", async () => {
        const socket = await socketOf(`http://${origin}/exec`, `v1.wayuse, ticket.${tickets.issue()}`)
        const ping = new Promise<Buffer>(resolve => socket.once("data", resolve))
        mock.timers.tick(KEEPALIVE_MSEC)
        // A ping with nothing in it, unmasked as the server's frames are.
        assert.deepEqual(await ping, Buffer.from([0x89, 0x00]))
        socket.destroy()
    })

    it("closes a WebSocket at /exec that answers no ping", async () => {
        const socket = await socketOf(`http://${origin}/exec`, `v1.wayuse, ticket.${tickets.issue()}`)
        const closed = new Promise(resolve => socket.once("close", resolve))
        socket.resume()
        mock.timers.tick(KEEPALIVE_MSEC)
        mock.timers.tick(KEEPALIVE_MSEC)
        await closed
    })

    it("pings a WebSocket to a wayvnc that carries nothing", async () => {
        const socket = await socketOf(`http://${origin}/wayvnc/HEADLESS-1`, `v1.wayuse, ticket.${tickets.issue()}`)
        const ping = new Promise<Buffer>(resolve => socket.once("data", resolve))
        mock.timers.tick(KEEPALIVE_MSEC)
        assert.deepEqual(await ping, Buffer.from([0x89, 0x00]))
        socket.destroy()
    })
})
