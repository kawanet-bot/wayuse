// A server of /app/chrome/inspect for the tests. The Chrome behind it answers every command, and a test sends the events.

import {once} from "node:events"
import http from "node:http"
import type net from "node:net"
import type {TestContext} from "node:test"
import {type WebSocket, WebSocketServer} from "ws"
import {resolveConfig} from "../build/config.ts"
import {generateKeyPair, signJwt} from "../jwt/jwt-sign.ts"
import {parsePublicKey} from "../jwt/jwt-verify.ts"
import {createAuthTickets} from "../server/auth/auth-ticket.ts"
import {createUpgradeHandler} from "../server/upgrade.ts"
import {listen} from "./exec-server.ts"

/** The one tab this Chrome has. */
export const TAB = {id: "0123456789ABCDEF0123456789ABCDEF", target: {type: "page", url: "https://example.com/login?next=1", title: ""}}

export const EPOCH = Date.UTC(2026, 0, 2)

/** What Chrome answers a command with, by the requestId in it or by its method. */
export type Answers = Record<string, object | Error>

export const createInspectServer = async (t: TestContext, answers: Answers = {}) => {
    const known: Answers = {
        "Target.getTargets": {targetInfos: [{targetId: TAB.id, type: "page"}]},
        "Target.getTargetInfo": {targetInfo: {url: `${TAB.target.url}#token=secret`}},
        "Target.attachToTarget": {sessionId: "page"},
        ...answers,
    }
    // The commands Chrome was sent, each after its session.
    const sent: string[] = []
    let chrome: WebSocket | undefined
    const chromeHttp = http.createServer((_req, res) => {
        const {port} = chromeHttp.address() as net.AddressInfo
        res.setHeader("content-type", "application/json").end(JSON.stringify({webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/browser/1`}))
    })
    const wss = new WebSocketServer({server: chromeHttp}).on("connection", ws => {
        chrome = ws
        ws.on("message", async data => {
            const {id, method, sessionId, params} = JSON.parse(String(data))
            sent.push(`${sessionId ?? "-"} ${method}`)
            const result = known[params.requestId ?? method] ?? {}
            // The body of a request comes later than the response to it.
            if (method === "Network.getRequestPostData") await new Promise(resolve => setTimeout(resolve, 20))
            ws.send(JSON.stringify(result instanceof Error ? {id, error: {message: result.message}} : {id, result}))
        })
    })
    await once(chromeHttp.listen(0, "127.0.0.1"), "listening")

    const pair = generateKeyPair()
    const lines: string[] = []
    const {server, origin} = await listen(await createUpgradeHandler({
        auth: {publicKey: parsePublicKey(pair.publicKey), audience: "wayuse"},
        config: resolveConfig({apps: {chrome: {}}}, "wayuse.config.ts"),
        tickets: createAuthTickets(),
        vncPort: () => 9,
        cdpOrigin: `http://127.0.0.1:${(chromeHttp.address() as net.AddressInfo).port}`,
        log: line => lines.push(line),
    }))
    const sockets: net.Socket[] = []
    server.on("connection", socket => sockets.push(socket))
    t.after(() => {
        for (const ws of wss.clients) ws.terminate()
        server.closeAllConnections()
        server.close()
        chromeHttp.close()
    })

    const event = (method: string, params: object, sessionId = "page") => chrome!.send(JSON.stringify({method, params, sessionId}))
    return {
        origin,
        token: signJwt({aud: "wayuse", sub: "alice"}, pair.privateKey),
        /** The access log of the server. */
        lines,
        sent,
        /** The connections Chrome holds. */
        connections: () => wss.clients.size,
        event,
        /** A request sent some seconds after EPOCH. */
        request: (requestId: string, sec: number, method: string, url: string, more = {}, sessionId?: string) => event("Network.requestWillBeSent", {
            requestId, timestamp: sec, wallTime: EPOCH / 1000 + sec, request: {method, url, headers: {"Content-Type": "application/json"}, ...more},
        }, sessionId),
        response: (requestId: string, sec: number, headers: object = {}, sessionId?: string) => event("Network.responseReceived", {
            requestId, timestamp: sec, hasExtraInfo: false, response: {status: 200, statusText: "OK", protocol: "http/1.1", headers},
        }, sessionId),
        closeTab: () => event("Target.detachedFromTarget", {sessionId: "page"}),
        /** Chrome goes away. */
        crash: () => chrome!.terminate(),
        /** The network to the server goes away, with no word of a close. */
        cut: () => sockets.forEach(socket => socket.destroy()),
    }
}
