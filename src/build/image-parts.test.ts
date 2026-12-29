import assert from "node:assert/strict"
import {describe, it} from "node:test"
import {resolveConfig} from "./config.ts"
import {CONSOLE_PARTS, ROOT_PARTS, hasPart} from "./image-parts.ts"

const TITLE = "build/image-parts.test.ts"

const FILE = "wayuse.config.ts"

describe(TITLE, () => {
    it("has the files of no feature in every image", () => {
        const config = resolveConfig({}, FILE)
        assert.equal(hasPart(config, CONSOLE_PARTS, "index.html"), true)
        assert.equal(hasPart(config, CONSOLE_PARTS, "js/login.js"), true)
        assert.equal(hasPart(config, CONSOLE_PARTS, "vendor/html-ele.js"), true)
    })

    it("has the pages of the screens only with one", () => {
        for (const path of ["monitor/index.html", "js/monitor.js", "clipboard/index.html", "desktop/index.html", "vendor/novnc.js"]) {
            assert.equal(hasPart(resolveConfig({}, FILE), CONSOLE_PARTS, path), true, path)
            assert.equal(hasPart(resolveConfig({screen: {outputs: 0}}, FILE), CONSOLE_PARTS, path), false, path)
        }
    })

    it("has the settings of the launcher only with the desktop", () => {
        const none = resolveConfig({}, FILE)
        assert.equal(hasPart(none, ROOT_PARTS, "etc/xdg/waybar"), false)
        assert.equal(hasPart(none, ROOT_PARTS, "etc/xdg/waybar/style.css"), false)
        assert.equal(hasPart(none, ROOT_PARTS, "etc/xdg/gtk-3.0/settings.ini"), true)

        const desktop = resolveConfig({apps: {desktop: {}}}, FILE)
        assert.equal(hasPart(desktop, ROOT_PARTS, "etc/xdg/waybar"), true)
        assert.equal(hasPart(desktop, ROOT_PARTS, "etc/xdg/waybar/style.css"), true)
    })

    it("has the scripts and the settings of the screen only with one", () => {
        for (const path of ["etc/xdg/gtk-3.0/settings.ini", "opt/wayuse/bin/wayvnc-one.sh", "opt/wayuse/service.d/dbus-start.sh"]) {
            assert.equal(hasPart(resolveConfig({}, FILE), ROOT_PARTS, path), true, path)
            assert.equal(hasPart(resolveConfig({screen: {outputs: 0}}, FILE), ROOT_PARTS, path), false, path)
        }
    })

    it("has the files of the terminal only with terminal.run", () => {
        const none = resolveConfig({terminal: {exec: {}, ssh: {}}}, FILE)
        assert.equal(hasPart(none, CONSOLE_PARTS, "terminal"), false)
        assert.equal(hasPart(none, CONSOLE_PARTS, "terminal/index.html"), false)
        assert.equal(hasPart(none, CONSOLE_PARTS, "js/terminal.js"), false)
        assert.equal(hasPart(none, CONSOLE_PARTS, "vendor/xterm.js"), false)

        const run = resolveConfig({terminal: {run: {bash: {command: "bash"}}}}, FILE)
        assert.equal(hasPart(run, CONSOLE_PARTS, "terminal"), true)
        assert.equal(hasPart(run, CONSOLE_PARTS, "terminal/index.html"), true)
        assert.equal(hasPart(run, CONSOLE_PARTS, "js/terminal.js"), true)
        assert.equal(hasPart(run, CONSOLE_PARTS, "vendor/xterm.js"), true)
    })

    it("has the files of each application only with it", () => {
        const opencode = resolveConfig({apps: {opencode: {}}}, FILE)
        assert.equal(hasPart(opencode, CONSOLE_PARTS, "opencode/index.html"), true)
        assert.equal(hasPart(opencode, CONSOLE_PARTS, "js/opencode.js"), true)
        assert.equal(hasPart(opencode, CONSOLE_PARTS, "vscode/index.html"), false)
        assert.equal(hasPart(opencode, CONSOLE_PARTS, "js/vscode.js"), false)

        const vscode = resolveConfig({apps: {vscode: {}}}, FILE)
        assert.equal(hasPart(vscode, CONSOLE_PARTS, "opencode/index.html"), false)
        assert.equal(hasPart(vscode, CONSOLE_PARTS, "vscode/index.html"), true)
    })

    it("has the files of API Tools unless the console says false for them", () => {
        assert.equal(hasPart(resolveConfig({}, FILE), CONSOLE_PARTS, "api/index.html"), true)
        assert.equal(hasPart(resolveConfig({}, FILE), CONSOLE_PARTS, "js/api.js"), true)
        const none = resolveConfig({console: {apiTools: false}}, FILE)
        assert.equal(hasPart(none, CONSOLE_PARTS, "api/index.html"), false)
        assert.equal(hasPart(none, CONSOLE_PARTS, "js/api.js"), false)
    })

    it("has the script the applications share with either of them", () => {
        assert.equal(hasPart(resolveConfig({}, FILE), CONSOLE_PARTS, "js/app-entry.js"), false)
        assert.equal(hasPart(resolveConfig({apps: {opencode: {}}}, FILE), CONSOLE_PARTS, "js/app-entry.js"), true)
        assert.equal(hasPart(resolveConfig({apps: {vscode: {}}}, FILE), CONSOLE_PARTS, "js/app-entry.js"), true)
    })
})
