import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {createSerializerByKey} from "./serialize-by-key.ts"

const TITLE = "server/utils/serialize-by-key.test.ts"

describe(TITLE, () => {
    const setup = () => {
        const serialize = createSerializerByKey()
        const log: string[] = []
        const releases = new Map<string, () => void>()
        const task = (key: string, name: string) => serialize(key, async () => {
            log.push(`${name} start`)
            await new Promise<void>(resolve => releases.set(name, resolve))
            log.push(`${name} end`)
            return name
        })
        const release = (name: string) => releases.get(name)!()
        const settle = () => new Promise(resolve => setImmediate(resolve))
        return {serialize, log, task, release, settle}
    }

    it("runs one at a time for a key, and another key at once", async () => {
        const {log, task, release, settle} = setup()
        const all = Promise.all([task("A", "a1"), task("A", "a2"), task("B", "b1")])
        await settle()
        assert.deepEqual(log, ["a1 start", "b1 start"])
        release("a1")
        await settle()
        assert.deepEqual(log.slice(2), ["a1 end", "a2 start"])
        release("a2")
        release("b1")
        assert.deepEqual(await all, ["a1", "a2", "b1"])
    })

    it("keeps the queue for a call that comes while the last one runs", async () => {
        const {log, task, release, settle} = setup()
        const first = task("A", "a1")
        const second = task("A", "a2")
        await settle()
        release("a1")
        await first
        const third = task("A", "a3")
        await settle()
        assert.deepEqual(log, ["a1 start", "a1 end", "a2 start"])
        release("a2")
        await second
        await settle()
        release("a3")
        assert.equal(await third, "a3")
    })

    it("runs the next after one that fails", async () => {
        const {serialize} = setup()
        const failed = serialize("A", async () => {
            throw new Error("failed")
        })
        const next = serialize("A", async () => "next")
        await assert.rejects(failed, /failed/)
        assert.equal(await next, "next")
    })
})
