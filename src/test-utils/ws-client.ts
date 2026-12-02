// A client of the server's WebSockets for the tests: one that opens, and one that tells why it did not.

import {randomBytes} from "node:crypto"
import http from "node:http"

/** Opens a WebSocket and resolves to it, or rejects when the server answers the upgrade with anything else. */
export const connect = (url: string, protocols: string[]) => new Promise<WebSocket>((resolve, reject) => {
    const ws = new WebSocket(url, protocols)
    ws.binaryType = "arraybuffer"
    ws.addEventListener("open", () => resolve(ws), {once: true})
    ws.addEventListener("error", () => reject(new Error("refused")), {once: true})
})

/** The status the server answers the upgrade with. A WebSocket that is refused does not tell it, so the upgrade is sent by hand. */
export const statusOf = (url: string, protocols?: string) => new Promise<number>((resolve, reject) => {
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
