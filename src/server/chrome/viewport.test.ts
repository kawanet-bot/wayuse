import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {HttpError} from "../http-error.ts"
import type {CDP} from "./cdp.ts"
import {checkHeight, checkViewport, stretchPage} from "./viewport.ts"

const TITLE = "server/chrome/viewport.test.ts"

const status = (code: number, message: RegExp) => (error: unknown): boolean => error instanceof HttpError && error.status === code && message.test(error.message)

describe(TITLE, () => {
    it("fills in the scale of a viewport, and tells a phone by its width", () => {
        assert.equal(checkViewport(undefined), undefined)
        assert.deepEqual(checkViewport({width: 743, height: 852}), {width: 743, height: 852, scale: 1, mobile: true})
        assert.deepEqual(checkViewport({width: 744, height: 1133, scale: 2.5}), {width: 744, height: 1133, scale: 2.5, mobile: false})
    })

    it("bounds a viewport by the smallest phone and by the pixels of its picture", () => {
        assert.equal(checkViewport({width: 320, height: 320})?.height, 320)
        assert.equal(checkViewport({width: 1280, height: 5461, scale: 3})?.height, 5461)
        assert.throws(() => checkViewport({width: 1280, height: 5462, scale: 3}), status(400, /^Invalid height: 5462 \(320 to 5461\)/))
        for (const width of [319, 16385, 390.5, "393", undefined]) assert.throws(() => checkViewport({width, height: 960}), status(400, /^Invalid width/), String(width))
        for (const scale of [0, 0.9, 4.1, -1, NaN, "2"]) assert.throws(() => checkViewport({width: 1280, height: 960, scale}), status(400, /^Invalid scale: .* \(1 to 4\)/), String(scale))
    })

    it("takes a height or a range of them, with either end left out", () => {
        const range = (height: string) => Object.values(checkHeight(height)!)
        assert.equal(checkHeight(undefined), undefined)
        assert.deepEqual(range("960"), [960, 960])
        assert.deepEqual(range("960-1920"), [960, 1920])
        assert.deepEqual(range("-1920"), [320, 1920])
        assert.deepEqual(range("960-"), [960, 16384])
        for (const height of ["", "0", "319", "-319", "1920-960", "960-16385", "320-640-960", "960.5", "tall"]) assert.throws(() => range(height), status(400, /^Invalid height/), height)
    })

    it("gives the page its own height within the range, and within the pixels of its picture", async () => {
        const heightsOf = async (height: string, scale: number, pageHeight: number) => {
            const heights: number[] = []
            const send = async (method: string, params: {height?: number} = {}) => {
                if (method === "Runtime.evaluate") return {result: {value: pageHeight / 400}}
                heights.push(params.height!)
            }
            await stretchPage({send} as unknown as CDP, "page", {width: 400, height: 800, scale, mobile: true}, checkHeight(height)!)
            return heights
        }
        assert.deepEqual(await heightsOf("960", 1, 1500), [960])
        assert.deepEqual(await heightsOf("960-1920", 1, 1500), [960, 1500])
        assert.deepEqual(await heightsOf("960-1920", 1, 700), [960, 960])
        assert.deepEqual(await heightsOf("960-1920", 1, 5000), [960, 1920])
        assert.deepEqual(await heightsOf("960-", 2, 9000), [960, 8192])
        await assert.rejects(heightsOf("9000", 2, 1500), status(400, /^Invalid height: 9000 \(320 to 8192\)/))
    })
})
