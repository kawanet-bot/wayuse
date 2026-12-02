import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {describe, it} from "node:test"
import {BUILD_USAGE} from "./usage.ts"

const TITLE = "build/usage.test.ts"

describe(TITLE, () => {
    // The README shows what --help prints, and the build writes it there.
    it("is in the README as it is printed", () => {
        const readme = readFileSync(new URL("../../packages/build/README.md", import.meta.url), "utf8")
        assert.ok(readme.includes(`\`\`\`\n${BUILD_USAGE}\`\`\``))
    })
})
