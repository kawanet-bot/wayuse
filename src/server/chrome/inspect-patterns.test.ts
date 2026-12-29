import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {checkPatterns, urlMatcherOf} from "./inspect-patterns.ts"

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

    it("takes the patterns that can match", () => {
        const check = (name: Parameters<typeof checkPatterns>[0], patterns: string[]) => assert.equal(checkPatterns(name, patterns), patterns)
        check("url", ["*", "*.js", "*?next=1", "https://example.com/", "HTTP*"])
        check("header", ["*", "x-*", "Set-Cookie", "*-id", "3gpp-Sbi-*"])
        check("query", ["*", "", "?a", "a:b", "/"])
        check("req", ["*", "*/*", "image/*", "*json", "application/x-www-form-urlencoded"])
        check("res", ["*/json", "image*", "Text/HTML", "image/svg+xml"])
        check("res", [])
        assert.equal(checkPatterns("url", undefined), undefined)
        assert.equal(checkPatterns("url", null), undefined)
    })

    it("refuses a pattern that can match nothing", () => {
        const check = (name: Parameters<typeof checkPatterns>[0], patterns: string[]) => {
            for (const pattern of patterns) assert.throws(() => checkPatterns(name, ["*", pattern]), {status: 400, message: new RegExp(`^Invalid ${name}: `)}, pattern)
        }
        check("url", ["", "?next=1", "/login", ".js"])
        check("header", ["", ":path", "set-cookie:", "Cookie: a=1", "-id"])
        check("req", ["", "/", "/json", "application/", "json"])
        check("res", ["*/", "a/b/", "html", "+xml", "text/html; charset=utf-8", "text/html;", "*;*"])
        assert.throws(() => checkPatterns("url", ["/login"]), {message: "Invalid url: /login (write it like */login or https://example.com/*)"})
    })
})
