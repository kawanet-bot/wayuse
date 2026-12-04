import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {optionsLength} from "./options-length.ts"

const TITLE = "utils/options-length.test.ts"

describe(TITLE, () => {
    const options = {
        file: {type: "string", short: "f"},
        name: {type: "string"},
        all: {type: "boolean", short: "a"},
        verbose: {type: "boolean"},
    } as const

    it("counts the options ahead of the first positional", () => {
        assert.equal(optionsLength(["ls"], options), 0)
        assert.equal(optionsLength(["ls", "-l"], options), 0)
        assert.equal(optionsLength(["--verbose", "ls"], options), 1)
        assert.equal(optionsLength(["-a", "ls"], options), 1)
        assert.equal(optionsLength(["--verbose", "-a", "ls", "x"], options), 2)
    })

    it("counts every argument without a positional", () => {
        assert.equal(optionsLength([], options), 0)
        assert.equal(optionsLength(["--verbose"], options), 1)
        assert.equal(optionsLength(["--name"], options), 1)
        assert.equal(optionsLength(["--name", "ls"], options), 2)
        assert.equal(optionsLength(["--"], options), 1)
    })

    it("skips the value of an option that takes one", () => {
        assert.equal(optionsLength(["--name", "x", "ls"], options), 2)
        assert.equal(optionsLength(["--name=x", "ls"], options), 1)
        assert.equal(optionsLength(["--name=", "ls"], options), 1)
        assert.equal(optionsLength(["-f", "x", "ls"], options), 2)
        assert.equal(optionsLength(["-fx", "ls"], options), 1)

        // The value is taken as it is, even when it looks like an option.
        assert.equal(optionsLength(["--name", "--verbose", "ls"], options), 2)
        assert.equal(optionsLength(["--name", "--", "ls"], options), 2)
    })

    it("takes no value for a boolean option", () => {
        assert.equal(optionsLength(["--verbose", "x", "ls"], options), 1)
        assert.equal(optionsLength(["--verbose=x", "ls"], options), 1)
    })

    it("takes no value for an option it does not know", () => {
        assert.equal(optionsLength(["--unknown", "x", "ls"], options), 1)
        assert.equal(optionsLength(["--unknown=x", "ls"], options), 1)
        assert.equal(optionsLength(["-u", "x", "ls"], options), 1)
        assert.equal(optionsLength(["-ux", "ls"], options), 1)
        assert.equal(optionsLength(["--toString", "x"], options), 1)
    })

    it("reads a group of short options up to the one that takes a value", () => {
        assert.equal(optionsLength(["-au", "x", "ls"], options), 1)
        assert.equal(optionsLength(["-af", "x", "ls"], options), 2)
        assert.equal(optionsLength(["-afx", "ls"], options), 1)
        assert.equal(optionsLength(["-fa", "ls"], options), 1)
    })

    it("reads a short that no option has as a name", () => {
        assert.equal(optionsLength(["-n", "x", "ls"], {n: {type: "string"}}), 2)
        assert.equal(optionsLength(["-n", "x", "ls"], {n: {type: "string"}, name: {type: "boolean", short: "n"}}), 1)
    })

    it("counts -- as the last of the options", () => {
        assert.equal(optionsLength(["--", "ls"], options), 1)
        assert.equal(optionsLength(["--", "--verbose"], options), 1)
        assert.equal(optionsLength(["--verbose", "--", "--", "ls"], options), 2)
        assert.equal(optionsLength(["ls", "--", "x"], options), 0)
    })

    it("takes - and an empty argument for positionals", () => {
        assert.equal(optionsLength(["-"], options), 0)
        assert.equal(optionsLength(["--verbose", "-", "ls"], options), 1)
        assert.equal(optionsLength(["--verbose", "", "ls"], options), 1)
    })
})
