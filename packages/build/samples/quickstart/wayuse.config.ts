import {defineConfig} from "@wayuse/build"
import os from "node:os"

export default defineConfig({
    output: {
        dir: "docker/wayuse",
    },
    docker: {
        ports: [
            "127.0.0.1:9580:9580",
            // "127.0.0.1:9222:9223", // CDP
        ],
        hostname: `${os.hostname().split(".")[0]}-wayuse`,
    },
    node: {
        version: process.versions.node,
    },
    apps: {
        chrome: {
            channel: "stable",
            env: {LANGUAGE: "en"},
            // The defaults. What is written here replaces them.
            policies: {
                BrowserGuestModeEnabled: false,
                BrowserAddPersonEnabled: false,
            },
        },
        redir: {
            ports: {
                // 8787: "host.docker.internal:8787",
                // 9223: "127.0.0.1:9222", // CDP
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
        "fonts-noto-cjk",
        "fonts-noto-color-emoji",
        "fonts-noto-core",
        "fonts-morisawa-bizud-gothic",
        "fonts-morisawa-bizud-mincho",
    ],
    terminal: {
        shell: "/usr/bin/bash",
        sudo: false,
    },
})
