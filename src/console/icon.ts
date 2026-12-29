import {type ENode, EN} from "html-ele"
import {BASE} from "./console-client.ts"

/** A picture of `icons.svg` that decorates the text beside it. */
export const icon = (name: string): ENode => EN`<svg aria-hidden="true"><use href="${BASE}console/images/icons.svg#${name}"/></svg>`
