import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {resolveConfig} from "../../build/config.ts"
import {HttpError} from "../http-error.ts"
import {checkTabId, checkWait, resolveCaptureSize, resolveClickRequest, resolveOpenRequest} from "./chrome-request.ts"

const TITLE = "server/chrome/chrome-request.test.ts"

const status = (code: number, message: RegExp) => (error: unknown): boolean => error instanceof HttpError && error.status === code && message.test(error.message)

describe(TITLE, () => {
    const config = resolveConfig({screen: {width: 1920, height: 1080}}, "wayuse.config.ts")
    const slots = ["HEADLESS-1", "HEADLESS-2"]

    it("fills in the first slot and the default context, and no size", () => {
        assert.deepEqual(resolveOpenRequest({url: "https://example.test/"}, config, slots), {
            url: "https://example.test/", slot: "HEADLESS-1", context: "default",
        })
    })

    it("keeps what is given", () => {
        const request = {url: "about:blank", slot: "HEADLESS-2", width: 1024, height: 768, context: "temporary"}
        assert.deepEqual(resolveOpenRequest(request, config, slots), request)
    })

    it("keeps the event to wait for as it is, and refuses what is no name", () => {
        assert.deepEqual(resolveOpenRequest({url: "about:blank", wait: "networkAlmostIdle"}, config, slots).wait, {events: ["networkAlmostIdle"]})
        assert.throws(() => resolveOpenRequest({url: "about:blank", wait: "load now"}, config, slots), status(400, /Invalid wait/))
        assert.throws(() => resolveOpenRequest({url: "about:blank", wait: true}, config, slots), status(400, /Invalid wait/))
    })

    it("takes a wait of digits as milliseconds, up to a minute", () => {
        assert.deepEqual(checkWait("250"), {events: [], msec: 250})
        assert.deepEqual(checkWait(250), {events: [], msec: 250})
        assert.deepEqual(checkWait("0"), {events: [], msec: 0})
        assert.deepEqual(checkWait(60000), {events: [], msec: 60000})
        assert.equal(checkWait(undefined), undefined)
        for (const wait of ["60001", 60001, -1, "-1", 1.5, "1.5", ""]) assert.throws(() => checkWait(wait), status(400, /^Invalid wait/), String(wait))
    })

    it("takes a list of events and times, and the shortest of the times", () => {
        assert.deepEqual(checkWait(["networkAlmostIdle", "3000"]), {events: ["networkAlmostIdle"], msec: 3000})
        assert.deepEqual(checkWait([500, "load", 3000, "networkIdle"]), {events: ["load", "networkIdle"], msec: 500})
        assert.deepEqual(checkWait(["load"]), {events: ["load"]})
        assert.equal(checkWait([]), undefined)
        for (const wait of [["load", "a b"], ["load", 60001], [["load"]], ["load", ""]]) assert.throws(() => checkWait(wait), status(400, /^Invalid wait/), JSON.stringify(wait))
    })

    it("refuses a URL that is not http:, https: or about:", () => {
        for (const url of ["file:///etc/passwd", "javascript:alert(1)", "chrome://settings/", "example.test", "", undefined, 1]) {
            assert.throws(() => resolveOpenRequest({url}, config, slots), status(400, /^Invalid url/), String(url))
        }
        assert.throws(() => resolveOpenRequest(undefined, config, slots), status(400, /^Invalid url/))
    })

    it("refuses a width without a height, and a size out of range", () => {
        const url = "about:blank"
        assert.throws(() => resolveOpenRequest({url, width: 1280}, config, slots), status(400, /both width and height/))
        assert.throws(() => resolveOpenRequest({url, width: 767, height: 768}, config, slots), status(400, /^Invalid width: 767/))
        assert.throws(() => resolveOpenRequest({url, width: 1280, height: 1921}, config, slots), status(400, /^Invalid height: 1921/))
        assert.throws(() => resolveOpenRequest({url, width: "1280", height: 960}, config, slots), status(400, /^Invalid width/))
    })

    it("takes the bounds of a size from the image's configuration", () => {
        const url = "about:blank"
        const bounded = resolveConfig({screen: {width: 1024, height: 768, minWidth: 800, minHeight: 600, maxWidth: 1100, maxHeight: 900}}, "wayuse.config.ts")
        assert.equal(resolveOpenRequest({url, width: 800, height: 900}, bounded, slots).width, 800)
        assert.throws(() => resolveOpenRequest({url, width: 799, height: 768}, bounded, slots), status(400, /^Invalid width: 799 \(800 to 1100\)/))
        assert.throws(() => resolveOpenRequest({url, width: 1024, height: 901}, bounded, slots), status(400, /^Invalid height: 901 \(600 to 900\)/))
    })

    it("refuses an unknown context, and answers 503 while sway has no output", () => {
        assert.throws(() => resolveOpenRequest({url: "about:blank", context: "incognito"}, config, slots), status(400, /^Invalid context/))
        assert.throws(() => resolveOpenRequest({url: "about:blank"}, config, []), status(503, /no output/))
    })

    it("takes the size of a capture from a query, with a scale of 1", () => {
        assert.equal(resolveCaptureSize({}), undefined)
        assert.deepEqual(resolveCaptureSize({width: "1280", height: "960"}), {width: 1280, minHeight: 960, maxHeight: 960, scale: 1})
        assert.deepEqual(resolveCaptureSize({width: "390", height: "844", scale: "2.5"}), {width: 390, minHeight: 844, maxHeight: 844, scale: 2.5})
    })

    it("refuses a capture without both sides, and a scale that is no ratio", () => {
        for (const size of [{width: "1280"}, {height: "960"}, {scale: "2"}]) assert.throws(() => resolveCaptureSize(size), status(400, /both width and height/))
        for (const scale of ["0", "0.9", "4.1", "-1", "2x", ""]) assert.throws(() => resolveCaptureSize({width: "1280", height: "960", scale}), status(400, /^Invalid scale: .* \(1 to 4\)/), scale)
        for (const width of ["0", "319", "-1", "390.5", "wide", ""]) assert.throws(() => resolveCaptureSize({width, height: "960"}), status(400, /^Invalid width/), width)
    })

    it("takes a range of heights, with either end left out", () => {
        const range = (height: string, scale?: string) => {
            const size = resolveCaptureSize({width: "1280", height, scale})
            return [size?.minHeight, size?.maxHeight]
        }
        assert.deepEqual(range("960-1920"), [960, 1920])
        assert.deepEqual(range("-1920"), [320, 1920])
        assert.deepEqual(range("960-"), [960, 16384])
        assert.deepEqual(range("960-", "2"), [960, 8192])
        for (const height of ["", "0", "319", "-319", "1920-960", "960-16385", "320-640-960", "960.5", "tall"]) assert.throws(() => range(height), status(400, /^Invalid height/), height)
    })

    it("bounds a capture by the smallest phone and by the pixels of its picture", () => {
        assert.equal(resolveCaptureSize({width: "320", height: "320"})?.minHeight, 320)
        assert.equal(resolveCaptureSize({width: "1280", height: "4096", scale: "4"})?.maxHeight, 4096)
        assert.equal(resolveCaptureSize({width: "1280", height: "16384"})?.maxHeight, 16384)
        assert.equal(resolveCaptureSize({width: "1280", height: "5461", scale: "3"})?.maxHeight, 5461)
        assert.throws(() => resolveCaptureSize({width: "1280", height: "5462", scale: "3"}), status(400, /^Invalid height: 5462 \(320 to 5461\)/))
        assert.throws(() => resolveCaptureSize({width: "16385", height: "960"}), status(400, /^Invalid width: 16385 \(320 to 16384\)/))
    })

    it("turns a button in bindsym's notation into CDP's button and modifier bits", () => {
        assert.deepEqual(resolveClickRequest({x: 10, y: 20}), {x: 10, y: 20, button: "left", buttons: 1, modifiers: 0})
        assert.deepEqual(resolveClickRequest({x: 0, y: 0, button: "ctrl+shift+button3"}), {x: 0, y: 0, button: "right", buttons: 2, modifiers: 10})
        assert.deepEqual(resolveClickRequest({x: 0, y: 0, button: "mod1+mod4+Button2"}), {x: 0, y: 0, button: "middle", buttons: 4, modifiers: 5})
    })

    it("keeps the event a click waits for, and refuses what is no name", () => {
        assert.deepEqual(resolveClickRequest({x: 1, y: 2, wait: "load"}).wait, {events: ["load"]})
        assert.throws(() => resolveClickRequest({x: 1, y: 2, wait: "a b"}), status(400, /Invalid wait/))
    })

    it("refuses a click without whole coordinates, and a button CDP has none for", () => {
        for (const body of [undefined, {x: 1}, {x: -1, y: 0}, {x: 1.5, y: 0}, {x: "1", y: 0}]) {
            assert.throws(() => resolveClickRequest(body), status(400, /^Invalid [xy]/), JSON.stringify(body))
        }
        for (const button of ["button4", "button", "l", 1]) {
            assert.throws(() => resolveClickRequest({x: 0, y: 0, button}), status(400, /^Invalid button/), String(button))
        }
    })

    it("takes a tab id of CDP's shape alone", () => {
        const id = "0123456789ABCDEF0123456789ABCDEF"
        assert.equal(checkTabId(id), id)
        for (const bad of ["", "abc", id.toLowerCase(), `${id}0`, "../slot/HEADLESS-1"]) {
            assert.throws(() => checkTabId(bad), status(400, /^Invalid tab/), bad)
        }
    })
})
