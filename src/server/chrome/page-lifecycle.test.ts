import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {HttpError} from "../http-error.ts"
import type {CDP} from "./cdp.ts"
import {watchLifecycle} from "./page-lifecycle.ts"

const TITLE = "server/chrome/page-lifecycle.test.ts"

const SESSION = "SESSION"
const FRAME = "FRAME"
const OLD = "LOADER-OLD"
const NEW = "LOADER-NEW"

// A Chrome reduced to one page: it tells the frame and the load it has, and the test plays its events.
const fakePage = () => {
    const listeners: ((params: any, sessionId?: string) => void)[] = []
    const detached: ((params: any) => void)[] = []
    const cdp = {
        send: async (method: string) => (method === "Page.getFrameTree" ? {frameTree: {frame: {id: FRAME, loaderId: OLD}}} : {}),
        on: (method: string, listener: (params: any, sessionId?: string) => void) => {
            (method === "Page.lifecycleEvent" ? listeners : detached).push(listener)
            return () => undefined
        },
        close: () => undefined,
    } as CDP
    const emit = (name: string, loaderId = NEW, frameId = FRAME, sessionId = SESSION) => listeners.forEach(listener => listener({name, loaderId, frameId}, sessionId))
    const detach = (sessionId = SESSION) => detached.forEach(listener => listener({sessionId}))
    return {cdp, emit, detach}
}

const settled = async (promise: Promise<void>): Promise<boolean> => {
    let done = false
    void promise.then(() => done = true, () => undefined)
    await new Promise(resolve => setImmediate(resolve))
    return done
}

describe(TITLE, () => {
    it("resolves at the event of a load begun after the watch", async () => {
        const {cdp, emit} = fakePage()
        const loaded = (await watchLifecycle(cdp, SESSION)).loaded({events: ["networkAlmostIdle"]})
        emit("load")
        assert.equal(await settled(loaded), false)
        emit("networkAlmostIdle")
        assert.equal(await settled(loaded), true)
    })

    it("resolves at the first of several events", async () => {
        const {cdp, emit} = fakePage()
        const loaded = (await watchLifecycle(cdp, SESSION)).loaded({events: ["networkIdle", "load"]})
        emit("DOMContentLoaded")
        assert.equal(await settled(loaded), false)
        emit("load")
        assert.equal(await settled(loaded), true)
    })

    it("resolves for an event that came before it was asked for", async () => {
        const {cdp, emit} = fakePage()
        const lifecycle = await watchLifecycle(cdp, SESSION)
        emit("DOMContentLoaded")
        assert.equal(await settled(lifecycle.loaded({events: ["DOMContentLoaded"]})), true)
    })

    it("passes over the load that was there, a frame inside the page, and another page", async () => {
        const {cdp, emit} = fakePage()
        const loaded = (await watchLifecycle(cdp, SESSION)).loaded({events: ["load"]})
        emit("load", OLD)
        emit("load", NEW, "SUBFRAME")
        emit("load", NEW, FRAME, "OTHER-SESSION")
        assert.equal(await settled(loaded), false)
        emit("load")
        assert.equal(await settled(loaded), true)
    })

    it("counts the load that was there when asked to, and still no frame inside the page", async () => {
        const {cdp, emit} = fakePage()
        const loaded = (await watchLifecycle(cdp, SESSION, {current: true})).loaded({events: ["load"]})
        emit("load", OLD, "SUBFRAME")
        assert.equal(await settled(loaded), false)
        emit("load", OLD)
        assert.equal(await settled(loaded), true)
    })

    it("ends with a 404 when the tab closes, and not when another does", async () => {
        const {cdp, detach} = fakePage()
        const loaded = (await watchLifecycle(cdp, SESSION)).loaded({events: ["load"]})
        loaded.catch(() => undefined)
        detach("OTHER-SESSION")
        assert.equal(await settled(loaded), false)
        detach()
        await assert.rejects(loaded, (error: unknown) => error instanceof HttpError && error.status === 404 && /load/.test(error.message))
    })

    it("gives up with a 504 that names the event", async () => {
        const {cdp} = fakePage()
        const lifecycle = await watchLifecycle(cdp, SESSION, {timeout: 1})
        await assert.rejects(lifecycle.loaded({events: ["networkIdle"]}), (error: unknown) => error instanceof HttpError && error.status === 504 && /networkIdle/.test(error.message))
    })

    it("leaves the limit to a wait with a time of its own", async () => {
        const {cdp, emit} = fakePage()
        const loaded = (await watchLifecycle(cdp, SESSION, {timeout: 1})).loaded({events: ["load"], msec: 60000})
        await new Promise(resolve => setTimeout(resolve, 20))
        emit("load")
        await loaded
    })
})
