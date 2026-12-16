// devcontainer of the configuration, which is written into devcontainer.json as it is.

import type {WayuseBuild} from "@wayuse/build"
import {ConfigError, isRecord} from "./config-check.ts"

type Input = WayuseBuild.Config

/**
 * The properties to write. The editor that reads the file checks them, and the resolved configuration does not have them.
 */
export const devcontainerOptionsOf = (input: Input): Record<string, unknown> | undefined => {
    const given = isRecord(input) ? input.devcontainer : undefined
    if (given == null) return undefined
    if (!isRecord(given)) throw new ConfigError("config.devcontainer must be an object")
    return {...given}
}
