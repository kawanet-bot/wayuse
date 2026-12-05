import type {IncomingMessage} from "node:http"
import type {Duplex} from "node:stream"
import type {WayuseClient} from "wayuse"
import {EXEC_PATH} from "../api/exec-protocol.ts"
import type {AuthTickets} from "./auth/auth-ticket.ts"
import {refuse} from "./auth/auth-upgrade.ts"
import {createExecHandler} from "./terminal/exec-handler.ts"
import {createWayvncProxy} from "./wayvnc/wayvnc-proxy.ts"

export interface UpgradeOptions {
    /** The resolved configuration the image was built from. */
    config: WayuseClient.Config
    tickets: AuthTickets
    /** The port the wayvnc of HEADLESS-n listens on. */
    vncPort(n: number): number
    log(message: string): void
    /** The milliseconds between the pings of each WebSocket. */
    keepAliveMsec?: number
}

/**
 * The handler of the HTTP server's "upgrade": a WebSocket never reaches the application, and is answered here by its path.
 */
export const createUpgradeHandler = async ({config, tickets, vncPort, log, keepAliveMsec}: UpgradeOptions) => {
    const vnc = createWayvncProxy({tickets, vncPort, log, keepAliveMsec})
    // An image that names no shell has no /exec, and answers 404 there as for any other path.
    const exec = config.terminal && await createExecHandler({shell: config.terminal.shell, tickets, log, keepAliveMsec})

    return (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
        if (exec && req.url === `/${EXEC_PATH}`) return exec(req, socket, head)
        // The relay reads the screen from the rest of the path, and answers 404 for one there is not.
        if (req.url?.startsWith("/wayvnc/")) return vnc(req, socket, head)
        refuse(socket, "404 Not Found")
    }
}
