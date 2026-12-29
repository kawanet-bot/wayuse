import json from "@rollup/plugin-json"
import sucrase from "@rollup/plugin-sucrase"
import type {RollupOptions} from "rollup"
import pkg from "../packages/build/package.json" with {type: "json"}
import {showFiles} from "./show-files.ts"

const rollupConfig: RollupOptions = {
    // One script per page of the console. What they share goes into a chunk beside them.
    input: {
        login: "../src/console/login.ts",
        monitor: "../src/console/monitor.ts",
        clipboard: "../src/console/clipboard.ts",
        api: "../src/console/api.ts",
        vnc: "../src/console/vnc.ts",
        terminal: "../src/console/terminal.ts",
        opencode: "../src/console/opencode.ts",
        vscode: "../src/console/vscode.ts",
    },

    // Bare specifiers stay external; only relative paths are bundled.
    external: [/^[^.\/]/],

    output: {
        dir: "../packages/build/dist/console",
        format: "esm",
        entryFileNames: "[name].js",
        // The pages add the version to the URL of their own script. An import has none, so the name of a shared one has it.
        chunkFileNames: `[name].${pkg.version}.js`,

        // Neither is bundled here. @wayuse/build puts them beside these scripts when it writes the build directory.
        // The names stay, so each import adds the version to the URL, as the pages do.
        paths: {
            "@novnc/novnc": `../vendor/novnc.js?_=${pkg.version}`,
            "html-ele": `../vendor/html-ele.js?_=${pkg.version}`,
            "@xterm/xterm": `../vendor/xterm.js?_=${pkg.version}`,
            "@xterm/addon-fit": `../vendor/xterm-addon-fit.js?_=${pkg.version}`,
        },
    },

    plugins: [
        json(),

        sucrase({
            disableESTransforms: true,
            exclude: ["node_modules/**"],
            transforms: ["typescript"],
        }),

        // The browser gets nothing of Node: only src/console/ and the client both sides share.
        showFiles({deny: /^src\/(build|server|client|utils|jwt|test-utils)\/|\.test\./, hide: /^src\/console\//}),
    ],
}

export default rollupConfig
