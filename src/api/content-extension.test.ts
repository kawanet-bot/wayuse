import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {extensionOf} from "./content-extension.ts"

const TITLE = "api/content-extension.test.ts"

describe(TITLE, () => {
    const check = (types: Record<string, string>) => {
        for (const [type, extension] of Object.entries(types)) assert.equal(extensionOf(type), extension, type)
    }

    it("takes the last word of the type", () => check({
        "application/json": "json",
        "application/pdf": "pdf",
        "application/zip": "zip",
        "font/woff2": "woff2",
        "image/jpeg": "jpeg",
        "text/html": "html",
    }))

    it("takes the word after a plus sign", () => check({
        "application/problem+json": "json",
        "application/xhtml+xml": "xml",
    }))

    it("knows the types that end in another word", () => check({
        "text/plain": "txt",
        "application/javascript": "js",
        "application/x-javascript": "js",
        "text/javascript": "js",
        "image/svg+xml": "svg",
        "image/x-icon": "ico",
        "image/vnd.microsoft.icon": "ico",
    }))

    it("reads neither the parameters nor the case", () => check({
        "Text/HTML; charset=utf-8": "html",
        "text/plain;charset=UTF-8": "txt",
        " image/png ; q=1": "png",
    }))

    it("has none for a type that names none", () => {
        for (const type of ["", "json", "application/octet-stream", "application/x-www-form-urlencoded", "text/notjavascript", "image/", "image/..", "image/a\0b"]) {
            assert.equal(extensionOf(type), undefined, type)
        }
    })
})
