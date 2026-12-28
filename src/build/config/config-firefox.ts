// apps.firefox of the configuration, which installs Firefox in the image.

import type {WayuseBuild} from "@wayuse/build"
import type {WayuseClient} from "wayuse"
import {ConfigError, isRecord, recordOf} from "./config-check.ts"
import {checkScreen} from "./config-screen.ts"

// They skip the tour of the first start and the question about the default browser. Policies given in a configuration replace them.
export const DEFAULT_POLICIES: Record<string, unknown> = {DontCheckDefaultBrowser: true, UserMessaging: {SkipOnboarding: true}}

export const firefoxOf = (value: unknown, screen: WayuseClient.Config["screen"]): WayuseClient.FirefoxConfig => {
    const firefox = recordOf<WayuseBuild.FirefoxConfig>(value, "config.apps.firefox", ["policies"])
    checkScreen("config.apps.firefox", screen)

    // Firefox's own names and values, written to its file as given. Only Firefox can tell a wrong one.
    const policies = firefox.policies ?? DEFAULT_POLICIES
    if (!isRecord(policies)) throw new ConfigError("config.apps.firefox.policies must be an object")

    return {policies: {...policies}}
}
