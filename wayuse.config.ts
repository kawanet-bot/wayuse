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
    },
    timezone: "Asia/Tokyo",
    screen: {
        outputs: 1,
        width: 1280,
        height: 960,
    },
    packages: [
        "fonts-noto-core",
        "fonts-noto-cjk",
        "fonts-noto-color-emoji",
        "git",
        "make",
        "vim",
    ],
    terminal: {
        sudo: true,
        run: {
            bash: {
                command: "/usr/bin/bash",
                description: "Bash shell",
            },
            claude: {
                command: "cd /workspaces/wayuse && command -v claude || curl -fsSL https://claude.ai/install.sh | bash && claude",
                description: "Claude Code CLI",
            },
            codex: {
                command: "cd /workspaces/wayuse && command -v codex || curl -fsSL https://chatgpt.com/codex/install.sh | CODEX_NON_INTERACTIVE=1 bash && codex --sandbox danger-full-access --ask-for-approval on-request",
                description: "Codex CLI",
            },
            antigravity: {
                command: "cd /workspaces/wayuse && command -v agy || curl -fsSL https://antigravity.google/cli/install.sh | bash && agy",
                description: "Antigravity CLI",
            },
            grok: {
                command: "cd /workspaces/wayuse && command -v grok || curl -fsSL https://grok.com/product/build/install.sh | bash && grok",
                description: "Grok CLI",
            },
            copilot: {
                command: "cd /workspaces/wayuse && command -v copilot || curl -fsSL https://gh.io/copilot-install | bash && copilot",
                description: "Copilot CLI",
            },
        },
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
