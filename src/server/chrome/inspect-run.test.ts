import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {matcherOf} from "../../utils/wildcard.ts"
import {headersOf, mediaTypeOf, statusTextOf} from "./inspect-run.ts"

const TITLE = "server/chrome/inspect-run.test.ts"

describe(TITLE, () => {
    it("finds the media type without its charset", () => {
        assert.equal(mediaTypeOf({"Content-Type": "text/html; charset=utf-8"}), "text/html")
        assert.equal(mediaTypeOf({"content-type": "text/plain;charset=UTF-8"}), "text/plain")
        assert.equal(mediaTypeOf({}), "")
    })

    it("takes the headers asked for, one for each value", () => {
        const headers = {":path": "/", "set-cookie": "a=1; Path=/\nb=2", "location": "/home"}
        assert.deepEqual(headersOf(headers, matcherOf(["Set-Cookie"])), [["set-cookie", "a=1; Path=/"], ["set-cookie", "b=2"]])
        assert.equal(headersOf(headers, matcherOf(["*"])).length, 3)
    })

    it("takes the text of the status from the head that came", () => {
        assert.equal(statusTextOf({statusText: "OK", headersText: "HTTP/1.1 304 Not Modified\r\netag: x\r\n\r\n"}), "Not Modified")
        assert.equal(statusTextOf({statusText: "OK", headersText: "HTTP/1.1 200\r\n\r\n"}), "")
        assert.equal(statusTextOf({statusText: "OK"}), "OK")
    })
})
