import type {IncomingMessage} from "node:http"
import type {Duplex} from "node:stream"
import type {WayuseClient} from "wayuse"
import {EXEC_PATH} from "../api/exec-protocol.ts"
import type {AuthTickets} from "./auth/auth-ticket.ts"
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
    // An image that names no shell has no /exec. The relay of wayvnc answers 404 there, as for any path not its own.
    const exec = config.terminal && await createExecHandler({shell: config.terminal.shell, tickets, log, keepAliveMsec})

    return (req: IncomingMessage, socket: Duplex, head: Buffer): void =>
        (exec && req.url === `/${EXEC_PATH}` ? exec : vnc)(req, socket, head)
}
