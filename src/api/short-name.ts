// What any file system takes. The lookbehind keeps a long run of "_" from being read again from each of its characters.
const safe = (part: string): string => part.replace(/(?:%[\da-f]{2}|[^\da-z._-])+/gi, "_").replace(/^_+|(?<!_)_+$/g, "")

/**
 * A short name for a URL, to use in a file name: photo for https://example.com/img/photo.jpg?w=100
 *
 * - It is the last part of the path without its extension.
 * - It has only ASCII letters, digits, ".", "_" and "-".
 * - A part longer than maxLength, such as a hash, gives way to the part before it. The default is just too short for a UUID.
 * - It is the host if no part is left, and a long host is cut.
 */
export const shortNameOf = (url: string, maxLength = 35): string | undefined => {
    const [, host = "", path = ""] = /^(?:[a-z][a-z\d+.-]*:\/\/)?([^/?#]*)([^?#]*)/i.exec(url) ?? []
    const part = path
        .replace(/(?<=[^/])\.[a-z][a-z\d]{0,4}$/i, "")
        .split("/")
        .reverse()
        .map(safe)
        .find(part => /[a-z\d]/i.test(part) && part.length <= maxLength)
    return part || safe(host).slice(0, maxLength) || undefined
}
