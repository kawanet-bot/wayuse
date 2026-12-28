import assert from "node:assert/strict"
import {EventEmitter, once} from "node:events"
import {mkdtemp, rm, writeFile} from "node:fs/promises"
import http from "node:http"
import type net from "node:net"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {PassThrough} from "node:stream"
import {describe, it, type TestContext} from "node:test"
import {type WebSocket, WebSocketServer} from "ws"
import {waitFor} from "../test-utils/fake-chrome.ts"
import type {Output} from "./cli-io.ts"
import {runCLI} from "./cli.ts"

const TITLE = "client/cli-chrome-inspect.test.ts"

const TAB = {id: "T", target: {type: "page", url: "https://example.com/login?next=1", title: ""}}
const EPOCH = Date.UTC(2026, 0, 2) / 1000
const at = (sec: number) => new Date((EPOCH + sec) * 1000).toISOString()

describe(TITLE, () => {
    // A Chrome behind the relay. It answers every command, and a test sends the events.
    const setup = async (t: TestContext, results: Record<string, object | Error> = {}) => {
        const server = http.createServer()
        const wss = new WebSocketServer({server})
        t.after(() => {
            for (const ws of wss.clients) ws.terminate()
            server.close()
        })
        await once(server.listen(0, "127.0.0.1"), "listening")
        const sent: string[] = []
        const headers: http.IncomingHttpHeaders[] = []
        const paths: string[] = []
        let chrome: WebSocket | undefined
        wss.on("connection", (ws, req) => {
            chrome = ws
            headers.push(req.headers)
            paths.push(req.url!)
            ws.on("message", async data => {
                const {id, method, sessionId, params} = JSON.parse(String(data))
                sent.push(`${sessionId ?? "-"} ${method}`)
                const result = results[params.requestId ?? method] ?? (method === "Target.attachToTarget" ? {sessionId: "page"} : {})
                if (method === "Network.getRequestPostData") await new Promise(resolve => setTimeout(resolve, 20))
                ws.send(JSON.stringify(result instanceof Error ? {id, error: {message: result.message}} : {id, result}))
            })
        })

        const requests: string[] = []
        const fetch = async (input: URL) => {
            requests.push(input.pathname)
            return Response.json(input.pathname.endsWith("/tab/") ? {data: [TAB]} : TAB)
        }
        const out = new PassThrough()
        const err = new PassThrough()
        const url = `http://127.0.0.1:${(server.address() as net.AddressInfo).port}`
        const dir = await mkdtemp(join(tmpdir(), "wayuse-inspect-"))
        t.after(() => rm(dir, {recursive: true, force: true}))
        const envFile = join(dir, "test.env")
        await writeFile(envFile, `WAYUSE_URL=${url}\nWAYUSE_JWT=token\n`)
        const run = (args: string[], stdout: Output = out) => runCLI(["chrome", "inspect", "--env-file", envFile, ...args], {env: {}, fetch, stdout, stderr: err})
        let text = ""
        out.on("data", chunk => {
            text += chunk
        })
        const event = (method: string, params: object, sessionId?: string) => chrome!.send(JSON.stringify({method, params, sessionId}))
        const request = (requestId: string, sec: number, method: string, url: string, more = {}, sessionId = "page") => event("Network.requestWillBeSent", {
            requestId, timestamp: sec, wallTime: EPOCH + sec, request: {method, url, headers: {"Content-Type": "application/json"}, ...more},
        }, sessionId)
        const response = (requestId: string, sec: number, headers: object = {}, sessionId = "page") => event("Network.responseReceived", {
            requestId, timestamp: sec, hasExtraInfo: false, response: {status: 200, statusText: "OK", protocol: "http/1.1", headers},
        }, sessionId)
        return {
            sent, headers, paths, requests, run, event, request, response, url,
            started: () => waitFor(() => /0000 \(start\)/.test(text)),
            // Without the line of the start, whose time is the one of this test.
            lines: () => text.replace(/^.*\n/, "").trimEnd().split("\n"),
            text: () => text,
            stderr: () => String(err.read() ?? ""),
            close: () => event("Target.detachedFromTarget", {sessionId: "page"}),
            hangUp: () => chrome!.close(1011, "gone"),
        }
    }

    it("tells the start with the page of the tab, and ends as the tab closes", async t => {
        const {run, started, close, text, headers, paths, requests, sent} = await setup(t)
        const code = run([])
        await started()
        assert.match(text(), /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z 0000 \(start\) https:\/\/example\.com\/login\?\.\.\.\n$/)
        close()
        assert.equal(await code, 0)
        assert.equal(headers[0]!.authorization, "Bearer token")
        assert.deepEqual(paths, ["/app/chrome/devtools/browser"])
        assert.deepEqual(requests, ["/app/chrome/tab/", "/app/chrome/tab/T"])
        assert.deepEqual(sent, ["- Target.attachToTarget", "page Network.enable", "page Target.setAutoAttach"])
    })

    it("prints the lines alone without options", async t => {
        const {run, started, event, request, response, close, lines} = await setup(t)
        const code = run(["--tab", "T"])
        await started()
        request("A", 1, "GET", "https://example.com/?token=secret")
        response("A", 2, {"set-cookie": "sid=secret"})
        request("B", 3, "GET", "https://example.com/refused")
        event("Network.loadingFailed", {requestId: "B", timestamp: 4, errorText: "net::ERR_CONNECTION_REFUSED"}, "page")
        close()
        assert.equal(await code, 0)
        assert.deepEqual(lines(), [`${at(1)} 0001 GET https://example.com/?...`, `${at(2)} 0001 < HTTP/1.1 200 OK`, `${at(3)} 0002 GET https://example.com/refused`, `${at(4)} 0002 < net::ERR_CONNECTION_REFUSED`])
    })

    it("prints what the options choose, and keeps the order while a body is on its way", async t => {
        const {run, started, event, request, response, close, lines} = await setup(t, {
            A: {postData: "{\"id\":1}", body: "{\"ok\":true}\n", base64Encoded: false},
            B: {body: Buffer.from([0, 1, 2]).toString("base64"), base64Encoded: true},
            C: new Error("No resource with given identifier found"),
        })
        const code = run(["--url", "*/api*", "--url", "*.png", "--query", "e*", "--header", "x-*", "--req", "application/json", "--res", "*"])
        await started()
        request("A", 1, "POST", "https://example.com/api?en=view&dl=x", {hasPostData: true})
        response("A", 2, {"x-id": "7", "content-type": "application/json; charset=utf-8"})
        event("Network.loadingFinished", {requestId: "A"}, "page")
        request("B", 3, "GET", "https://example.com/a.png")
        response("B", 4)
        event("Network.loadingFinished", {requestId: "B"}, "page")
        request("C", 5, "GET", "https://example.com/api/gone")
        response("C", 6)
        event("Network.loadingFinished", {requestId: "C"}, "page")
        request("D", 7, "GET", "https://example.com/other")
        await waitFor(() => /0003 < \(no body\)/.test(lines().join("\n")))
        close()
        assert.equal(await code, 0)
        // A body follows the lines of its own exchange.
        const blocks: Record<string, string[]> = {}
        let no = ""
        for (const line of lines()) {
            no = /^\S+Z (\d{4}) /.exec(line)?.[1] ?? no
            blocks[no] = [...blocks[no] ?? [], line]
        }
        assert.deepEqual(blocks["0001"], [
            `${at(1)} 0001 POST https://example.com/api?...`,
            `${at(1)} 0001 ? en=view`,
            "{\"id\":1}",
            `${at(2)} 0001 < HTTP/1.1 200 OK`,
            `${at(2)} 0001 < x-id: 7`,
            "{\"ok\":true}",
        ])
        assert.deepEqual(blocks["0002"]?.slice(1), [`${at(4)} 0002 < HTTP/1.1 200 OK`, `${at(4)} 0002 < (binary 3 bytes)`])
        assert.deepEqual(blocks["0003"]?.slice(1), [`${at(6)} 0003 < HTTP/1.1 200 OK`, `${at(6)} 0003 < (no body)`])
        assert.equal(blocks["0004"], undefined)
    })

    it("watches a frame and a worker before they go on, and asks the session that has the body", async t => {
        const {run, started, event, request, response, close, lines, sent} = await setup(t, {A: {body: "from worker"}})
        const code = run(["--res", "*"])
        await started()
        event("Target.attachedToTarget", {sessionId: "worker", targetInfo: {type: "worker"}, waitingForDebugger: true}, "page")
        await waitFor(() => sent.includes("worker Runtime.runIfWaitingForDebugger"))
        assert.deepEqual(sent.filter(line => line.startsWith("worker")), ["worker Network.enable", "worker Target.setAutoAttach", "worker Runtime.runIfWaitingForDebugger"])
        request("A", 1, "GET", "https://example.com/worker.js")
        response("A", 2, {}, "worker")
        event("Network.loadingFinished", {requestId: "A"}, "worker")
        event("Target.detachedFromTarget", {sessionId: "worker"}, "page")
        await waitFor(() => /from worker/.test(lines().join()))
        assert.ok(sent.includes("worker Network.getResponseBody"))
        close()
        assert.equal(await code, 0)
        assert.equal(lines().at(-1), "from worker")
    })

    it("prints what is left as the time is up", async t => {
        const {run, started, request, response, lines} = await setup(t)
        const code = run(["--time", "300", "--res", "*"])
        await started()
        request("A", 1, "GET", "https://example.com/events")
        response("A", 2)
        assert.equal(await code, 0)
        assert.deepEqual(lines(), [`${at(1)} 0001 GET https://example.com/events`, `${at(2)} 0001 < HTTP/1.1 200 OK`])
    })

    it("refuses wrong arguments before any request", async t => {
        const {run, requests, stderr} = await setup(t)
        for (const args of [["--time", "0"], ["--time", "1.5"], ["--time", "2147483648"], ["--time", "load"], ["https://example.com/"], ["--format", "json"]]) {
            assert.equal(await run(args), 95, args.join(" "))
        }
        assert.deepEqual(requests, [])
        assert.match(stderr(), /--time takes milliseconds from 1 to 2147483647: 0\n/)
    })

    it("fails as the connection is lost, and prints what it has", async t => {
        const {run, started, request, response, event, hangUp, lines, stderr, url} = await setup(t)
        const code = run(["--res", "*"])
        await started()
        request("A", 1, "GET", "https://example.com/")
        response("A", 2)
        await waitFor(() => lines().length === 1 && lines()[0] !== "")
        event("Network.loadingFinished", {requestId: "A"}, "page")
        hangUp()
        assert.equal(await code, 95)
        assert.equal(lines()[1], `${at(2)} 0001 < HTTP/1.1 200 OK`)
        assert.match(stderr(), new RegExp(`^${url.replace("http", "ws")}/app/chrome/devtools/browser closed: 1011 gone\n`))
    })

    it("fails where the server refuses the WebSocket", async t => {
        const server = http.createServer((_req, res) => res.writeHead(404).end())
        server.on("upgrade", (_req, socket) => socket.end("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n"))
        t.after(() => server.close())
        await once(server.listen(0, "127.0.0.1"), "listening")
        const err: string[] = []
        const code = await runCLI(["chrome", "inspect", "--tab", "T"], {
            env: {WAYUSE_URL: `http://127.0.0.1:${(server.address() as net.AddressInfo).port}`},
            fetch: async () => Response.json(TAB),
            stdout: {write: () => assert.fail("nothing to print")},
            stderr: {write: chunk => err.push(String(chunk))},
        })
        assert.equal(code, 95)
        assert.match(err.join(""), /\/app\/chrome\/devtools\/browser refused the WebSocket\n/)
    })

    // Like process.stdout on a pipe, which tells the error of every write, each a while after the write.
    const brokenAfter = (count: number) => {
        const written: string[] = []
        const stdout = Object.assign(new EventEmitter(), {
            write: (chunk: string, callback?: (error?: Error) => void) => {
                const error = written.push(chunk) > count ? Object.assign(new Error("write EPIPE"), {code: "EPIPE"}) : undefined
                setTimeout(() => {
                    callback?.(error)
                    if (error) stdout.emit("error", error)
                }, 10)
            },
        })
        return {stdout, written}
    }

    it("ends as SIGPIPE does once the reader has left, whatever is still waiting", async t => {
        const {run, request, response} = await setup(t)
        const {stdout, written} = brokenAfter(1)
        const code = run(["--res", "*"], stdout)
        await waitFor(() => written.length === 1)
        for (const id of ["A", "B", "C"]) {
            request(id, 1, "GET", `https://example.com/${id}`)
            response(id, 2)
        }
        assert.equal(await code, 141)
        await new Promise(resolve => setTimeout(resolve, 50))
        assert.ok(stdout.listenerCount("error"), "a late error finds a listener")
    })

    it("ends as SIGPIPE does when the reader leaves before the last lines are out", async t => {
        const {run, request, response} = await setup(t)
        const {stdout, written} = brokenAfter(2)
        const code = run(["--time", "200", "--res", "*"], stdout)
        await waitFor(() => written.length === 1)
        request("A", 1, "GET", "https://example.com/")
        response("A", 2)
        assert.equal(await code, 141)
    })
})
