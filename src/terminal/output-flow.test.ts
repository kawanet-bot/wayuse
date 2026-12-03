import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {createOutputFlow} from "./output-flow.ts"

const TITLE = "terminal/output-flow.test.ts"

describe(TITLE, () => {
    const flowOf = () => {
        const calls: string[] = []
        const flow = createOutputFlow({high: 10, low: 4, pause: () => calls.push("pause"), resume: () => calls.push("resume")})
        return {calls, flow}
    }

    it("asks for a pause once the bytes waiting pass the high mark", () => {
        const {calls, flow} = flowOf()
        flow(10)
        assert.deepEqual(calls, [])
        flow(1)
        assert.deepEqual(calls, ["pause"])
        flow(6)
        assert.deepEqual(calls, ["pause"])
    })

    it("asks to go on once they are down to the low mark", () => {
        const {calls, flow} = flowOf()
        const small = flow(1)
        flow(4)
        const large = flow(6)
        small()
        assert.deepEqual(calls, ["pause"])
        large()
        assert.deepEqual(calls, ["pause", "resume"])
    })

    it("asks for a pause again when they pass the high mark again", () => {
        const {calls, flow} = flowOf()
        flow(11)()
        flow(11)
        assert.deepEqual(calls, ["pause", "resume", "pause"])
    })

    it("asks nothing of output written out as it comes", () => {
        const {calls, flow} = flowOf()
        for (let i = 0; i < 100; i++) flow(10)()
        assert.deepEqual(calls, [])
    })
})
