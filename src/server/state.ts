import {type BrowserContexts, createBrowserContexts} from "./chrome/browser-context.ts"
import {type SwayLocks, createSwayLocks} from "./sway/sway-lock.ts"

/** What one server remembers. Its routes and its WebSockets share it. */
export interface ServerState {
    locks: SwayLocks
    contexts: BrowserContexts
}

export const createServerState = (log: (message: string) => void): ServerState => ({
    locks: createSwayLocks(),
    contexts: createBrowserContexts(log),
})
