// What chrome inspect prints of a request and its response, as text.

import type {WayuseClient} from "wayuse"
import type {Matcher} from "../utils/wildcard.ts"

type InspectMessage = WayuseClient.ChromeInspectMessage

/** A query often has a token in it, so the line of a request only tells that there is one. A fragment may have one too, and is no part of a request. */
export const requestLineOf = (method: string, url: string): string => `${method} ${url.replace(/#.*$/s, "").replace(/\?.*$/s, "?...")}`

export const queryLinesOf = (url: string, matches: Matcher): string[] =>
    [...new URL(url).searchParams].filter(([name]) => matches(name)).map(([name, value]) => `? ${name}=${value}`)

/** The first line of a response as curl -v has it: HTTP/1.1 200 OK, or HTTP/2 200. */
export const statusLineOf = ({status, statusText, protocol, cached}: NonNullable<InspectMessage["response"]>): string => {
    // Chrome calls them http/1.1, h2 and h3.
    const version = protocol?.toUpperCase().replace(/^H(?=\d)/, "HTTP/")
    return ["<", version, status, statusText, cached && "(cache)"].filter(Boolean).join(" ")
}

/**
 * Whether bytes are safe to print. It takes a byte that UTF-8 text never has for a sign of binary data, and does not check the rest.
 */
export const isText = (bytes: Uint8Array): boolean => !bytes.some(byte =>
    (byte < 0x20 && byte !== 0x09 && byte !== 0x0a && byte !== 0x0d) || byte === 0x7f || byte === 0xc0 || byte === 0xc1 || byte >= 0xf5)

/** The lines of one event. The digits are fixed, so the columns stay in place. */
export const blockOf = (time: number, no: number, lines: string[]): string => {
    const head = `${new Date(time).toISOString()} ${String(no).padStart(4, "0")}`
    // A page chooses what is in them, and a control character could act on the terminal.
    return lines.map(line => `${head} ${line.replace(/[\0-\x1f\x7f-\x9f]/g, encodeURIComponent)}\n`).join("")
}

/** A body as it is, on lines of its own. Binary data would garble the terminal, so only its size is told. */
export const bodyBlockOf = (time: number, no: number, mark: "<" | ">", bytes: Uint8Array | undefined): string => {
    if (!bytes) return blockOf(time, no, [`${mark} (no body)`])
    if (!isText(bytes)) return blockOf(time, no, [`${mark} (binary ${bytes.length} bytes)`])
    const text = Buffer.from(bytes).toString()
    return !text || text.endsWith("\n") ? text : `${text}\n`
}

/** What a message is printed as, with the bytes of its body. The parameters of the query are chosen here, and the server has chosen the rest. */
export const messageBlockOf = ({time, no, start, request, response, failure, body}: InspectMessage, query: Matcher, bytes?: Uint8Array): string => {
    const mark = request ? ">" : "<"
    const lines: string[] = []
    if (start) lines.push(requestLineOf("(start)", start.url))
    if (request) lines.push(requestLineOf(request.method, request.url), ...queryLinesOf(request.url, query))
    if (response) lines.push(statusLineOf(response))
    for (const [name, value] of (request ?? response)?.headers ?? []) lines.push(`${mark} ${name}: ${value}`)
    if (failure) lines.push(`< ${failure}`)
    const block = blockOf(time, no, lines)
    return body == null ? block : block + bodyBlockOf(time, no, mark, bytes)
}
