// A load balancer in front of the server may close a WebSocket that carries no data for a while, such as a terminal left idle.

import type {WebSocket} from "ws"

// Half of the 60 seconds an AWS ALB waits by default.
export const KEEPALIVE_MSEC = 30_000

/** Pings the client now and then, and closes it once a ping goes unanswered. A WebSocket answers with a pong by itself. */
export const keepAlive = (ws: WebSocket, msec = KEEPALIVE_MSEC): void => {
    let alive = true
    ws.on("pong", () => {
        alive = true
    })

    const timer = setInterval(() => {
        // A client gone without a word sends no close, and the pings would keep the load balancer from closing it.
        if (!alive) return ws.terminate()
        alive = false
        ws.ping()
    }, msec)
    ws.once("close", () => clearInterval(timer))
}
