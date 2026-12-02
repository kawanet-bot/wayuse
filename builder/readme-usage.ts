// Writes the usage of a CLI into its README, so the text is edited in usage.ts alone.
// Usage: node readme-usage.ts <usage.ts> <name> <README.md>

import {readFileSync, writeFileSync} from "node:fs"
import {resolve} from "node:path"
import {pathToFileURL} from "node:url"

const [source, name, readme] = process.argv.slice(2) as [string, string, string]

const usage: unknown = (await import(pathToFileURL(resolve(source)).href))[name]
if (typeof usage !== "string") throw new Error(`${source}: no text exported as ${name}`)

// A README has one code block that starts with "Usage: ", and only its text is replaced.
const BLOCK = /(?<=```\n)Usage: [\s\S]*?(?=```)/

const text = readFileSync(readme, "utf8")
if (!BLOCK.test(text)) throw new Error(`${readme}: no code block of the usage`)
writeFileSync(readme, text.replace(BLOCK, () => usage))
