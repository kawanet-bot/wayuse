import type {WayuseBuild} from "@wayuse/build"
import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {ConfigError} from "./config-check.ts"
import {dockerOf} from "./config-docker.ts"

const TITLE = "build/config/config-docker.test.ts"

describe(TITLE, () => {
    it("publishes on this host alone unless docker.publish says otherwise", () => {
        assert.equal(dockerOf({}).publish, "127.0.0.1:9580")
        assert.equal(dockerOf({docker: {}}).publish, "127.0.0.1:9580")
        assert.equal(dockerOf({docker: {publish: "0.0.0.0:9580"}}).publish, "0.0.0.0:9580")
        assert.equal(dockerOf({docker: {publish: "192.168.1.10:19580"}}).publish, "192.168.1.10:19580")
        assert.equal(dockerOf({docker: {publish: "[::1]:9580"}}).publish, "[::1]:9580")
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
            assert.throws(() => dockerOf({docker: {publish}} as WayuseBuild.Config), ConfigError, name)
        }
        assert.throws(() => dockerOf({docker: {port: 9580}} as WayuseBuild.Config), ConfigError)
    })

    it("names the host as docker.hostname or docker.uts says, and leaves it to Docker otherwise", () => {
        assert.deepEqual(dockerOf({}), {publish: "127.0.0.1:9580"})
        assert.deepEqual(dockerOf({docker: {hostname: "myhost-wayuse"}}), {publish: "127.0.0.1:9580", hostname: "myhost-wayuse"})
        assert.equal(dockerOf({docker: {hostname: "wayuse.example.com"}}).hostname, "wayuse.example.com")
        assert.equal(dockerOf({docker: {hostname: "MyHost-2"}}).hostname, "MyHost-2")
        assert.equal(dockerOf({docker: {hostname: "DESKTOP_01-wayuse"}}).hostname, "DESKTOP_01-wayuse")
        assert.equal(dockerOf({docker: {hostname: "a".repeat(64)}}).hostname, "a".repeat(64))
        assert.deepEqual(dockerOf({docker: {uts: "host"}}), {publish: "127.0.0.1:9580", uts: "host"})
    })

    it("refuses a host name that Docker would take but is not one", () => {
        const refused: [string, unknown][] = [
            ["an empty one", ""],
            ["a mark", "wayuse!"],
            ["a space", "my host"],
            ["a hyphen first", "-wayuse"],
            ["a hyphen last", "wayuse-"],
            ["a dot last", "wayuse."],
            ["two dots", "my..host"],
            ["65 characters", "a".repeat(65)],
            ["shell syntax", "wayuse;id"],
            ["a quote", "wayuse\""],
            ["a number", 1],
        ]
        for (const [name, hostname] of refused) {
            assert.throws(() => dockerOf({docker: {hostname}} as WayuseBuild.Config), ConfigError, name)
        }
    })

    it("takes docker.shmSize with a unit", () => {
        assert.equal(dockerOf({}).shmSize, undefined)
        assert.equal(dockerOf({docker: {shmSize: "512m"}}).shmSize, "512m")
        assert.equal(dockerOf({docker: {shmSize: "1g"}}).shmSize, "1g")
        assert.equal(dockerOf({docker: {shmSize: "65536k"}}).shmSize, "65536k")
        const refused: unknown[] = ["256", "", "0m", "1.5g", "-1g", "64 m", "64mb", "64M", 64]
        for (const shmSize of refused) {
            assert.throws(() => dockerOf({docker: {shmSize}} as WayuseBuild.Config), ConfigError, String(shmSize))
        }
    })

    it("takes docker.uts of \"host\" alone, and not with docker.hostname, as Docker does", () => {
        const refused: unknown[] = ["private", "", "HOST", true]
        for (const uts of refused) {
            assert.throws(() => dockerOf({docker: {uts}} as WayuseBuild.Config), ConfigError, String(uts))
        }
        assert.throws(() => dockerOf({docker: {hostname: "myhost-wayuse", uts: "host"}}), ConfigError)
    })
})
