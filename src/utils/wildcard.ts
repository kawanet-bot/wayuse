/** Tells whether a text matches. */
export type Matcher = (text: string) => boolean

/**
 * Matches a text that any one of the patterns fits as a whole, in any case. Only * is special in a pattern.
 * Each part between the * is taken where it is found first. A regular expression would try every other place as well, and take seconds for a few *.
 */
export const matcherOf = (patterns: string[]): Matcher => {
    const list = patterns.map(pattern => {
        const [first, ...rest] = pattern.toLowerCase().split("*")
        const last = rest.pop()
        return (text: string) => {
            if (last == null) return text === first
            if (!text.startsWith(first!)) return false
            let at = first!.length
            for (const part of rest) {
                const found = text.indexOf(part, at)
                if (found < 0) return false
                at = found + part.length
            }
            return text.length - last.length >= at && text.endsWith(last)
        }
    })
    return text => {
        const lower = text.toLowerCase()
        return list.some(matches => matches(lower))
    }
}
