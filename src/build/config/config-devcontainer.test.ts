import type {WayuseBuild} from "@wayuse/build"
import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {ConfigError} from "./config-check.ts"
import {devcontainerOptionsOf} from "./config-devcontainer.ts"

const TITLE = "build/config/config-devcontainer.test.ts"

describe(TITLE, () => {
    it("takes the properties as they are", () => {
        assert.equal(devcontainerOptionsOf({}), undefined)
        assert.deepEqual(devcontainerOptionsOf({devcontainer: {}}), {})
        const devcontainer = {forwardPorts: [9580], customizations: {vscode: {extensions: ["a.b"]}}}
        assert.deepEqual(devcontainerOptionsOf({devcontainer}), devcontainer)
    })

    it("refuses what is not an object", () => {
        for (const devcontainer of [[], "x", 1, true]) {
            assert.throws(() => devcontainerOptionsOf({devcontainer} as unknown as WayuseBuild.Config), ConfigError)
        }
    })
})
