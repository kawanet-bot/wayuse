// docker of the configuration, which says how compose.yml and docker-run.sh run the image. The image has none of it.

import type {WayuseBuild} from "@wayuse/build"
import {isIPv4, isIPv6} from "node:net"
import {PUBLISH} from "../compose.ts"
import type {DockerOptions} from "../dockerfile.ts"
import {ConfigError, isRecord, recordOf} from "./config-check.ts"

// An IPv4 address, or an IPv6 one in brackets, then a port. A port alone would publish on every address of the host.
const ADDRESS_PORT = /^(?:([\d.]+)|\[([0-9A-Fa-f:.]+)\]):(\d{1,5})$/

// A unit is required, as a number alone would be bytes.
const SIZE = /^[1-9]\d*[kmg]$/

// Docker itself checks the length alone.
const HOSTNAME = /^(?=.{1,64}$)[A-Za-z0-9_](?:[A-Za-z0-9_-]*[A-Za-z0-9_])?(?:\.[A-Za-z0-9_](?:[A-Za-z0-9_-]*[A-Za-z0-9_])?)*$/

/**
 * How the host runs the image. It is the host's, and the resolved configuration does not have it.
 */
export const dockerOf = (input: WayuseBuild.Config): DockerOptions => {
    const docker = recordOf(isRecord(input) ? input.docker : undefined, "config.docker", ["publish", "hostname", "uts", "shmSize"])
    // Docker refuses the two together.
    if (docker.hostname != null && docker.uts != null) throw new ConfigError("config.docker.hostname and config.docker.uts do not go together")
    return {
        publish: publishOf(docker.publish),
        ...(docker.hostname != null && {hostname: hostnameOf(docker.hostname)}),
        ...(docker.uts != null && {uts: utsOf(docker.uts)}),
        ...(docker.shmSize != null && {shmSize: shmSizeOf(docker.shmSize)}),
    }
}

const publishOf = (input: unknown): string => {
    const publish = input ?? PUBLISH
    const match = typeof publish === "string" ? ADDRESS_PORT.exec(publish) : null
    // Docker refuses an address of the right characters that is none, such as 999.999.999.999.
    const address = match && (match[1] != null ? isIPv4(match[1]) : isIPv6(match[2]!))
    const port = Number(match?.[3])
    if (!address || port < 1 || port > 65535) throw new ConfigError(`config.docker.publish takes an address and a port, such as "${PUBLISH}": ${JSON.stringify(publish)}`)
    return publish as string
}

const hostnameOf = (input: unknown): string => {
    if (typeof input === "string" && HOSTNAME.test(input)) return input
    throw new ConfigError(`config.docker.hostname takes letters, digits, underscores and hyphens, joined by dots, up to 64 of them: ${JSON.stringify(input)}`)
}

const utsOf = (input: unknown): "host" => {
    if (input === "host") return input
    throw new ConfigError(`config.docker.uts takes "host" alone: ${JSON.stringify(input)}`)
}

const shmSizeOf = (input: unknown): string => {
    if (typeof input === "string" && SIZE.test(input)) return input
    throw new ConfigError(`config.docker.shmSize takes a size such as "512m" or "1g": ${JSON.stringify(input)}`)
}
