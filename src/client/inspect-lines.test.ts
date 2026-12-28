import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {matcherOf} from "../utils/wildcard.ts"
import {blockOf, bodyBlockOf, headerLinesOf, isText, mediaTypeOf, queryLinesOf, requestLineOf, statusLineOf} from "./inspect-lines.ts"

const TITLE = "client/inspect-lines.test.ts"

describe(TITLE, () => {
    it("finds the media type without its charset", () => {
        assert.equal(mediaTypeOf({"Content-Type": "text/html; charset=utf-8"}), "text/html")
        assert.equal(mediaTypeOf({"content-type": "text/plain;charset=UTF-8"}), "text/plain")
        assert.equal(mediaTypeOf({}), "")
    })

    it("hides the query in the first line, and shows what is asked of it", () => {
        const url = "https://example.com/collect?en=page_view&dt=%E6%97%A5%E6%9C%AC"
        assert.equal(requestLineOf("GET", url), "GET https://example.com/collect?...")
        assert.equal(requestLineOf("GET", "https://example.com/"), "GET https://example.com/")
        assert.equal(requestLineOf("(start)", "https://example.com/#token=secret"), "(start) https://example.com/")
        assert.equal(requestLineOf("(start)", "https://example.com/?a=1#token=secret"), "(start) https://example.com/?...")
        assert.equal(requestLineOf("(start)", "https://example.com/#/page?token=secret"), "(start) https://example.com/")
        assert.deepEqual(queryLinesOf(url, matcherOf(["*"])), ["? en=page_view", "? dt=日本"])
        assert.deepEqual(queryLinesOf(url, matcherOf(["en"])), ["? en=page_view"])
    })

    it("shows the headers asked for, one line for each value", () => {
        const headers = {":path": "/", "set-cookie": "a=1; Path=/\nb=2", "location": "/home"}
        assert.deepEqual(headerLinesOf("<", headers, matcherOf(["Set-Cookie"])), ["< set-cookie: a=1; Path=/", "< set-cookie: b=2"])
        assert.equal(headerLinesOf(">", headers, matcherOf(["*"])).length, 3)
    })

    it("shows the status as curl does", () => {
        const response = {time: 0, status: 200, statusText: "OK", protocol: "http/1.1", headers: {}, cached: false}
        assert.equal(statusLineOf(response), "< HTTP/1.1 200 OK")
        assert.equal(statusLineOf({...response, cached: true}), "< HTTP/1.1 200 OK (cache)")
        assert.equal(statusLineOf({...response, statusText: "", protocol: "h2"}), "< HTTP/2 200")
        assert.equal(statusLineOf({...response, status: 304, headersText: "HTTP/1.1 304 Not Modified\r\netag: x\r\n\r\n"}), "< HTTP/1.1 304 Not Modified")
    })

    it("tells text from binary data", () => {
        assert.ok(isText(Buffer.from("日本語\r\n\ttext 😀")))
        assert.ok(isText(Buffer.alloc(0)))
        for (const byte of [0x00, 0x1b, 0x7f, 0xc0, 0xc1, 0xf5, 0xff]) assert.ok(!isText(Buffer.from([0x61, byte])), String(byte))
    })

    it("prints a text body on lines of its own, and tells the size of binary data", () => {
        assert.equal(bodyBlockOf(0, 7, "<", Buffer.from("日本語")), "日本語\n")
        assert.equal(bodyBlockOf(0, 7, "<", Buffer.from("a\nb\n")), "a\nb\n")
        assert.equal(bodyBlockOf(0, 7, "<", Buffer.alloc(0)), "")
        assert.equal(bodyBlockOf(0, 7, ">", Buffer.from([0, 1])), "1970-01-01T00:00:00.000Z 0007 > (binary 2 bytes)\n")
        assert.equal(bodyBlockOf(0, 7, "<", undefined), "1970-01-01T00:00:00.000Z 0007 < (no body)\n")
    })

    it("begins every line with the time and the number, and lets no control character through", () => {
        const time = Date.UTC(2026, 0, 2, 3, 4, 5, 60) / 1000
        assert.equal(blockOf(time, 7, ["? a=1", "? b=\x1b[2J\n"]), "2026-01-02T03:04:05.060Z 0007 ? a=1\n2026-01-02T03:04:05.060Z 0007 ? b=%1B[2J%0A\n")
    })
})
