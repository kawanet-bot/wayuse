// docker of the configuration, which says how compose.yml and docker-run.sh run the image. The image has none of it.

import type {WayuseBuild} from "@wayuse/build"
import {DEFAULT_PORTS} from "../compose.ts"
import type {DockerOptions} from "../dockerfile.ts"
import {ConfigError, isRecord, recordOf} from "./config-check.ts"

// The characters of Docker's syntax for a port, which the generated files quote as they are. Docker checks the syntax itself.
const PORT_CHARS = /^[0-9A-Za-z.:\[\]\/-]+$/

// A unit is required, as a number alone would be bytes.
const SIZE = /^[1-9]\d*[kmg]$/

// Docker itself checks the length alone.
const HOSTNAME = /^(?=.{1,64}$)[A-Za-z0-9_](?:[A-Za-z0-9_-]*[A-Za-z0-9_])?(?:\.[A-Za-z0-9_](?:[A-Za-z0-9_-]*[A-Za-z0-9_])?)*$/

/**
 * How the host runs the image. It is the host's, and the resolved configuration does not have it.
 */
export const dockerOf = (input: WayuseBuild.Config): DockerOptions => {
    const docker = recordOf<WayuseBuild.DockerConfig>(isRecord(input) ? input.docker : undefined, "config.docker", ["ports", "hostname", "uts", "shmSize"])
    // Docker refuses the two together.
    if (docker.hostname != null && docker.uts != null) throw new ConfigError("config.docker.hostname and config.docker.uts do not go together")
    return {
        ports: portsOf(docker.ports),
        ...(docker.hostname != null && {hostname: hostnameOf(docker.hostname)}),
        ...(docker.uts != null && {uts: utsOf(docker.uts)}),
        ...(docker.shmSize != null && {shmSize: shmSizeOf(docker.shmSize)}),
    }
}

const portsOf = (input: unknown): string[] => {
    const ports = input ?? DEFAULT_PORTS
    if (Array.isArray(ports) && ports.every(port => typeof port === "string" && PORT_CHARS.test(port))) return ports
    throw new ConfigError(`config.docker.ports takes a list of ports as docker run -p takes them, such as ${JSON.stringify(DEFAULT_PORTS)}: ${JSON.stringify(ports)}`)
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
