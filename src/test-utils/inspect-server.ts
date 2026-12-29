// A server of /app/chrome/inspect for the tests, with a stand-in for Chrome behind it.

import type net from "node:net"
import type {TestContext} from "node:test"
import {resolveConfig} from "../build/config.ts"
import {generateKeyPair, signJwt} from "../jwt/jwt-sign.ts"
import {parsePublicKey} from "../jwt/jwt-verify.ts"
import {createAuthTickets, ticketProtocolsOf} from "../server/auth/auth-ticket.ts"
import {createUpgradeHandler} from "../server/upgrade.ts"
import {type Answers, TAB_ID, createCDPServer} from "./cdp-server.ts"
import {listen} from "./exec-server.ts"

export type {Answers}

/** The one tab this Chrome has. */
export const TAB = {id: TAB_ID, target: {type: "page", url: "https://example.com/login?next=1", title: ""}}

export const EPOCH = Date.UTC(2026, 0, 2)

export const createInspectServer = async (t: TestContext, answers: Answers = {}) => {
    const {cdpOrigin, event, ...chrome} = await createCDPServer(t, {
        "Target.getTargetInfo": {targetInfo: {url: `${TAB.target.url}#token=secret`}},
        ...answers,
    })

    const pair = generateKeyPair()
    const tickets = createAuthTickets()
    const lines: string[] = []
    const {server, origin} = await listen(await createUpgradeHandler({
        auth: {publicKey: parsePublicKey(pair.publicKey), audience: "wayuse"},
        config: resolveConfig({apps: {chrome: {}}}, "wayuse.config.ts"),
        tickets,
        vncPort: () => 9,
        cdpOrigin,
        log: line => lines.push(line),
    }))
    const sockets: net.Socket[] = []
    server.on("connection", socket => sockets.push(socket))
    t.after(() => {
        server.closeAllConnections()
        server.close()
    })

    return {
        ...chrome,
        origin,
        /** What a browser offers in place of the token. */
        protocols: () => ticketProtocolsOf(tickets.issue()),
        token: signJwt({aud: "wayuse", sub: "alice"}, pair.privateKey),
        /** The access log of the server. */
        lines,
        event,
        /** A request sent some seconds after EPOCH. */
        request: (requestId: string, sec: number, method: string, url: string, more = {}, sessionId?: string) => event("Network.requestWillBeSent", {
            requestId, timestamp: sec, wallTime: EPOCH / 1000 + sec, request: {method, url, headers: {"Content-Type": "application/json"}, ...more},
        }, sessionId),
        response: (requestId: string, sec: number, headers: object = {}, sessionId?: string) => event("Network.responseReceived", {
            requestId, timestamp: sec, hasExtraInfo: false, response: {status: 200, statusText: "OK", protocol: "http/1.1", headers},
        }, sessionId),
        /** The network to the server goes away, with no word of a close. */
        cut: () => sockets.forEach(socket => socket.destroy()),
    }
}
