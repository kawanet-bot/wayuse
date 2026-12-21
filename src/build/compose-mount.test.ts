import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {composeMountOf} from "./compose-mount.ts"
import {ConfigError} from "./config/config-check.ts"
import {rebaseFrom} from "./docker-binds.ts"

const TITLE = "build/compose-mount.test.ts"

const asIs = (source: string): string => source

describe(TITLE, () => {
    it("makes the long syntax of a bind that docker run --mount takes", () => {
        assert.deepEqual(composeMountOf("type=bind,source=/srv/data,target=/data", asIs), {
            type: "bind",
            source: "/srv/data",
            target: "/data",
            bind: {create_host_path: false},
        })
    })

    it("makes it read_only for readonly, and not for readonly=false", () => {
        assert.equal(composeMountOf("type=bind,source=/srv/data,target=/data,readonly", asIs).read_only, true)
        assert.equal(composeMountOf("type=bind,source=/srv/data,target=/data,readonly=true", asIs).read_only, true)
        assert.equal("read_only" in composeMountOf("type=bind,source=/srv/data,target=/data,readonly=false", asIs), false)
    })

    it("takes the other spellings of the keys, in any order", () => {
        const expected = {type: "bind", source: "/srv/data", target: "/data", read_only: true, bind: {create_host_path: false}}
        assert.deepEqual(composeMountOf("src=/srv/data,dst=/data,ro,type=bind", asIs), expected)
        assert.deepEqual(composeMountOf("readonly,destination=/data,source=/srv/data,type=bind", asIs), expected)
    })

    it("refuses a source that is missing, as docker run --mount does, where Docker Compose would make it", () => {
        assert.equal(composeMountOf("type=bind,source=./data,target=/data", asIs).bind.create_host_path, false)
    })

    it("gives the source the path that the rebase gives, and keeps one from the root", () => {
        const rebase = rebaseFrom("../..")
        assert.equal(composeMountOf("type=bind,source=./packages/wayuse,target=/w", rebase).source, "../../packages/wayuse")
        assert.equal(composeMountOf("type=bind,source=../shared,target=/w", rebase).source, "../../../shared")
        assert.equal(composeMountOf("type=bind,source=/srv/data,target=/w", rebase).source, "/srv/data")
    })

    it("refuses what is not a bind, and what Docker Compose would read in another way", () => {
        const refused: [string, string][] = [
            ["a volume", "type=volume,source=data,target=/data"],
            ["no type, which is a volume", "source=./data,target=/data"],
            ["no target", "type=bind,source=./data"],
            ["a named source", "type=bind,source=data,target=/data"],
            ["a target that is not from the root", "type=bind,source=./data,target=data"],
            ["an option of another form", "type=bind,source=./data,target=/data,bind-propagation=rprivate"],
            ["a key twice", "type=bind,source=./data,src=./other,target=/data"],
            ["a value that is no boolean", "type=bind,source=./data,target=/data,readonly=maybe"],
            ["a quote", "type=bind,source=./da\"ta,target=/data"],
        ]
        for (const [name, mount] of refused) {
            assert.throws(() => composeMountOf(mount, asIs), ConfigError, name)
        }
    })
})
