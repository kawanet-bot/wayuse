import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {terminalProblemOf} from "./terminal-problem.ts"

const TITLE = "terminal/terminal-problem.test.ts"

describe(TITLE, () => {
    it("lets an image that checks tokens have a terminal", () => {
        assert.equal(terminalProblemOf({auth: {audience: "wayuse"}, terminal: {shell: "/usr/bin/bash"}}), undefined)
        assert.equal(terminalProblemOf({auth: {audience: "wayuse"}}), undefined)
    })

    it("lets an image that checks no token go without a terminal", () => {
        assert.equal(terminalProblemOf({auth: false}), undefined)
    })

    it("refuses a terminal in an image that checks no token", () => {
        assert.match(terminalProblemOf({auth: false, terminal: {shell: "/usr/bin/bash"}})!, /^config\.auth is false, and config\.terminal is set\. /)
    })
})
