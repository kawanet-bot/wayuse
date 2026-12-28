// apps.vscode of the configuration, which runs VS Code for the web on a port of its own.

import type {WayuseBuild} from "@wayuse/build"
import type {WayuseClient} from "wayuse"
import {ConfigError, recordOf} from "./config-check.ts"

export const vscodeOf = (value: unknown, config: Partial<WayuseClient.Config>): WayuseClient.VscodeConfig => {
    recordOf<WayuseBuild.VscodeConfig>(value, "config.apps.vscode", [])

    // A browser gets into VS Code by a page of the console, which has the token.
    if (!config.console) throw new ConfigError("config.console is false, and config.apps.vscode is set. A browser signs in to VS Code through the console. Leave one of them out.")

    return {}
}
