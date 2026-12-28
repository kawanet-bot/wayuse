// How many screens there may be, which the build lays out in sway's configuration and the server trusts of a path.

/** The most screens an image may have: HEADLESS-1 to HEADLESS-8, whose wayvnc listen on 5901 and up. */
export const MAX_OUTPUTS = 8

/**
 * Why a number of screens cannot be, named as it was given. The build refuses it, and a server given it anyway is out of service.
 * min is 0 where an image without a screen is one of the choices.
 */
export const outputsProblemOf = (name: string, value: unknown, min = 1): string | undefined => {
    if (Number.isInteger(value) && (value as number) >= min && (value as number) <= MAX_OUTPUTS) return
    return `${name} must be an integer from ${min} to ${MAX_OUTPUTS}: ${JSON.stringify(value)}`
}
