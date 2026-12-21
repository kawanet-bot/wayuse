// A bind of docker.mounts as the long syntax of a compose file, which has no string of the form docker run --mount takes.

import {parseMount} from "./config/config-mounts.ts"
import type {Rebase} from "./docker-binds.ts"

export interface ComposeBind {
    type: "bind"
    source: string
    target: string
    read_only?: boolean
    bind: {create_host_path: boolean}
}

/**
 * The service's volumes item of the bind, with its path rebased.
 */
export const composeMountOf = (mount: string, rebase: Rebase): ComposeBind => {
    const {source, target, readOnly} = parseMount(mount)
    return {
        type: "bind",
        source: rebase(source),
        target,
        ...(readOnly && {read_only: true}),
        // A source that is missing is an error, as it is for docker run --mount. Docker Compose would make it.
        bind: {create_host_path: false},
    }
}
