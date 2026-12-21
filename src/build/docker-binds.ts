// The paths of docker.volumes and docker.mounts, which a file of the build directory says from where it is.

import {posix} from "node:path"

/** Turns a path of the configuration into the one the file says. A path from the root stays as it is. */
export type Rebase = (source: string) => string

const RELATIVE = /^\.{1,2}\//

/**
 * For a file that has a variable for the directory of the configuration, such as $PROJECT_DIR.
 */
export const rebaseOnto = (base: string): Rebase => source => {
    if (source.startsWith("./")) return `${base}/${source.slice(2)}`
    if (source.startsWith("../")) return `${base}/${source}`
    return source
}

/**
 * For a compose file, whose paths start at its own directory. dir is the path from there to the directory of the configuration.
 */
export const rebaseFrom = (dir: string): Rebase => source => {
    if (!RELATIVE.test(source)) return source
    const path = posix.join(dir, source)
    // A path with no ./ in front is the name of a volume to Docker Compose.
    return RELATIVE.test(path) ? path : `./${path}`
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
