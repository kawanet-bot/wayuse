// One WebSocket of the server, as the API form runs it. It does not touch the page, so a test runs it in Node.js.

import type {WayuseClient} from "wayuse"

export interface SocketOptions {
    client: Pick<WayuseClient.Client, "createAuthTicket" | "wsUrlOf">
    /** Relative to the server's root. */
    path: string
    /** The first message, which says what to send. */
    request: unknown
    onMessage(data: string | Uint8Array<ArrayBuffer>): void
    /** Closes the WebSocket when it aborts. */
    signal: AbortSignal
}

/**
 * Sends the request, hands over each message as it comes, and resolves to how the WebSocket closed.
 */
export const runSocket = async ({client, path, request, onMessage, signal}: SocketOptions): Promise<{code: number, reason: string}> => {
    // A browser cannot set Authorization on a WebSocket, so each one takes a ticket of its own.
    const {protocols} = await client.createAuthTicket()
    signal.throwIfAborted()

    const ws = new WebSocket(client.wsUrlOf(path), protocols)
    ws.binaryType = "arraybuffer"
    ws.addEventListener("open", () => ws.send(JSON.stringify(request)))
    ws.addEventListener("message", ({data}) => onMessage(typeof data === "string" ? data : new Uint8Array(data as ArrayBuffer)))
    const abort = () => ws.close(1000)
    signal.addEventListener("abort", abort)

    return new Promise(resolve => ws.addEventListener("close", ({code, reason}) => {
        signal.removeEventListener("abort", abort)
        resolve({code, reason})
    }))
}
