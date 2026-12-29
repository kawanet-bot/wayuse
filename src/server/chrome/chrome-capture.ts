import {HttpError} from "../http-error.ts"
import {withTimeout} from "../utils/with-timeout.ts"
import {type CDP, checkTarget, withCDP} from "./cdp.ts"
import type {ChromeHold} from "./chrome-hold.ts"
import type {Wait} from "./chrome-request.ts"
import {type ChromeDeps, getTabState} from "./chrome-tab.ts"
import {waitForLoad} from "./chrome-wait.ts"
import {slimHtml} from "./html-slim.ts"
import {type HeightRange, setViewport, stretchPage, windowViewport} from "./viewport.ts"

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

// A crashed tab never answers, and a tab behind another has stopped painting and would give an old picture.
const checkShown = async (cdp: CDP, targetId: string): Promise<void> => {
    const {crashed, document} = await getTabState(cdp, targetId)
    if (crashed) throw new HttpError(409, `Tab is crashed: ${targetId}`)
    if (document?.visibilityState !== "visible") throw new HttpError(409, `Tab is ${document?.visibilityState}: ${targetId}`)
}

/**
 * A JPEG of what the tab shows, taken by CDP: the page alone, without Chrome's own tabs and address bar. With a height, the page has it until the capture is taken.
 */
export const captureChromeTab = ({cdpOrigin, holds, withTab}: Pick<ChromeDeps, "cdpOrigin" | "holds" | "withTab">, targetId: string, height: HeightRange | undefined, wait: Wait | undefined): Promise<Buffer> => withTab(targetId, async () => {
    const capture = async ({cdp, sessionId, viewport}: Pick<ChromeHold, "cdp" | "sessionId"> & Partial<ChromeHold>): Promise<Buffer> => {
        if (height) {
            await checkShown(cdp, targetId)
            const stretch = async () => stretchPage(cdp, sessionId, viewport ?? await windowViewport(cdp, sessionId), height)
            await withTimeout(stretch(), CAPTURE_TIMEOUT, `Resize timed out: ${targetId}`)
        }
        await waitForLoad(cdpOrigin, targetId, wait)
        await checkShown(cdp, targetId)

        const taken = cdp.send("Page.captureScreenshot", {format: "jpeg", quality: 85}, sessionId)
        const {data} = await withTimeout(taken, CAPTURE_TIMEOUT, `Capture timed out: ${targetId}`)
        return Buffer.from(data, "base64")
    }

    // The scale of a held viewport is in the captures of its own connection alone, and a height set by another would end it.
    const hold = holds.get(targetId)
    if (hold) {
        try {
            return await capture(hold)
        } finally {
            // The tab may have closed meanwhile.
            if (height) await withTimeout(setViewport(hold.cdp, hold.sessionId, hold.viewport), CAPTURE_TIMEOUT, "").catch(() => undefined)
        }
    }

    return withCDP(cdpOrigin, async cdp => {
        await checkTarget(cdp, targetId)
        const {sessionId} = await cdp.send("Target.attachToTarget", {targetId, flatten: true})
        return capture({cdp, sessionId})
    })
})
