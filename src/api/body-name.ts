import type {WayuseClient} from "wayuse"
import {extensionOf} from "./content-extension.ts"
import {isText} from "./is-text.ts"
import {shortNameOf} from "./short-name.ts"

/**
 * The file name for a body of inspect: 0003.json for the body of the request 3, and 0003-login.json for that of its response.
 * A response tells no URL, so it takes the one of its request.
 */
export const bodyNameOf = ({no, request, contentType = ""}: WayuseClient.ChromeInspectMessage, bytes: Uint8Array, url = ""): string => {
    const name = [String(no).padStart(4, "0"), !request && shortNameOf(url)].filter(Boolean).join("-")
    return `${name}.${extensionOf(contentType) ?? (isText(bytes) ? "txt" : "bin")}`
}
