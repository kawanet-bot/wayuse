import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {MAX_OUTPUTS, outputsProblemOf} from "./outputs.ts"

const TITLE = "screen/outputs.test.ts"

describe(TITLE, () => {
    it("takes a number of screens the image lays out", () => {
        assert.equal(outputsProblemOf("N", 1), undefined)
        assert.equal(outputsProblemOf("N", MAX_OUTPUTS), undefined)
        assert.equal(outputsProblemOf("N", 0, 0), undefined)
    })

    it("refuses a number of screens the image does not lay out", () => {
        assert.equal(outputsProblemOf("N", 0), `N must be an integer from 1 to ${MAX_OUTPUTS}: 0`)
        assert.equal(outputsProblemOf("N", MAX_OUTPUTS + 1), `N must be an integer from 1 to ${MAX_OUTPUTS}: ${MAX_OUTPUTS + 1}`)
        assert.equal(outputsProblemOf("N", -1, 0), `N must be an integer from 0 to ${MAX_OUTPUTS}: -1`)
    })

    it("refuses what is not an integer", () => {
        assert.equal(outputsProblemOf("N", 1.5), `N must be an integer from 1 to ${MAX_OUTPUTS}: 1.5`)
        assert.equal(outputsProblemOf("N", "2"), `N must be an integer from 1 to ${MAX_OUTPUTS}: "2"`)
        assert.equal(outputsProblemOf("N", undefined), `N must be an integer from 1 to ${MAX_OUTPUTS}: undefined`)
    })
})
