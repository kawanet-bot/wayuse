// The part of Waybar's configuration that depends on the image. The rest is copied from assets/ as it is.

import type {WayuseClient} from "wayuse"
import {hasChrome} from "../config/features.ts"

type Resolved = WayuseClient.Config

export const WAYBAR_MODULES = "/etc/xdg/waybar/modules.json"

/**
 * /etc/xdg/waybar/modules.json, which has the items that the launcher shows.
 */
export const waybarModulesOf = (config: Resolved): string => {
    const items = ["image#terminal", "image#files", "image#editor"]
    if (hasChrome(config)) items.unshift("image#chrome")
    return JSON.stringify({"modules-center": items}, null, 2) + "\n"
}
