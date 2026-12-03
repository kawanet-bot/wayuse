import {type ChildProcessByStdio, spawn} from "node:child_process"
import type {IncomingMessage} from "node:http"
import {constants} from "node:os"
import type {Duplex, Readable, Writable} from "node:stream"
import type {WayuseClient} from "wayuse"
import type {WebSocket} from "ws"
import {STDERR, STDIN, STDOUT, frameOf} from "../../api/exec-protocol.ts"
import {createOutputFlow} from "../../terminal/output-flow.ts"
import type {AuthTickets} from "../auth/auth-ticket.ts"
import {createTicketWss, refusalOf, refuse} from "../auth/auth-upgrade.ts"

type ExecExit = WayuseClient.ExecExit
type ExecPause = WayuseClient.ExecPause

// As the CLI has for its output. The low mark keeps the pipe busy while the client hears it may go on.
const HIGH_WATER = 1024 * 1024
const LOW_WATER = 256 * 1024

export interface ExecHandlerOptions {
    /** The terminal.shell of the image, which a command has as its SHELL. */
    shell: string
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

// A later message may ask for a pause or for its end, or end the stdin. Any other is left for a later version.
const controlOf = (text: string): {pause?: unknown, eof?: unknown} => {
    try {
        return {...JSON.parse(text)}
    } catch {
        return {}
    }
}

// As a shell says it: 127 for a command it cannot find, and 126 for one it finds and cannot run.
const failureOf = (file: string, error: NodeJS.ErrnoException): ExecExit =>
    (error.code === "ENOENT" ? {code: 127, message: `${file}: command not found`} : {code: 126, message: `${file}: ${error.message}`})

const run = (ws: WebSocket, [file, ...args]: string[], {shell, log}: Omit<ExecHandlerOptions, "tickets">): void => {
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
    let child: ChildProcessByStdio<Writable, Readable, Readable>
    try {
        child = spawn(file!, args, {stdio: ["pipe", "pipe", "pipe"], detached: true, env: {...process.env, SHELL: shell}})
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

    // A command that ends or closes its stdin first makes a write fail with EPIPE. Without a listener, it would end the server.
    child.stdin.on("error", () => 0)

    // The client is asked for a pause while the command is slow to read its stdin, as the client asks for the output.
    const input = createOutputFlow({
        high: HIGH_WATER,
        low: LOW_WATER,
        pause: () => ws.send(JSON.stringify({pause: true} satisfies ExecPause)),
        resume: () => ws.send(JSON.stringify({pause: false} satisfies ExecPause)),
    })

    // The stdin goes to the command until its end, or until the command closes it. The rest is dropped.
    const toStdin = (bytes: Buffer) => {
        if (bytes[0] !== STDIN || !child.stdin.writable) return
        const chunk = bytes.subarray(1)
        child.stdin.write(chunk, input(chunk.byteLength))
    }

    // While the client asks for a pause, the pipe fills, and the command waits at its write.
    ws.on("message", (data, isBinary) => {
        if (isBinary) return toStdin(data as Buffer)
        const {pause, eof} = controlOf(String(data))
        if (eof === true) child.stdin.end()
        if (typeof pause !== "boolean") return
        pausing = pause
        if (pausing) return
        for (const stream of held) stream.resume()
        held.clear()
    })

    child.on("error", error => end(failureOf(file!, error)))
    child.on("close", (code, signal) => end(signal ? {code: 128 + constants.signals[signal], signal} : {code: code ?? 0}))

    // A client that leaves hangs up on the group the command is started in, and closes its pipes, as a closed terminal does.
    ws.on("close", () => {
        if (exit) return
        try {
            process.kill(-child.pid!, "SIGHUP")
        } catch {
            // the group has no process left
        }
        child.stdin.destroy()
        child.stdout.destroy()
        child.stderr.destroy()
    })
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
                run(ws, command, options)
            })
        })
    }
}
