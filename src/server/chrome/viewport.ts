import type {WayuseClient} from "wayuse"
import {HttpError} from "../http-error.ts"
import type {CDP} from "./cdp.ts"
import {MAX_SCALE, MAX_SIDE, MIN_SIDE, checkInteger} from "./chrome-request.ts"

// Narrower than the smallest iPad is a phone.
const TABLET_WIDTH = 744

/** The page's size in CSS pixels, and its devicePixelRatio. */
export type Viewport = Required<WayuseClient.ChromeViewport>

export const checkViewport = (viewport: unknown): Viewport | undefined => {
    if (viewport == null) return
    const {width, height, scale = 1} = viewport as Partial<Record<keyof Viewport, unknown>>
    if (typeof scale !== "number" || !(scale >= 1 && scale <= MAX_SCALE)) throw new HttpError(400, `Invalid scale: ${JSON.stringify(scale)} (1 to ${MAX_SCALE})`)

    const max = Math.floor(MAX_SIDE / scale)
    return {width: checkInteger("width", width, MIN_SIDE, max), height: checkInteger("height", height, MIN_SIDE, max), scale}
}

/** Lays the page out at the size, for as long as the session lasts. */
export const setViewport = (cdp: CDP, sessionId: string, {width, height, scale}: Viewport): Promise<unknown> =>
    cdp.send("Emulation.setDeviceMetricsOverride", {width, height, deviceScaleFactor: scale, mobile: width < TABLET_WIDTH}, sessionId)
