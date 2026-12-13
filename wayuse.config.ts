/**
 * @see https://github.com/kawanet/wayuse/blob/main/docs/quickstart.md
 */

import config from "@wayuse/build/samples/quickstart/wayuse.config.mjs"

if (!process.env.NODE_ENV) {
    config.terminal!.sudo = true
    config.docker!.ports = ["0.0.0.0:9580:9580"]
}

export default config
