import type {WayuseClient} from "wayuse"
import {HttpError} from "../http-error.ts"
import {getSwayOutputs} from "../sway/swaymsg.ts"
import {type HoldRequest, runHold} from "./chrome-hold.ts"
import {checkMaxTime, checkTabName, resolveOpenRequest} from "./chrome-request.ts"
import type {ChromeDeps} from "./chrome-tab.ts"
import {type RequestSocketOptions, createRequestSocket, requestBodyOf} from "./request-socket.ts"
import {checkViewport} from "./viewport.ts"

export interface HoldHandlerOptions extends RequestSocketOptions {
    /** The resolved configuration the image was built from. */
    config: WayuseClient.Config
    deps: ChromeDeps
}

// It goes to a site as a header.
const checkUserAgent = (userAgent: unknown): string | undefined => {
    if (userAgent == null) return
    if (typeof userAgent !== "string" || !/^[\x21-\x7e]([\x20-\x7e]*[\x21-\x7e])?$/.test(userAgent)) throw new HttpError(400, `Invalid userAgent: ${JSON.stringify(userAgent)}`)
    return userAgent
}

export const holdRequestOf = (text: string, config: WayuseClient.Config, slotIds: string[]): HoldRequest => {
    const body = requestBodyOf(text)
    return {
        ...resolveOpenRequest(body, config, slotIds),
        tab: checkTabName(body.tab),
        viewport: checkViewport(body.viewport),
        userAgent: checkUserAgent(body.userAgent),
        maxTime: checkMaxTime(body.maxTime),
    }
}

/**
 * The handler of the HTTP server's "upgrade" at /app/chrome/hold. The first message of the client says what to open.
 */
export const createHoldHandler = ({config, deps, ...options}: HoldHandlerOptions) => createRequestSocket("chrome hold", options, async (ws, text) => {
    const slotIds = (await getSwayOutputs(deps.exec)).map(output => output.name)
    await runHold(ws, deps, holdRequestOf(text, config, slotIds))
})
