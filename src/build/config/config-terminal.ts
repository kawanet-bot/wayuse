// terminal of the configuration, which lets the server run commands in the container.

import type {WayuseBuild} from "@wayuse/build"
import type {WayuseClient} from "wayuse"
import {ConfigError, recordOf, stringOf} from "./config-check.ts"

// The server runs it as it is. A path of the image, so it does not depend on the PATH of the server.
const SHELL = /^\/[^\s\0]+$/

export const terminalOf = (value: unknown): WayuseClient.TerminalConfig => {
    const terminal = recordOf<WayuseBuild.TerminalConfig>(value, "config.terminal", ["shell", "sudo"])
    if (terminal.shell == null) throw new ConfigError("config.terminal.shell is required")
    const sudo = terminal.sudo ?? false
    if (typeof sudo !== "boolean") throw new ConfigError("config.terminal.sudo must be true or false")
    return {shell: stringOf(terminal.shell, "config.terminal.shell", SHELL, ""), sudo}
}
