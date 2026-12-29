import assert from "node:assert/strict"
import {EventEmitter, once} from "node:events"
import {mkdir, mkdtemp, readFile, readdir, rm, writeFile} from "node:fs/promises"
import http from "node:http"
import type net from "node:net"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {PassThrough} from "node:stream"
import {describe, it, type TestContext} from "node:test"
import {waitFor} from "../test-utils/fake-chrome.ts"
import {EPOCH, TAB, createInspectServer, type Answers} from "../test-utils/inspect-server.ts"
import type {Output} from "./cli-io.ts"
import {runCLI} from "./cli.ts"

const TITLE = "client/cli-chrome-inspect.test.ts"

const at = (sec: number) => new Date(EPOCH + sec * 1000).toISOString()

describe(TITLE, () => {
    // The command against the WebSocket of the server, with a stand-in for Chrome behind it.
    const setup = async (t: TestContext, answers?: Answers) => {
        const chrome = await createInspectServer(t, answers)
        const requests: string[] = []
        const fetch = async (input: URL) => {
            requests.push(input.pathname)
            return Response.json({data: [TAB]})
        }
        const out = new PassThrough()
        const err = new PassThrough()
        const dir = await mkdtemp(join(tmpdir(), "wayuse-inspect-"))
        t.after(() => rm(dir, {recursive: true, force: true}))
        const envFile = join(dir, "test.env")
        await writeFile(envFile, `WAYUSE_URL=http://${chrome.origin}\nWAYUSE_JWT=${chrome.token}\n`)
        const run = (args: string[], stdout: Output = out) => runCLI(["chrome", "inspect", "--env-file", envFile, ...args], {env: {}, fetch, stdout, stderr: err})
        let text = ""
        out.on("data", chunk => {
            text += chunk
        })
        return {
            ...chrome, dir, requests, run,
            started: () => waitFor(() => /0000 \(start\)/.test(text)),
            // Without the lines of the start and the end, whose times are the ones of this test.
            lines: () => text.replace(/^\S+ 0000 .*\n/gm, "").trimEnd().split("\n"),
            text: () => text,
            stderr: () => String(err.read() ?? ""),
        }
    }

    it("tells the start with the page of the tab, and ends as the tab closes", async t => {
        const {run, started, closeTab, text, requests} = await setup(t)
        const code = run([])
        await started()
        assert.match(text(), /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z 0000 \(start\) https:\/\/example\.com\/login\?\.\.\.\n$/)
        closeTab()
        assert.equal(await code, 0)
        assert.match(text(), /\n\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z 0000 \(end\) \S+\n$/)
        assert.deepEqual(requests, ["/app/chrome/tab/"])
    })

    it("prints the lines alone without options", async t => {
        const {run, started, event, request, response, closeTab, lines, requests} = await setup(t)
        const code = run(["--tab", TAB.id])
        await started()
        request("A", 1, "GET", "https://example.com/?token=secret")
        response("A", 2, {"set-cookie": "sid=secret"})
        request("B", 3, "GET", "https://example.com/refused")
        event("Network.loadingFailed", {requestId: "B", timestamp: 4, errorText: "net::ERR_CONNECTION_REFUSED"}, "page")
        closeTab()
        assert.equal(await code, 0)
        assert.deepEqual(lines(), [`${at(1)} 0001 GET https://example.com/?...`, `${at(2)} 0001 < HTTP/1.1 200 OK`, `${at(3)} 0002 GET https://example.com/refused`, `${at(4)} 0002 < net::ERR_CONNECTION_REFUSED`])
        assert.deepEqual(requests, [])
    })

    it("prints what the options choose, and keeps the order while a body is on its way", async t => {
        const {run, started, event, request, response, closeTab, lines} = await setup(t, {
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
        closeTab()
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

    it("saves the bodies in a directory, and prints their names instead", async t => {
        const JSON_TEXT = "{\"id\":1}"
        const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0])
        const {dir, run, started, event, request, response, closeTab, lines} = await setup(t, {
            A: {postData: Buffer.from(JSON_TEXT).toString("base64"), body: JPEG.toString("base64"), base64Encoded: true},
            B: new Error("No resource with given identifier found"),
        })
        const bodies = join(dir, "bodies")
        await mkdir(bodies)
        await writeFile(join(bodies, "0001.json"), "from an earlier run")
        await writeFile(join(bodies, "other.txt"), "other")
        const code = run(["--req", "*", "--res", "*", "-o", bodies])
        await started()
        request("A", 1, "POST", "https://example.com/api/login?next=/a.html", {hasPostData: true, headers: {"content-type": "application/json"}})
        response("A", 2, {"content-type": "image/jpeg"})
        event("Network.loadingFinished", {requestId: "A"}, "page")
        request("B", 3, "GET", "https://example.com/gone")
        response("B", 4)
        event("Network.loadingFinished", {requestId: "B"}, "page")
        await waitFor(() => /0002 < \(no body\)/.test(lines().join("\n")))
        closeTab()
        assert.equal(await code, 0)
        assert.deepEqual(lines().filter(line => / 0001 /.test(line)), [
            `${at(1)} 0001 POST https://example.com/api/login?...`,
            `${at(1)} 0001 > (saved 0001.json)`,
            `${at(2)} 0001 < HTTP/1.1 200 OK`,
            `${at(2)} 0001 < (saved 0001-login.jpeg)`,
        ])
        assert.deepEqual((await readdir(bodies)).sort(), ["0001-login.jpeg", "0001.json", "other.txt"])
        assert.equal(await readFile(join(bodies, "0001.json"), "utf8"), JSON_TEXT)
        assert.deepEqual(await readFile(join(bodies, "0001-login.jpeg")), JPEG)
    })

    it("ends as a body cannot be saved", async t => {
        const {dir, run, started, event, request, response, lines, stderr} = await setup(t, {A: {body: "a", base64Encoded: false}})
        await mkdir(join(dir, "0001-a.html"))
        const code = run(["--res", "*", "-o", dir])
        await started()
        request("A", 1, "GET", "https://example.com/a")
        response("A", 2, {"content-type": "text/html"})
        event("Network.loadingFinished", {requestId: "A"}, "page")
        assert.equal(await code, 95)
        assert.match(stderr(), /EISDIR.*0001-a\.html/)
        assert.doesNotMatch(lines().join("\n"), /saved/)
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

    it("ends with the response of the one request it waits for", async t => {
        const {run, started, request, response, lines} = await setup(t)
        const code = run(["--url", "*/login*", "--max-count", "1"])
        await started()
        request("A", 1, "GET", "https://example.com/")
        response("A", 2)
        request("B", 3, "POST", "https://example.com/login")
        response("B", 4)
        assert.equal(await code, 0)
        assert.deepEqual(lines(), [`${at(3)} 0002 POST https://example.com/login`, `${at(4)} 0002 < HTTP/1.1 200 OK`])
    })

    it("refuses wrong arguments before any request", async t => {
        const {dir, run, requests, stderr} = await setup(t)
        const missing = join(dir, "missing")
        for (const args of [["--res", "*", "-o", missing], ["--res", "*", "-o", join(dir, "test.env")], ["--res", "*", "-o", ""], ["-o", dir], ["--time", "1.5"], ["--time", "load"], ["--time", ""], ["--time", "9".repeat(400)], ["--max-count", "-1"], ["--max-count", "all"], ["https://example.com/"], ["--format", "json"]]) {
            assert.equal(await run(args), 95, args.join(" "))
        }
        assert.deepEqual(requests, [])
        const text = stderr()
        assert.ok(text.includes(`${missing}: no such directory\n`))
        assert.match(text, /-o saves the bodies that --req and --res choose\n/)
        await assert.rejects(readdir(missing), {code: "ENOENT"})
        assert.match(text, /--time takes milliseconds: 1\.5\n/)
        assert.match(text, /--max-count takes a number: all\n/)
    })

    it("tells why the server closed it", async t => {
        const {run, stderr, origin} = await setup(t)
        assert.equal(await run(["--tab", "T"]), 95)
        assert.equal(stderr(), `ws://${origin}/app/chrome/inspect closed: 1008 Invalid tab: T\n`)
        assert.equal(await run(["--time", "0"]), 95)
        assert.match(stderr(), / closed: 1008 Invalid time: 0 \(1 to 2147483647\)\n/)
    })

    it("fails as Chrome goes away, and prints what it has", async t => {
        const {run, started, request, response, crash, lines, stderr} = await setup(t)
        const code = run(["--res", "*"])
        await started()
        request("A", 1, "GET", "https://example.com/")
        response("A", 2)
        await waitFor(() => lines()[0] !== "")
        crash()
        assert.equal(await code, 95)
        assert.equal(lines()[1], `${at(2)} 0001 < HTTP/1.1 200 OK`)
        assert.match(stderr(), / closed: 1011 Chrome closed the connection\n/)
    })

    it("tells a connection cut on the way from one refused", async t => {
        const {run, started, cut, stderr, origin} = await setup(t)
        const code = run([])
        await started()
        cut()
        assert.equal(await code, 95)
        assert.equal(stderr(), `ws://${origin}/app/chrome/inspect closed: 1006\n`)
    })

    it("fails where the server refuses the WebSocket", async t => {
        const server = http.createServer((_req, res) => res.writeHead(404).end())
        server.on("upgrade", (_req, socket) => socket.end("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n"))
        t.after(() => server.close())
        await once(server.listen(0, "127.0.0.1"), "listening")
        const err: string[] = []
        const code = await runCLI(["chrome", "inspect", "--tab", "T"], {
            env: {WAYUSE_URL: `http://127.0.0.1:${(server.address() as net.AddressInfo).port}`},
            fetch: () => assert.fail("no request"),
            stdout: {
                write: (chunk, callback) => {
                    assert.equal(chunk, "")
                    callback?.()
                },
            },
            stderr: {write: chunk => err.push(String(chunk))},
        })
        assert.equal(code, 95)
        assert.match(err.join(""), /\/app\/chrome\/inspect refused the WebSocket\n/)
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
