// The types whose last word is not the extension.
const EXTENSIONS: [RegExp, string][] = [
    [/^text\/plain$/, "txt"],
    [/\Wjavascript$/, "js"],
    [/\Wsvg\+xml$/, "svg"],
    [/\Wicon$/, "ico"],
]

/**
 * The file extension for a Content-Type, without a dot: jpeg for image/jpeg, and json for application/problem+json.
 * There is none for a type that does not end in a short word, such as application/octet-stream.
 */
export const extensionOf = (contentType: string): string | undefined => {
    const mediaType = contentType.split(";")[0]!.trim().toLowerCase()
    return EXTENSIONS.find(([type]) => type.test(mediaType))?.[1] ?? /[/+]([a-z\d]{1,5})$/.exec(mediaType)?.[1]
}
