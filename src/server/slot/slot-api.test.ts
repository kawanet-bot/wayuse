import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {createClient} from "../../api/api-client.ts"
import {resolveConfig} from "../../build/config.ts"
import {createFakeServer} from "../../test-utils/fake-server.ts"

const TITLE = "server/slot/slot-api.test.ts"

describe(TITLE, () => {
    describe("in an image without a screen", () => {
        const {fetch, jwt} = createFakeServer({config: resolveConfig({screen: {outputs: 0}}, "wayuse.config.ts")})
        const client = createClient({url: "http://wayuse.test/", token: jwt, fetch})

        it("lists no screen", async () => {
            assert.deepEqual(await client.getSlots(), [])
        })

        it("finds no screen by its name", async () => {
            const refusal = {status: 404, message: "Slot not found: HEADLESS-1"}
            await assert.rejects(client.getSlot("HEADLESS-1"), refusal)
            await assert.rejects(client.captureSlot("HEADLESS-1"), refusal)
            await assert.rejects(client.clearSlot("HEADLESS-1"), refusal)
            await assert.rejects(client.clickSlot("HEADLESS-1", {x: 1, y: 1}), refusal)
            await assert.rejects(client.keySlot("HEADLESS-1", "ctrl+l"), refusal)
        })
    })
})
