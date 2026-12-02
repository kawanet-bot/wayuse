import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {describe, it} from "node:test"
import {SERVER_USAGE} from "./usage.ts"

const TITLE = "server/usage.test.ts"

describe(TITLE, () => {
    // The build writes the text into the README. The two ends are enough to tell that it still does.
    it("is in the README from its first line to its last", () => {
        const readme = readFileSync(new URL("../../packages/server/README.md", import.meta.url), "utf8")
        const lines = SERVER_USAGE.trimEnd().split("\n")
        assert.ok(readme.includes(`\`\`\`\n${lines[0]}\n`))
        assert.ok(readme.includes(`\n${lines.at(-1)}\n\`\`\``))
    })
})
