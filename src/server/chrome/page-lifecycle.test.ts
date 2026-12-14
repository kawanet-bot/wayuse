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
    const cdp = {
        send: async (method: string) => (method === "Page.getFrameTree" ? {frameTree: {frame: {id: FRAME, loaderId: OLD}}} : {}),
        on: (_method: string, listener: (params: any, sessionId?: string) => void) => {
            listeners.push(listener)
            return () => undefined
        },
        close: () => undefined,
    } as CDP
    const emit = (name: string, loaderId = NEW, frameId = FRAME, sessionId = SESSION) => listeners.forEach(listener => listener({name, loaderId, frameId}, sessionId))
    return {cdp, emit}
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
        const loaded = (await watchLifecycle(cdp, SESSION)).loaded("networkAlmostIdle")
        emit("load")
        assert.equal(await settled(loaded), false)
        emit("networkAlmostIdle")
        assert.equal(await settled(loaded), true)
    })

    it("resolves for an event that came before it was asked for", async () => {
        const {cdp, emit} = fakePage()
        const lifecycle = await watchLifecycle(cdp, SESSION)
        emit("DOMContentLoaded")
        assert.equal(await settled(lifecycle.loaded("DOMContentLoaded")), true)
    })

    it("passes over the load that was there, a frame inside the page, and another page", async () => {
        const {cdp, emit} = fakePage()
        const loaded = (await watchLifecycle(cdp, SESSION)).loaded("load")
        emit("load", OLD)
        emit("load", NEW, "SUBFRAME")
        emit("load", NEW, FRAME, "OTHER-SESSION")
        assert.equal(await settled(loaded), false)
        emit("load")
        assert.equal(await settled(loaded), true)
    })

    it("gives up with a 504 that names the event", async () => {
        const {cdp} = fakePage()
        const lifecycle = await watchLifecycle(cdp, SESSION, 1)
        await assert.rejects(lifecycle.loaded("networkIdle"), (error: unknown) => error instanceof HttpError && error.status === 504 && /networkIdle/.test(error.message))
    })
})
