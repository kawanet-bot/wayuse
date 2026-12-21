import {defineConfig} from "@wayuse/build"
import os from "node:os"

export default defineConfig({
    output: {
        dir: "docker/wayuse",
    },
    docker: {
        // from: "ubuntu:26.04",
        ports: [
            "127.0.0.1:9580:9580",
        ],
        hostname: `${os.hostname().split(".")[0]}-wayuse`,
        // homeVolume: "myproject_home_wayuse",
        // Create ./downloads and ./uploads as your own user before enabling these binds.
        volumes: [
            // "./downloads:/home/wayuse/Downloads",
        ],
        mounts: [
            // "type=bind,source=./uploads,target=/home/wayuse/Uploads,readonly",
        ],
    },
    node: {
        version: process.versions.node,
    },
    apps: {
        chrome: {
            channel: "stable",
            env: {
                LANGUAGE: "en",
            },
            policies: {
                BrowserGuestModeEnabled: false,
                BrowserAddPersonEnabled: false,
            },
        },
    },
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    user: {
        name: "wayuse",
        uid: Math.max(process.getuid?.() ?? 0, 1000),
    },
    screen: {
        outputs: 1,
        width: 1280,
        height: 960,
        minWidth: 768,
        minHeight: 768,
        maxWidth: 1920,
        maxHeight: 1920,
    },
    packages: [
        // "fonts-noto-cjk",
        // "fonts-noto-color-emoji",
        "fonts-noto-core",
    ],
    terminal: {
        run: {
            bash: {
                command: "/usr/bin/bash",
                description: "Bash shell",
            },
        },
        sudo: false,
    },
})
