// The user the container runs as: its steps of the Dockerfile, and its home for the files that name it.

import type {WayuseClient} from "wayuse"

type User = WayuseClient.Config["user"]

/** The home of the user, where the container has the volume. A new volume takes what the image has there, once. */
export const homeOf = ({name}: User): string => `/home/${name}`

// The image may have the user already, or another that holds its uid, as Ubuntu does.
export const userSetup = ({name, uid}: User): string => `
RUN [ "$(id -u ${name} 2> /dev/null || echo ${uid})" = ${uid} ]
RUN [ "$(id -nu ${uid} 2> /dev/null || echo ${name})" = "${name}" ] || userdel -r "$(id -nu ${uid})"
RUN id -u ${name} > /dev/null 2>&1 || useradd -m -u ${uid} -s /bin/bash ${name}
`.trim()

// Open to a group, as a dev container may give the user another uid after the build.
export const runtimeSetup = ({name}: User): string => `
RUN groupadd -r wayusers && \\
    usermod -aG wayusers ${name} && \\
    install -d -m 730 -o root -g wayusers /run/wayuse
`.trim()

// With no password: neither a terminal nor wayuse exec has where to ask for one.
export const sudoSetup = ({name}: User): string => `
RUN echo "${name} ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/wayuse && \\
    chmod 440 /etc/sudoers.d/wayuse
`.trim()

// Where a user's own commands go by the XDG Base Directory Specification. ~/.profile adds it for a login shell alone, which the server is not.
export const userPathOf = (user: User): string => `PATH=${homeOf(user)}/.local/bin:$PATH`
