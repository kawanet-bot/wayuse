// The part of Waybar's configuration that depends on the image. It includes the rest, which is copied from rootfs/ as it is.

import type {WayuseClient} from "wayuse"
import {hasChrome, hasFirefox} from "../config/features.ts"

type Resolved = WayuseClient.Config

const WAYBAR = "/etc/xdg/waybar"

export const WAYBAR_CONFIG = `${WAYBAR}/config.jsonc`

/**
 * /etc/xdg/waybar/config.jsonc, which names the items that the launcher shows.
 */
export const waybarConfigOf = (config: Resolved): string => {
    const include = [`${WAYBAR}/config-base.jsonc`, `${WAYBAR}/config-desktop.jsonc`]
    const browsers: string[] = []
    if (hasChrome(config)) {
        const {channel} = config.apps.chrome
        include.push(`${WAYBAR}/config-chrome.jsonc`)
        browsers.push(channel === "stable" ? "image#chrome" : `image#chrome-${channel}`)
    }
    if (hasFirefox(config)) {
        include.push(`${WAYBAR}/config-firefox.jsonc`)
        browsers.push("image#firefox")
    }
    const items = [...browsers, "image#terminal", "image#files", "image#editor"]
    return JSON.stringify({include, "modules-center": items}, null, 2) + "\n"
}
