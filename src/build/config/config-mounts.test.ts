import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {ConfigError} from "./config-check.ts"
import {mountsOf, parseMount, volumesOf} from "./config-mounts.ts"

const TITLE = "build/config/config-mounts.test.ts"

describe(TITLE, () => {
    it("takes the binds of docker run -v, with a path of the configuration or of the root", () => {
        const volumes = ["./data:/data", "./data:/data:ro", "../shared:/shared:rw", "/srv/data:/data", "./my data:/data"]
        assert.deepEqual(volumesOf(volumes), volumes)
        assert.deepEqual(volumesOf([]), [])
    })

    it("refuses what is not a bind of docker run -v", () => {
        const refused: [string, unknown][] = [
            ["a named volume", "data:/data"],
            ["an anonymous volume", "/data"],
            ["a path of the home", "~/data:/data"],
            ["a target that is not from the root", "./data:data"],
            ["a mode of another kind", "./data:/data:z"],
            ["an empty mode", "./data:/data:"],
            ["a third colon", "./data:/data:ro:ro"],
            ["a drive", "C:\\data:/data"],
            ["a comma", "./data:/da,ta"],
            ["a quote", "./da\"ta:/data"],
            ["a variable", "./data:/$DATA"],
            ["a backquote", "./`id`:/data"],
            ["a backslash", "./da\\ta:/data"],
            ["a new line", "./data:/data\n"],
            ["an empty one", ""],
            ["a number", 1],
        ]
        for (const [name, volume] of refused) {
            assert.throws(() => volumesOf([volume]), ConfigError, name)
        }
        assert.throws(() => volumesOf("./data:/data"), ConfigError)
    })

    it("takes the binds of docker run --mount, with the keys in any order", () => {
        const mounts = [
            "type=bind,source=./data,target=/data",
            "source=./data,target=/data,type=bind,readonly",
            "type=bind,src=../shared,dst=/shared,ro",
            "type=bind,source=/srv/data,destination=/data,readonly=false",
        ]
        assert.deepEqual(mountsOf(mounts), mounts)
        assert.deepEqual(mountsOf([]), [])
    })

    it("tells what a bind says", () => {
        assert.deepEqual(parseMount("source=./data,target=/data,type=bind,readonly"), {source: "./data", target: "/data", readOnly: true})
        assert.deepEqual(parseMount("type=bind,src=/srv/data,dst=/data,readonly=false"), {source: "/srv/data", target: "/data", readOnly: false})
        assert.deepEqual(parseMount("type=bind,source=./data,target=/data"), {source: "./data", target: "/data", readOnly: false})
    })

    it("refuses what is not a bind of docker run --mount", () => {
        const refused: [string, unknown][] = [
            ["a volume", "type=volume,source=data,target=/data"],
            ["a tmpfs", "type=tmpfs,target=/data"],
            ["no type, which is a volume", "source=./data,target=/data"],
            ["no source", "type=bind,target=/data"],
            ["no target", "type=bind,source=./data"],
            ["a named source", "type=bind,source=data,target=/data"],
            ["a target that is not from the root", "type=bind,source=./data,target=data"],
            ["an option of another form", "type=bind,source=./data,target=/data,bind-propagation=rprivate"],
            ["a key twice", "type=bind,source=./data,source=./other,target=/data"],
            ["a key twice in two spellings", "type=bind,source=./data,src=./other,target=/data"],
            ["readonly twice", "type=bind,source=./data,target=/data,readonly,ro"],
            ["a value that is no boolean", "type=bind,source=./data,target=/data,readonly=maybe"],
            ["a key with no value", "type=bind,source=./data,target=/data,readonly="],
            ["a comma at the end", "type=bind,source=./data,target=/data,"],
            ["a comma in a path", "type=bind,source=./da,ta,target=/data"],
            ["a colon in a path", "type=bind,source=./da:ta,target=/data"],
            ["a quote", "type=bind,source=./da\"ta,target=/data"],
            ["a variable", "type=bind,source=./data,target=/$DATA"],
            ["a new line", "type=bind,source=./data,target=/data\n"],
            ["an empty one", ""],
            ["a number", 1],
        ]
        for (const [name, mount] of refused) {
            assert.throws(() => mountsOf([mount]), ConfigError, name)
        }
        assert.throws(() => mountsOf("type=bind,source=./data,target=/data"), ConfigError)
    })
})
