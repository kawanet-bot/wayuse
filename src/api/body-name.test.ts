import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {bodyNameOf} from "./body-name.ts"

const TITLE = "api/body-name.test.ts"

const TEXT = Buffer.from("a=1&b=2")
const BINARY = Buffer.from([0x89, 0x50, 0x00])

describe(TITLE, () => {
    const url = "https://example.com/api/login?"
    const request = {method: "POST", url, headers: []}

    it("names the body of a request by its number", () => {
        assert.equal(bodyNameOf({time: 0, no: 3, request, contentType: "application/json"}, TEXT, url), "0003.json")
        assert.equal(bodyNameOf({time: 0, no: 12345, request, contentType: "application/zip"}, BINARY), "12345.zip")
    })

    it("adds the name of the URL for a response", () => {
        assert.equal(bodyNameOf({time: 0, no: 3, contentType: "image/jpeg"}, BINARY, url), "0003-login.jpeg")
        assert.equal(bodyNameOf({time: 0, no: 3, contentType: "image/jpeg"}, BINARY), "0003.jpeg")
    })

    it("tells text from binary data where the type names no extension", () => {
        assert.equal(bodyNameOf({time: 0, no: 3, request, contentType: "application/x-www-form-urlencoded"}, TEXT), "0003.txt")
        assert.equal(bodyNameOf({time: 0, no: 3, contentType: "application/octet-stream"}, BINARY, url), "0003-login.bin")
        assert.equal(bodyNameOf({time: 0, no: 3}, BINARY, url), "0003-login.bin")
    })
})
