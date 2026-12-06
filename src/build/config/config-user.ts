// user of the configuration, which is the user the container runs as.

import type {WayuseClient} from "wayuse"
import {ConfigError, recordOf} from "./config-check.ts"

// The first uid that is no system user's, in the image as on most hosts.
const DEFAULT_UID = 1000

/**
 * The user of the configuration, or else the one that builds. host is that user's uid, which Windows does not have.
 */
export const userOf = (value: unknown, host: number | undefined): WayuseClient.Config["user"] => {
    const user = recordOf(value, "config.user", ["uid"])
    const uid = user.uid ?? Math.max(host ?? 0, DEFAULT_UID)
    if (Number.isSafeInteger(uid) && (uid as number) >= 1) return {uid: uid as number}
    throw new ConfigError(`config.user.uid must be an integer of 1 or more: ${JSON.stringify(uid)}`)
}
