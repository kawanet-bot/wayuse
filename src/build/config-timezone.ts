// timezone of the configuration, which is the time zone of the whole container.

import {stringOf} from "./config-check.ts"

// It ends up in a Dockerfile, so it takes only what its syntax allows.
const TIMEZONE = /^[A-Za-z0-9_+-]+(\/[A-Za-z0-9_+-]+)*$/

// Names ICU gives that no zoneinfo has: Etc/Unknown for a host with none, and +00:00 for TZ=GMT.
const TIMEZONE_ALIASES: Record<string, string> = {
    "Etc/Unknown": "Etc/UTC",
    "+00:00": "Etc/UTC",
}

const aliasOf = (zone: unknown): unknown => typeof zone === "string" && Object.hasOwn(TIMEZONE_ALIASES, zone) ? TIMEZONE_ALIASES[zone] : zone

/**
 * The time zone of the configuration, or else the one of the host. Node.js names the host's not at all for TZ=UTC+3.
 */
export const timezoneOf = (value: unknown, host: string | undefined): string => {
    const zone = aliasOf(host)
    return stringOf(aliasOf(value), "config.timezone", TIMEZONE, typeof zone === "string" && TIMEZONE.test(zone) ? zone : "Etc/UTC")
}
