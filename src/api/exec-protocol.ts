// The messages of the WebSocket at /exec, for the server and its clients alike. Web standards alone.

/** Where the WebSocket connects, relative to the server's URL. */
export const EXEC_PATH = "exec"

/** The first byte of a binary message says whose bytes follow. The channels are numbered as the file descriptors are. */
export const STDIN = 0
export const STDOUT = 1
export const STDERR = 2

/** The bytes of a channel as one binary message. */
export const frameOf = (channel: number, data: Uint8Array): Uint8Array<ArrayBuffer> => {
    const frame = new Uint8Array(data.byteLength + 1)
    frame[0] = channel
    frame.set(data, 1)
    return frame
}
