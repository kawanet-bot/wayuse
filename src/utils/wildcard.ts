/** Tells whether a text matches. */
export type Matcher = (text: string) => boolean

/**
 * Matches a text that any one of the patterns fits as a whole, in any case. Only * is special in a pattern.
 */
export const matcherOf = (patterns: string[]): Matcher => {
    const list = patterns.map(pattern => {
        const source = pattern.replace(/[\\^$.|?+()[\]{}]/g, "\\$&").replaceAll("*", ".*")
        return new RegExp(`^${source}$`, "is")
    })
    return text => list.some(re => re.test(text))
}
