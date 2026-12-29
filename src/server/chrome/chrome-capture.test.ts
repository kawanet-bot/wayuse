import assert from "node:assert/strict"
import {describe, it} from "node:test"
import type {CDP} from "./cdp.ts"
import {captureChromeTab} from "./chrome-capture.ts"

const TITLE = "server/chrome/chrome-capture.test.ts"

describe(TITLE, () => {
    // Nothing listens at the origin, so a capture by another connection would fail.
    const capture = async (height: number | undefined, failure?: Error) => {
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
        const result = captureChromeTab({cdpOrigin: "http://127.0.0.1:9", holds}, "T", height == null ? undefined : {minHeight: height, maxHeight: height}, undefined)
        return {text: await result.then(String, error => error.message), sent}
    }

    it("captures a held tab by the connection that holds it", async () => {
        assert.deepEqual(await capture(undefined), {text: "jpeg", sent: ["Page.captureScreenshot"]})
    })

    it("sets the height of a held viewport back after the capture, and after a failure", async () => {
        const sent = ["Emulation.setDeviceMetricsOverride 1500", "Page.captureScreenshot", "Emulation.setDeviceMetricsOverride 852"]
        assert.deepEqual(await capture(1500), {text: "jpeg", sent})
        assert.deepEqual(await capture(1500, new Error("closed")), {text: "closed", sent})
    })
})
