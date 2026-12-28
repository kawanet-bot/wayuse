import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {matcherOf} from "./wildcard.ts"

const TITLE = "utils/wildcard.test.ts"

describe(TITLE, () => {
    it("matches the whole text, in any case", () => {
        const matches = matcherOf(["content-type"])
        assert.ok(matches("Content-Type"))
        assert.ok(!matches("x-content-type"))
        assert.ok(!matches("content-type-options"))
    })

    it("takes * for any characters, or for none", () => {
        const matches = matcherOf(["*/api/*.js"])
        assert.ok(matches("https://example.com/api/v1/a.js"))
        assert.ok(matches("/api/.js"))
        assert.ok(!matches("https://example.com/api/a.json"))
        assert.ok(matcherOf(["*"])(""))
        assert.ok(matcherOf(["a*b"])("a\nb"), "a line break is a character too")
    })

    it("takes the parts in their order, none of them over another", () => {
        assert.ok(matcherOf(["ab*ba"])("abba"))
        assert.ok(!matcherOf(["ab*ba"])("aba"))
        assert.ok(matcherOf(["a*b*a"])("a-b-a"))
        assert.ok(!matcherOf(["a*b*a"])("ab"))
        assert.ok(!matcherOf(["*a*b*"])("ba"))
        assert.ok(matcherOf(["*a*a"])("aa"))
        assert.ok(!matcherOf(["*a*a"])("a"))
        assert.ok(matcherOf(["a**b"])("ab"))
    })

    it("gives up at once on a long text", () => {
        assert.ok(!matcherOf(["*a*a*a*a*a*b"])("a=1&".repeat(5000)))
    })

    it("takes every other character as it is", () => {
        for (const char of "\\^$.|?+()[]{}/-") {
            const matches = matcherOf([`a${char}b*`])
            assert.ok(matches(`a${char}bc`), char)
            assert.ok(!matches("aXbc"), char)
            assert.ok(!matches("abc"), char)
        }
    })

    it("matches with any one of the patterns, and with none of them nothing", () => {
        const matches = matcherOf(["text/*", "application/json"])
        assert.ok(matches("text/html"))
        assert.ok(matches("application/json"))
        assert.ok(!matches("image/png"))
        assert.ok(!matcherOf([])(""))
    })
})
