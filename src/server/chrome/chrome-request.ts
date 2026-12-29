import type {WayuseClient} from "wayuse"
import {HttpError} from "../http-error.ts"
import {type Modifier, parseCombo} from "../input/combo.ts"

type Config = WayuseClient.Config

/** What a request waits for. The first of the events ends it, and so does the time. */
export interface Wait {
    /** Names of lifecycle events. */
    events: string[]
    msec?: number
}

// A heavy page takes longer than an event has, but seldom more than a minute.
const MAX_WAIT = 60000

/** An open request with the slot and the context filled in. Without a size, nothing is resized. */
export type OpenRequest = Required<Pick<WayuseClient.ChromeOpenRequest, "url" | "slot" | "context">> & Pick<WayuseClient.ChromeOpenRequest, "width" | "height"> & {wait?: Wait}

const PROTOCOLS = ["http:", "https:", "about:"]
const CONTEXTS = ["default", "temporary"]

const TARGET_ID = /^[0-9A-F]{32}$/

/** A tab's id is CDP's targetId, and nothing of another shape is sent to Chrome. */
export const checkTabId = (id: string): string => {
    if (!TARGET_ID.test(id)) throw new HttpError(400, `Invalid tab: ${id}`)
    return id
}

export const checkInteger = (name: string, value: unknown, min: number, max: number): number => {
    if (!Number.isInteger(value) || (value as number) < min || (value as number) > max) {
        throw new HttpError(400, `Invalid ${name}: ${JSON.stringify(value)} (${min} to ${max})`)
    }
    return value as number
}

// setTimeout takes no more.
const MAX_TIME = 2 ** 31 - 1

/** The milliseconds a WebSocket lasts at the longest. */
export const checkMaxTime = (maxTime: unknown): number | undefined => (maxTime == null ? undefined : checkInteger("maxTime", maxTime, 1, MAX_TIME))

// Digits are milliseconds. The name of a lifecycle event goes to CDP as it is, so only its shape is checked.
const eventOrTime = (wait: unknown): string | number => {
    if (typeof wait === "number") return checkInteger("wait", wait, 0, MAX_WAIT)
    if (typeof wait !== "string" || !/^\w+$/.test(wait)) throw new HttpError(400, `Invalid wait: ${JSON.stringify(wait)}`)
    return /^\d+$/.test(wait) ? checkInteger("wait", Number(wait), 0, MAX_WAIT) : wait
}

/** Checks one event or time, or a list of them. */
export const checkWait = (wait: unknown): Wait | undefined => {
    const all = [wait].flat().filter(value => value != null).map(eventOrTime)
    if (!all.length) return undefined
    const times = all.filter(value => typeof value === "number")
    return {
        events: all.filter(value => typeof value === "string"),
        ...(times.length && {msec: Math.min(...times)}),
    }
}

/**
 * Checks the body of PUT and POST /app/chrome/tab/, and fills in what it leaves out.
 */
export const resolveOpenRequest = (body: unknown, config: Config, slotIds: string[]): OpenRequest => {
    const {url, slot, width, height, context = "default", wait} = (body ?? {}) as Partial<Record<keyof OpenRequest, unknown>>

    if (typeof url !== "string" || !PROTOCOLS.includes(URL.parse(url)?.protocol ?? "")) throw new HttpError(400, `Invalid url: ${JSON.stringify(url)}`)
    if (!CONTEXTS.includes(context as string)) throw new HttpError(400, `Invalid context: ${JSON.stringify(context)}`)

    // One of the two alone leaves the aspect ratio open.
    if ((width == null) !== (height == null)) throw new HttpError(400, "Specify both width and height")

    // Without a slot the window still goes to a definite one: the first, not wherever sway's focus happens to be.
    const first = slotIds[0]
    if (first == null) throw new HttpError(503, "sway has no output")
    if (slot != null && typeof slot !== "string") throw new HttpError(400, `Invalid slot: ${JSON.stringify(slot)}`)

    // The outputs are spaced so that a window up to the largest would not reach the next. An image with Chrome has a screen.
    const screen = config.screen!
    return {
        url,
        slot: slot ?? first,
        ...(width != null && {
            width: checkInteger("width", width, screen.minWidth, screen.maxWidth),
            height: checkInteger("height", height, screen.minHeight, screen.maxHeight),
        }),
        context: context as OpenRequest["context"],
        ...(wait != null && {wait: checkWait(wait)}),
    }
}

// The longest side Safari shows of a picture, in device pixels.
export const MAX_SIDE = 16384

// The shorter side of the first iPhone, in CSS pixels.
export const MIN_SIDE = 320

export const MAX_SCALE = 4

/** The page's size for a capture, in CSS pixels. Between the two heights, the page's own is taken. */
export interface CaptureSize {
    width: number
    minHeight: number
    maxHeight: number
    /** The page's devicePixelRatio. */
    scale: number
}

// What is no number is kept, for the message of its check.
const numberOf = (value: string): string | number => (/^\d+(\.\d+)?$/.test(value) ? Number(value) : value)

// "960" is a height, and "960-1920" is a range. An end left out is open.
const rangeOf = (height: string, max: number): Pick<CaptureSize, "minHeight" | "maxHeight"> => {
    const [, from, dash, to] = /^(\d*)(-?)(\d*)$/.exec(height) ?? []
    if (!from && !dash) throw new HttpError(400, `Invalid height: ${JSON.stringify(height)}`)

    const minHeight = checkInteger("height", Number(from || MIN_SIDE), MIN_SIDE, max)
    return {minHeight, maxHeight: dash ? checkInteger("height", Number(to || max), minHeight, max) : minHeight}
}

/**
 * Checks the query of capture.jpg. Without a size, the tab is captured as it is.
 */
export const resolveCaptureSize = ({width, height, scale}: {width?: string, height?: string, scale?: string}): CaptureSize | undefined => {
    if (width == null && height == null && scale == null) return undefined
    if (width == null || height == null) throw new HttpError(400, "Specify both width and height")

    const ratio = numberOf(scale ?? "1")
    if (typeof ratio !== "number" || ratio < 1 || ratio > MAX_SCALE) throw new HttpError(400, `Invalid scale: ${JSON.stringify(scale)} (1 to ${MAX_SCALE})`)

    const max = Math.floor(MAX_SIDE / ratio)
    return {
        width: checkInteger("width", numberOf(width), MIN_SIDE, max),
        ...rangeOf(height, max),
        scale: ratio,
    }
}

// X11's button4 and up are the wheel, which CDP's back and forward are not, so only three are taken.
const BUTTONS: Record<string, {button: string, buttons: number}> = {
    button1: {button: "left", buttons: 1},
    button2: {button: "middle", buttons: 4},
    button3: {button: "right", buttons: 2},
}

// The bits of CDP's Input.dispatchMouseEvent. mod4 is Meta.
const MODIFIER_BITS: Record<Modifier, number> = {mod1: 1, ctrl: 2, mod4: 4, shift: 8}

export interface ClickRequest {
    x: number
    y: number
    button: string
    buttons: number
    modifiers: number
    wait?: Wait
}

/**
 * Checks the body of POST /app/chrome/tab/:id/click, and turns bindsym's notation into what CDP takes.
 */
export const resolveClickRequest = (body: unknown): ClickRequest => {
    const {x, y, button = "button1", wait} = (body ?? {}) as Record<string, unknown>
    if (!Number.isInteger(x) || (x as number) < 0) throw new HttpError(400, `Invalid x: ${JSON.stringify(x)}`)
    if (!Number.isInteger(y) || (y as number) < 0) throw new HttpError(400, `Invalid y: ${JSON.stringify(y)}`)
    if (typeof button !== "string") throw new HttpError(400, `Invalid button: ${JSON.stringify(button)}`)

    const {modifiers, key} = parseCombo(button)
    const found = BUTTONS[key.toLowerCase()]
    if (!found) throw new HttpError(400, `Invalid button: ${button}`)

    return {x: x as number, y: y as number, ...found, modifiers: modifiers.reduce((bits, modifier) => bits | MODIFIER_BITS[modifier], 0), ...(wait != null && {wait: checkWait(wait)})}
}
