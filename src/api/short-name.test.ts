import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {shortNameOf} from "./short-name.ts"

const TITLE = "api/short-name.test.ts"

describe(TITLE, () => {
    const check = (urls: Record<string, string>) => {
        for (const [url, name] of Object.entries(urls)) assert.equal(shortNameOf(url), name, url)
    }

    it("takes the last part of the path, without its extension", () => check({
        "https://example.com/api/login": "login",
        "https://example.com/img/photo.jpg": "photo",
        "https://example.com/js/app.min.js": "app.min",
        "https://example.com/v1.2": "v1.2",
        "https://example.com/.env": ".env",
        "https://example.com/jp/": "jp",
    }))

    it("leaves out the query and the fragment", () => check({
        "https://example.com/login?": "login",
        "https://example.com/photo.jpg?next=/home.html": "photo",
        "https://example.com/photo.jpg#/home.html": "photo",
    }))

    it("takes the host for a URL without a path", () => check({
        "https://example.com": "example.com",
        "https://example.com/": "example.com",
        "https://example.com/?q=1": "example.com",
        "http://localhost:9580/": "localhost_9580",
    }))

    it("has ASCII letters, digits and a few signs alone", () => check({
        "https://example.com/my%20file.pdf": "my_file",
        "https://example.com/react@18.2.0": "react_18.2.0",
        "https://example.com/100%off": "100_off",
        "https://example.com/a%2F..%2F..%2Fpasswd": "a_.._.._passwd",
        "https://example.com/a%00%0A%5Cb": "a_b",
    }))

    it("begins and ends with no underscore, and passes over a part that has nothing else", () => check({
        "https://example.com/__init__.py": "init",
        "https://example.com/%E5%A0%B1%E5%91%8A_2026.pdf": "2026",
        "https://example.com/wiki/%E6%97%A5%E6%9C%AC": "wiki",
        "https://example.com/wiki/日本": "wiki",
        "https://example.com/a/..": "a",
        "https://example.com/a/-": "a",
    }))

    it("cuts a long host, as there is nothing before it", () => check({
        "https://my-bucket.s3.ap-northeast-1.amazonaws.com/": "my-bucket.s3.ap-northeast-1.amazona",
        "https://my-bucket.s3.ap-northeast-1.amazonaws.com/fff1090c-f8c6-47cc-99d8-6f5ad1010506": "my-bucket.s3.ap-northeast-1.amazona",
        "https://my-bucket.s3.ap-northeast-1.amazonaws.com/a.json": "a",
    }))

    it("passes over a long part", () => {
        const long = "x".repeat(36)
        assert.equal(shortNameOf(`https://example.com/a/${long.slice(1)}`), long.slice(1))
        assert.equal(shortNameOf(`https://example.com/a/${long}`), "a")
        assert.equal(shortNameOf(`https://example.com/a/${long}`, 36), long)
        assert.equal(shortNameOf("https://example.com/user/fff1090c-f8c6-47cc-99d8-6f5ad1010506"), "user")
        assert.equal(shortNameOf(""), undefined)
    })

    it("reads a long run of underscores in no time", () => {
        assert.equal(shortNameOf(`https://example.com/a/${"_".repeat(200000)}-${"x".repeat(36)}`), "a")
    })
})
