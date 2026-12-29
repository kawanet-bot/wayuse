import type {WayuseClient} from "wayuse"
import {HttpError} from "../http-error.ts"
import type {CDP} from "./cdp.ts"
import {checkInteger} from "./chrome-request.ts"

// The longest side Safari shows of a picture, in device pixels.
const MAX_SIDE = 16384

// The shorter side of the first iPhone, in CSS pixels.
const MIN_SIDE = 320

const MAX_SCALE = 4

// Narrower than the smallest iPad is a phone.
const TABLET_WIDTH = 744

/** The page's size in CSS pixels, and its devicePixelRatio. */
export interface Viewport extends Required<WayuseClient.ChromeViewport> {
    /** The page is laid out as on a phone. */
    mobile: boolean
}

/** The heights a capture may have, in CSS pixels. Between the two, the page's own is taken. */
export interface HeightRange {
    minHeight: number
    maxHeight: number
}

export const checkViewport = (viewport: unknown): Viewport | undefined => {
    if (viewport == null) return
    const {width, height, scale = 1} = viewport as Partial<Record<keyof WayuseClient.ChromeViewport, unknown>>
    if (typeof scale !== "number" || !(scale >= 1 && scale <= MAX_SCALE)) throw new HttpError(400, `Invalid scale: ${JSON.stringify(scale)} (1 to ${MAX_SCALE})`)

    const max = Math.floor(MAX_SIDE / scale)
    const size = {width: checkInteger("width", width, MIN_SIDE, max), height: checkInteger("height", height, MIN_SIDE, max)}
    return {...size, scale, mobile: size.width < TABLET_WIDTH}
}

/** Checks the height of a capture: "960", or a range such as "960-1920". An end left out is open. */
export const checkHeight = (height: string | undefined): HeightRange | undefined => {
    if (height == null) return
    const [, from, dash, to] = /^(\d*)(-?)(\d*)$/.exec(height) ?? []
    if (!from && !dash) throw new HttpError(400, `Invalid height: ${JSON.stringify(height)}`)

    const minHeight = checkInteger("height", Number(from || MIN_SIDE), MIN_SIDE, MAX_SIDE)
    return {minHeight, maxHeight: dash ? checkInteger("height", Number(to || MAX_SIDE), minHeight, MAX_SIDE) : minHeight}
}

/** Lays the page out at the size, for as long as the session lasts. */
export const setViewport = (cdp: CDP, sessionId: string, {width, height, scale, mobile}: Viewport): Promise<unknown> =>
    cdp.send("Emulation.setDeviceMetricsOverride", {width, height, deviceScaleFactor: scale, mobile}, sessionId)

// A narrow window is still no phone.
const WINDOW_VIEWPORT = "({width: innerWidth, height: innerHeight, scale: devicePixelRatio, mobile: false})"

/** The viewport of a page that has none set: the window's. */
export const windowViewport = async (cdp: CDP, sessionId: string): Promise<Viewport> =>
    (await cdp.send("Runtime.evaluate", {expression: WINDOW_VIEWPORT, returnByValue: true}, sessionId)).result.value

// A page without a viewport of its own is laid out wider than a phone, and shrunk to its width.
const PAGE_HEIGHT = "Math.max(document.body?.scrollHeight ?? 0, document.documentElement?.scrollHeight ?? 0) / innerWidth"

/** Gives the page the height that the range has for it. */
export const stretchPage = async (cdp: CDP, sessionId: string, viewport: Viewport, {minHeight, maxHeight}: HeightRange): Promise<void> => {
    const max = Math.floor(MAX_SIDE / viewport.scale)
    const resize = (height: number) => setViewport(cdp, sessionId, {...viewport, height})

    await resize(checkInteger("height", minHeight, MIN_SIDE, max))
    if (minHeight === maxHeight) return

    const {result} = await cdp.send("Runtime.evaluate", {expression: PAGE_HEIGHT, returnByValue: true}, sessionId)
    await resize(Math.min(maxHeight, max, Math.max(minHeight, Math.ceil(result.value * viewport.width))))
}
