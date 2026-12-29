import assert from "node:assert/strict"
import http from "node:http"
import type {AddressInfo} from "node:net"
import {after, before, describe, it} from "node:test"
import {isWebSocket} from "./is-websocket.ts"

const TITLE = "server/utils/is-websocket.test.ts"

describe(TITLE, () => {
    // As cli.ts has them: the application, and the handler of the WebSockets.
    const server = http.createServer({shouldUpgradeCallback: isWebSocket}, (req, res) => req.pipe(res))
    server.on("upgrade", (_, socket) => socket.end("HTTP/1.1 418 WebSocket\r\nConnection: close\r\n\r\n"))
    before(() => new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve)))
    after(() => server.close())

    const request = (method: string, upgrade: string, body = ""): Promise<string> => new Promise((resolve, reject) => {
        const {port} = server.address() as AddressInfo
        const headers = {connection: "Upgrade", upgrade, "content-length": body.length}
        http.request({port, host: "127.0.0.1", method, headers, agent: false}, async res => {
            let text = ""
            for await (const chunk of res) text += chunk
            resolve(`${res.statusCode} ${text}`)
        }).on("error", reject).end(body)
    })

    it("gives a WebSocket to its handler", async () => {
        assert.equal(await request("GET", "websocket"), "418 ")
        assert.equal(await request("GET", "WebSocket"), "418 ")
    })

    it("leaves any other upgrade to the application, with its body", async () => {
        assert.equal(await request("GET", "h2c"), "200 ")
        assert.equal(await request("POST", "h2c", "body"), "200 body")
        assert.equal(await request("POST", "websocket", "body"), "200 body")
    })

    it("takes a request without the header for none", () => {
        assert.equal(isWebSocket({method: "GET", headers: {}}), false)
    })
})
