// The checks that every part of the configuration shares, and the error they throw.

export class ConfigError extends Error {
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
    value != null && typeof value === "object" && !Array.isArray(value)

// A misspelled key would otherwise be dropped in silence and the default taken.
export const recordOf = <T>(value: unknown, path: string, keys: readonly (keyof NoInfer<T> & string)[]): {[K in keyof T]?: unknown} => {
    if (value == null) return {}
    if (!isRecord(value)) throw new ConfigError(`${path} must be an object`)
    for (const key of Object.keys(value)) {
        if (!(keys as readonly string[]).includes(key)) throw new ConfigError(`${path}.${key} is not a known item`)
    }
    return value
}

export const stringOf = (value: unknown, path: string, pattern: RegExp, fallback: string): string => {
    if (value == null) return fallback
    if (typeof value !== "string" || !pattern.test(value)) throw new ConfigError(`${path} is not valid: ${JSON.stringify(value)}`)
    return value
}
