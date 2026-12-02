import {type ParseArgsOptionsConfig, parseArgs} from "node:util"
import type {WayuseClient} from "wayuse"
import {EXEC_PATH, STDERR, STDOUT} from "../api/exec-protocol.ts"
import {clientOf} from "./cli-api.ts"
import {type CLIIO, UsageError} from "./cli-io.ts"

type ExecExit = WayuseClient.ExecExit

const EXIT_FAILURE = 1

/**
 * Where the command of exec starts among the arguments, or their length for any other. It takes its own options, which wayuse does not read.
 */
export const commandAt = (args: string[], options: ParseArgsOptionsConfig): number => {
    // Not strict, so an option of that command is no error here. The options of wayuse still take their values.
    const {tokens} = parseArgs({args, options, allowPositionals: true, strict: false, tokens: true})
    const [first, second] = tokens.filter(token => token.kind === "positional")
    return first?.value === "exec" && second ? second.index : args.length
}

// Resolves to how the command ended, or to nothing when the upgrade is refused.
// Node.js's WebSocket tells neither the status of a refusal nor closes after it, so the error alone settles it.
const execOf = (url: string, protocols: string[], command: string[], io: CLIIO) => new Promise<ExecExit | undefined>(resolve => {
    const ws = new WebSocket(url, protocols)
    ws.binaryType = "arraybuffer"
    let opened = false
    let exit: ExecExit | undefined

    ws.addEventListener("open", () => {
        opened = true
        ws.send(JSON.stringify({command} satisfies WayuseClient.ExecRequest))
    })

    ws.addEventListener("message", ({data}) => {
        if (typeof data === "string") return void (exit = JSON.parse(data))
        const bytes = new Uint8Array(data as ArrayBuffer)
        if (bytes[0] === STDOUT) io.stdout.write(bytes.subarray(1))
        if (bytes[0] === STDERR) io.stderr.write(bytes.subarray(1))
    })

    ws.addEventListener("error", () => {
        if (!opened) resolve(undefined)
    })

    // Closed before the command ended, the WebSocket says why in the place of the command.
    ws.addEventListener("close", ({code, reason}) => resolve(exit ?? {code: EXIT_FAILURE, message: `${url} closed: ${code} ${reason}`.trimEnd()}))
})

/**
 * Runs the command in the container, with its output on this one's, and resolves to its exit code.
 */
export const runExec = async (command: string[], io: CLIIO): Promise<number> => {
    if (!command.length) throw new UsageError("exec takes a command")

    const client = clientOf(io)
    const {protocols} = await client.createAuthTicket()
    const url = client.wsUrlOf(EXEC_PATH)
    const exit = await execOf(url, protocols, command, io)
    if (exit) {
        if (exit.message) io.stderr.write(`${exit.message}\n`)
        return exit.code
    }

    // A refusal says nothing of itself. The likeliest one is told from the configuration.
    const {terminal} = await client.getConfig()
    io.stderr.write(terminal ? `${url} refused the WebSocket\n` : "the image runs no command: its configuration has no terminal.shell\n")
    return EXIT_FAILURE
}
