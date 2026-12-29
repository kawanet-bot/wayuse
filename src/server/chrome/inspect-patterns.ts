// The patterns that choose what inspect tells.

import {type Matcher, matcherOf} from "../../utils/wildcard.ts"

/** Compares the URL up to its "?". A pattern that has a "?" itself is for the whole URL. */
export const urlMatcherOf = (patterns: string[]): Matcher => {
    const whole = matcherOf(patterns.filter(pattern => pattern.includes("?")))
    const path = matcherOf(patterns.filter(pattern => !pattern.includes("?")))
    return url => path(url.replace(/\?.*$/s, "")) || whole(url)
}
