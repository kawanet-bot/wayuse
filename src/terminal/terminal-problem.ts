// What an image may not have beside a terminal. The build refuses it, and a server given it anyway is out of service.

import type {WayuseClient} from "wayuse"

/**
 * Why the configuration may not have its terminal, or nothing where it may.
 */
export const terminalProblemOf = ({auth, terminal}: Pick<WayuseClient.Config, "auth" | "terminal">): string | undefined => {
    if (terminal && auth === false) return "config.auth is false, and config.terminal is set. Anyone who reaches the port could run any command. Leave one of them out."
}
