import type {IncomingMessage} from "node:http"
import {type Socket, connect} from "node:net"
import type {Duplex} from "node:stream"
import type {AuthOptions} from "../../jwt/jwt-verify.ts"
import {type AuthTickets, WAYUSE_PROTOCOL} from "../auth/auth-ticket.ts"
import {refusalOf, refuse} from "../auth/auth-upgrade.ts"
import {browserUrlOf} from "./cdp.ts"

export interface DevtoolsProxyOptions {
    auth: AuthOptions
    tickets: AuthTickets
    /** Where Chrome listens inside the container. */
    cdpOrigin: string
    log(message: string): void
    /** The milliseconds to wait for Chrome to answer /json/version and the upgrade. */
    connectTimeoutMsec?: number
}

const CONNECT_TIMEOUT_MSEC = 5_000

const END_OF_HEAD = "\r\n\r\n"

// The answer of Chrome to the upgrade, cut where its head ends. The bytes after it are frames already.
const answerOf = (chrome: Socket): Promise<{head: string, rest: Buffer}> => new Promise((resolve, reject) => {
    let buffer = Buffer.alloc(0)
    const onData = (chunk: Buffer) => {
        buffer = Buffer.concat([buffer, chunk])
        const end = buffer.indexOf(END_OF_HEAD)
        if (end < 0) return
        chrome.off("data", onData)
        chrome.pause()
        resolve({head: buffer.toString("latin1", 0, end), rest: buffer.subarray(end + END_OF_HEAD.length)})
    }
    chrome.on("data", onData)
    chrome.once("close", () => reject(new Error("closed")))
})

/**
 * The handler of the HTTP server's "upgrade" at /app/chrome/devtools/browser: hands the socket over to Chrome's browser CDP endpoint.
 */
export const createDevtoolsProxy = ({auth, tickets, cdpOrigin, log, connectTimeoutMsec = CONNECT_TIMEOUT_MSEC}: DevtoolsProxyOptions) =>
    (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
        const refusal = refusalOf(req, tickets, auth)
        if (refusal) return refuse(socket, refusal)

        const key = req.headers["sec-websocket-key"]
        if (!key || req.headers["sec-websocket-version"] !== "13") return refuse(socket, "400 Bad Request")

        // Aborting releases Chrome when the client leaves, or when Chrome is slow to answer.
        const controller = new AbortController()
        const {signal} = controller
        const abort = () => controller.abort()
        const timer = setTimeout(abort, connectTimeoutMsec)
        // A client that leaves during the upgrade ends the socket, and closes it only once this side does.
        socket.once("end", abort)
        socket.once("close", abort)
        socket.on("error", abort)

        void (async () => {
            const started = Date.now()
            try {
                const url = new URL(await browserUrlOf(cdpOrigin, signal))
                const chrome = connect({host: url.hostname, port: Number(url.port), signal, noDelay: true})
                let failure: Error | undefined
                chrome.on("error", error => {
                    failure = error
                })

                // Only these headers reach Chrome, so it sees no Authorization, ticket or Origin.
                chrome.write(`GET ${url.pathname} HTTP/1.1\r\nHost: ${url.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13${END_OF_HEAD}`)
                const answer = await answerOf(chrome).catch(error => {
                    throw failure ?? error
                })
                if (!/^HTTP\/1\.1 101 /.test(answer.head)) throw new Error(answer.head.split("\r\n", 1)[0])
                clearTimeout(timer)
                // From here the pipe hands the end of the client on to Chrome, which may still answer.
                socket.off("end", abort)

                // A client that offered protocols refuses an answer that names none.
                const protocol = req.headers["sec-websocket-protocol"] ? `\r\nSec-WebSocket-Protocol: ${WAYUSE_PROTOCOL}` : ""
                socket.write(`${answer.head}${protocol}${END_OF_HEAD}`)
                socket.write(answer.rest)
                chrome.write(head)
                socket.pipe(chrome)
                chrome.pipe(socket)

                chrome.once("close", () => {
                    socket.destroy()
                    log(`chrome devtools closed ${chrome.bytesRead + chrome.bytesWritten} bytes ${Date.now() - started} ms`)
                })
            } catch (error) {
                clearTimeout(timer)
                const gone = socket.destroyed || socket.readableEnded
                abort()
                if (gone) return void socket.destroy()
                log(`chrome devtools ${error}`)
                refuse(socket, "503 Service Unavailable")
            }
        })()
    }
