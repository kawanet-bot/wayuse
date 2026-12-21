import type {WayuseBuild} from "@wayuse/build"
import type {WayuseClient} from "wayuse"

/** Only the image and the server need the command lines behind the names. */
export interface ImageConfig extends WayuseClient.Config {
    terminal?: WayuseBuild.TerminalConfig
}
