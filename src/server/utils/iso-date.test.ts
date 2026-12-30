import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {isoDateOf} from "./iso-date.ts"

const TITLE = "server/utils/iso-date.test.ts"

describe(TITLE, () => {
    it("drops the fraction of a second", () => {
        assert.equal(isoDateOf(Date.UTC(2027, 0, 31, 9, 0, 0, 999)), "2027-01-31T09:00:00Z")
        assert.equal(isoDateOf(Date.UTC(2027, 0, 31, 9)), "2027-01-31T09:00:00Z")
    })
})
