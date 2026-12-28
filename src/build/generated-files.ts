import {hasChrome, hasDesktop, hasFirefox, hasOpencode, hasRedir, hasScreen, hasSsh, hasVscode} from "../config/features.ts"
import type {ImageConfig} from "../terminal/image-config.ts"
import {BUILT_KEYS_FILE} from "../terminal/ssh-keys.ts"
import {chromeStartOf, opencodeStartOf, redirStartOf, vscodeStartOf, waybarStartOf} from "./app-start-scripts.ts"
import type {BuildOptions} from "./build-options.ts"
import {composeOf} from "./compose.ts"
import {devcontainerOf} from "./devcontainer.ts"
import {dockerBuildOf, dockerRunOf} from "./docker-scripts.ts"
import {dockerfileOf} from "./dockerfile.ts"
import {npmPackageOf} from "./npm-package.ts"
import {sshHostKeyOf, swayStartOf, wayvncStartOf} from "./start-scripts.ts"
import {SWAY_CONFIG, swayConfigOf} from "./sway-config.ts"
import {WAYBAR_CONFIG, waybarConfigOf} from "./waybar-config.ts"

type Resolved = ImageConfig

// Where the image has what the server serves, and the console in it, laid out as its URLs are.
export const HTDOCS = "rootfs/opt/wayuse/htdocs"
export const CONSOLE = `${HTDOCS}/console`

// One script per process the container keeps running. container-start.sh starts what it finds here.
const SERVICE = "rootfs/opt/wayuse/service.d"

// The directory of the image that is this package's alone. A build writes it anew.
export const OWNED = "rootfs/opt/wayuse"

// Chrome reads every file beside it, so the file is in a directory that is not this package's alone.
const CHROME_POLICIES = "rootfs/etc/opt/chrome/policies/managed/wayuse.json"

// Firefox reads this one file.
const FIREFOX_POLICIES = "rootfs/etc/firefox/policies/policies.json"

/**
 * The generated files by their path in the build directory. rootfs/ mirrors the image's file system.
 */
export const generatedFilesOf = (config: Resolved, options: BuildOptions = {}): Record<string, string> => {
    const files: Record<string, string> = {
        "Dockerfile": dockerfileOf(config, options),
        "rootfs/opt/wayuse/wayuse.config.json": JSON.stringify(config, null, 2) + "\n",
        "rootfs/opt/wayuse/package.json": npmPackageOf(config),
    }

    // One runner starts the container, and the files of the other would be ones that nothing runs.
    const runner = options.runner ?? "compose"
    if (runner === "compose") files["compose.yml"] = composeOf(config, options)
    if (runner === "sh") {
        files["docker-build.sh"] = dockerBuildOf(config, options)
        files["docker-run.sh"] = dockerRunOf(config, options)
    }
    if (runner === "devcontainer") files["devcontainer.json"] = devcontainerOf(config, options)

    // rootfs/ cannot hold it. npm pack leaves out a directory with a .gitignore in it.
    files[`${OWNED}/.gitignore`] = "# A build writes this directory anew, so git keeps none of it.\n*\n"

    // The entry reads it before it has a token, which the API would ask for.
    if (config.console) files[`${CONSOLE}/config.json`] = JSON.stringify(config.console, null, 2) + "\n"

    if (hasScreen(config)) files[`rootfs${SWAY_CONFIG}`] = swayConfigOf(config)
    if (hasScreen(config)) files[`${SERVICE}/sway-start.sh`] = swayStartOf(config)
    if (hasScreen(config)) files[`${SERVICE}/wayvnc-start.sh`] = wayvncStartOf(config)

    if (hasSsh(config)) files[`${OWNED}/prestart.d/ssh-host-key.sh`] = sshHostKeyOf(config)
    const keys = config.terminal?.ssh?.authorizedKeys
    if (keys) files[`rootfs${BUILT_KEYS_FILE}`] = keys.join("\n") + "\n"

    if (hasChrome(config)) files[`${SERVICE}/chrome-start.sh`] = chromeStartOf(config)
    // One file holds every policy. Chrome does not say which wins when two files name the same one.
    if (hasChrome(config)) files[CHROME_POLICIES] = JSON.stringify(config.apps.chrome.policies, null, 2) + "\n"
    if (hasDesktop(config)) files[`${SERVICE}/waybar-start.sh`] = waybarStartOf(config)
    if (hasDesktop(config)) files[`rootfs${WAYBAR_CONFIG}`] = waybarConfigOf(config)
    if (hasFirefox(config)) files[FIREFOX_POLICIES] = JSON.stringify({policies: config.apps.firefox.policies}, null, 2) + "\n"
    if (hasOpencode(config)) files[`${SERVICE}/opencode-start.sh`] = opencodeStartOf(config)
    if (hasRedir(config)) files[`${SERVICE}/redir-start.sh`] = redirStartOf(config)
    if (hasVscode(config)) files[`${SERVICE}/vscode-start.sh`] = vscodeStartOf(config)

    return files
}
