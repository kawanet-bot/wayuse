// samples/firefox, which opens Firefox from the launcher with no question on its first start.

import assert from "node:assert/strict"
import {describe, it} from "node:test"
import sample from "../../../packages/build/samples/firefox/wayuse.config.ts"
import {resolveConfig} from "../config.ts"
import {DEFAULT_POLICIES} from "../config/config-firefox.ts"
import {generatedFilesOf} from "../generated-files.ts"
import {WAYBAR_CONFIG} from "../waybar-config.ts"

const TITLE = "build/samples/firefox.test.ts"

describe(TITLE, () => {
    it("accepts the terms of use, and keeps the default policies beside that", () => {
        const files = generatedFilesOf(resolveConfig(sample, "wayuse.config.ts"))
        const {policies} = JSON.parse(files["rootfs/etc/firefox/policies/policies.json"]!)
        assert.deepEqual(policies, {...DEFAULT_POLICIES, SkipTermsOfUse: true})
    })

    it("shows Firefox in the launcher", () => {
        const files = generatedFilesOf(resolveConfig(sample, "wayuse.config.ts"))
        assert.ok(files[`rootfs${WAYBAR_CONFIG}`]!.includes("image#firefox"))
    })

    // A configuration that imports the sample gets the .mjs, as the package exports it.
    it("ships as .mjs too, with what the .ts has", async () => {
        const {default: shipped} = await import("@wayuse/build/samples/firefox/wayuse.config.mjs")
        assert.deepEqual(shipped, sample)
    })
})
