import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {resolveConfig} from "../../build/config.ts"
import {createFakeServer} from "../../test-utils/fake-server.ts"

const TITLE = "server/apps/apps-api.test.ts"

describe(TITLE, () => {
    const setup = (apps: object) => {
        const server = createFakeServer({config: resolveConfig({apps}, "wayuse.config.ts")})
        return async (method: string, path: string): Promise<string> => {
            const res = await server.fetch(new URL(path, "http://wayuse.test/"), {method, headers: {authorization: `Bearer ${server.jwt}`}})
            const {error} = await res.json() as {error: {message: string}}
            return `${res.status} ${error.message}`
        }
    }

    it("tells an application that the image has not", async () => {
        const ask = setup({chrome: {}})
        assert.equal(await ask("GET", "/app/vscode/token"), "404 Application not installed: vscode")
        assert.equal(await ask("POST", "/app/opencode/pair"), "404 Application not installed: opencode")
        assert.equal(await setup({})("POST", "/app/chrome/tab//evaluate"), "404 Application not installed: chrome")
    })

    it("does not say so for a wrong path of one that it has", async () => {
        const ask = setup({chrome: {}, opencode: {}, vscode: {}})
        assert.equal(await ask("GET", "/app/chrome/tabs/"), "404 Not Found")
        assert.equal(await ask("PATCH", "/app/chrome/tab/T"), "404 Not Found")
        assert.equal(await ask("POST", "/app/opencode/pairs"), "404 Not Found")
        assert.equal(await ask("GET", "/app/vscode/"), "404 Not Found")
    })

    it("tells that the id of a tab is empty", async () => {
        const ask = setup({chrome: {}})
        for (const [method, path] of [["POST", "evaluate"], ["POST", "click"], ["GET", "capture.jpg"], ["GET", "cookie/"], ["DELETE", ""]]) {
            assert.equal(await ask(method!, `/app/chrome/tab/${path && "/"}${path}`), "400 Invalid tab: (empty)", path)
        }
        assert.match(await ask("GET", "/app/chrome/tab/"), /^503 Chrome is not running/, "the list")
    })
})
