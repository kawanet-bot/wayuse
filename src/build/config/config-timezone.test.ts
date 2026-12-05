import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {ConfigError} from "./config-check.ts"
import {timezoneOf} from "./config-timezone.ts"

const TITLE = "build/config/config-timezone.test.ts"

describe(TITLE, () => {
    it("takes the time zone of the host, and Etc/UTC for one unknown", () => {
        assert.equal(timezoneOf(undefined, "Asia/Calcutta"), "Asia/Calcutta")
        assert.equal(timezoneOf("Asia/Tokyo", "Asia/Calcutta"), "Asia/Tokyo")
        // As Node.js names the host's for TZ="", for TZ=GMT and for TZ=UTC+3, given as they are or as the sample gives them.
        assert.equal(timezoneOf(undefined, "Etc/Unknown"), "Etc/UTC")
        assert.equal(timezoneOf("Etc/Unknown", "Asia/Calcutta"), "Etc/UTC")
        assert.equal(timezoneOf(undefined, "+00:00"), "Etc/UTC")
        assert.equal(timezoneOf("+00:00", "Asia/Calcutta"), "Etc/UTC")
        assert.equal(timezoneOf(undefined, undefined), "Etc/UTC")
        // An offset that is no alias is no name of zoneinfo either.
        assert.equal(timezoneOf(undefined, "+09:00"), "Etc/UTC")
        assert.throws(() => timezoneOf("+09:00", "Asia/Calcutta"), ConfigError)
        assert.equal(timezoneOf(undefined, "constructor"), "constructor")
    })
})
