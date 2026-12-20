import type {IncomingMessage} from "node:http"
import type {Duplex} from "node:stream"
import type {WayuseClient} from "wayuse"
import {sizeOf} from "../../api/exec-protocol.ts"
import type {AuthOptions} from "../../jwt/jwt-verify.ts"
import type {AuthTickets} from "../auth/auth-ticket.ts"
import {createWss, refusalOf, refuse} from "../auth/auth-upgrade.ts"
import {keepAlive} from "../utils/keep-alive.ts"
import {runWithPipes} from "./exec-pipes.ts"
import {type ExecRunOptions, failureOf} from "./exec-run.ts"

type ExecRequest = WayuseClient.ExecRequest

export interface ExecHandlerOptions extends ExecRunOptions {
    auth: AuthOptions
    tickets: AuthTickets
    /** The milliseconds between the pings of each WebSocket. */
    keepAliveMsec?: number
}

// A NUL would make spawn() throw, and an empty name names no file. A size no terminal can have is refused as well.
const requestOf = (text: string): ExecRequest | undefined => {
    try {
        const {command, cwd, tty} = JSON.parse(text) as Partial<ExecRequest>
        if (!Array.isArray(command) || !command[0] || !command.every(arg => typeof arg === "string" && !arg.includes("\0"))) return
        // As docker exec takes its --workdir, the directory is an absolute path.
        if (cwd != null && (typeof cwd !== "string" || !cwd.startsWith("/") || cwd.includes("\0"))) return
        const request: ExecRequest = cwd == null ? {command} : {command, cwd}
        if (tty == null) return request
        const size = sizeOf(tty)
        if (size) return {...request, tty: size}
    } catch {
        // not JSON, or not an object
    }
}

/**
 * The handler of the HTTP server's "upgrade" at /exec: runs the command the first message names, and sends its output.
 */
export const createExecHandler = async ({auth, tickets, keepAliveMsec, ...options}: ExecHandlerOptions) => {
    const wss = createWss()

    // Imported before any request, so a run is there for the messages that follow the first. A server that cannot load it runs commands with pipes alone.
    const pty = await import("./exec-pty.ts").catch((error: Error) => {
        options.log(`exec ${error}`)
        return error
    })

    return (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
        const refusal = refusalOf(req, tickets, auth)
        if (refusal) return refuse(socket, refusal)

        wss.handleUpgrade(req, socket, head, ws => {
            // A frame that breaks the protocol is an error event. Without a listener, it would end the server.
            ws.on("error", error => options.log(`exec ${error}`))
            keepAlive(ws, keepAliveMsec)

            ws.once("message", (data, isBinary) => {
                const request = isBinary ? undefined : requestOf(String(data))
                if (!request) return ws.close(1008, "Invalid request")
                const {command, tty} = request
                if (!tty) return runWithPipes(ws, request, options)
                if (!(pty instanceof Error)) return pty.runWithPty(ws, request, tty, options)
                ws.send(JSON.stringify(failureOf(command[0]!, pty)))
                ws.close(1000)
            })
        })
    }
}
