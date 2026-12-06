import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {ConfigError} from "./config-check.ts"
import {userOf} from "./config-user.ts"

const TITLE = "build/config/config-user.test.ts"

describe(TITLE, () => {
    it("takes the uid of the user that builds, and 1000 for one below it", () => {
        assert.deepEqual(userOf(undefined, 1001), {uid: 1001})
        assert.deepEqual(userOf({}, 1234567), {uid: 1234567})
        assert.deepEqual(userOf(undefined, 1000), {uid: 1000})
        // root, a user of macOS, and Windows, which has no uid.
        assert.deepEqual(userOf(undefined, 0), {uid: 1000})
        assert.deepEqual(userOf(undefined, 501), {uid: 1000})
        assert.deepEqual(userOf(undefined, undefined), {uid: 1000})
    })

    it("takes user.uid as given, one below 1000 too", () => {
        assert.deepEqual(userOf({uid: 2000}, 1001), {uid: 2000})
        assert.deepEqual(userOf({uid: 501}, 1001), {uid: 501})
        assert.deepEqual(userOf({uid: 1}, undefined), {uid: 1})
    })

    it("refuses a uid that is not a number a Dockerfile could carry", () => {
        const refused: [string, unknown][] = [
            ["root", 0],
            ["a negative one", -1],
            ["a fraction", 1000.5],
            ["a string", "1000"],
            ["one too large to write in digits", 1e21],
            ["no number", NaN],
        ]
        for (const [name, uid] of refused) {
            assert.throws(() => userOf({uid}, 1001), ConfigError, name)
        }
        assert.throws(() => userOf({gid: 1000}, 1001), ConfigError)
        assert.throws(() => userOf(1000, 1001), ConfigError)
    })
})
