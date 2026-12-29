import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {onNpxExit} from "./npx-exit.ts"

const TITLE = "client/npx-exit.test.ts"

describe(TITLE, () => {
    const watch = (env: Record<string, string>) => {
        const state = {parent: 10, calls: 0}
        const stop = onNpxExit(env, () => state.calls++, () => state.parent)
        return {state, stop}
    }

    it("calls back once the parent is another, under npx alone", t => {
        t.mock.timers.enable({apis: ["setInterval"]})
        const npx = watch({npm_command: "exec"})
        const other = watch({npm_command: "run-script"})
        t.mock.timers.tick(5000)
        assert.equal(npx.state.calls, 0)
        npx.state.parent = other.state.parent = 1
        t.mock.timers.tick(5000)
        assert.deepEqual([npx.state.calls, other.state.calls], [1, 0])
    })

    it("does not call back after it has stopped", t => {
        t.mock.timers.enable({apis: ["setInterval"]})
        const {state, stop} = watch({npm_command: "exec"})
        stop()
        state.parent = 1
        t.mock.timers.tick(5000)
        assert.equal(state.calls, 0)
    })
})
