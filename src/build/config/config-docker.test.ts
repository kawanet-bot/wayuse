import type {WayuseBuild} from "@wayuse/build"
import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {ConfigError} from "./config-check.ts"
import {dockerPublishOf} from "./config-docker.ts"

const TITLE = "build/config/config-docker.test.ts"

describe(TITLE, () => {
    it("publishes on this host alone unless docker.publish says otherwise", () => {
        assert.equal(dockerPublishOf({}), "127.0.0.1:9580")
        assert.equal(dockerPublishOf({docker: {}}), "127.0.0.1:9580")
        assert.equal(dockerPublishOf({docker: {publish: "0.0.0.0:9580"}}), "0.0.0.0:9580")
        assert.equal(dockerPublishOf({docker: {publish: "192.168.1.10:19580"}}), "192.168.1.10:19580")
        assert.equal(dockerPublishOf({docker: {publish: "[::1]:9580"}}), "[::1]:9580")
    })

    it("refuses what is not an address and a port", () => {
        const refused: [string, unknown][] = [
            ["a port alone", "9580"],
            ["an address alone", "127.0.0.1"],
            ["a host name", "localhost:9580"],
            ["an IPv6 address without brackets", "::1:9580"],
            ["an IPv4 address out of range", "999.999.999.999:9580"],
            ["an IPv4 address of three parts", "127.0.1:9580"],
            ["an IPv6 address that is none", "[::::]:9580"],
            ["an IPv4 address in brackets", "[127.0.0.1]:9580"],
            ["port 0", "127.0.0.1:0"],
            ["a port too large", "127.0.0.1:65536"],
            ["shell syntax", "127.0.0.1:9580; id"],
            ["a quote", "127.0.0.1:9580\""],
            ["a number", 9580],
        ]
        for (const [name, publish] of refused) {
            assert.throws(() => dockerPublishOf({docker: {publish}} as WayuseBuild.Config), ConfigError, name)
        }
        assert.throws(() => dockerPublishOf({docker: {port: 9580}} as WayuseBuild.Config), ConfigError)
    })
})
