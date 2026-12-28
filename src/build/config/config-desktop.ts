// apps.desktop of the configuration, which puts a launcher and its applications on every screen.

import type {WayuseBuild} from "@wayuse/build"
import type {WayuseClient} from "wayuse"
import {recordOf} from "./config-check.ts"
import {checkScreen} from "./config-screen.ts"

export const desktopOf = (value: unknown, screen: WayuseClient.Config["screen"]): WayuseClient.DesktopConfig => {
    recordOf<WayuseBuild.DesktopConfig>(value, "config.apps.desktop", [])
    checkScreen("config.apps.desktop", screen)

    return {}
}
