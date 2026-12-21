import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {ConfigError} from "./config/config-check.ts"
import {projectPathOf, rebaseFrom, rebaseOnto, rebasedMountOf, shellDirOf, workspacePathOf} from "./docker-binds.ts"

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

    it("starts a path at a directory below the variable, where the configuration is not in the folder itself", () => {
        const rebase = rebaseOnto("${localWorkspaceFolder}", "config")
        assert.equal(rebase("./data"), "${localWorkspaceFolder}/config/data")
        assert.equal(rebase("../shared"), "${localWorkspaceFolder}/config/../shared")
        assert.equal(rebase("/srv/data"), "/srv/data")
    })

    it("tells the path from the build directory to the directory of the configuration", () => {
        assert.equal(projectPathOf("/work/docker/wayuse", "/work"), "../..")
        assert.equal(projectPathOf("/work/out", "/work/configs"), "../configs")
        assert.equal(projectPathOf("/work", "/work"), "")
    })

    it("tells the path from the folder that an editor opens to the directory of the configuration", () => {
        assert.equal(workspacePathOf("/work/.devcontainer", "/work"), "")
        assert.equal(workspacePathOf("/work/.devcontainer/dev", "/work"), "")
        assert.equal(workspacePathOf("/work/.devcontainer", "/work/config"), "config")
        assert.equal(workspacePathOf("/work/.devcontainer", "/other/config"), "../other/config")
        assert.equal(workspacePathOf("/.devcontainer", "/config"), "config")
    })

    it("takes the directory of the configuration for the folder that an editor opens, where the build directory is not under .devcontainer", () => {
        assert.equal(workspacePathOf("/work/docker/wayuse", "/work"), "")
    })

    it("refuses a path to the directory of the configuration that the files could not say, when a path starts with ./ or ../", () => {
        const dirs = ["../configs$dev", "../a:b", "../a,b", "../a\"b", "../a`b", "../a\\b"]
        for (const dir of dirs) {
            assert.throws(() => rebaseFrom(dir)("./data"), ConfigError, dir)
            assert.throws(() => rebaseOnto("$PROJECT_DIR", dir)("./data"), ConfigError, dir)
            assert.throws(() => shellDirOf(dir), ConfigError, dir)
            assert.equal(rebaseFrom(dir)("/srv/data"), "/srv/data")
            assert.equal(rebaseOnto("$PROJECT_DIR", dir)("/srv/data"), "/srv/data")
        }
    })

    it("tells docker-run.sh the directory of the configuration after its own", () => {
        assert.equal(shellDirOf(""), "")
        assert.equal(shellDirOf("../.."), "/../..")
        assert.equal(shellDirOf("../my configs"), "/../my configs")
    })

    it("changes the start of a volume alone, with the rest as it is written", () => {
        const rebase = rebaseOnto("$PROJECT_DIR")
        assert.equal(rebase("./packages/server:/opt/server:ro"), "$PROJECT_DIR/packages/server:/opt/server:ro")
        assert.equal(rebase("../shared:/shared/../x:rw"), "$PROJECT_DIR/../shared:/shared/../x:rw")
        assert.equal(rebase("/srv/data:/data:rw"), "/srv/data:/data:rw")
        assert.equal(rebaseFrom("../..")("./data:/a/./b"), "../../data:/a/./b")
    })

    it("keeps a path of a compose file that is below its directory as a path, not as the name of a volume", () => {
        assert.equal(rebaseFrom("config")("./data"), "./config/data")
        assert.equal(rebaseFrom("config")("../shared"), "./config/../shared")
    })

    it("changes the path of a mount alone, with the other words as they are written", () => {
        const rebase = rebaseOnto("$PROJECT_DIR")
        assert.equal(rebasedMountOf("source=./packages/wayuse,target=/opt/wayuse,type=bind,readonly", rebase), "source=$PROJECT_DIR/packages/wayuse,target=/opt/wayuse,type=bind,readonly")
        assert.equal(rebasedMountOf("type=bind,src=../shared,dst=/shared,ro", rebase), "type=bind,src=$PROJECT_DIR/../shared,dst=/shared,ro")
        assert.equal(rebasedMountOf("type=bind,source=/srv/data,target=/data", rebase), "type=bind,source=/srv/data,target=/data")
        assert.equal(rebasedMountOf("type=bind,source=/srv/data,target=./data", rebase), "type=bind,source=/srv/data,target=./data")
    })
})
