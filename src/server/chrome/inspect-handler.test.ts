import assert from "node:assert/strict"
import {describe, it, type TestContext} from "node:test"
import type {WayuseClient} from "wayuse"
import {WebSocket} from "ws"
import {waitFor} from "../../test-utils/fake-chrome.ts"
import {EPOCH, TAB, createInspectServer, type Answers} from "../../test-utils/inspect-server.ts"
import {statusOf} from "../../test-utils/ws-client.ts"

const TITLE = "server/chrome/inspect-handler.test.ts"

type Message = WayuseClient.ChromeInspectMessage

describe(TITLE, () => {
    // Sends the first message, and keeps what comes: a message as it is, and a body as text in brackets.
    const setup = async (t: TestContext, first: unknown, answers?: Answers) => {
        const chrome = await createInspectServer(t, answers)
        const ws = new WebSocket(`ws://${chrome.origin}/app/chrome/inspect`, {headers: {authorization: `Bearer ${chrome.token}`}})
        const received: (Message | string)[] = []
        ws.on("message", (data, isBinary) => received.push(isBinary ? `[${data}]` : JSON.parse(String(data))))
        const closed = new Promise<string>(resolve => ws.once("close", (code, reason) => resolve(`${code} ${reason}`.trimEnd())))
        ws.once("open", () => ws.send(typeof first === "string" ? first : JSON.stringify(first)))
        return {...chrome, ws, received, closed, started: () => waitFor(() => received.length > 0)}
    }

    it("tells the start first, and ends as the tab closes", async t => {
        const {started, received, closed, closeTab, sent, connections} = await setup(t, {tab: TAB.id})
        await started()
        const [{time, ...start}] = received as [Message]
        assert.deepEqual(start, {no: 0, start: {url: TAB.target.url}})
        assert.ok(Math.abs(Date.now() - time) < 5000)
        assert.deepEqual(sent.filter(line => line.startsWith("page")), ["page Network.enable", "page Target.setAutoAttach"])
        closeTab()
        assert.equal(await closed, "1000")
        await waitFor(() => connections() === 0)
        assert.equal(connections(), 0)
    })

    it("sends no header and no body that is not asked for", async t => {
        const {started, received, closed, closeTab, request, response, event, sent} = await setup(t, {tab: TAB.id})
        await started()
        request("A", 1, "POST", "https://example.com/api?token=1", {hasPostData: true})
        response("A", 2, {"set-cookie": "sid=secret"})
        event("Network.loadingFinished", {requestId: "A"})
        closeTab()
        assert.equal(await closed, "1000")
        assert.deepEqual(received.slice(1), [
            {time: EPOCH + 1000, no: 1, request: {method: "POST", url: "https://example.com/api?token=1", headers: []}},
            {time: EPOCH + 2000, no: 1, response: {status: 200, statusText: "OK", protocol: "http/1.1", headers: []}},
        ])
        assert.ok(!sent.some(line => /getRe/.test(line)))
    })

    it("sends what is asked for alone, each body right after its message", async t => {
        const first = {tab: TAB.id, url: ["*/api*"], header: ["x-*"], req: ["application/json"], res: ["text/*"]}
        const {started, received, closed, closeTab, request, response, event} = await setup(t, first, {A: {postData: "ask", body: "answer"}, B: new Error("No resource")})
        await started()
        request("A", 1, "POST", "https://example.com/api", {hasPostData: true})
        response("A", 2, {"X-Id": "7\n8", "content-type": "text/plain; charset=utf-8", "date": "today"})
        event("Network.loadingFinished", {requestId: "A"})
        request("other", 3, "GET", "https://example.com/other")
        request("B", 4, "GET", "https://example.com/api/gone")
        response("B", 5, {"content-type": "text/plain"})
        event("Network.loadingFinished", {requestId: "B"})
        event("Network.loadingFailed", {requestId: "other", timestamp: 6, errorText: "net::ERR_FAILED"})
        await waitFor(() => received.length === 7)
        closeTab()
        assert.equal(await closed, "1000")

        const at = (no: number) => received.flatMap((message, i) => (typeof message !== "string" && message.no === no ? [message, ...message.body ? [received[i + 1]] : []] : []))
        assert.deepEqual(at(1), [
            {time: EPOCH + 1000, no: 1, request: {method: "POST", url: "https://example.com/api", headers: []}, body: true},
            "[ask]",
            {time: EPOCH + 2000, no: 1, response: {status: 200, statusText: "OK", protocol: "http/1.1", headers: [["X-Id", "7"], ["X-Id", "8"]]}, body: true},
            "[answer]",
        ])
        assert.deepEqual(at(2), [])
        assert.deepEqual((at(3) as Message[]).map(({body}) => body), [undefined, false])
    })

    it("tells why a request failed", async t => {
        const {started, received, closed, closeTab, request, event} = await setup(t, {tab: TAB.id})
        await started()
        request("A", 1, "GET", "https://example.com/")
        event("Network.loadingFailed", {requestId: "A", timestamp: 2, errorText: "net::ERR_CONNECTION_REFUSED"})
        closeTab()
        await closed
        assert.deepEqual(received.at(-1), {time: EPOCH + 2000, no: 1, failure: "net::ERR_CONNECTION_REFUSED"})
    })

    it("watches a frame and a worker before they go on, and asks the session that has the body", async t => {
        const {started, received, event, request, response, sent} = await setup(t, {tab: TAB.id, res: ["*"]}, {A: {body: "from worker"}})
        await started()
        event("Target.attachedToTarget", {sessionId: "worker", targetInfo: {type: "worker"}, waitingForDebugger: true})
        await waitFor(() => sent.includes("worker Runtime.runIfWaitingForDebugger"))
        assert.deepEqual(sent.filter(line => line.startsWith("worker")), ["worker Network.enable", "worker Target.setAutoAttach", "worker Runtime.runIfWaitingForDebugger"])
        request("A", 1, "GET", "https://example.com/worker.js")
        response("A", 2, {}, "worker")
        event("Network.loadingFinished", {requestId: "A"}, "worker")
        event("Target.detachedFromTarget", {sessionId: "worker"})
        await waitFor(() => received.includes("[from worker]"))
        assert.equal(received.at(-1), "[from worker]")
        assert.ok(sent.includes("worker Network.getResponseBody"))
    })

    it("sends what is left as the time is up", async t => {
        const {started, received, closed, request, response} = await setup(t, {tab: TAB.id, res: ["*"], time: 200})
        await started()
        request("A", 1, "GET", "https://example.com/events")
        response("A", 2)
        assert.equal(await closed, "1000")
        assert.deepEqual((received as Message[]).map(({no, body}) => [no, body]), [[0, undefined], [1, undefined], [1, undefined]])
    })

    it("lets Chrome go as the client leaves", async t => {
        const {started, ws, connections, lines} = await setup(t, {tab: TAB.id})
        await started()
        assert.equal(connections(), 1)
        ws.close()
        await waitFor(() => connections() === 0)
        assert.equal(connections(), 0)
        assert.deepEqual(lines, [])
    })

    it("refuses a first message that is wrong, before Chrome is asked", async t => {
        const refusals: [unknown, string][] = [
            ["{", "Invalid request"],
            ["null", "Invalid tab: undefined"],
            [{tab: "T"}, "Invalid tab: T"],
            [{tab: "\u3042".repeat(200)}, `Invalid tab: ${"\u3042".repeat(35)}\ufffd`],
            [{tab: TAB.id, url: "*"}, "Invalid url"],
            [{tab: TAB.id, res: [1]}, "Invalid res"],
            [{tab: TAB.id, time: 0}, "Invalid time: 0 (1 to 2147483647)"],
            [{tab: TAB.id, time: 2147483648}, "Invalid time: 2147483648 (1 to 2147483647)"],
            [{tab: TAB.id, time: "10"}, "Invalid time: 10 (1 to 2147483647)"],
        ]
        await Promise.all(refusals.map(async ([first, reason]) => {
            const {closed, sent, received} = await setup(t, first)
            assert.equal(await closed, `1008 ${reason}`)
            assert.deepEqual([sent, received], [[], []])
        }))
    })

    it("tells a tab that is not there from a Chrome that is not", async t => {
        const missing = await setup(t, {tab: "F".repeat(32)})
        assert.equal(await missing.closed, `1008 Tab not found: ${"F".repeat(32)}`)
        assert.deepEqual(missing.lines, [])

        const {started, received, closed, crash, request, lines} = await setup(t, {tab: TAB.id})
        await started()
        request("A", 1, "GET", "https://example.com/")
        // Its headers on the wire have not come, so it is still waiting.
        await new Promise(resolve => setTimeout(resolve, 50))
        crash()
        assert.equal(await closed, "1011 Chrome closed the connection")
        assert.equal((received.at(-1) as Message).no, 1)
        assert.equal(lines.length, 1)
    })

    it("takes a token as the other WebSockets do", async t => {
        const {origin} = await createInspectServer(t)
        assert.equal(await statusOf(`http://${origin}/app/chrome/inspect`), 401)
        assert.equal(await statusOf(`http://${origin}/app/chrome/inspect`, "v1.wayuse, ticket.nosuch"), 403)
    })
})
