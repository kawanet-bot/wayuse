// The paths of docker.volumes and docker.mounts, which a file of the build directory says from where it is.

import {posix, relative, sep} from "node:path"
import {ConfigError} from "./config/config-check.ts"
import {isPathText} from "./config/config-mounts.ts"

/** Turns a path of the configuration into the one the file says. A path from the root stays as it is. */
export type Rebase = (source: string) => string

const RELATIVE = /^\.{1,2}\//

const slashed = (path: string): string => path.split(sep).join("/")

/**
 * The path from the build directory to the directory of the configuration. Both are absolute.
 */
export const projectPathOf = (outdir: string, root: string): string => slashed(relative(outdir, root))

/**
 * The path from the folder that an editor opens to the directory of the configuration. Both are absolute.
 * The folder is the one that holds .devcontainer, and where there is none above the build directory, the directory of the configuration.
 */
export const workspacePathOf = (outdir: string, root: string): string => {
    const names = outdir.split(sep)
    const at = names.lastIndexOf(".devcontainer")
    if (at < 0) return ""
    return slashed(relative(names.slice(0, at).join(sep) || sep, root))
}

// The path goes into the files as a path of docker.volumes does, so it has to be one that those take.
const checkedDir = (dir: string): string => {
    if (dir !== "" && !isPathText(dir)) throw new ConfigError(`config.docker.volumes and config.docker.mounts take no path from ./ or ../, as the path to the directory of the configuration has a character that they refuse: ${JSON.stringify(dir)}`)
    return dir
}

/**
 * For a file that has a variable for a directory, such as $PROJECT_DIR. dir is the path from there to the directory of the configuration.
 */
export const rebaseOnto = (base: string, dir = ""): Rebase => source => {
    if (!RELATIVE.test(source)) return source
    const checked = checkedDir(dir)
    const start = checked === "" ? base : `${base}/${checked}`
    if (source.startsWith("./")) return `${start}/${source.slice(2)}`
    return `${start}/${source}`
}

/**
 * For a compose file, whose paths start at its own directory. dir is the path from there to the directory of the configuration.
 */
export const rebaseFrom = (dir: string): Rebase => source => {
    if (!RELATIVE.test(source)) return source
    const path = posix.join(checkedDir(dir), source)
    // A path with no ./ in front is the name of a volume to Docker Compose.
    return RELATIVE.test(path) ? path : `./${path}`
}

/**
 * The text of the path that docker-run.sh gives to cd, after the directory of the script.
 */
export const shellDirOf = (dir: string): string => {
    const checked = checkedDir(dir)
    return checked === "" ? "" : `/${checked}`
}

/**
 * A bind of docker.volumes, as docker run -v takes it, with its path rebased and nothing else changed.
 */
export const rebasedVolumeOf = (volume: string, rebase: Rebase): string => {
    const at = volume.indexOf(":")
    return rebase(volume.slice(0, at)) + volume.slice(at)
}

/**
 * A bind of docker.mounts, as docker run --mount takes it, with its path rebased and nothing else changed.
 */
export const rebasedMountOf = (mount: string, rebase: Rebase): string =>
    mount.split(",").map(part => part.replace(/^(source|src)=(.*)$/, (_, key: string, path: string) => `${key}=${rebase(path)}`)).join(",")
