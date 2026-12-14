/**
 * @see https://github.com/kawanet/wayuse/blob/main/docs/quickstart.md
 */

import config from "@wayuse/build/samples/quickstart/wayuse.config.mjs"

if (process.env.NODE_ENV) {
    throw new Error(`NODE_ENV=${process.env.NODE_ENV}`)
}

config.terminal!.sudo = true

config.docker!.ports = ["0.0.0.0:9580:9580"]

config.packages!.push(
    "fonts-noto-cjk",
    "fonts-noto-color-emoji",
    "fonts-morisawa-bizud-gothic",
    "fonts-morisawa-bizud-mincho",
)

// CDP
config.apps!.redir!.ports![9223] = "127.0.0.1:9222"
config.docker!.ports!.push("127.0.0.1:9222:9223")

export default config
