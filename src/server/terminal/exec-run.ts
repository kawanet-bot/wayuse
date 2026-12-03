// What a command run for /exec does alike, with pipes or in a terminal.

import type {WayuseClient} from "wayuse"

type ExecExit = WayuseClient.ExecExit
type ExecTty = WayuseClient.ExecTty

export interface ExecRunOptions {
    /** The terminal.shell of the image, which a command has as its SHELL. */
    shell: string
    log(message: string): void
}

// A later message may ask for a pause or for its end, end the stdin, or give the size of the terminal. Any other is left for a later version.
export const controlOf = (text: string): {pause?: unknown, eof?: unknown, tty?: unknown} => {
    try {
        return {...JSON.parse(text)}
    } catch {
        return {}
    }
}

// As a shell says it: 127 for a command it cannot find, and 126 for one it finds and cannot run.
export const failureOf = (file: string, error: NodeJS.ErrnoException): ExecExit =>
    (error.code === "ENOENT" ? {code: 127, message: `${file}: command not found`} : {code: 126, message: `${file}: ${error.message}`})

// Within the winsize of the kernel, which holds each in 16 bits.
const isLength = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 0xffff

/** The size of a terminal a message gives, if it is one a terminal can have. */
export const sizeOf = (tty: unknown): ExecTty | undefined => {
    const {cols, rows} = {...(tty as object)} as Partial<ExecTty>
    if (isLength(cols) && isLength(rows)) return {cols, rows}
}
