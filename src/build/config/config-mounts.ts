// docker.volumes and docker.mounts of the configuration, which bind a path of the host into the container.

import {ConfigError} from "./config-check.ts"

// The generated files write a path as it is, so what shell syntax, YAML and the separators of Docker would read is left out.
const PATH = /^[^\x00-\x1f\x7f"$`\\,:]+$/

// A path of the host starts at the directory of the configuration, or at the root.
const HOST_PATH = /^(?:\.{1,2})?\//

const MODES = ["ro", "rw"]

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
 * Whether a path has none of the characters that the generated files would read as syntax.
 */
export const isPathText = (path: string): boolean => PATH.test(path)

const isHostPath = (path: string): boolean => HOST_PATH.test(path) && isPathText(path)

const isContainerPath = (path: string): boolean => path.startsWith("/") && isPathText(path)

const isVolume = (input: unknown): boolean => {
    if (typeof input !== "string") return false
    const [source, target, mode, ...rest] = input.split(":")
    if (source == null || target == null || rest.length > 0) return false
    if (mode != null && !MODES.includes(mode)) return false
    return isHostPath(source) && isContainerPath(target)
}

/**
 * The binds of docker.volumes, each as docker run -v takes it.
 */
export const volumesOf = (input: unknown): string[] => {
    if (!Array.isArray(input)) throw new ConfigError(`config.docker.volumes must be a list: ${JSON.stringify(input)}`)
    for (const volume of input) {
        if (!isVolume(volume)) throw new ConfigError(`config.docker.volumes takes binds as docker run -v takes them, such as "./data:/data:ro": ${JSON.stringify(volume)}`)
    }
    return input
}

const bindOf = (input: unknown): ParsedMount | undefined => {
    if (typeof input !== "string") return undefined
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
    if (!isHostPath(source) || !isContainerPath(target)) return undefined
    if (readOnly != null && !BOOLEANS.includes(readOnly)) return undefined
    return {source, target, readOnly: readOnly === "true"}
}

/**
 * A bind of docker.mounts, as docker run --mount takes it.
 */
export const parseMount = (input: unknown): ParsedMount => {
    const mount = bindOf(input)
    if (mount == null) throw new ConfigError(`config.docker.mounts takes binds as docker run --mount takes them, such as "type=bind,source=./data,target=/data,readonly": ${JSON.stringify(input)}`)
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
