import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {createSerializerByKey} from "../utils/serialize-by-key.ts"
import type {CDP} from "./cdp.ts"
import {captureChromeTab} from "./chrome-capture.ts"

const TITLE = "server/chrome/chrome-capture.test.ts"

const SCROLL_BACK = 'scrollTo({left: 0, top: 500, behavior: "instant"})'

describe(TITLE, () => {
    // Nothing listens at the origin, so a capture by another connection would fail.
    const setup = (failure?: Error) => {
        const sent: string[] = []
        const send = async (method: string, params: {expression?: string, clip?: {height: number}} = {}, sessionId?: string) => {
            if (method === "Target.attachToTarget") return {sessionId: "state"}
            if (method === "Runtime.evaluate" && sessionId === "state") return {result: {value: {visibilityState: "visible"}}}
            if (method === "Runtime.evaluate") {
                if (params.expression?.startsWith("scrollTo")) sent.push(params.expression)
                return {result: {value: {width: 393, height: 852, devicePixelRatio: 2}}}
            }
            if (method === "Page.getLayoutMetrics") return {cssVisualViewport: {pageX: 0, pageY: 500, scale: 1, zoom: 1}, cssContentSize: {height: 6000}}
            if (method !== "Page.captureScreenshot") return {}
            sent.push(["capture", params.clip?.height].filter(Boolean).join(" "))
            if (failure) throw failure
            return {data: Buffer.from("jpeg").toString("base64")}
        }
        const cdp = {send, on: () => () => undefined} as unknown as CDP
        const holds = new Map([["T", {cdp, sessionId: "page", viewport: {width: 393, height: 852, scale: 2, mobile: true}}]])
        const deps = {cdpOrigin: "http://127.0.0.1:9", holds, withTab: createSerializerByKey()}
        const capture = (height?: number) => captureChromeTab(deps, "T", height == null ? undefined : {minHeight: height, maxHeight: height}, undefined).then(String, error => error.message)
        return {capture, sent}
    }

    it("captures a held tab by the connection that holds it", async () => {
        const {capture, sent} = setup()
        assert.equal(await capture(), "jpeg")
        assert.deepEqual(sent, ["capture"])
    })

    it("scrolls the page back after a capture with a height, and after a failure", async () => {
        for (const failure of [undefined, new Error("closed")]) {
            const {capture, sent} = setup(failure)
            assert.equal(await capture(1500), failure ? "closed" : "jpeg")
            assert.deepEqual(sent, ["capture 1500", SCROLL_BACK])
        }
    })

    it("scrolls the page back before the next capture of the tab", async () => {
        const {capture, sent} = setup()
        assert.deepEqual(await Promise.all([capture(1500), capture(1000), capture()]), ["jpeg", "jpeg", "jpeg"])
        assert.deepEqual(sent, ["capture 1500", SCROLL_BACK, "capture 1000", SCROLL_BACK, "capture"])
    })
})
