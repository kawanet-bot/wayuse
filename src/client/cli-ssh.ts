// ssh of the system, which reaches the container through ssh-proxy. Its arguments are those of ssh, and none are of wayuse.

import {spawnSync} from "node:child_process"
import {fileURLToPath} from "node:url"
import {DEFAULT_URL} from "./cli-api.ts"
import {type CommandHandler, EXIT_FAILURE} from "./cli-io.ts"
import {envOf} from "./cli-profile.ts"

const SSH_PORT = 22
const WAYUSE_PORT = Number(new URL(DEFAULT_URL).port)

// A profile comes ahead of the arguments in this form. ssh has no long options.
const ENV_FILE = "--env-file="

// ssh gives ProxyCommand to a shell, after it replaces each %.
const quote = (path: string) => `'${path.replaceAll("'", `'\\''`).replaceAll("%", "%%")}'`

/** The arguments of ssh with the way to the container, from what ssh -G tells of them. */
export const sshArgsOf = (config: string, args: string[], command: string[]): string[] => {
    const valueOf = (key: string) => new RegExp(`^${key} (.+)$`, "m").exec(config)?.[1]
    const given = Number(valueOf("port"))

    // ssh -V and ssh -Q connect to nothing.
    if (!given) return args

    const port = given === SSH_PORT ? WAYUSE_PORT : given
    const scheme = port % 1000 === 443 ? "https" : "http"
    const host = valueOf("hostname")?.includes(":") ? "[%h]" : "%h"
    const proxy = `env WAYUSE_URL="${scheme}://${host}:%p/" ${command.map(quote).join(" ")} ssh-proxy`

    // ssh takes the first of an option, and names the host in known_hosts by this port as well.
    return ["-o", `ProxyCommand=${proxy}`, "-p", String(port), ...args]
}

export const sshCommand: CommandHandler = async (args, io) => {
    const files: string[] = []
    while (args[files.length]?.startsWith(ENV_FILE)) files.push(args[files.length]!.slice(ENV_FILE.length))
    const rest = args.slice(files.length)
    const env = envOf(io, files)

    const {error, status, stdout, stderr} = spawnSync("ssh", ["-G", ...rest], {env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"]})
    if (error || status !== 0) {
        io.stderr.write(error ? `${error.message}\n` : stderr)
        return status ?? EXIT_FAILURE
    }

    const bin = fileURLToPath(new URL("../bin/wayuse.js", import.meta.resolve("wayuse")))
    const ssh = sshArgsOf(stdout, rest, [process.execPath, bin])

    // In the place of this process, ssh takes the signals, the terminal and the exit code by itself.
    return process.execve!("/usr/bin/env", ["env", "ssh", ...ssh], env)
}
