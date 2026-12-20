// A shell of the container in the browser, in a terminal of xterm.js over the whole window.

import {FitAddon} from "@xterm/addon-fit"
import {Terminal} from "@xterm/xterm"
import {$, createConsoleClient} from "./console-client.ts"
import {endLineOf, runInTerminal} from "./terminal-session.ts"

const client = createConsoleClient()

type State = "connecting" | "connected" | "ended"

// The state shows as an emoji in the title, where a browser's tab keeps it in view.
const STATES: Record<State, {icon: string, message?: string}> = {
    connecting: {icon: "⏳", message: "Connecting"},
    connected: {icon: "💻"},
    ended: {icon: "⚠️"},
}

// Several hosts have a shell, so the title carries the host's name.
let hostname = ""
let state: State = "connecting"

const setTitle = (): void => {
    document.title = [STATES[state].icon, hostname, "terminal"].filter(Boolean).join(" ")
}

// A message tells what goes on. Once the shell ends, a button loads the page again for another.
const setState = (name: State, {message = STATES[name].message ?? "", reload = ""} = {}): void => {
    state = name
    setTitle()
    $("message").textContent = message
    $("message").hidden = !message
    $("reload").textContent = reload
    $("reload").hidden = !reload
    // The terminal takes no more keys, so its cursor goes still.
    if (name === "ended") {
        // term.blur()
        term.options.cursorBlink = false
    }
}

// The default colors of xterm.js, on black. A font of the system, as the page loads none of its own.
const term = new Terminal({
    fontFamily: "ui-monospace, Menlo, Consolas, \"DejaVu Sans Mono\", monospace",
    cursorBlink: true,
})
const fit = new FitAddon()
term.loadAddon(fit)
term.open($("terminal"))
fit.fit()

// As the window or the zoom changes, the terminal takes as many cells as fit, and the command is told the new size.
new ResizeObserver(() => fit.fit()).observe($("terminal"))

$("reload").addEventListener("click", () => location.reload())

client.getStatus().then(status => {
    hostname = status.os.hostname
    setTitle()
}, error => console.warn(error))

const start = async (): Promise<void> => {
    setState("connecting")
    const shell = (await client.getConfig()).terminal?.shell
    // No button where starting again would end the same way.
    if (!shell) return setState("ended", {message: "The image runs no shell: its configuration has no terminal.shell"})

    // A browser cannot set Authorization on a WebSocket, so the shell takes a ticket of its own.
    const {protocols} = await client.createAuthTicket()
    const exit = await runInTerminal({
        url: client.wsUrlOf("exec"),
        protocols,
        command: [shell],
        term,
        onOpen: () => {
            setState("connected")
            term.focus()
        },
    })

    if (exit?.message) term.write(`\r\n${exit.message}\r\n`)
    setState("ended", {reload: endLineOf(exit)})
}

start().catch(error => {
    console.warn(error)
    setState("ended", {reload: endLineOf(undefined)})
})
