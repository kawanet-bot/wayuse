import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {ConfigError} from "./config-check.ts"
import {mountsOf, parseMount, volumesOf} from "./config-mounts.ts"

const TITLE = "build/config/config-mounts.test.ts"

describe(TITLE, () => {
    it("takes the binds of docker run -v as they are, and leaves the rest to Docker", () => {
        const volumes = [
            "./data:/data",
            "./data:/data:ro",
            "../shared:/shared:rw",
            "/srv/data:/data",
            "./my data:/data",
            "./data:/data:ro,z",
            "./data:/data:Z",
            "./da,ta:/data",
            "./da\"ta:/data",
            "./da`ta:/data",
            "./da\\ta:/data",
            "data:/data",
            "/data",
        ]
        assert.deepEqual(volumesOf(volumes), volumes)
        assert.deepEqual(volumesOf([]), [])
    })

    it("refuses what is not a string of docker run -v, and a dollar", () => {
        const refused: [string, unknown][] = [
            ["a variable in the path", "./$DATA:/data"],
            ["a variable in the target", "./data:/$DATA"],
            ["a variable in braces", "${HOME}/data:/data"],
            ["a number", 1],
            ["null", null],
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
            "type=bind,source=./my data,target=/data",
            "type=bind,source=./da:ta,target=/data",
            "type=bind,source=./da`ta,target=/data",
            "type=bind,source=./da\\ta,target=/data",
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
            ["a source that Docker Compose would take for a path of its own", "type=bind,source=data,target=/data"],
            ["an option of another form", "type=bind,source=./data,target=/data,bind-propagation=rprivate"],
            ["a key twice", "type=bind,source=./data,source=./other,target=/data"],
            ["a key twice in two spellings", "type=bind,source=./data,src=./other,target=/data"],
            ["readonly twice", "type=bind,source=./data,target=/data,readonly,ro"],
            ["a value that is no boolean", "type=bind,source=./data,target=/data,readonly=maybe"],
            ["a key with no value", "type=bind,source=./data,target=/data,readonly="],
            ["a comma at the end", "type=bind,source=./data,target=/data,"],
            ["a comma in a path", "type=bind,source=./da,ta,target=/data"],
            ["a quote, which is how --mount reads a comma", "type=bind,source=./da\"ta,target=/data"],
            ["a variable", "type=bind,source=./data,target=/$DATA"],
            ["an empty one", ""],
            ["a number", 1],
        ]
        for (const [name, mount] of refused) {
            assert.throws(() => mountsOf([mount]), ConfigError, name)
        }
        assert.throws(() => mountsOf("type=bind,source=./data,target=/data"), ConfigError)
    })
})
