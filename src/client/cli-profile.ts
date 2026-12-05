import {homedir} from "node:os"
import {isAbsolute, join} from "node:path"
import {loadEnvFiles} from "../utils/env-file.ts"
import {type CLIIO, type Env, UsageError} from "./cli-io.ts"

/**
 * The file of a profile, which is <name>.env under wayuse in the configuration directory of the user. A / in the name makes a directory there.
 */
export const profileFileOf = (name: string, env: Env): string => {
    // --env-file takes a file anywhere, so a profile has no need of a path.
    if (!name || isAbsolute(name)) throw new UsageError(`--profile takes a name: ${name}`)

    // The XDG Base Directory Specification has a relative XDG_CONFIG_HOME ignored.
    const {XDG_CONFIG_HOME, HOME} = env
    const config = XDG_CONFIG_HOME && isAbsolute(XDG_CONFIG_HOME) ? XDG_CONFIG_HOME : join(HOME || homedir(), ".config")
    return join(config, "wayuse", `${name}.env`)
}

/**
 * The environment with the variables of the files filled in.
 */
export const withEnvFiles = (io: CLIIO, files: string[] | undefined): CLIIO => {
    // A copy of it: whoever calls CLI() with an environment of their own is given no secret back in it.
    const env = {...io.env}
    loadEnvFiles(files, env)
    return {...io, env}
}
