import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {describe, it} from "node:test"
import {CLIENT_USAGE} from "./usage.ts"

const TITLE = "client/usage.test.ts"

describe(TITLE, () => {
    // The README shows what --help prints, and this fails when only one of the two is changed.
    it("is in the README as it is printed", () => {
        const readme = readFileSync(new URL("../../packages/wayuse/README.md", import.meta.url), "utf8")
        assert.equal(/```\n(Usage: [^`]*)```/.exec(readme)?.[1], CLIENT_USAGE)
    })
})
