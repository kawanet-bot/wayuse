import assert from "node:assert/strict"
import {readFile} from "node:fs/promises"
import {describe, it} from "node:test"
import {resolveConfig} from "./config.ts"
import {generatedFilesOf} from "./generated-files.ts"
import {WAYBAR_MODULES} from "./waybar-config.ts"

const TITLE = "build/waybar-config.test.ts"

const assetOf = (name: string): Promise<string> => readFile(new URL(`../../packages/build/assets/rootfs/etc/xdg/waybar/${name}`, import.meta.url), "utf8")

const itemsOf = (apps: object): string[] => {
    const files = generatedFilesOf(resolveConfig({apps}, "wayuse.config.ts"))
    return JSON.parse(files[`rootfs${WAYBAR_MODULES}`]!)["modules-center"]
}

describe(TITLE, () => {
    it("shows Chrome in the launcher only in an image with it", () => {
        const items = itemsOf({desktop: {}})
        assert.ok(items.length > 0)
        assert.ok(!items.includes("image#chrome"))
        assert.deepEqual(itemsOf({chrome: {}, desktop: {}}), ["image#chrome", ...items])
    })

    it("writes the items only for an image with the desktop", () => {
        const files = generatedFilesOf(resolveConfig({apps: {chrome: {}}}, "wayuse.config.ts"))
        assert.equal(files[`rootfs${WAYBAR_MODULES}`], undefined)
    })

    it("names the items as images.jsonc does, in a file that config.jsonc includes", async () => {
        const images = await assetOf("images.jsonc")
        for (const item of itemsOf({chrome: {}, desktop: {}})) assert.ok(images.includes(`"${item}": {`), item)
        assert.ok((await assetOf("config.jsonc")).includes(`"${WAYBAR_MODULES}"`))
    })
})
