import {text} from "node:stream/consumers"
import {parseArgs} from "node:util"
import type {WayuseClient} from "wayuse"
import {clientOf} from "./cli-api.ts"
import {runCookie} from "./cli-chrome-cookie.ts"
import {type InspectValues, runInspect} from "./cli-chrome-inspect.ts"
import {type Format, formatOf} from "./cli-format.ts"
import {type CLIIO, type CommandHandler, ENV_FILE_OPTION, UsageError, pointOf, printJson, soleOf, unknownCommand, writeOutput} from "./cli-io.ts"
import {withEnvFiles} from "./cli-profile.ts"

type Client = WayuseClient.Client

interface ChromeValues extends InspectValues {
    format?: Format
    output?: string
    slot?: string
    size?: string
    context?: string
    "new-window"?: boolean
    wait?: string[]
    tab?: string
    button?: string
}

const OPTIONS = {
    ...ENV_FILE_OPTION,
    format: {type: "string"},
    output: {type: "string", short: "o"},
    slot: {type: "string"},
    size: {type: "string"},
    context: {type: "string"},
    "new-window": {type: "boolean"},
    wait: {type: "string", multiple: true},
    tab: {type: "string"},
    button: {type: "string"},
    "max-time": {type: "string"},
    "max-count": {type: "string"},
    url: {type: "string", multiple: true},
    header: {type: "string", multiple: true},
    query: {type: "string", multiple: true},
    req: {type: "string", multiple: true},
    res: {type: "string", multiple: true},
} as const

// Tabs have no order to pick a first by, so only a single one goes unnamed.
const tabIdOf = async (client: Client, id: string | undefined): Promise<string> => {
    if (id) return id
    const tabs = await client.getChromeTabs()
    return soleOf(tabs, `--tab must name one of ${tabs.length} tabs`, tab => `${tab.id} ${tab.target.url}`).id
}

// A string as it is, for a shell to take without quotes. A value without JSON, such as a bigint, is its description.
const textOf = ({value, description}: WayuseClient.ChromeEvaluateResult): string =>
    (typeof value === "string" ? value : JSON.stringify(value) ?? description ?? "")

const sizeOf = (size: string | undefined): {width?: number, height?: number} => {
    if (size == null) return {}
    const [, width, height] = /^(\d+)x(\d+)$/.exec(size) ?? []
    if (!width || !height) throw new UsageError(`--size takes <width>x<height>: ${size}`)
    return {width: Number(width), height: Number(height)}
}

const captureSizeOf = (size: string | undefined): Pick<WayuseClient.ChromeCaptureOptions, "width" | "height" | "scale"> => {
    if (size == null) return {}
    const [, width, height, scale] = /^(\d+)x([\d-]+)(?:x(\d+(?:\.\d+)?))?$/.exec(size) ?? []
    if (!width || !height) throw new UsageError(`--size takes <width>x<height>[x<scale>]: ${size}`)
    return {width: Number(width), height, scale: scale == null ? undefined : Number(scale)}
}

const runChrome = async (client: Client, command: string | undefined, args: string[], values: ChromeValues, io: CLIIO): Promise<number | void> => {
    // A server that knows of no list still takes one alone.
    const wait = values.wait?.length === 1 ? values.wait[0] : values.wait
    if (command === "list") return printJson(io, await client.getChromeTabs())

    if (command === "open") {
        const [url] = args
        if (!url) throw new UsageError("chrome open takes a URL")
        const request = {url, slot: values.slot, ...sizeOf(values.size), context: values.context as WayuseClient.ChromeOpenRequest["context"], wait}
        return printJson(io, await (values["new-window"] ? client.addChromeTab(request) : client.openChromeTab(request)))
    }

    if (command === "show") return printJson(io, await client.getChromeTab(await tabIdOf(client, values.tab), {wait}))

    if (command === "close") return printJson(io, await client.closeChromeTab(await tabIdOf(client, values.tab)))

    if (command === "capture") {
        return writeOutput(io, values.output, await client.captureChromeTab(await tabIdOf(client, values.tab), {...captureSizeOf(values.size), wait}))
    }

    if (command === "html") return writeOutput(io, values.output, await client.captureChromeHtml(await tabIdOf(client, values.tab), {wait}))

    if (command === "click") {
        const point = pointOf(args, "chrome click takes <x> <y>")
        return printJson(io, await client.clickChromeTab(await tabIdOf(client, values.tab), {...point, button: values.button, wait}))
    }

    if (command === "eval") {
        // A lone "-" is no JavaScript, so it stands for STDIN: a script too long for a command line, or one that holds a secret.
        const expression = args[0] === "-" ? io.stdin && await text(io.stdin) : args[0]
        if (!expression) throw new UsageError("chrome eval takes an expression, or - for one on STDIN")
        const result = await client.evaluateChromeTab(await tabIdOf(client, values.tab), expression, {wait})
        return values.format === "text" ? void io.stdout.write(`${textOf(result)}\n`) : printJson(io, result)
    }

    if (command === "cookie") return runCookie(client, args, () => tabIdOf(client, values.tab), values.format, io)

    if (command === "inspect") {
        if (args.length) throw new UsageError("chrome inspect takes no argument, and --url chooses the requests")
        return runInspect(client, () => tabIdOf(client, values.tab), values, io)
    }

    throw unknownCommand("chrome", command)
}

/** The chrome commands, for an image that has Chrome. */
export const chromeCommand: CommandHandler = async (args, io) => {
    const {positionals: [command, ...rest], values} = parseArgs({args, allowPositionals: true, options: OPTIONS})
    io = withEnvFiles(io, values["env-file"])
    const client = clientOf(io)
    // The formats of chrome cookie differ by what follows it.
    const format = formatOf(["chrome", command, command === "cookie" && rest[0]].filter(Boolean).join(" "), values.format)
    return await runChrome(client, command, rest, {...values, format}, io) ?? 0
}
