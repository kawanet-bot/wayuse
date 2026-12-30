import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {HttpError} from "../http-error.ts"
import {checkTabName} from "./chrome-request.ts"
import {createTabNames} from "./tab-names.ts"

const TITLE = "server/chrome/tab-names.test.ts"

const ID = "0123456789ABCDEF0123456789ABCDEF"

const refusal = (status: number, message: string) => (error: unknown) => error instanceof HttpError && error.status === status && error.message === message

describe(TITLE, () => {
    it("finds a tab by its name, from when it is assigned until it is released", () => {
        const names = createTabNames()
        const notFound = refusal(404, "Tab not found: @phone")
        assert.throws(() => names.idOf("@phone"), notFound)
        const taken = names.take("@phone")
        assert.throws(() => names.idOf("@phone"), notFound)
        taken.assign(ID)
        assert.deepEqual([names.idOf("@phone"), names.nameOf(ID)], [ID, "@phone"])
        taken.release()
        assert.throws(() => names.idOf("@phone"), notFound)
        assert.equal(names.nameOf(ID), undefined)
    })

    it("gives a name to one client at a time, even before the tab is there", () => {
        const names = createTabNames()
        const taken = names.take("@phone")
        assert.throws(() => names.take("@phone"), refusal(409, "Tab name in use: @phone"))
        names.take("@phone-2")
        taken.release()
        names.take("@phone")
    })

    it("takes an id as it is, and refuses what is neither", () => {
        const names = createTabNames()
        assert.equal(names.idOf(ID), ID)
        assert.throws(() => names.idOf("phone"), refusal(400, "Invalid tab: phone"))
    })

    it("takes a name that a shell and a URL need not quote", () => {
        assert.equal(checkTabName(undefined), undefined)
        for (const name of ["@my-tab-1", "@a.b_C", "@2027-01-31T09:00:00+09:00"]) assert.equal(checkTabName(name), name)
        for (const name of ["phone", "@", "@a b", "@a/b", "@é", ID, 1]) assert.throws(() => checkTabName(name), refusal(400, `Invalid tab: ${JSON.stringify(name)}`))
    })
})
