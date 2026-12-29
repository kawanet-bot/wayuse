import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {matcherOf} from "../../utils/wildcard.ts"
import {contentTypeOf, headersOf, mediaTypeOf, statusTextOf, urlOf} from "./inspect-run.ts"

const TITLE = "server/chrome/inspect-run.test.ts"

describe(TITLE, () => {
    it("finds the media type without its charset", () => {
        assert.equal(mediaTypeOf(contentTypeOf({"Content-Type": "text/html; charset=utf-8"})), "text/html")
        assert.equal(mediaTypeOf(contentTypeOf({"content-type": "text/plain;charset=UTF-8"})), "text/plain")
        assert.equal(mediaTypeOf(contentTypeOf({})), "")
        assert.equal(contentTypeOf({"content-type": ""}), undefined)
    })

    it("takes the headers asked for, one for each value", () => {
        const headers = {":path": "/", "set-cookie": "a=1; Path=/\nb=2", "location": "/home"}
        assert.deepEqual(headersOf(headers, matcherOf(["Set-Cookie"])), [["set-cookie", "a=1; Path=/"], ["set-cookie", "b=2"]])
        assert.equal(headersOf(headers, matcherOf(["*"])).length, 3)
    })

    it("ends a URL at its question mark, and has a query only where something comes after it", () => {
        const none = matcherOf([])
        const home = "https://example.com/home"
        assert.deepEqual(urlOf(home, none), {url: home})
        assert.deepEqual(urlOf(`${home}?`, none), {url: `${home}?`})
        for (const query of ["token=secret", "secret", "&", "{%22token%22:%22secret%22}"]) {
            assert.deepEqual(urlOf(`${home}?${query}`, none), {url: `${home}?`, query: []}, query)
        }
    })

    it("takes the parameters asked for as they are decoded, one for each value", () => {
        const url = "https://example.com/?id=1&lang=%E6%97%A5+%E6%9C%AC&id=2&ID=3&next=?a=b"
        assert.deepEqual(urlOf(url, matcherOf(["id"])).query, [["id", "1"], ["id", "2"], ["ID", "3"]])
        assert.deepEqual(urlOf(url, matcherOf(["l*", "next"])).query, [["lang", "日 本"], ["next", "?a=b"]])
        assert.deepEqual(urlOf("https://example.com/??a=1", matcherOf(["*"])).query, [["?a", "1"]])
    })

    it("takes the text of the status from the head that came", () => {
        assert.equal(statusTextOf({statusText: "OK", headersText: "HTTP/1.1 304 Not Modified\r\netag: x\r\n\r\n"}), "Not Modified")
        assert.equal(statusTextOf({statusText: "OK", headersText: "HTTP/1.1 200\r\n\r\n"}), "")
        assert.equal(statusTextOf({statusText: "OK"}), "OK")
    })
})
