import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {waitForLoad, withLoad} from "./chrome-wait.ts"

const TITLE = "server/chrome/chrome-wait.test.ts"

// Nothing listens there, so a connection would fail the test.
const NO_CHROME = "http://127.0.0.1:1"

describe(TITLE, () => {
    it("waits for a time without Chrome", async () => {
        const start = performance.now()
        await waitForLoad(NO_CHROME, "T", 50)
        // A timer may fire a little early by this clock.
        assert.ok(performance.now() - start >= 45)
    })

    it("waits for a time after the action, and resolves to its result", async () => {
        let ended = Infinity
        const action = async () => {
            ended = performance.now()
            return "result"
        }
        assert.equal(await withLoad(NO_CHROME, "T", 50, action), "result")
        assert.ok(performance.now() - ended >= 45)
    })
})
