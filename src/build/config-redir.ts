// apps.redir of the configuration, which passes ports of the container on to other addresses.

import type {WayuseClient} from "wayuse"
import {ConfigError, recordOf} from "./config-check.ts"

// A host name or an address, then the port there. One that starts with a hyphen would be read as an option of redir.
const REDIR_TARGET = /^[A-Za-z0-9][A-Za-z0-9.-]*:\d+$/

// The container's user cannot listen on a port below 1024.
const PORT_MIN = 1024
const PORT_MAX = 65535

export const redirOf = (value: unknown): WayuseClient.RedirConfig => {
    const redir = recordOf(value, "config.apps.redir", ["ports"])

    const ports: Record<number, string> = {}
    for (const [port, target] of Object.entries(recordOf(redir.ports, "config.apps.redir.ports", Object.keys(redir.ports ?? {})))) {
        if (!/^\d+$/.test(port) || +port < PORT_MIN || +port > PORT_MAX) {
            throw new ConfigError(`config.apps.redir.ports takes a port from ${PORT_MIN} to ${PORT_MAX}: ${JSON.stringify(port)}`)
        }
        if (typeof target !== "string" || !REDIR_TARGET.test(target)) {
            throw new ConfigError(`config.apps.redir.ports.${port} is not valid: ${JSON.stringify(target)}`)
        }
        ports[+port] = target
    }

    // With no port there is no redir to keep running, and the start script would end at once.
    if (!Object.keys(ports).length) throw new ConfigError("config.apps.redir.ports is required")

    return {ports}
}
