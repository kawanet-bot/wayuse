// The user the container runs as: its steps of the Dockerfile, and its home for the files that name it.

import type {WayuseClient} from "wayuse"

type User = WayuseClient.Config["user"]

/** The home of the user, where the container has the volume. A new volume takes what the image has there, once. */
export const homeOf = ({name}: User): string => `/home/${name}`

// A user of another name that holds the uid gives way, as the one Ubuntu ships does. A user of the same name stays as the image has it.
export const userSetup = ({name, uid}: User): string => `
RUN OLD="$(getent passwd ${uid} | cut -d: -f1)" && \\
    if [ -n "$OLD" ] && [ "$OLD" != "${name}" ]; then userdel -r "$OLD"; fi

RUN id -u ${name} > /dev/null 2>&1 || useradd -m -u ${uid} -s /bin/bash ${name}

RUN install -d -m 700 -o ${name} -g ${name} /run/wayuse
`.trim()

// With no password: neither a terminal nor wayuse exec has where to ask for one.
export const sudoSetup = ({name}: User): string => `
RUN echo "${name} ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/wayuse && \\
    chmod 440 /etc/sudoers.d/wayuse
`.trim()

// Where a user's own commands go by the XDG Base Directory Specification. ~/.profile adds it for a login shell alone, which the server is not.
export const userPathOf = (user: User): string => `PATH=${homeOf(user)}/.local/bin:$PATH`
