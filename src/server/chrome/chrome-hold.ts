import type {WebSocket} from "ws"
import {HttpError} from "../http-error.ts"
import {type CDP, connectCDP} from "./cdp.ts"
import {closeChromeTab} from "./chrome-close.ts"
import {openChromeTab} from "./chrome-open.ts"
import type {OpenRequest} from "./chrome-request.ts"
import {type ChromeDeps, findChromeTab} from "./chrome-tab.ts"
import type {TakenName} from "./tab-names.ts"
import {type Viewport, setViewport} from "./viewport.ts"

/** A viewport, and the connection to Chrome that keeps it. */
export interface ChromeHold {
    cdp: CDP
    sessionId: string
    viewport: Viewport
}

export interface HoldRequest extends OpenRequest {
    /** The name of the tab. */
    tab?: string
    viewport?: Viewport
    userAgent?: string
    maxTime?: number
}

const setUserAgent = async (cdp: CDP, page: string, userAgent: string): Promise<void> => {
    const set = (sessionId: string) => [
        cdp.send("Emulation.setUserAgentOverride", {userAgent}, sessionId),
        cdp.send("Target.setAutoAttach", {autoAttach: true, waitForDebuggerOnStart: true, flatten: true}, sessionId),
    ]
    // A frame of another site has a session of its own, and is held until it has the User-Agent too. A session without a parent is a capture's.
    cdp.on("Target.attachedToTarget", ({sessionId}, parent) => {
        if (parent) void Promise.allSettled([...set(sessionId), cdp.send("Runtime.runIfWaitingForDebugger", {}, sessionId)])
    })
    await Promise.all(set(page))
}

/**
 * Opens a window and sends its tab, and closes the window as the client leaves, the time is up or the tab closes.
 * The viewport and the User-Agent last as long as the connection to Chrome that has set them.
 */
export const runHold = async (ws: WebSocket, deps: ChromeDeps, request: HoldRequest): Promise<void> => {
    const {viewport, userAgent, maxTime} = request
    // Its close event has gone by, and nothing would end this.
    if (ws.readyState !== ws.OPEN) return

    let over = false
    let leave: (error?: Error) => void
    const left = new Promise<Error | undefined>(resolve => {
        leave = error => {
            over = true
            resolve(error)
        }
    })
    ws.once("close", () => leave())

    // A failure of the open closes the tab too, so this counts only once the tab is there.
    let end: () => void
    const ended = new Promise<void>(resolve => {
        end = resolve
    })

    const cdp = await connectCDP(deps.cdpOrigin, () => leave(new HttpError(503, "Chrome closed the connection")))
    let id: string | undefined
    let name: TakenName | undefined
    let timer: NodeJS.Timeout | undefined

    // Ahead of the navigation, so the first request has them too.
    const prepare = async (targetId: string): Promise<void> => {
        if (over) throw new Error("The client has left")
        id = targetId
        const {sessionId} = await cdp.send<{sessionId: string}>("Target.attachToTarget", {targetId, flatten: true})
        cdp.on("Target.detachedFromTarget", params => params.sessionId === sessionId && end())
        if (userAgent) await setUserAgent(cdp, sessionId, userAgent)
        if (!viewport) return
        await setViewport(cdp, sessionId, viewport)
        // What the client has left behind is taken off the list already.
        if (over) throw new Error("The client has left")
        deps.holds.set(targetId, {cdp, sessionId, viewport})
    }

    const open = async (): Promise<void> => {
        const opened = await openChromeTab(deps, request, "add", prepare)
        if (over) return
        name?.assign(opened)
        const tab = await findChromeTab(deps, opened)
        if (over) return
        ws.send(JSON.stringify(tab))
        if (maxTime) timer = setTimeout(() => end(), maxTime)
    }

    try {
        if (request.tab) name = deps.names.take(request.tab)
        // The client may leave first. What is still to open then fails, or is closed below.
        const error = await Promise.race([open().then(() => ended), left])
        if (error) throw error
    } finally {
        clearTimeout(timer)
        // Ahead of the close, so the next command can have the name at once.
        name?.release()
        if (id) {
            deps.holds.delete(id)
            await closeChromeTab(deps, id).catch(error => {
                // Whoever closed the tab first has ended this.
                if (!(error instanceof HttpError && error.status === 404)) deps.log(`${id} ${error}`)
            })
        }
        cdp.close()
    }
}
