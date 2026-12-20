import type {IncomingMessage} from "node:http"
import type {Duplex} from "node:stream"
import type {WayuseClient} from "wayuse"
import type {AuthOptions} from "../jwt/jwt-verify.ts"
import type {AuthTickets} from "./auth/auth-ticket.ts"
import {refuse} from "./auth/auth-upgrade.ts"
import {createDevtoolsProxy} from "./chrome/devtools-proxy.ts"
import {DEFAULT_CDP_ORIGIN} from "./defaults.ts"
import {createExecHandler} from "./terminal/exec-handler.ts"
import {createWayvncProxy} from "./wayvnc/wayvnc-proxy.ts"

export interface UpgradeOptions {
    /** The resolved configuration the image was built from. */
    config: WayuseClient.Config
    auth: AuthOptions
    tickets: AuthTickets
    /** The port the wayvnc of HEADLESS-n listens on. */
    vncPort(n: number): number
    /** Default: Chrome in the same container. */
    cdpOrigin?: string
    log(message: string): void
    /** The milliseconds between the pings of each WebSocket. */
    keepAliveMsec?: number
}

const DEVTOOLS_PATH = "/app/chrome/devtools/browser"

/**
 * The handler of the HTTP server's "upgrade": a WebSocket never reaches the application, and is answered here by its path.
 */
export const createUpgradeHandler = async ({config, auth, tickets, vncPort, cdpOrigin = DEFAULT_CDP_ORIGIN, log, keepAliveMsec}: UpgradeOptions) => {
    if (config.auth === false) return (_req: IncomingMessage, socket: Duplex) => refuse(socket, "404 Not Found")

    const vnc = createWayvncProxy({auth, tickets, vncPort, log, keepAliveMsec})
    // An image that names no shell has no /exec, and answers 404 there as for any other path.
    const exec = config.terminal && await createExecHandler({shell: config.terminal.shell, auth, tickets, log, keepAliveMsec})
    // An image without Chrome has no CDP relay, and answers 404 there as for any other path.
    const devtools = config.apps.chrome && createDevtoolsProxy({auth, tickets, cdpOrigin, log, keepAliveMsec})

    return (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
        if (exec && req.url === "/exec") return exec(req, socket, head)
        if (devtools && req.url === DEVTOOLS_PATH) return devtools(req, socket, head)
        // The relay reads the screen from the rest of the path, and answers 404 for one there is not.
        if (req.url?.startsWith("/wayvnc/")) return vnc(req, socket, head)
        refuse(socket, "404 Not Found")
    }
}
