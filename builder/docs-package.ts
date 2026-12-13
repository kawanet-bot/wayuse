// Writes the package.json of the sample's image into a page, so the versions there follow the build.
// Usage: node docs-package.ts <page.md>

import {readFileSync, writeFileSync} from "node:fs"
import sample from "../packages/build/samples/quickstart/wayuse.config.ts"
import {resolveConfig} from "../src/build/config.ts"
import {npmPackageOf} from "../src/build/npm-package.ts"

const [page] = process.argv.slice(2) as [string]

// The page has one code block of JSON that starts with the name of the image's package, and only its text is replaced.
const BLOCK = /(?<=```json\n)\{\n  "name": "wayuse-image",[\s\S]*?(?=```)/

const text = readFileSync(page, "utf8")
if (!BLOCK.test(text)) throw new Error(`${page}: no code block of the package.json`)
writeFileSync(page, text.replace(BLOCK, () => npmPackageOf(resolveConfig(sample, "wayuse.config.ts"))))
