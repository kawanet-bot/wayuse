// What chrome inspect prints of a request and its response, as text.

import type {Matcher} from "../utils/wildcard.ts"
import type {ExchangeResponse, HeaderMap} from "./inspect-exchanges.ts"

/** The media type alone, without its charset. */
export const mediaTypeOf = (headers: HeaderMap): string => {
    const name = Object.keys(headers).find(name => name.toLowerCase() === "content-type")
    return name ? headers[name]!.split(";")[0]!.trim() : ""
}

/** A query often has a token in it, so the line of a request only tells that there is one. A fragment may have one too, and is no part of a request. */
export const requestLineOf = (method: string, url: string): string => `${method} ${url.replace(/#.*$/s, "").replace(/\?.*$/s, "?...")}`

export const queryLinesOf = (url: string, matches: Matcher): string[] =>
    [...new URL(url).searchParams].filter(([name]) => matches(name)).map(([name, value]) => `? ${name}=${value}`)

/** Chrome joins the values of a repeated header with a line break. */
export const headerLinesOf = (mark: "<" | ">", headers: HeaderMap, matches: Matcher): string[] =>
    Object.entries(headers)
        // The names of HTTP/2 such as :path say again what the first line does.
        .filter(([name]) => !name.startsWith(":") && matches(name))
        .flatMap(([name, value]) => value.split("\n").map(line => `${mark} ${name}: ${line}`))

/** The first line of a response as curl -v has it: HTTP/1.1 200 OK, or HTTP/2 200. */
export const statusLineOf = ({status, statusText, protocol, headersText, cached}: ExchangeResponse): string => {
    // Chrome calls them http/1.1, h2 and h3.
    const version = protocol?.toUpperCase().replace(/^H(?=\d)/, "HTTP/")
    const line = headersText?.split(/\r?\n/, 1)[0] || [version, status, statusText].filter(Boolean).join(" ")
    return `< ${line}${cached ? " (cache)" : ""}`
}

/**
 * Whether bytes are safe to print. It takes a byte that UTF-8 text never has for a sign of binary data, and does not check the rest.
 */
export const isText = (bytes: Uint8Array): boolean => !bytes.some(byte =>
    (byte < 0x20 && byte !== 0x09 && byte !== 0x0a && byte !== 0x0d) || byte === 0x7f || byte === 0xc0 || byte === 0xc1 || byte >= 0xf5)

/** The lines of one event. The digits are fixed, so the columns stay in place. */
export const blockOf = (time: number, no: number, lines: string[]): string => {
    const head = `${new Date(time * 1000).toISOString()} ${String(no).padStart(4, "0")}`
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
