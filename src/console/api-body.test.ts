import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {bodyFileOf} from "./api-body.ts"

const TITLE = "console/api-body.test.ts"

const TEXT = Buffer.from("<p>日本語</p>")
const BINARY = Buffer.from([0x89, 0x50, 0x00])

describe(TITLE, () => {
    const fileOf = (contentType: string | undefined, bytes: Uint8Array) => bodyFileOf({time: 0, no: 3, contentType}, bytes)

    it("opens JSON as it is, and any other text as plain text", () => {
        for (const type of ["application/json", "Application/JSON; charset=utf-8", "application/problem+json"]) {
            assert.deepEqual(fileOf(type, TEXT), {type: "application/json"}, type)
        }
        for (const type of ["text/html", "image/svg+xml", "application/xhtml+xml", "text/plain; charset=shift_jis", "image/png", "application/x-www-form-urlencoded", undefined]) {
            assert.deepEqual(fileOf(type, TEXT), {type: "text/plain; charset=utf-8"}, type)
        }
    })

    it("opens a picture that a browser shows, and downloads any other", () => {
        assert.deepEqual(fileOf("image/png", BINARY), {type: "image/png"})
        assert.deepEqual(fileOf("image/jpeg; q=1", BINARY), {type: "image/jpeg"})
        assert.equal(fileOf("image/tiff", BINARY).download, "0003-response.tiff")
        // One in UTF-16 is not text.
        for (const type of ["image/svg+xml", "image/x+xml", "image/png, text/html", "image/png\ntext/html"]) {
            assert.equal(fileOf(type, BINARY).type, "application/octet-stream", type)
        }
    })

    it("downloads the rest, by the number of the request", () => {
        assert.deepEqual(fileOf("font/woff2", BINARY), {type: "application/octet-stream", download: "0003-response.woff2"})
        assert.equal(fileOf("text/html", BINARY).download, "0003-response.html")
        assert.equal(fileOf("application/octet-stream", BINARY).download, "0003-response.bin")
        assert.equal(fileOf(undefined, BINARY).download, "0003-response.bin")
        const request = {method: "POST", url: "https://example.com/", headers: []}
        assert.equal(bodyFileOf({time: 0, no: 12345, request, contentType: "application/zip"}, BINARY).download, "12345-request.zip")
    })
})
