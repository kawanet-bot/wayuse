// The patterns that choose what inspect tells.

import {type Matcher, matcherOf} from "../../utils/wildcard.ts"
import {HttpError} from "../http-error.ts"

interface Rule {
    valid: RegExp
    like: string
}

// The charset and all else after a ";" is no part of the type.
const TYPE: Rule = {valid: /^(?=.*[*/])[*a-z]([^;]*[^/;])?$/is, like: "application/json or image/*"}

// A pattern that can match nothing is a mistake, and a recording with no lines would not tell so.
const RULES: Record<"url" | "header" | "query" | "req" | "res", Rule | undefined> = {
    url: {valid: /^[*a-z]/i, like: "*/login or https://example.com/*"},
    header: {valid: /^[*a-z\d][^:]*$/i, like: "set-cookie or x-*"},
    // The name of a parameter may be any text.
    query: undefined,
    req: TYPE,
    res: TYPE,
}

export const checkPatterns = (name: keyof typeof RULES, value: unknown): string[] | undefined => {
    if (value == null) return
    if (!Array.isArray(value) || !value.every(pattern => typeof pattern === "string")) throw new HttpError(400, `Invalid ${name}`)
    const rule = RULES[name]
    const wrong = rule && value.find(pattern => !rule.valid.test(pattern))
    if (wrong != null) throw new HttpError(400, `Invalid ${name}: ${wrong} (write it like ${rule!.like})`)
    return value
}

/** Compares the URL up to its "?". A pattern that has a "?" itself is for the whole URL. */
export const urlMatcherOf = (patterns: string[]): Matcher => {
    const whole = matcherOf(patterns.filter(pattern => pattern.includes("?")))
    const path = matcherOf(patterns.filter(pattern => !pattern.includes("?")))
    return url => path(url.replace(/\?.*$/s, "")) || whole(url)
}
