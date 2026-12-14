import {withTimeout} from "../utils/with-timeout.ts"
import type {CDP} from "./cdp.ts"

// A page that never gets quiet would otherwise hold its request open.
const WAIT_TIMEOUT = 10000

export interface PageLifecycle {
    /** Resolves once a load begun after the watch has had the event in the page's main frame, or rejects with a 504. */
    loaded(name: string): Promise<void>
}

/**
 * Watches a page's lifecycle events by CDP's own names. Started before what begins a load, so none of its events is missed.
 */
export const watchLifecycle = async (cdp: CDP, sessionId: string, timeout = WAIT_TIMEOUT): Promise<PageLifecycle> => {
    await cdp.send("Page.enable", {}, sessionId)
    const {frameTree: {frame}} = await cdp.send<{frameTree: {frame: {id: string, loaderId: string}}}>("Page.getFrameTree", {}, sessionId)

    const seen = new Set<string>()
    const checks = new Set<() => void>()

    cdp.on("Page.lifecycleEvent", (event: {frameId: string, loaderId: string, name: string}, from) => {
        // Chrome sends the events of the load already there once more, and those are not the ones waited for.
        if (from !== sessionId || event.frameId !== frame.id || event.loaderId === frame.loaderId) return
        seen.add(event.name)
        checks.forEach(check => check())
    })
    await cdp.send("Page.setLifecycleEventsEnabled", {enabled: true}, sessionId)

    const loaded = (name: string): Promise<void> => {
        let check: (() => void) | undefined
        const found = new Promise<void>(resolve => {
            check = () => {
                if (seen.has(name)) resolve()
            }
            checks.add(check)
            check()
        })
        return withTimeout(found, timeout, `Wait timed out: ${name}`).finally(() => checks.delete(check!))
    }

    return {loaded}
}
