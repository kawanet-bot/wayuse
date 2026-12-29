// The files that an image has only with their feature. A directory stands for every file below it.

import type {WayuseClient} from "wayuse"
import {hasApiTools, hasDesktop, hasOpencode, hasRun, hasScreen, hasSsh, hasVscode} from "../config/features.ts"

type Resolved = WayuseClient.Config
type Parts = Record<string, (config: Resolved) => boolean>

// The pages of both applications load it.
const hasAppEntry = (config: Resolved): boolean => hasOpencode(config) || hasVscode(config)

// By the path under rootfs/.
export const ROOT_PARTS: Parts = {
    // An image without the desktop or a screen may have settings of its own there.
    "etc/glib-2.0": hasDesktop,
    "etc/xdg/Thunar": hasDesktop,
    "etc/xdg/gtk-3.0": hasScreen,
    "etc/xdg/waybar": hasDesktop,
    "etc/xdg/xfce4": hasDesktop,
    "opt/wayuse/bin/ssh-session.sh": hasSsh,
    "opt/wayuse/bin/wayvnc-one.sh": hasScreen,
    "opt/wayuse/service.d/dbus-start.sh": hasScreen,
}

// By the path under console/.
export const CONSOLE_PARTS: Parts = {
    "api": hasApiTools,
    "js/api.js": hasApiTools,
    "monitor": hasScreen,
    "js/monitor.js": hasScreen,
    "clipboard": hasScreen,
    "js/clipboard.js": hasScreen,
    "desktop": hasScreen,
    "js/vnc.js": hasScreen,
    "css/vnc.css": hasScreen,
    "vendor/novnc.js": hasScreen,
    "terminal": hasRun,
    "js/terminal.js": hasRun,
    "css/terminal.css": hasRun,
    "vendor/xterm.js": hasRun,
    "vendor/xterm-addon-fit.js": hasRun,
    "vendor/xterm.css": hasRun,
    "opencode": hasOpencode,
    "js/opencode.js": hasOpencode,
    "vscode": hasVscode,
    "js/vscode.js": hasVscode,
    "js/app-entry.js": hasAppEntry,
}

/**
 * Whether the image has the file or the directory. One that is not listed is in every image.
 */
export const hasPart = (config: Resolved, parts: Parts, path: string): boolean =>
    Object.entries(parts).every(([part, test]) => (path !== part && !path.startsWith(`${part}/`)) || test(config))
