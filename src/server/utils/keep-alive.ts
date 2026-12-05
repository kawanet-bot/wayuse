// A load balancer in front of the server may close a WebSocket that carries no data for a while, such as a terminal left idle.

import type {WebSocket} from "ws"

// Half of the 60 seconds an AWS ALB waits by default.
export const KEEPALIVE_MSEC = 30_000

/** Pings the client now and then. A WebSocket answers with a pong by itself, so the client needs no code of its own. */
export const keepAlive = (ws: WebSocket): void => {
    const timer = setInterval(() => ws.ping(), KEEPALIVE_MSEC)
    ws.once("close", () => clearInterval(timer))
}
