import {HttpError} from "../http-error.ts"
import {withTimeout} from "../utils/with-timeout.ts"
import type {CDP} from "./cdp.ts"
import type {Wait} from "./chrome-request.ts"

// A page that never gets quiet would otherwise hold its request open.
export const WAIT_TIMEOUT = 10000

export interface PageLifecycle {
    /** Resolves once the page's main frame has had one of the events. Rejects with a 404 when the tab closes, and with a 504 at the time limit, unless the wait has a time of its own. */
    loaded(wait: Wait): Promise<void>
}

export interface LifecycleOptions {
    /** true counts the load the page has now, which may be over already. Default: only a load begun after the watch. */
    current?: boolean
    timeout?: number
}

/**
 * Watches a page's lifecycle events by CDP's own names. Started before what begins a load, so none of its events is missed.
 */
export const watchLifecycle = async (cdp: CDP, sessionId: string, {current, timeout = WAIT_TIMEOUT}: LifecycleOptions = {}): Promise<PageLifecycle> => {
    await cdp.send("Page.enable", {}, sessionId)
    const {frameTree: {frame}} = await cdp.send<{frameTree: {frame: {id: string, loaderId: string}}}>("Page.getFrameTree", {}, sessionId)

    const seen = new Set<string>()
    let closed = false
    const checks = new Set<() => void>()

    cdp.on("Page.lifecycleEvent", (event: {frameId: string, loaderId: string, name: string}, from) => {
        if (from !== sessionId || event.frameId !== frame.id) return
        // Chrome sends the events of the load already there once more. After an action they are not the ones waited for.
        if (!current && event.loaderId === frame.loaderId) return
        seen.add(event.name)
        checks.forEach(check => check())
    })
    // A closed tab sends no more events, so the waiting ends there and not at the timeout.
    cdp.on("Target.detachedFromTarget", (params: {sessionId: string}) => {
        closed ||= params.sessionId === sessionId
        checks.forEach(check => check())
    })
    await cdp.send("Page.setLifecycleEventsEnabled", {enabled: true}, sessionId)

    const loaded = ({events, msec}: Wait): Promise<void> => {
        let check: (() => void) | undefined
        const found = new Promise<void>((resolve, reject) => {
            check = () => {
                if (events.some(name => seen.has(name))) resolve()
                if (closed) reject(new HttpError(404, `Tab closed before ${events}`))
            }
            checks.add(check)
            check()
        })
        const limited = msec == null ? withTimeout(found, timeout, `Wait timed out: ${events}`) : found
        return limited.finally(() => checks.delete(check!))
    }

    return {loaded}
}
