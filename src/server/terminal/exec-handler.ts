import type {IncomingMessage} from "node:http"
import type {Duplex} from "node:stream"
import type {WayuseClient} from "wayuse"
import type {AuthTickets} from "../auth/auth-ticket.ts"
import {createTicketWss, refusalOf, refuse} from "../auth/auth-upgrade.ts"
import {runWithPipes} from "./exec-pipes.ts"
import type {ExecRunOptions} from "./exec-run.ts"

export interface ExecHandlerOptions extends ExecRunOptions {
    tickets: AuthTickets
}

// A NUL would make spawn() throw, and an empty name names no file.
const commandOf = (text: string): string[] | undefined => {
    try {
        const {command} = JSON.parse(text) as Partial<WayuseClient.ExecRequest>
        if (Array.isArray(command) && command[0] && command.every(arg => typeof arg === "string" && !arg.includes("\0"))) return command
    } catch {
        // not JSON, or not an object
    }
}

/**
 * The handler of the HTTP server's "upgrade" at /exec: runs the command the first message names, and sends its output.
 */
export const createExecHandler = ({tickets, ...options}: ExecHandlerOptions) => {
    const wss = createTicketWss()

    return (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
        const refusal = refusalOf(req, tickets)
        if (refusal) return refuse(socket, refusal)

        wss.handleUpgrade(req, socket, head, ws => {
            // A frame that breaks the protocol is an error event. Without a listener, it would end the server.
            ws.on("error", error => options.log(`exec ${error}`))

            ws.once("message", (data, isBinary) => {
                const command = isBinary ? undefined : commandOf(String(data))
                if (!command) return ws.close(1008, "Invalid request")
                runWithPipes(ws, command, options)
            })
        })
    }
}
