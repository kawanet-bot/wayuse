import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {urlMatcherOf} from "./inspect-patterns.ts"

const TITLE = "server/chrome/inspect-patterns.test.ts"

describe(TITLE, () => {
    const HOME = "https://example.com/"
    const LOGIN = "https://example.com/login"
    const NEXT = "https://example.com/login?next=/app.js"
    const SCRIPT = "https://example.com/app.js?v=1"
    const find = (...patterns: string[]) => [HOME, LOGIN, NEXT, SCRIPT].filter(urlMatcherOf(patterns))

    it("leaves out the query for a pattern without a question mark", () => {
        assert.deepEqual(find("*"), [HOME, LOGIN, NEXT, SCRIPT])
        assert.deepEqual(find("*/login"), [LOGIN, NEXT])
        assert.deepEqual(find("*.js"), [SCRIPT])
        assert.deepEqual(find("*next*"), [])
        assert.deepEqual(find(HOME), [HOME])
    })

    it("compares the query too for a pattern with a question mark", () => {
        assert.deepEqual(find("*/login?*"), [NEXT])
        assert.deepEqual(find("*?*.js"), [NEXT])
        assert.deepEqual(find("*/login?"), [])
    })

    it("takes each pattern by itself", () => {
        assert.deepEqual(find("*.js", "*?next=*"), [NEXT, SCRIPT])
        assert.deepEqual(find(), [])
    })
})
