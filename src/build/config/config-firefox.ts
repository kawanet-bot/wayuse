// apps.firefox of the configuration, which installs Firefox in the image.

import type {WayuseBuild} from "@wayuse/build"
import type {WayuseClient} from "wayuse"
import {recordOf} from "./config-check.ts"

export const firefoxOf = (value: unknown): WayuseClient.FirefoxConfig => {
    recordOf<WayuseBuild.FirefoxConfig>(value, "config.apps.firefox", [])

    return {}
}
