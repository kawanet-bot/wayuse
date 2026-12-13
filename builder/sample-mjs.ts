// Writes a sample's wayuse.config.ts as .mjs beside it. Node.js reads no .ts under node_modules, so a configuration imports the .mjs.
// Usage: node sample-mjs.ts <wayuse.config.ts> <wayuse.config.mjs>

import {readFileSync, writeFileSync} from "node:fs"
import {transform} from "sucrase"

const [source, target] = process.argv.slice(2) as [string, string]

// Only the types go, so the rest reads as it was written.
const {code} = transform(readFileSync(source, "utf8"), {transforms: ["typescript"], disableESTransforms: true})
writeFileSync(target, code)
