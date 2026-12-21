// docker.volumes and docker.mounts of the configuration, which bind a path of the host into the container.

import {ConfigError} from "./config-check.ts"

// A path of the host starts at the directory of the configuration, or at the root.
const HOST_PATH = /^(?:\.{1,2})?\//

// The keys of docker run --mount that a bind takes, with the spellings of each.
const MOUNT_KEYS = new Map([
    ["type", "type"],
    ["source", "source"],
    ["src", "source"],
    ["target", "target"],
    ["destination", "target"],
    ["dst", "target"],
    ["readonly", "readOnly"],
    ["ro", "readOnly"],
])

const BOOLEANS = ["true", "false"]

export interface ParsedMount {
    source: string
    target: string
    readOnly: boolean
}

/**
 * The binds of docker.volumes, each as docker run -v takes it. Docker checks the rest.
 */
export const volumesOf = (input: unknown): string[] => {
    if (!Array.isArray(input)) throw new ConfigError(`config.docker.volumes must be a list: ${JSON.stringify(input)}`)
    for (const volume of input) {
        // A dollar is a variable to Docker Compose and to a dev container, and the text is written as it is.
        if (typeof volume !== "string" || volume.includes("$")) throw new ConfigError(`config.docker.volumes takes strings as docker run -v takes them, without a dollar, such as "./data:/data:ro": ${JSON.stringify(volume)}`)
    }
    return input
}

const bindOf = (input: unknown): ParsedMount | undefined => {
    if (typeof input !== "string") return undefined
    // A quote is how --mount reads a comma in a value, which this parser does not.
    if (/["$]/.test(input)) return undefined
    const found = new Map<string, string>()
    for (const part of input.split(",")) {
        const at = part.indexOf("=")
        const key = MOUNT_KEYS.get(at < 0 ? part : part.slice(0, at))
        // A key twice, whatever its spelling, says two things.
        if (key == null || found.has(key)) return undefined
        found.set(key, at < 0 ? "true" : part.slice(at + 1))
    }
    const source = found.get("source")
    const target = found.get("target")
    const readOnly = found.get("readOnly")
    if (found.get("type") !== "bind" || source == null || target == null) return undefined
    // docker run --mount refuses a source with no ./ in front, and Docker Compose takes it for a path of its own.
    if (!HOST_PATH.test(source)) return undefined
    if (readOnly != null && !BOOLEANS.includes(readOnly)) return undefined
    return {source, target, readOnly: readOnly === "true"}
}

/**
 * A bind of docker.mounts, as docker run --mount takes it.
 */
export const parseMount = (input: unknown): ParsedMount => {
    const mount = bindOf(input)
    if (mount == null) throw new ConfigError(`config.docker.mounts takes binds as docker run --mount takes them, without a dollar or a quote, such as "type=bind,source=./data,target=/data,readonly": ${JSON.stringify(input)}`)
    return mount
}

/**
 * The binds of docker.mounts, each as docker run --mount takes it.
 */
export const mountsOf = (input: unknown): string[] => {
    if (!Array.isArray(input)) throw new ConfigError(`config.docker.mounts must be a list: ${JSON.stringify(input)}`)
    for (const mount of input) parseMount(mount)
    return input
}
