// devcontainer.json beside the Dockerfile, for an editor to start the image as a dev container.

import type {WayuseClient} from "wayuse"
import {HOST_GATEWAY, VOLUME, portsOf, shmSizeOf} from "./compose.ts"
import {type Rebase, rebaseOnto, rebasedMountOf, rebasedVolumeOf} from "./docker-binds.ts"
import {homeOf} from "./dockerfile-user.ts"
import type {BuildOptions} from "./dockerfile.ts"
import {generatedBy} from "./generated.ts"

type Resolved = WayuseClient.Config

const headerOf = (config: Resolved): string =>
    `// ${generatedBy(config)}`

// Named after the folder that is open, as Docker Compose names the volume after its project.
const VOLUME_SOURCE = `\${localWorkspaceFolderBasename}_${VOLUME}`

// The folder that the editor opens, from which the directory of the configuration is reached.
const rebaseOf = (options: BuildOptions): Rebase => rebaseOnto("${localWorkspaceFolder}", options.workspaceDir)

const runArgsOf = (config: Resolved, options: BuildOptions): string[] => {
    const {hostname, uts, volumes = []} = options.docker ?? {}
    const args = [`--shm-size=${shmSizeOf(config, options)}`, `--add-host=${HOST_GATEWAY}`]
    if (hostname) args.push(`--hostname=${hostname}`)
    if (uts) args.push(`--uts=${uts}`)
    args.push(...volumes.map(volume => `--volume=${rebasedVolumeOf(volume, rebaseOf(options))}`))
    return args
}

const mountsOf = (config: Resolved, options: BuildOptions): string[] => {
    const {mounts = []} = options.docker ?? {}
    return [`source=${VOLUME_SOURCE},target=${homeOf(config.user)},type=volume`, ...mounts.map(mount => rebasedMountOf(mount, rebaseOf(options)))]
}

/**
 * devcontainer.json
 */
export const devcontainerOf = (config: Resolved, options: BuildOptions = {}): string => {
    const ports = portsOf(options)
    const json = {
        build: {dockerfile: "Dockerfile"},
        // The command of the image starts the server. An editor would run one that only waits in its place.
        overrideCommand: false,
        // The image of docker.from may name another user for an editor to enter as.
        remoteUser: config.user.name,
        runArgs: runArgsOf(config, options),
        ...(ports.length > 0 && {appPort: ports}),
        mounts: mountsOf(config, options),
        ...options.devcontainer,
    }
    return `${headerOf(config)}\n${JSON.stringify(json, null, 2)}\n`
}
