// node of the configuration, which is the Node.js of the image.

import type {WayuseBuild} from "@wayuse/build"
import type {WayuseClient} from "wayuse"
import {recordOf, stringOf} from "./config-check.ts"

// The Node.js that runs @wayuse/build: the one the image's owner already develops and tests with.
const DEFAULT_NODE_VERSION = process.versions.node

// It ends up in a Dockerfile, as a part of the URL to download.
const NODE_VERSION = /^(\d+\.\d+\.\d+|none)$/

export const nodeOf = (value: unknown): WayuseClient.Config["node"] => {
    const node = recordOf<WayuseBuild.NodeConfig>(value, "config.node", ["version"])
    // The default is checked like a given value: a nightly build of Node.js has no release to download.
    return {version: stringOf(node.version ?? DEFAULT_NODE_VERSION, "config.node.version", NODE_VERSION, "")}
}
