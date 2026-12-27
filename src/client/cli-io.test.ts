import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {type CLIIO, type Output, extendIO} from "./cli-io.ts"

const TITLE = "client/cli-io.test.ts"

const outputOf = (): Output => ({write: () => true})

describe(TITLE, () => {
    it("replaces a field that has a getter", () => {
        const stderr = outputOf()
        const io: CLIIO = {
            env: {},
            get stdout() {
                return assert.fail("unexpected read")
            },
            get stderr() {
                return stderr
            },
        }
        const stdout = outputOf()
        const extended = extendIO(io, {stdout})
        assert.equal(extended.stdout, stdout)
        assert.equal(extended.stderr, stderr)
    })
})
