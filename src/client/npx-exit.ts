// npx ends by a signal without passing it on, and the command it runs would go on alone.

import type {Env} from "./cli-io.ts"

// Shorter than npx takes to start, so the next command finds the name of a held tab free.
const INTERVAL = 100

/** Calls back once the npx that runs this command has ended. Calling what it returns stops the watch. */
export const onNpxExit = (env: Env, callback: () => void, parentOf = () => process.ppid): (() => void) => {
    // A shell that starts a command in the background may end before it, so any other parent tells nothing.
    if (env.npm_command !== "exec") return () => undefined
    const parent = parentOf()
    const timer = setInterval(() => {
        if (parentOf() === parent) return
        clearInterval(timer)
        callback()
    }, INTERVAL)
    return () => clearInterval(timer)
}
