// How many screens there may be, which the build lays out in sway's configuration and the server trusts of a path.

/** The most screens an image may have: HEADLESS-1 to HEADLESS-8, whose wayvnc listen on 5901 and up. */
export const MAX_OUTPUTS = 8

/**
 * Why a number of screens cannot be, named as it was given. The build refuses it, and a server given it anyway is out of service.
 */
export const outputsProblemOf = (name: string, value: unknown): string | undefined => {
    if (Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_OUTPUTS) return
    return `${name} must be an integer from 1 to ${MAX_OUTPUTS}: ${JSON.stringify(value)}`
}
