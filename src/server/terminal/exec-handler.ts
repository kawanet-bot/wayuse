import {type ChildProcessByStdio, spawn} from "node:child_process"
import type {IncomingMessage} from "node:http"
import {constants} from "node:os"
import type {Duplex, Readable} from "node:stream"
import type {WayuseClient} from "wayuse"
import type {WebSocket} from "ws"
import {STDERR, STDOUT, frameOf} from "../../api/exec-protocol.ts"
import type {AuthTickets} from "../auth/auth-ticket.ts"
import {createTicketWss, refusalOf, refuse} from "../auth/auth-upgrade.ts"

type ExecExit = WayuseClient.ExecExit

export interface ExecHandlerOptions {
    tickets: AuthTickets
    log(message: string): void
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

// A later message may ask for a pause or for its end. Any other is left for a later version.
const pauseOf = (text: string): boolean | undefined => {
    try {
        const {pause} = JSON.parse(text) as Partial<WayuseClient.ExecPause>
        if (typeof pause === "boolean") return pause
    } catch {
        // not JSON, or not an object
    }
}

// As a shell says it: 127 for a command it cannot find, and 126 for one it finds and cannot run.
const failureOf = (file: string, error: NodeJS.ErrnoException): ExecExit =>
    (error.code === "ENOENT" ? {code: 127, message: `${file}: command not found`} : {code: 126, message: `${file}: ${error.message}`})

const run = (ws: WebSocket, [file, ...args]: string[], log: (message: string) => void): void => {
    const started = Date.now()

    // A failure to start comes as an error and then as a close, and only the first is told.
    let exit: ExecExit | undefined
    const end = (result: ExecExit) => {
        if (exit) return
        exit = result
        log(`exec ${file} exited ${result.signal ?? result.code} ${Date.now() - started} ms`)
        ws.send(JSON.stringify(result))
        ws.close(1000)
    }

    // Arguments too long for the system are thrown rather than emitted, and would end the server.
    let child: ChildProcessByStdio<null, Readable, Readable>
    try {
        child = spawn(file!, args, {stdio: ["ignore", "pipe", "pipe"]})
    } catch (error) {
        return end(failureOf(file!, error as NodeJS.ErrnoException))
    }

    // A chunk waits for the one before it to be written out, so a slow client slows the command rather than fills the memory.
    let pausing = false
    const held = new Set<Readable>()
    const forward = (stream: Readable, channel: number) => stream.on("data", (chunk: Buffer) => {
        stream.pause()
        ws.send(frameOf(channel, chunk), error => {
            if (error) return
            if (pausing) held.add(stream)
            else stream.resume()
        })
    })
    forward(child.stdout, STDOUT)
    forward(child.stderr, STDERR)

    // While the client asks for a pause, the pipe fills, and the command waits at its write.
    ws.on("message", (data, isBinary) => {
        const pause = isBinary ? undefined : pauseOf(String(data))
        if (pause == null) return
        pausing = pause
        if (pausing) return
        for (const stream of held) stream.resume()
        held.clear()
    })

    child.on("error", error => end(failureOf(file!, error)))
    child.on("close", (code, signal) => end(signal ? {code: 128 + constants.signals[signal], signal} : {code: code ?? 0}))

    // A client that leaves hangs up on the command and closes its output, as a closed terminal does.
    ws.on("close", () => {
        if (exit) return
        child.kill("SIGHUP")
        child.stdout.destroy()
        child.stderr.destroy()
    })
}

/**
 * The handler of the HTTP server's "upgrade" at /exec: runs the command the first message names, and sends its output.
 */
export const createExecHandler = ({tickets, log}: ExecHandlerOptions) => {
    const wss = createTicketWss()

    return (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
        const refusal = refusalOf(req, tickets)
        if (refusal) return refuse(socket, refusal)

        wss.handleUpgrade(req, socket, head, ws => {
            // A frame that breaks the protocol is an error event. Without a listener, it would end the server.
            ws.on("error", error => log(`exec ${error}`))

            ws.once("message", (data, isBinary) => {
                const command = isBinary ? undefined : commandOf(String(data))
                if (!command) return ws.close(1008, "Invalid request")
                run(ws, command, log)
            })
        })
    }
}
