import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {type Exchange, createExchanges} from "./inspect-exchanges.ts"

const TITLE = "server/chrome/inspect-exchanges.test.ts"

describe(TITLE, () => {
    // The clock is 1000 seconds ahead of the time of Chrome.
    const setup = () => {
        const told: string[] = []
        const exchanges = new Map<number, Exchange>()
        const {event, end} = createExchanges({
            onRequest: (exchange, headers) => {
                exchanges.set(exchange.no, exchange)
                told.push(`${exchange.no} ${exchange.time} ${exchange.request.method} ${exchange.request.url} ${headers.Cookie ?? "-"}`)
            },
            onResponse: ({no}, {time, status, headers, cached}) => told.push(`${no} ${time} ${status} ${headers["Set-Cookie"] ?? "-"}${cached ? " cached" : ""}`),
            onFailure: ({no}, time, reason) => told.push(`${no} ${time} ${reason}`),
        })
        const request = (requestId: string, timestamp: number, url: string, more = {}, sessionId = "page") =>
            event("requestWillBeSent", {requestId, timestamp, wallTime: timestamp + 1000, request: {method: "GET", url, headers: {}}, ...more}, sessionId)
        const sent = (requestId: string, Cookie: string) => event("requestWillBeSentExtraInfo", {requestId, headers: {Cookie}}, "page")
        const received = (requestId: string, statusCode: number, cookie: string) => event("responseReceivedExtraInfo", {requestId, statusCode, headers: {"Set-Cookie": cookie}}, "page")
        const response = (requestId: string, timestamp: number, status: number, hasExtraInfo: boolean, more = {}) =>
            event("responseReceived", {requestId, timestamp, hasExtraInfo, response: {status, statusText: "", headers: {}, ...more}}, "page")
        return {told, exchanges, event, end, request, sent, received, response}
    }

    it("tells a request with the headers on the wire, and then its response", async () => {
        const {told, exchanges, event, request, sent, received, response} = setup()
        request("A", 1, "https://example.com/")
        assert.deepEqual(told, [], "the cookies are not there yet")
        sent("A", "a=1")
        response("A", 2, 200, true)
        assert.deepEqual(told, ["1 1001 GET https://example.com/ a=1"])
        received("A", 304, "b=2")
        assert.deepEqual(told.slice(1), ["1 1002 304 b=2"])

        // A worker ends the request that its page began.
        event("loadingFinished", {requestId: "A"}, "worker")
        assert.deepEqual(await exchanges.get(1)!.finished, {sessionId: "worker"})
    })

    it("takes the headers that come ahead of the request, or after its end", () => {
        const {told, event, request, sent, received, response} = setup()
        sent("A", "a=1")
        request("A", 1, "https://example.com/early")
        received("A", 200, "b=2")
        response("A", 2, 200, true)
        request("B", 3, "https://example.com/late")
        response("B", 4, 200, true)
        event("loadingFinished", {requestId: "B"}, "page")
        sent("B", "c=3")
        received("B", 200, "d=4")
        assert.deepEqual(told, ["1 1001 GET https://example.com/early a=1", "1 1002 200 b=2", "2 1003 GET https://example.com/late c=3", "2 1004 200 d=4"])
    })

    it("tells each step of a redirect with its own headers", async () => {
        const {told, exchanges, request, sent, received, response} = setup()
        const redirect = (status: number, redirectHasExtraInfo: boolean) => ({redirectHasExtraInfo, redirectResponse: {status, statusText: "", headers: {}}})
        request("A", 1, "http://example.com/")
        // Chrome itself goes from http: to https:, and nothing is on the wire.
        request("A", 2, "https://example.com/", redirect(307, false))
        sent("A", "a=1")
        request("A", 3, "https://example.com/home", redirect(302, true))
        received("A", 302, "b=2")
        sent("A", "b=2")
        received("A", 200, "c=3")
        response("A", 4, 200, true)
        assert.deepEqual(told, [
            "1 1001 GET http://example.com/ -",
            "1 1002 307 -",
            "2 1002 GET https://example.com/ a=1",
            "2 1003 302 b=2",
            "3 1003 GET https://example.com/home b=2",
            "3 1004 200 c=3",
        ])
        assert.equal(await exchanges.get(2)!.finished, undefined)
    })

    it("tells a cached response, which has no headers of the wire", () => {
        const {told, event, request, response} = setup()
        request("A", 1, "https://example.com/disk.css")
        response("A", 2, 200, false, {fromDiskCache: true})
        request("B", 3, "https://example.com/memory.png")
        event("requestServedFromCache", {requestId: "B"})
        response("B", 4, 200, false)
        assert.deepEqual(told.filter(line => /200/.test(line)), ["1 1002 200 - cached", "2 1004 200 - cached"])
    })

    it("does not wait for the headers on the wire of a cached response that says they come", () => {
        const {told, event, request, response} = setup()
        request("A", 1, "https://example.com/memory.js")
        event("requestServedFromCache", {requestId: "A"})
        response("A", 2, 200, true)
        assert.deepEqual(told, ["1 1001 GET https://example.com/memory.js -", "1 1002 200 - cached"])
    })

    it("tells a page that a prefetch had ready, and the prefetch itself with its headers", () => {
        const {told, event, request, sent, received} = setup()
        const open = (requestId: string, timestamp: number, type: string) => {
            request(requestId, timestamp, "https://example.com/hop")
            request(requestId, timestamp + 1, "https://example.com/next", {redirectHasExtraInfo: true, redirectResponse: {status: 302, statusText: "", headers: {}}})
            event("responseReceived", {requestId, type, timestamp: timestamp + 2, hasExtraInfo: true, response: {status: 200, statusText: "", headers: {}, fromPrefetchCache: true}})
        }
        open("A", 1, "Prefetch")
        assert.deepEqual(told.splice(0), [], "the cookies are not there yet")
        for (const status of [302, 200]) {
            sent("A", "a=1")
            received("A", status, "b=2")
        }
        assert.deepEqual(told.splice(0), ["1 1001 GET https://example.com/hop a=1", "1 1002 302 b=2", "2 1002 GET https://example.com/next a=1", "2 1003 200 b=2"])

        open("B", 11, "Document")
        assert.deepEqual(told, ["3 1011 GET https://example.com/hop -", "3 1012 302 - cached", "4 1012 GET https://example.com/next -", "4 1013 200 - cached"])
    })

    it("tells a failure once, before a response or after it", async () => {
        const {told, exchanges, event, request, sent, received, response} = setup()
        request("A", 1, "https://example.com/refused")
        event("loadingFailed", {requestId: "A", timestamp: 2, errorText: "net::ERR_CONNECTION_REFUSED"})
        sent("A", "late=1")
        request("B", 3, "https://example.com/events")
        sent("B", "a=1")
        received("B", 200, "b=2")
        response("B", 4, 200, true)
        event("loadingFailed", {requestId: "B", timestamp: 5, errorText: "net::ERR_ABORTED"})
        assert.deepEqual(told, [
            "1 1001 GET https://example.com/refused -",
            "1 1002 net::ERR_CONNECTION_REFUSED",
            "2 1003 GET https://example.com/events a=1",
            "2 1004 200 b=2",
            "2 1005 net::ERR_ABORTED",
        ])
        assert.equal(await exchanges.get(2)!.finished, undefined)
    })

    it("leaves out data: and blob:, and what began before", () => {
        const {told, event, request, response, end} = setup()
        request("A", 1, "data:text/plain,a")
        response("A", 2, 200, false)
        request("B", 3, "blob:https://example.com/x")
        response("C", 4, 200, true)
        event("loadingFinished", {requestId: "C"})
        event("dataReceived", {requestId: "C"})
        end()
        assert.deepEqual(told, [])
    })

    it("tells what is left at the end", async () => {
        const {told, exchanges, request, sent, response, end} = setup()
        request("A", 1, "https://example.com/waiting")
        request("B", 2, "https://example.com/events")
        sent("B", "a=1")
        response("B", 3, 200, true)
        end()
        assert.deepEqual(told, ["2 1002 GET https://example.com/events a=1", "1 1001 GET https://example.com/waiting -", "2 1003 200 -"])
        assert.equal(await exchanges.get(2)!.finished, undefined)
    })
})
