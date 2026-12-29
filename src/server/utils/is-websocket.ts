import type {IncomingMessage} from "node:http"

/**
 * Whether the request opens a WebSocket, which is always a GET. curl --http2 and others send "Upgrade: h2c", which a server may ignore.
 */
export const isWebSocket = ({method, headers}: Pick<IncomingMessage, "method" | "headers">): boolean =>
    method === "GET" && headers.upgrade?.toLowerCase() === "websocket"
