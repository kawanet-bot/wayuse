import assert from "node:assert/strict"
import {randomBytes} from "node:crypto"
import http from "node:http"
import type net from "node:net"
import {after, before, describe, it} from "node:test"
import {ApiError, createClient} from "../../api/api-client.ts"
import {createFakeServer} from "../../test-utils/fake-server.ts"
import {type FakeWayvnc, createFakeWayvnc} from "../../test-utils/fake-wayvnc.ts"
import {VNC_TICKET_TTL, createVncTickets, vncProtocolsOf, vncTicketOf} from "./vnc-ticket.ts"
import {createWayvncProxy} from "./wayvnc-proxy.ts"

const TITLE = "server/wayvnc/wayvnc-proxy.test.ts"

// Opens a WebSocket and resolves to it, or rejects when the server answers the upgrade with anything else.
const connect = (url: string, protocols: string[]) => new Promise<WebSocket>((resolve, reject) => {
    const ws = new WebSocket(url, protocols)
    ws.binaryType = "arraybuffer"
    ws.addEventListener("open", () => resolve(ws), {once: true})
    ws.addEventListener("error", () => reject(new Error("refused")), {once: true})
})

// A WebSocket that is refused does not tell the status, so the upgrade is sent by hand.
const statusOf = (url: string, protocols?: string) => new Promise<number>((resolve, reject) => {
    const headers: Record<string, string> = {connection: "Upgrade", upgrade: "websocket", "sec-websocket-version": "13", "sec-websocket-key": randomBytes(16).toString("base64")}
    if (protocols != null) headers["sec-websocket-protocol"] = protocols
    http.get(url, {headers})
        .on("response", res => {
            res.resume()
            resolve(res.statusCode ?? 0)
        })
        .on("upgrade", (_res, socket) => {
            socket.destroy()
            resolve(101)
        })
        .on("error", reject)
})

const nextMessage = (ws: WebSocket) => new Promise<Buffer>(resolve => {
    ws.addEventListener("message", event => resolve(Buffer.from(event.data as ArrayBuffer)), {once: true})
})

describe(TITLE, () => {
    it("issues a ticket that is taken once, and not after it expires", () => {
        let now = 1000
        const tickets = createVncTickets(() => now)

        const first = tickets.issue(2)
        assert.match(first, /^[0-9a-f-]{36}$/)
        assert.equal(tickets.take(first), 2)
        assert.equal(tickets.take(first), undefined)
        assert.equal(tickets.take("nosuch"), undefined)

        const late = tickets.issue(1)
        now += VNC_TICKET_TTL * 1000
        assert.equal(tickets.take(late), undefined)
    })

    it("puts a ticket among the subprotocols, and finds it there in any order", () => {
        assert.deepEqual(vncProtocolsOf("abc"), ["v1.wayvnc", "ticket.abc"])
        assert.equal(vncTicketOf(["v1.wayvnc", "ticket.abc"]), "abc")
        assert.equal(vncTicketOf(["ticket.abc", "v1.wayvnc"]), "abc")
        assert.equal(vncTicketOf(["v1.wayvnc"]), undefined)
    })

    // The relay as the server mounts it, between a real WebSocket and a wayvnc that only shakes hands.
    describe("over a WebSocket", () => {
        const tickets = createVncTickets()
        const lines: string[] = []
        let wayvnc: FakeWayvnc
        let server: http.Server
        let origin: string
        let httpOrigin: string
        let vncPort: number

        before(async () => {
            wayvnc = await createFakeWayvnc()
            vncPort = wayvnc.port
            server = http.createServer().on("upgrade", createWayvncProxy({tickets, vncPort: () => vncPort, log: line => lines.push(line)}))
            await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve))
            const {port} = server.address() as net.AddressInfo
            origin = `ws://127.0.0.1:${port}`
            httpOrigin = `http://127.0.0.1:${port}`
        })

        after(async () => {
            server.closeAllConnections()
            await new Promise(resolve => server.close(resolve))
            await wayvnc.close()
        })

        it("relays both ways between the WebSocket and the wayvnc of the screen", async () => {
            const ws = await connect(`${origin}/wayvnc/HEADLESS-1`, ["v1.wayvnc", `ticket.${tickets.issue(1)}`])
            assert.equal(ws.protocol, "v1.wayvnc")

            // wayvnc speaks first, and its greeting comes through as a binary message.
            assert.equal((await nextMessage(ws)).toString(), "RFB 003.008\n")

            ws.send(Buffer.from("RFB 003.008\n"))
            assert.deepEqual([...await nextMessage(ws)], [1, 1])

            ws.close()
            await wayvnc.received()
        })

        it("answers with the version and not the ticket, whichever is offered first", async () => {
            const ws = await connect(`${origin}/wayvnc/HEADLESS-1`, [`ticket.${tickets.issue(1)}`, "v1.wayvnc"])
            ws.close()
            assert.equal(ws.protocol, "v1.wayvnc")
        })

        it("refuses a ticket that was used, one it never issued, one of another screen, and none", async () => {
            const used = tickets.issue(1)
            const ws = await connect(`${origin}/wayvnc/HEADLESS-1`, ["v1.wayvnc", `ticket.${used}`])
            ws.close()

            assert.equal(await statusOf(`${httpOrigin}/wayvnc/HEADLESS-1`, `v1.wayvnc, ticket.${used}`), 403)
            assert.equal(await statusOf(`${httpOrigin}/wayvnc/HEADLESS-1`, "v1.wayvnc, ticket.00000000-0000-0000-0000-000000000000"), 403)
            assert.equal(await statusOf(`${httpOrigin}/wayvnc/HEADLESS-1`, `v1.wayvnc, ticket.${tickets.issue(2)}`), 403)
            assert.equal(await statusOf(`${httpOrigin}/wayvnc/HEADLESS-1`, "v1.wayvnc"), 403)
        })

        it("refuses a client of another version, and any other path", async () => {
            assert.equal(await statusOf(`${httpOrigin}/wayvnc/HEADLESS-1`, `v2.wayvnc, ticket.${tickets.issue(1)}`), 400)
            assert.equal(await statusOf(`${httpOrigin}/wayvnc/HEADLESS-1`), 400)
            assert.equal(await statusOf(`${httpOrigin}/slot/HEADLESS-1`, `v1.wayvnc, ticket.${tickets.issue(1)}`), 404)
        })

        it("refuses while the wayvnc cannot be reached, and logs why", async () => {
            const closed = await createFakeWayvnc()
            await closed.close()
            vncPort = closed.port
            await assert.rejects(connect(`${origin}/wayvnc/HEADLESS-1`, ["v1.wayvnc", `ticket.${tickets.issue(1)}`]), /refused/)
            vncPort = wayvnc.port
            assert.match(lines.join("\n"), /^wayvnc HEADLESS-1 .*ECONNREFUSED/m)
        })
    })

    it("createVncTicket() issues a ticket the relay takes, with the WebSocket's URL beside the server's", async () => {
        const tickets = createVncTickets()
        const server = createFakeServer({tickets})

        const plain = await createClient({url: "http://wayuse.test/", token: server.jwt, fetch: server.fetch}).createVncTicket("HEADLESS-2")
        assert.equal(plain.path, "wayvnc/HEADLESS-2")
        assert.equal(plain.expires_in, 30)
        assert.equal(plain.url, "ws://wayuse.test/wayvnc/HEADLESS-2")
        assert.equal(plain.protocols.length, 2)
        const [name, ticket = ""] = plain.protocols
        assert.equal(name, "v1.wayvnc")
        assert.match(ticket, /^ticket\.[0-9a-f-]{36}$/)
        assert.equal(tickets.take(ticket.slice("ticket.".length)), 2)

        // Behind a reverse proxy the prefix and the scheme follow the server's URL.
        const prefixed = createClient({
            url: "https://wayuse.test/some/prefix/", token: server.jwt,
            fetch: (input, init) => server.fetch(new URL(input.pathname.replace("/some/prefix", ""), input), init),
        })
        const secure = await prefixed.createVncTicket("HEADLESS-1")
        assert.equal(secure.url, "wss://wayuse.test/some/prefix/wayvnc/HEADLESS-1")

        const refused = createClient({url: "http://wayuse.test/", token: server.jwt, fetch: server.fetch}).createVncTicket("HEADLESS-9")
        await assert.rejects(refused, (error: unknown) => error instanceof ApiError && error.status === 404)
    })
})
