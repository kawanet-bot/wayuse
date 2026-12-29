import assert from "node:assert/strict"
import {mkdtemp, rm, writeFile} from "node:fs/promises"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {describe, it} from "node:test"
import {isDirectory} from "./is-directory.ts"

const TITLE = "utils/is-directory.test.ts"

describe(TITLE, () => {
    it("tells a directory from a file and from nothing", async t => {
        const dir = await mkdtemp(join(tmpdir(), "wayuse-is-directory-"))
        t.after(() => rm(dir, {recursive: true, force: true}))
        const file = join(dir, "file")
        await writeFile(file, "")
        assert.equal(isDirectory(dir), true)
        assert.equal(isDirectory(file), false)
        assert.equal(isDirectory(join(dir, "missing")), false)
        assert.equal(isDirectory(""), false)
    })
})
