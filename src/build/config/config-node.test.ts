import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {ConfigError} from "./config-check.ts"
import {nodeOf} from "./config-node.ts"

const TITLE = "build/config/config-node.test.ts"

describe(TITLE, () => {
    it("takes a full version, and none", () => {
        assert.deepEqual(nodeOf({version: "24.11.1"}), {version: "24.11.1"})
        assert.deepEqual(nodeOf({version: "none"}), {version: "none"})
    })

    it("refuses what is neither", () => {
        for (const version of ["", "24", "latest", "None", "none ", 24]) {
            assert.throws(() => nodeOf({version}), ConfigError)
        }
    })
})
