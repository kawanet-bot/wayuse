// samples/quickstart, which the README starts from and which names most of the settings.

import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {describe, it} from "node:test"
import sample from "../../../packages/build/samples/quickstart/wayuse.config.ts"
import {resolveConfig} from "../config.ts"
import {DEFAULT_POLICIES} from "../config/config-chrome.ts"
import {dockerOf} from "../config/config-docker.ts"

const TITLE = "build/samples/quickstart.test.ts"

describe(TITLE, () => {
    // The sample names the defaults for a reader to change, so it has to name them as they are.
    it("has the defaults a build would fill in", () => {
        assert.deepEqual(sample.apps?.chrome?.policies, DEFAULT_POLICIES)
        assert.deepEqual(sample.screen, resolveConfig({}, "wayuse.config.ts").screen)
        assert.deepEqual(sample.docker?.ports, dockerOf({}).ports)
        assert.equal(sample.user?.name, resolveConfig({}, "wayuse.config.ts").user.name)
    })

    // A configuration that imports the sample gets the .mjs, as the package exports it.
    it("ships as .mjs too, with what the .ts has", async () => {
        const {default: shipped} = await import("@wayuse/build/samples/quickstart/wayuse.config.mjs")
        assert.deepEqual(shipped, sample)
    })

    // The sample's two files are copied together, so nothing but this test holds the path of one in the other.
    it("includes the compose file its build writes", () => {
        const compose = readFileSync(new URL("../../../packages/build/samples/quickstart/docker-compose.yml", import.meta.url), "utf8")
        assert.equal(compose.match(/^include:\n(?: +#.*\n)* +- "(.+)"$/m)?.[1], `${sample.output?.dir}/compose.yml`)
    })
})
