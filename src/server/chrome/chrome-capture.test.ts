import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {createSerializerByKey} from "../utils/serialize-by-key.ts"
import type {CDP} from "./cdp.ts"
import {captureChromeTab} from "./chrome-capture.ts"

const TITLE = "server/chrome/chrome-capture.test.ts"

describe(TITLE, () => {
    // Nothing listens at the origin, so a capture by another connection would fail.
    const setup = (failure?: Error) => {
        const sent: string[] = []
        const send = async (method: string, params: {height?: number} = {}, sessionId?: string) => {
            if (method === "Target.attachToTarget") return {sessionId: "state"}
            if (method === "Runtime.evaluate") return {result: {value: {visibilityState: "visible"}}}
            if (sessionId === "page") sent.push([method, params.height].filter(Boolean).join(" "))
            if (method !== "Page.captureScreenshot") return {}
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
        assert.deepEqual(sent, ["Page.captureScreenshot"])
    })

    it("sets the height of a held viewport back after the capture, and after a failure", async () => {
        for (const failure of [undefined, new Error("closed")]) {
            const {capture, sent} = setup(failure)
            assert.equal(await capture(1500), failure ? "closed" : "jpeg")
            assert.deepEqual(sent, ["Emulation.setDeviceMetricsOverride 1500", "Page.captureScreenshot", "Emulation.setDeviceMetricsOverride 852"])
        }
    })

    it("sets the height back before the next capture of the tab", async () => {
        const {capture, sent} = setup()
        assert.deepEqual(await Promise.all([capture(1500), capture(1000), capture()]), ["jpeg", "jpeg", "jpeg"])
        assert.deepEqual(sent, [
            "Emulation.setDeviceMetricsOverride 1500", "Page.captureScreenshot", "Emulation.setDeviceMetricsOverride 852",
            "Emulation.setDeviceMetricsOverride 1000", "Page.captureScreenshot", "Emulation.setDeviceMetricsOverride 852",
            "Page.captureScreenshot",
        ])
    })
})
