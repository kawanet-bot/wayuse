// The part of Waybar's configuration that depends on the image. It includes the rest, which is copied from assets/ as it is.

import type {WayuseClient} from "wayuse"
import {hasChrome} from "../config/features.ts"

type Resolved = WayuseClient.Config

const WAYBAR = "/etc/xdg/waybar"

export const WAYBAR_CONFIG = `${WAYBAR}/config.jsonc`

/**
 * /etc/xdg/waybar/config.jsonc, which names the items that the launcher shows.
 */
export const waybarConfigOf = (config: Resolved): string => {
    const include = [`${WAYBAR}/config-base.jsonc`, `${WAYBAR}/config-desktop.jsonc`]
    const items = ["image#terminal", "image#files", "image#editor"]
    if (hasChrome(config)) {
        const {channel} = config.apps.chrome
        include.push(`${WAYBAR}/config-chrome.jsonc`)
        items.unshift(channel === "stable" ? "image#chrome" : `image#chrome-${channel}`)
    }
    return JSON.stringify({include, "modules-center": items}, null, 2) + "\n"
}
