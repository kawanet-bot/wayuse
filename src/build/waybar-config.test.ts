import assert from "node:assert/strict"
import {readFile} from "node:fs/promises"
import {describe, it} from "node:test"
import {resolveConfig} from "./config.ts"
import {generatedFilesOf} from "./generated-files.ts"
import {WAYBAR_CONFIG} from "./waybar-config.ts"

const TITLE = "build/waybar-config.test.ts"

type Launcher = {include: string[], "modules-center": string[]}

const launcherOf = (apps: object): Launcher =>
    JSON.parse(generatedFilesOf(resolveConfig({apps}, "wayuse.config.ts"))[`rootfs${WAYBAR_CONFIG}`]!)

// The files it includes, as the image has them.
const includedBy = async ({include}: Launcher): Promise<string> => {
    const rootfs = new URL("../../packages/build/rootfs/", import.meta.url)
    return (await Promise.all(include.map(path => readFile(new URL(`.${path}`, rootfs), "utf8")))).join("\n")
}

describe(TITLE, () => {
    it("shows Chrome in the launcher only in an image with it", () => {
        const items = launcherOf({desktop: {}})["modules-center"]
        assert.ok(items.length > 0)
        assert.ok(!items.some(item => item.includes("chrome")))
        assert.deepEqual(launcherOf({chrome: {}, desktop: {}})["modules-center"], ["image#chrome", ...items])
    })

    it("shows the Chrome of the channel in the image", () => {
        assert.equal(launcherOf({chrome: {channel: "beta"}, desktop: {}})["modules-center"][0], "image#chrome-beta")
        assert.equal(launcherOf({chrome: {channel: "unstable"}, desktop: {}})["modules-center"][0], "image#chrome-unstable")
    })

    it("shows Firefox in the launcher only in an image with it, after Chrome", () => {
        const items = launcherOf({desktop: {}})["modules-center"]
        assert.ok(!items.some(item => item.includes("firefox")))
        assert.deepEqual(launcherOf({firefox: {}, desktop: {}})["modules-center"], ["image#firefox", ...items])
        assert.deepEqual(launcherOf({chrome: {}, firefox: {}, desktop: {}})["modules-center"], ["image#chrome", "image#firefox", ...items])
    })

    it("includes a file with each item that the launcher shows", async () => {
        for (const browsers of [{}, {chrome: {}}, {chrome: {channel: "beta"}}, {chrome: {channel: "unstable"}}, {firefox: {}}]) {
            const launcher = launcherOf({...browsers, desktop: {}})
            const included = await includedBy(launcher)
            for (const item of launcher["modules-center"]) assert.ok(included.includes(`"${item}": {`), item)
        }
    })

    it("is only in an image with the desktop", () => {
        const files = generatedFilesOf(resolveConfig({apps: {chrome: {}}}, "wayuse.config.ts"))
        assert.equal(files[`rootfs${WAYBAR_CONFIG}`], undefined)
    })
})
