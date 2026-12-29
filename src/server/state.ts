import {type BrowserContexts, createBrowserContexts} from "./chrome/browser-context.ts"
import type {ChromeHold} from "./chrome/chrome-hold.ts"
import {type SwayLocks, createSwayLocks} from "./sway/sway-lock.ts"

/** What one server remembers. Its routes and its WebSockets share it. */
export interface ServerState {
    locks: SwayLocks
    contexts: BrowserContexts
    /** The tabs held with a viewport, by their ids. */
    holds: Map<string, ChromeHold>
}

export const createServerState = (log: (message: string) => void): ServerState => ({
    locks: createSwayLocks(),
    contexts: createBrowserContexts(log),
    holds: new Map(),
})
