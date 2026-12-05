// docker of the configuration, which says how compose.yml and docker-run.sh run the image. The image has none of it.

import type {WayuseBuild} from "@wayuse/build"
import {PUBLISH} from "../compose.ts"
import {ConfigError, isRecord, recordOf} from "./config-check.ts"

// An IPv4 address, or an IPv6 one in brackets, then a port. A port alone would publish on every address of the host.
const ADDRESS_PORT = /^(\d{1,3}(\.\d{1,3}){3}|\[[0-9A-Fa-f:.]+\]):(\d{1,5})$/

/**
 * Where the host publishes the port of the server. It is the host's, and the resolved configuration does not have it.
 */
export const dockerPublishOf = (input: WayuseBuild.Config): string => {
    const docker = recordOf(isRecord(input) ? input.docker : undefined, "config.docker", ["publish"])
    const publish = docker.publish ?? PUBLISH
    const match = typeof publish === "string" ? ADDRESS_PORT.exec(publish) : null
    const port = Number(match?.[3])
    if (!match || port < 1 || port > 65535) throw new ConfigError(`config.docker.publish takes an address and a port, such as "${PUBLISH}": ${JSON.stringify(publish)}`)
    return publish as string
}
