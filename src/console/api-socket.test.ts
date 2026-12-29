import assert from "node:assert/strict"
import {type TestContext, describe, it} from "node:test"
import {waitFor} from "../test-utils/fake-chrome.ts"
import {TAB, createInspectServer} from "../test-utils/inspect-server.ts"
import {runSocket} from "./api-socket.ts"

const TITLE = "console/api-socket.test.ts"

describe(TITLE, () => {
    const setup = async (t: TestContext) => {
        const chrome = await createInspectServer(t, {"1": {body: `{"a":1}`, base64Encoded: false}})
        const messages: (string | Uint8Array)[] = []
        const client = {
            createAuthTicket: async () => ({protocols: chrome.protocols(), expires_in: 30}),
            wsUrlOf: (path: string) => `ws://${chrome.origin}/${path}`,
        }
        const stop = new AbortController()
        const run = (request: object) => runSocket({client, path: "app/chrome/inspect", request, onMessage: data => messages.push(data), signal: stop.signal})
        return {...chrome, messages, run, stop, started: () => waitFor(() => messages.length > 0)}
    }

    it("hands over each message with a ticket for the token, and tells how it closed", async t => {
        const {run, started, messages, request, response, event} = await setup(t)
        const closed = run({tab: TAB.id, res: ["*"], maxCount: 1})
        await started()
        request("1", 1, "GET", "https://example.com/api")
        response("1", 2, {"content-type": "application/json"})
        event("Network.loadingFinished", {requestId: "1", timestamp: 3})
        assert.deepEqual(await closed, {code: 1000, reason: ""})
        const [start, sent, received, body, end] = messages.map(data => (typeof data === "string" ? JSON.parse(data) : Buffer.from(data).toString()))
        assert.ok(start.start)
        assert.equal(sent.request.url, "https://example.com/api")
        assert.equal(received.body, true)
        assert.equal(body, `{"a":1}`)
        assert.ok(end.end)
    })

    it("tells why the server refuses the request", async t => {
        const {run, messages} = await setup(t)
        const {code, reason} = await run({tab: TAB.id, maxTime: 0})
        assert.equal(code, 1008)
        assert.match(reason, /maxTime/)
        assert.deepEqual(messages, [])
    })

    it("closes as it is told to", async t => {
        const {run, started, stop} = await setup(t)
        const closed = run({tab: TAB.id, maxTime: 60000})
        await started()
        stop.abort()
        assert.equal((await closed).code, 1000)
    })
})
