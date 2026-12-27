import {setTimeout as sleep} from "node:timers/promises"
import {withTimeout} from "../utils/with-timeout.ts"
import {type CDP, checkTarget, withCDP} from "./cdp.ts"
import type {Wait} from "./chrome-request.ts"
import {type PageLifecycle, WAIT_TIMEOUT, watchLifecycle} from "./page-lifecycle.ts"

// One time limit from the request: for the watch to start, for the action, and for the event.
const within = <T>(wait: string, run: Promise<T>): Promise<T> => withTimeout(run, WAIT_TIMEOUT, `Wait timed out: ${wait}`)

const watch = async (cdp: CDP, targetId: string, current: boolean): Promise<PageLifecycle> => {
    await checkTarget(cdp, targetId)
    const {sessionId} = await cdp.send("Target.attachToTarget", {targetId, flatten: true})
    return watchLifecycle(cdp, sessionId, {current})
}

/**
 * Resolves after the event of the load the tab has now, at once when it is over already. A number is a time to wait instead.
 */
export const waitForLoad = async (cdpOrigin: string, targetId: string, wait: Wait | undefined): Promise<void> => {
    if (typeof wait === "number") return sleep(wait)
    if (wait) await withCDP(cdpOrigin, cdp => within(wait, watch(cdp, targetId, true).then(lifecycle => lifecycle.loaded(wait))))
}

/**
 * Runs an action on the tab, and resolves to its result after the event of a load the action began, or after a time from its end.
 */
export const withLoad = async <T>(cdpOrigin: string, targetId: string, wait: Wait | undefined, action: () => Promise<T>): Promise<T> => {
    if (!wait) return action()
    if (typeof wait === "number") return action().then(result => sleep(wait, result))

    const run = async (cdp: CDP): Promise<T> => {
        const lifecycle = await watch(cdp, targetId, false)

        // Asked for ahead of the action, so no event of the new load is missed.
        const loaded = lifecycle.loaded(wait)

        // An action still going ends with the failure of the wait, as the tab closes.
        const failed = new Promise<never>((_, reject) => loaded.catch(reject))
        failed.catch(() => undefined)
        const result = await Promise.race([action(), failed])
        await loaded
        return result
    }
    return withCDP(cdpOrigin, cdp => within(wait, run(cdp)))
}
