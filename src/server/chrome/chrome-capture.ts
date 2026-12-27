import {HttpError} from "../http-error.ts"
import {withTimeout} from "../utils/with-timeout.ts"
import {type CDP, checkTarget, withCDP} from "./cdp.ts"
import type {CaptureSize, Wait} from "./chrome-request.ts"
import {getTabState} from "./chrome-tab.ts"
import {waitForLoad} from "./chrome-wait.ts"
import {slimHtml} from "./html-slim.ts"

// A frozen page answers neither a capture nor anything else, even in a front tab.
const CAPTURE_TIMEOUT = 10000

/**
 * The tab's DOM as it is now, as lightened HTML. Read from CDP's DOM, so a page whose script has stopped still answers.
 */
export const captureChromeHtml = (cdpOrigin: string, targetId: string): Promise<string> => withCDP(cdpOrigin, async cdp => {
    await checkTarget(cdp, targetId)

    // A crashed tab has no DOM to give. A tab behind another has, so that one is not refused.
    const {crashed} = await getTabState(cdp, targetId)
    if (crashed) throw new HttpError(409, `Tab is crashed: ${targetId}`)

    const {sessionId} = await cdp.send("Target.attachToTarget", {targetId, flatten: true})

    const read = async (): Promise<string> => {
        const {root} = await cdp.send<{root: {nodeId: number}}>("DOM.getDocument", {depth: 0}, sessionId)
        const {outerHTML} = await cdp.send<{outerHTML: string}>("DOM.getOuterHTML", {nodeId: root.nodeId}, sessionId)
        return outerHTML
    }
    return slimHtml(await withTimeout(read(), CAPTURE_TIMEOUT, `Capture timed out: ${targetId}`))
})

// Narrower than the smallest iPad is a phone.
const TABLET_WIDTH = 744

// A page without a viewport of its own is laid out wider than a phone, and shrunk to its width.
const PAGE_HEIGHT = "Math.max(document.body?.scrollHeight ?? 0, document.documentElement?.scrollHeight ?? 0) / innerWidth"

// It lasts as long as the session.
const resizePage = async (cdp: CDP, sessionId: string, {width, minHeight, maxHeight, scale}: CaptureSize): Promise<void> => {
    const mobile = width < TABLET_WIDTH
    const resize = (height: number) => cdp.send("Emulation.setDeviceMetricsOverride", {width, height, deviceScaleFactor: scale, mobile}, sessionId)

    // Chrome may choose from a srcset by the old scale or width until the size changes once more. The width stays, as it decides the layout.
    await resize(Math.max(minHeight - 1, 1))
    if (minHeight === maxHeight) return resize(minHeight)

    const {result} = await cdp.send("Runtime.evaluate", {expression: PAGE_HEIGHT, returnByValue: true}, sessionId)
    await resize(Math.min(maxHeight, Math.max(minHeight, Math.ceil(result.value * width))))
}

// A crashed tab never answers, and a tab behind another has stopped painting and would give an old picture.
const checkShown = async (cdp: CDP, targetId: string): Promise<void> => {
    const {crashed, document} = await getTabState(cdp, targetId)
    if (crashed) throw new HttpError(409, `Tab is crashed: ${targetId}`)
    if (document?.visibilityState !== "visible") throw new HttpError(409, `Tab is ${document?.visibilityState}: ${targetId}`)
}

/**
 * A JPEG of what the tab shows, taken by CDP: the page alone, without Chrome's own tabs and address bar. With a size, the page has it until the capture is taken.
 */
export const captureChromeTab = (cdpOrigin: string, targetId: string, size: CaptureSize | undefined, wait: Wait | undefined): Promise<Buffer> => withCDP(cdpOrigin, async cdp => {
    await checkTarget(cdp, targetId)
    const {sessionId} = await cdp.send("Target.attachToTarget", {targetId, flatten: true})
    if (size) {
        await checkShown(cdp, targetId)
        await withTimeout(resizePage(cdp, sessionId, size), CAPTURE_TIMEOUT, `Resize timed out: ${targetId}`)
    }
    await waitForLoad(cdpOrigin, targetId, wait)
    await checkShown(cdp, targetId)

    const capture = cdp.send("Page.captureScreenshot", {format: "jpeg", quality: 85}, sessionId)
    const {data} = await withTimeout(capture, CAPTURE_TIMEOUT, `Capture timed out: ${targetId}`)
    return Buffer.from(data, "base64")
})
