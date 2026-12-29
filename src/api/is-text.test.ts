import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {isText} from "./is-text.ts"

const TITLE = "api/is-text.test.ts"

describe(TITLE, () => {
    it("tells text from binary data", () => {
        assert.ok(isText(Buffer.from("日本語\r\n\ttext 😀")))
        assert.ok(isText(Buffer.alloc(0)))
        for (const byte of [0x00, 0x1b, 0x7f, 0xc0, 0xc1, 0xf5, 0xff]) assert.ok(!isText(Buffer.from([0x61, byte])), String(byte))
    })
})
