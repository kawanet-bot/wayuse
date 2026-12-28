import {setTimeout as sleep} from "node:timers/promises"
import {withTimeout} from "../utils/with-timeout.ts"
import {type CDP, checkTarget, withCDP} from "./cdp.ts"
import type {Wait} from "./chrome-request.ts"
import {type PageLifecycle, WAIT_TIMEOUT, watchLifecycle} from "./page-lifecycle.ts"

// One time limit for an event, from the request: for the watch to start, for the action, and for the event.
const within = <T>({events, msec}: Wait, run: Promise<T>): Promise<T> => (msec == null ? withTimeout(run, WAIT_TIMEOUT, `Wait timed out: ${events}`) : run)

/**
 * Resolves at the event, or after the time from now if that is over before. Without either, it resolves at once.
 */
export const firstOf = async (loaded: Promise<void> | undefined, msec: number | undefined): Promise<void> => {
    if (msec == null) return loaded
    const timer = new AbortController()
    const time = sleep(msec, undefined, {signal: timer.signal})
    try {
        await Promise.race(loaded ? [loaded, time] : [time])
    } finally {
        timer.abort()
    }
}

const watch = async (cdp: CDP, targetId: string, current: boolean): Promise<PageLifecycle> => {
    await checkTarget(cdp, targetId)
    const {sessionId} = await cdp.send("Target.attachToTarget", {targetId, flatten: true})
    return watchLifecycle(cdp, sessionId, {current})
}

/**
 * Resolves after an event of the load the tab has now, at once when it is over already, or after the time.
 */
export const waitForLoad = async (cdpOrigin: string, targetId: string, wait: Wait | undefined): Promise<void> => {
    if (!wait?.events.length) return firstOf(undefined, wait?.msec)
    await withCDP(cdpOrigin, cdp => firstOf(within(wait, watch(cdp, targetId, true).then(lifecycle => lifecycle.loaded(wait))), wait.msec))
}

/**
 * Runs an action on the tab, and resolves to its result after an event of a load the action began, or after the time from its end.
 */
export const withLoad = async <T>(cdpOrigin: string, targetId: string, wait: Wait | undefined, action: () => Promise<T>): Promise<T> => {
    if (!wait?.events.length) {
        const result = await action()
        await firstOf(undefined, wait?.msec)
        return result
    }

    const run = async (cdp: CDP): Promise<T> => {
        const lifecycle = await withTimeout(watch(cdp, targetId, false), WAIT_TIMEOUT, `Wait timed out: ${wait.events}`)

        // Asked for ahead of the action, so no event of the new load is missed.
        const loaded = lifecycle.loaded(wait)

        // An action still going ends with the failure of the wait, as the tab closes.
        const failed = new Promise<never>((_, reject) => loaded.catch(reject))
        failed.catch(() => undefined)
        const result = await Promise.race([action(), failed])
        await firstOf(loaded, wait.msec)
        return result
    }
    return withCDP(cdpOrigin, cdp => within(wait, run(cdp)))
}
