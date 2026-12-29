import {type ENode, EN} from "html-ele"
import pkg from "../../packages/build/package.json" with {type: "json"}
import {BASE} from "./console-client.ts"

// With the version, as in the pages, so a browser does not take the file of an older one from its cache.
const ICONS = `${BASE}console/images/icons.svg?_=${pkg.version}`

/** A picture of `icons.svg` that decorates the text beside it. */
export const icon = (name: string): ENode => EN`<svg aria-hidden="true"><use href="${ICONS}#${name}"/></svg>`
