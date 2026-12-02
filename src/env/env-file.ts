import {readFileSync} from "node:fs"
import {parseEnv} from "node:util"

/** What a command line reads the environment through, so a test stands in for the process's own. */
export type MutableEnv = Record<string, string | undefined>

/** A file named by --env-file that could not be read. The command line ends in its message alone. */
export class EnvFileError extends Error {
}

const readEnvFile = (file: string): MutableEnv => {
    try {
        return parseEnv(readFileSync(file, "utf8"))
    } catch (error) {
        // `node --env-file` says "not found" for the one that is missing, and its own message adds nothing.
        const {code} = error as {code?: string}
        throw new EnvFileError(`${file}: ${code === "ENOENT" ? "not found" : code ?? (error as Error).message}`)
    }
}

/**
 * Fills in from the files what the environment does not carry, as the --env-file of Node.js does:
 * whoever exported a variable means it, so the environment wins, and of the files the last one named wins.
 */
export const loadEnvFiles = (files: string[] | undefined, env: MutableEnv): void => {
    if (files == null || !files.length) return

    const values: MutableEnv = {}
    for (const file of files) Object.assign(values, readEnvFile(file))

    for (const [name, value] of Object.entries(values)) {
        // parseEnv() types a value as it does process.env, where one may be missing.
        if (value != null && env[name] == null) env[name] = value
    }
}
