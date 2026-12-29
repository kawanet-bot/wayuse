// How API Tools opens a body that inspect sends. It does not touch the page, so a test runs it in Node.js.

import type {WayuseClient} from "wayuse"
import {isText} from "../api/is-text.ts"

export interface BodyFile {
    /** The type of the Blob. */
    type: string
    /** The name to download it as. Without one, it opens in a tab. */
    download?: string
}

// What a browser shows in a tab. An SVG is none of them, as a script in it would run.
const PICTURE = /^image\/(png|jpe?g|gif|webp|avif|bmp|x-icon|vnd\.microsoft\.icon)$/

/**
 * What a body is opened as, from the message that tells of it.
 * A Blob is of the console's own origin, where a script could read the token. So HTML and SVG never open as what they are.
 */
export const bodyFileOf = ({no, request, contentType = ""}: WayuseClient.ChromeInspectMessage, bytes: Uint8Array): BodyFile => {
    const mediaType = contentType.split(";")[0]!.trim().toLowerCase()
    // Chrome formats JSON on demand.
    if (isText(bytes)) return {type: /[/+]json$/.test(mediaType) ? "application/json" : "text/plain; charset=utf-8"}
    if (PICTURE.test(mediaType)) return {type: mediaType}
    const extension = /\/([a-z\d]{1,5})$/.exec(mediaType)?.[1] ?? "bin"
    return {type: "application/octet-stream", download: `${String(no).padStart(4, "0")}-${request ? "request" : "response"}.${extension}`}
}
