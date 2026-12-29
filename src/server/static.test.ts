import assert from "node:assert/strict"
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs"
import {tmpdir} from "node:os"
import {dirname, join} from "node:path"
import {after, describe, it} from "node:test"
import {resolveConfig} from "../build/config.ts"
import {createFakeServer} from "../test-utils/fake-server.ts"

const TITLE = "server/static.test.ts"

describe(TITLE, () => {
    // What @wayuse/build would have put into the image, and a file beside it that is not to be served.
    const base = mkdtempSync(join(tmpdir(), "wayuse-"))
    const htdocsDir = join(base, "htdocs")
    const files: Record<string, string> = {
        "htdocs/console/index.html": "<title>wayuse</title>\n",
        "htdocs/console/monitor/index.html": "<title>monitor</title>\n",
        "htdocs/custom/a:b/index.html": "<title>custom</title>\n",
        "htdocs/custom/my page/index.html": "<title>custom</title>\n",
        "htdocs/custom/日本/index.html": "<title>custom</title>\n",
        "htdocs/console/css/console.css": "body {}\n",
        "htdocs/console/js/login.js": "export {}\n",
        "htdocs/console/vendor/novnc.js": "export default class RFB {}\n",
        "outside.txt": "outside\n",
        "outside/index.html": "outside\n",
    }
    for (const [path, content] of Object.entries(files)) {
        mkdirSync(dirname(join(base, path)), {recursive: true})
        writeFileSync(join(base, path), content)
    }
    after(() => rmSync(base, {recursive: true, force: true}))

    const server = createFakeServer({htdocsDir})
    const get = (path: string, headers: Record<string, string> = {}) => server.fetch(new URL(path, "http://wayuse.test/"), {headers})

    it("serves the console's pages, styles and scripts without a token", async () => {
        for (const [path, type] of [["/console/", "text/html"], ["/console/monitor/", "text/html"], ["/console/css/console.css", "text/css"], ["/console/js/login.js", "text/javascript"], ["/console/vendor/novnc.js", "text/javascript"]]) {
            const res = await get(path!)
            assert.equal(res.status, 200, path)
            assert.match(res.headers.get("content-type") ?? "", new RegExp(`^${type}`), path)
        }
        assert.equal(await (await get("/console/")).text(), "<title>wayuse</title>\n")
        assert.equal(await (await get("/console/vendor/novnc.js")).text(), "export default class RFB {}\n")
    })

    it("redirects / with a relative Location to preserve proxy prefixes", async () => {
        const res = await get("/")
        assert.equal(res.status, 302)
        assert.equal(res.headers.get("location"), "console/")
    })

    it("redirects a directory that has a page to its URL with the slash", async () => {
        const locations = {"/console": "./console/", "/console/monitor": "./monitor/", "/console/monitor?a=/b&c": "./monitor/?a=/b&c", "/console?": "./console/", "/custom/a:b": "./a:b/", "/custom/my%20page": "./my%20page/", "/custom/%E6%97%A5%E6%9C%AC": "./%E6%97%A5%E6%9C%AC/"}
        for (const [path, location] of Object.entries(locations)) {
            const res = await get(path)
            assert.equal(res.status, 302, path)
            assert.equal(res.headers.get("location"), location, path)
            assert.equal((await get(new URL(location, new URL(path, "http://wayuse.test/")).href)).status, 200, location)
        }
        assert.equal((await get("/console/monitor/index.html")).status, 200)
    })

    it("leaves a directory without a page to the API", async () => {
        for (const path of ["/console/css", "/console/css/", "/console/nosuch"]) {
            assert.equal((await get(path)).status, 401, path)
        }
    })

    it("prefers a custom index.html over the console redirect", async () => {
        const dir = join(base, "custom")
        mkdirSync(dir)
        writeFileSync(join(dir, "index.html"), "Home")
        const custom = createFakeServer({htdocsDir: dir})
        const res = await custom.fetch(new URL("http://wayuse.test/"))
        assert.equal(await res.text(), "Home")
    })

    it("serves nothing above the directory", async () => {
        for (const path of ["/../outside.txt", "/console/../../outside.txt", "/%2e%2e/outside.txt", "/console/js/../../../outside.txt", "/outside.txt", "/../outside", "/%2e%2e/outside", "/..%2foutside"]) {
            assert.equal((await get(path)).status, 401, path)
        }
        assert.equal((await get("/console/nosuch.html", {authorization: `Bearer ${server.jwt}`})).status, 404)
    })

    it("has no console where the image has none in the directory, or no such directory", async () => {
        mkdirSync(join(base, "empty"))
        const config = resolveConfig({console: false}, "wayuse.config.ts")
        const empty = createFakeServer({config, htdocsDir: join(base, "empty")})
        assert.equal((await empty.fetch(new URL("/", "http://wayuse.test/"))).status, 401)
        assert.equal((await empty.fetch(new URL("/console", "http://wayuse.test/"))).status, 401)

        const bare = createFakeServer({htdocsDir: join(base, "nosuch")})
        for (const path of ["/console", "/console/"]) {
            assert.equal((await bare.fetch(new URL(path, "http://wayuse.test/"))).status, 401, path)
        }
    })
})
