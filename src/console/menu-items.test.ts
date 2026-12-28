import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {resolveConfig} from "../build/config.ts"
import {menuItems} from "./menu-items.ts"

describe("console/menu-items", () => {
    const slots = [{id: "HEADLESS-1"}, {id: "HEADLESS-2"}]
    const {screen} = resolveConfig({}, "wayuse.config.ts")
    const config = {apps: {}, auth: {audience: "wayuse"}, console: {}, screen}

    it("lists each screen and command and keeps the VNC target of the monitor", () => {
        const run = {bash: {description: "Bash shell"}, test: {}}
        const [screens, terminal, tools] = menuItems({...config, terminal: {run}}, slots, "/prefix/")
        assert.deepEqual(screens!.items.map(item => item.title), ["Screen Monitor", "HEADLESS-1", "HEADLESS-2"])
        assert.equal(screens!.items[2]!.path, "vnc/#!?slot=HEADLESS-2")
        assert.equal(screens!.items[2]!.target, "vnc:/prefix/HEADLESS-2")
        assert.deepEqual(terminal!.items.map(item => item.title), ["Bash shell", "test"])
        assert.equal(terminal!.items[0]!.path, "terminal/?run=bash")
        assert.deepEqual(tools!.items.map(item => item.title), ["API Tools"])
    })

    it("omits empty groups and unavailable VNC sessions", () => {
        const two = menuItems({...config, terminal: {run: {}}}, slots, "/")
        assert.deepEqual(two.map(group => group.name), ["Screens", "Tools"])
        const terminal = menuItems({...config, console: {apiTools: false}, terminal: {run: {bash: {}}}}, slots, "/")
        assert.deepEqual(terminal.map(group => group.name), ["Screens", "Terminal"])
        const none = menuItems({...config, console: {apiTools: false}}, slots, "/")
        assert.deepEqual(none.map(group => group.name), ["Screens"])
        const one = menuItems({apps: {}, auth: false, screen}, slots, "/")
        assert.deepEqual(one.map(group => group.name), ["Screens"])
        assert.deepEqual(one[0]!.items.map(item => item.title), ["Screen Monitor"])
    })

    it("has no group of screens in an image without one", () => {
        const none = menuItems({...config, screen: undefined, terminal: {run: {bash: {}}}}, [], "/")
        assert.deepEqual(none.map(group => group.name), ["Terminal", "Tools"])
    })
})
