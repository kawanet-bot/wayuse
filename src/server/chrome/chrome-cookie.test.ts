import assert from "node:assert/strict"
import {describe, it} from "node:test"
import type {CDP} from "./cdp.ts"
import {type CdpCookie, deleteChromeCookies, getChromeCookie, getChromeCookies} from "./chrome-cookie.ts"

const TITLE = "server/chrome/chrome-cookie.test.ts"

const TAB = "0123456789ABCDEF0123456789ABCDEF"
const URL_OF_TAB = "https://app.example.test/home"

const cdpCookie = (name: string, value: string, over: Partial<CdpCookie> = {}): CdpCookie =>
    ({name, value, domain: "app.example.test", path: "/", expires: -1, session: true, httpOnly: false, secure: true, ...over})

const COOKIES = [
    cdpCookie("sid", "host-value", {httpOnly: true, sameSite: "Lax"}),
    cdpCookie("sid", "domain-value", {domain: ".example.test"}),
    cdpCookie("theme", "dark", {expires: 2000000000.5, session: false, partitionKey: {topLevelSite: "https://example.test"}}),
]

// A Chrome with one tab. The fields of CDP that are not published go along, as Chrome sends more than is read.
const fakeChrome = () => {
    const sent: [string, object | undefined][] = []
    const cdp: CDP = {
        send: async (method: string, params?: object) => {
            sent.push([method, params])
            const answers: Record<string, object> = {
                "Target.getTargets": {targetInfos: [{targetId: TAB, type: "page"}]},
                "Target.getTargetInfo": {targetInfo: {url: URL_OF_TAB}},
                "Target.attachToTarget": {sessionId: "S"},
                "Network.getCookies": {cookies: COOKIES.map(cookie => ({...cookie, size: 10, priority: "Medium"}))},
            }
            return (answers[method] ?? {}) as any
        },
        on: () => () => undefined,
        close: () => undefined,
    }
    return {cdp, sent, deleted: () => sent.filter(([method]) => method === "Network.deleteCookies").map(([, params]) => params)}
}

const HOST_SID = {name: "sid", domain: "app.example.test", path: "/", expires: undefined, httpOnly: true, secure: true, sameSite: "Lax"}
const DOMAIN_SID = {name: "sid", domain: ".example.test", path: "/", expires: undefined, httpOnly: false, secure: true, sameSite: undefined}
const THEME = {name: "theme", domain: "app.example.test", path: "/", expires: "2033-05-18T03:33:20Z", httpOnly: false, secure: true, sameSite: undefined}

describe(TITLE, () => {
    it("lists the cookies sent to the tab's URL, without their values", async () => {
        const {cdp, sent} = fakeChrome()
        assert.deepEqual(await getChromeCookies(cdp, TAB), [HOST_SID, DOMAIN_SID, THEME])
        assert.deepEqual(sent.find(([method]) => method === "Network.getCookies")![1], {urls: [URL_OF_TAB]})
    })

    it("gives the values of every cookie of a name", async () => {
        const {cdp} = fakeChrome()
        assert.deepEqual(await getChromeCookie(cdp, TAB, "sid"), [{...HOST_SID, value: "host-value"}, {...DOMAIN_SID, value: "domain-value"}])
    })

    it("deletes the cookies of a name, each by its domain, path and partition", async () => {
        const {cdp, deleted} = fakeChrome()
        assert.deepEqual(await deleteChromeCookies(cdp, TAB, "theme"), [THEME])
        assert.deepEqual(deleted(), [{name: "theme", domain: "app.example.test", path: "/", partitionKey: {topLevelSite: "https://example.test"}}])
    })

    it("deletes every cookie of the page without a name", async () => {
        const {cdp, deleted} = fakeChrome()
        assert.equal((await deleteChromeCookies(cdp, TAB)).length, 3)
        assert.equal(deleted().length, 3)
    })

    it("refuses a name no cookie has, and a tab that is not there, with nothing deleted", async () => {
        const {cdp, deleted} = fakeChrome()
        await assert.rejects(getChromeCookie(cdp, TAB, "nosuch"), {status: 404, message: "Cookie not found: nosuch"})
        await assert.rejects(deleteChromeCookies(cdp, TAB, "nosuch"), {status: 404})
        await assert.rejects(deleteChromeCookies(cdp, "F".repeat(32)), {status: 404, message: /^Tab not found/})
        assert.deepEqual(deleted(), [])
    })
})
