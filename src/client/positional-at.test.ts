import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {positionalAt} from "./positional-at.ts"

const TITLE = "client/positional-at.test.ts"

describe(TITLE, () => {
    const options = {
        file: {type: "string", short: "f"},
        name: {type: "string"},
        all: {type: "boolean", short: "a"},
        verbose: {type: "boolean"},
    } as const

    it("finds the first argument that is no option", () => {
        assert.equal(positionalAt(["ls"], options), 0)
        assert.equal(positionalAt(["ls", "-l"], options), 0)
        assert.equal(positionalAt(["--verbose", "ls"], options), 1)
        assert.equal(positionalAt(["-a", "ls"], options), 1)
        assert.equal(positionalAt(["--verbose", "-a", "ls", "x"], options), 2)
    })

    it("gives the length without a positional", () => {
        assert.equal(positionalAt([], options), 0)
        assert.equal(positionalAt(["--verbose"], options), 1)
        assert.equal(positionalAt(["--name"], options), 1)
        assert.equal(positionalAt(["--name", "ls"], options), 2)
        assert.equal(positionalAt(["--"], options), 1)
    })

    it("skips the value of an option that takes one", () => {
        assert.equal(positionalAt(["--name", "x", "ls"], options), 2)
        assert.equal(positionalAt(["--name=x", "ls"], options), 1)
        assert.equal(positionalAt(["--name=", "ls"], options), 1)
        assert.equal(positionalAt(["-f", "x", "ls"], options), 2)
        assert.equal(positionalAt(["-fx", "ls"], options), 1)

        // The value is taken as it is, even when it looks like an option.
        assert.equal(positionalAt(["--name", "--verbose", "ls"], options), 2)
        assert.equal(positionalAt(["--name", "--", "ls"], options), 2)
    })

    it("takes no value for a boolean option", () => {
        assert.equal(positionalAt(["--verbose", "x", "ls"], options), 1)
        assert.equal(positionalAt(["--verbose=x", "ls"], options), 1)
    })

    it("takes no value for an option it does not know", () => {
        assert.equal(positionalAt(["--unknown", "x", "ls"], options), 1)
        assert.equal(positionalAt(["--unknown=x", "ls"], options), 1)
        assert.equal(positionalAt(["-u", "x", "ls"], options), 1)
        assert.equal(positionalAt(["-ux", "ls"], options), 1)
        assert.equal(positionalAt(["--toString", "x"], options), 1)
    })

    it("reads a group of short options up to the one that takes a value", () => {
        assert.equal(positionalAt(["-au", "x", "ls"], options), 1)
        assert.equal(positionalAt(["-af", "x", "ls"], options), 2)
        assert.equal(positionalAt(["-afx", "ls"], options), 1)
        assert.equal(positionalAt(["-fa", "ls"], options), 1)
    })

    it("reads a short that no option has as a name", () => {
        assert.equal(positionalAt(["-n", "x", "ls"], {n: {type: "string"}}), 2)
        assert.equal(positionalAt(["-n", "x", "ls"], {n: {type: "string"}, name: {type: "boolean", short: "n"}}), 1)
    })

    it("ends the options at --", () => {
        assert.equal(positionalAt(["--", "ls"], options), 1)
        assert.equal(positionalAt(["--", "--verbose"], options), 1)
        assert.equal(positionalAt(["--verbose", "--", "--", "ls"], options), 2)
        assert.equal(positionalAt(["ls", "--", "x"], options), 0)
    })

    it("takes - and an empty argument for positionals", () => {
        assert.equal(positionalAt(["-"], options), 0)
        assert.equal(positionalAt(["--verbose", "-", "ls"], options), 1)
        assert.equal(positionalAt(["--verbose", "", "ls"], options), 1)
    })
})
