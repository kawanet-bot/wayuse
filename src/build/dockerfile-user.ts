// The user the container runs as: its steps of the Dockerfile, and its home for the files that name it.

/** The user the container runs as. */
export const USER = "wayuse"

/** The home of the user, where the container has the volume. A new volume takes what the image has there, once. */
export const HOME = `/home/${USER}`

// The user Ubuntu ships holds uid 1000 and gives way.
export const userSetup = (uid: number): string => `
RUN userdel -r ubuntu && \\
    useradd -m -u ${uid} -s /bin/bash ${USER} && \\
    install -d -m 700 -o ${USER} -g ${USER} /run/wayuse
`.trim()

// With no password: neither a terminal nor wayuse exec has where to ask for one.
export const SUDO_SETUP = `
RUN echo "${USER} ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/wayuse && \\
    chmod 440 /etc/sudoers.d/wayuse
`.trim()

// Where a user's own commands go by the XDG Base Directory Specification. ~/.profile adds it for a login shell alone, which the server is not.
export const USER_PATH = `PATH=${HOME}/.local/bin:$PATH`
