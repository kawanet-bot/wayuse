import {withTimeout} from "../utils/with-timeout.ts"
import {type CDP, checkTarget, withCDP} from "./cdp.ts"
import {type PageLifecycle, watchLifecycle} from "./page-lifecycle.ts"

// A tab that does not answer the watch itself is given up on, as one that never sends the event is.
const WATCH_TIMEOUT = 10000

const watch = async (cdp: CDP, targetId: string, current: boolean): Promise<PageLifecycle> => {
    await checkTarget(cdp, targetId)
    const attach = async () => {
        const {sessionId} = await cdp.send("Target.attachToTarget", {targetId, flatten: true})
        return watchLifecycle(cdp, sessionId, {current})
    }
    return withTimeout(attach(), WATCH_TIMEOUT, `Wait timed out: ${targetId}`)
}

/**
 * Resolves after the event of the load the tab has now, at once when it is over already. Without an event it waits for nothing.
 */
export const waitForLoad = async (cdpOrigin: string, targetId: string, wait: string | undefined): Promise<void> => {
    if (wait) await withCDP(cdpOrigin, async cdp => (await watch(cdp, targetId, true)).loaded(wait))
}

/**
 * Runs an action on the tab, and resolves to its result after the event of a load the action began. Without an event it only runs the action.
 */
export const withLoad = async <T>(cdpOrigin: string, targetId: string, wait: string | undefined, action: () => Promise<T>): Promise<T> => {
    if (!wait) return action()
    return withCDP(cdpOrigin, async cdp => {
        const lifecycle = await watch(cdp, targetId, false)

        // Asked for ahead of the action, so no event of the new load is missed and the time limit covers the action too.
        const loaded = lifecycle.loaded(wait)
        loaded.catch(() => undefined)
        const result = await action()
        await loaded
        return result
    })
}
