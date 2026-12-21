import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {rebaseFrom, rebaseOnto, rebasedMountOf, rebasedVolumeOf} from "./docker-binds.ts"

const TITLE = "build/docker-binds.test.ts"

describe(TITLE, () => {
    it("starts a path that has ./ or ../ at a variable, and keeps one from the root", () => {
        const rebase = rebaseOnto("$PROJECT_DIR")
        assert.equal(rebase("./packages/server"), "$PROJECT_DIR/packages/server")
        assert.equal(rebase("../shared"), "$PROJECT_DIR/../shared")
        assert.equal(rebase("/srv/data"), "/srv/data")
    })

    it("starts a path of a compose file at the directory of that file", () => {
        const rebase = rebaseFrom("../..")
        assert.equal(rebase("./packages/server"), "../../packages/server")
        assert.equal(rebase("../shared"), "../../../shared")
        assert.equal(rebase("/srv/data"), "/srv/data")
    })

    it("keeps ./ in front of a path where the compose file is in the directory of the configuration", () => {
        const rebase = rebaseFrom("")
        assert.equal(rebase("./packages/server"), "./packages/server")
        assert.equal(rebase("../shared"), "../shared")
    })

    it("changes the path of a volume alone", () => {
        const rebase = rebaseOnto("$PROJECT_DIR")
        assert.equal(rebasedVolumeOf("./packages/server:/opt/server:ro", rebase), "$PROJECT_DIR/packages/server:/opt/server:ro")
        assert.equal(rebasedVolumeOf("./data:/data", rebase), "$PROJECT_DIR/data:/data")
        assert.equal(rebasedVolumeOf("/srv/data:/data:rw", rebase), "/srv/data:/data:rw")
    })

    it("changes the path of a mount alone, with the other words as they are written", () => {
        const rebase = rebaseOnto("$PROJECT_DIR")
        assert.equal(rebasedMountOf("source=./packages/wayuse,target=/opt/wayuse,type=bind,readonly", rebase), "source=$PROJECT_DIR/packages/wayuse,target=/opt/wayuse,type=bind,readonly")
        assert.equal(rebasedMountOf("type=bind,src=../shared,dst=/shared,ro", rebase), "type=bind,src=$PROJECT_DIR/../shared,dst=/shared,ro")
        assert.equal(rebasedMountOf("type=bind,source=/srv/data,target=/data", rebase), "type=bind,source=/srv/data,target=/data")
        assert.equal(rebasedMountOf("type=bind,source=/srv/data,target=./data", rebase), "type=bind,source=/srv/data,target=./data")
    })
})
