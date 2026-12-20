// A client of the server's WebSockets for the tests: one that opens, one that tells why it did not, and one that writes frames by hand.

import {randomBytes} from "node:crypto"
import http from "node:http"
import type {Duplex} from "node:stream"

/** Opens a WebSocket and resolves to it, or rejects when the server answers the upgrade with anything else. */
export const connect = (url: string, protocols: string[]) => new Promise<WebSocket>((resolve, reject) => {
    const ws = new WebSocket(url, protocols)
    ws.binaryType = "arraybuffer"
    ws.addEventListener("open", () => resolve(ws), {once: true})
    ws.addEventListener("error", () => reject(new Error("refused")), {once: true})
})

// The upgrade as a WebSocket sends it, for the requests below that are made by hand.
export const upgradeOf = (url: string, protocols?: string, authorization?: string): http.ClientRequest => {
    const headers: Record<string, string> = {connection: "Upgrade", upgrade: "websocket", "sec-websocket-version": "13", "sec-websocket-key": randomBytes(16).toString("base64")}
    if (protocols != null) headers["sec-websocket-protocol"] = protocols
    if (authorization != null) headers.authorization = authorization
    return http.get(url, {headers})
}

/** The status the server answers the upgrade with. A WebSocket that is refused does not tell it, so the upgrade is sent by hand. */
export const statusOf = (url: string, protocols?: string, authorization?: string) => new Promise<number>((resolve, reject) => {
    upgradeOf(url, protocols, authorization)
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

/** The socket of an upgrade the server took, for frames that a WebSocket of the standard would never send. */
export const socketOf = (url: string, protocols: string) => new Promise<Duplex>((resolve, reject) => {
    upgradeOf(url, protocols)
        .on("response", res => reject(new Error(`refused: ${res.statusCode}`)))
        .on("upgrade", (_res, socket) => resolve(socket))
        .on("error", reject)
})
