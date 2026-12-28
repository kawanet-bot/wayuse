import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {soleOptionOf} from "./sole-option.ts"

const TITLE = "utils/sole-option.test.ts"

describe(TITLE, () => {
    it("tells --help and --version, long and short", () => {
        assert.equal(soleOptionOf(["--help"]), "help")
        assert.equal(soleOptionOf(["-h"]), "help")
        assert.equal(soleOptionOf(["--version"]), "version")
        assert.equal(soleOptionOf(["-v"]), "version")
    })

    it("tells neither beside another argument", () => {
        assert.equal(soleOptionOf(["--help", "--version"]), undefined)
        assert.equal(soleOptionOf(["open", "--help"]), undefined)
        assert.equal(soleOptionOf(["--help", "open"]), undefined)
        assert.equal(soleOptionOf(["-c", "x.ts", "-v"]), undefined)
    })

    it("tells neither for any other argument, or for none", () => {
        assert.equal(soleOptionOf([]), undefined)
        assert.equal(soleOptionOf(["help"]), undefined)
        assert.equal(soleOptionOf(["--help=x"]), undefined)
        assert.equal(soleOptionOf(["-hv"]), undefined)
    })
})
