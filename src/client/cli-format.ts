// --format chooses how a command prints its result. Each command has its own choices.

import {UsageError} from "./cli-io.ts"

/** JSON, the value alone, lines for an .env file, or a link that carries the value. */
export type Format = "json" | "text" | "env" | "url"

// The choices of each command, its default first. A command not listed prints JSON alone, and one with none has nothing to choose.
const FORMATS: Record<string, Format[]> = {
    "slot capture": [],
    "clipboard get": ["text", "json"],
    "clipboard set": [],
    "chrome capture": [],
    "chrome cookie get": ["text", "json"],
    "chrome html": ["text"],
    "chrome inspect": [],
    "chrome eval": ["json", "text"],
    "jwt keygen": ["env", "json"],
    "jwt public-key": ["env", "text", "json"],
    "jwt sign": ["text", "env", "url", "json"],
}

/**
 * How a command is to print. Checked ahead of the command, so one that changes a screen does not run and then fail to print.
 */
export const formatOf = (command: string, format: string | undefined): Format | undefined => {
    const formats = FORMATS[command] ?? ["json"]
    if (format == null) return formats[0]
    if (!formats.length) throw new UsageError(`${command} takes no --format`)
    if (!formats.includes(format as Format)) throw new UsageError(`${command} takes --format ${formats.join(", ")}: ${format}`)
    return format as Format
}
