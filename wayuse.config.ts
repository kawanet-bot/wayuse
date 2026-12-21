import {defineConfig} from "@wayuse/build"
import pkg from "./package.json" with {type: "json"}

export default defineConfig({
    output: {
        dir: ".devcontainer",
        runner: "devcontainer",
    },
    user: {
        name: "wayuse",
    },
    docker: {
        from: "node:26-trixie",
        ports: [
            "0.0.0.0:9580:9580",
            "127.0.0.1:9222:9223",
        ],
        hostname: pkg.name,
    },
    node: {
        version: "none",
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
        redir: {
            ports: {
                9223: "127.0.0.1:9222",
            },
        },
    },
    timezone: "Asia/Tokyo",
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
        "fonts-noto-core",
        "fonts-noto-cjk",
        "fonts-noto-color-emoji",
        "git",
        "make",
    ],
    terminal: {
        run: {
            bash: {command: "/usr/bin/bash", description: "Open a Bash shell"},
        },
        sudo: true,
    },
    devcontainer: {
        initializeCommand: "docker run --rm --user \"$(id -u):$(id -g)\" -e HOME=/tmp -v \"${localWorkspaceFolder}:/w\" -w /w node:26-trixie sh -c 'SKIP_CLEAN=YES npm install && npx wayuse build'",
        mounts: [
            "source=${localWorkspaceFolderBasename}_wayuse_home,target=/home/wayuse,type=volume",
            "source=${localWorkspaceFolder}/packages/server,target=/opt/wayuse/node_modules/@wayuse/server,type=bind,readonly",
            "source=${localWorkspaceFolder}/packages/wayuse,target=/opt/wayuse/node_modules/wayuse,type=bind,readonly",
        ],
        containerEnv: {
            WAYUSE_JWT_PUBLIC_KEY: "${localEnv:WAYUSE_JWT_PUBLIC_KEY}",
        },
    },
})
