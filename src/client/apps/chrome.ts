import {parseArgs} from "node:util"
import type {WayuseClient} from "wayuse"
import {formatOf} from "../cli-format.ts"
import {type CommandHandler, ENV_FILE_OPTION, UsageError, clientOf, pointOf, printJson, withEnvFiles, writeOutput} from "../cli-io.ts"

type Client = WayuseClient.Client

const OPTIONS = {
    ...ENV_FILE_OPTION,
    format: {type: "string"},
    output: {type: "string", short: "o"},
    slot: {type: "string"},
    size: {type: "string"},
    context: {type: "string"},
    add: {type: "boolean"},
    tab: {type: "string"},
    button: {type: "string"},
} as const

// Tabs have no order to pick a first by, so only a single one goes unnamed.
const tabIdOf = async (client: Client, id: string | undefined): Promise<string> => {
    if (id) return id
    const tabs = await client.getChromeTabs()
    if (tabs.length !== 1) throw new UsageError(`--tab must name one of ${tabs.length} tabs:${tabs.map(tab => `\n  ${tab.id} ${tab.target.url}`).join("")}`)
    return tabs[0]!.id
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

/** The chrome commands, for an image that has Chrome. */
export const chromeCommand: CommandHandler = async (args, io) => {
    const {positionals: [command, ...rest], values} = parseArgs({args, allowPositionals: true, options: OPTIONS})
    const client = clientOf(withEnvFiles(io, values["env-file"]))
    const format = formatOf(["chrome", command].filter(Boolean).join(" "), values.format)

    if (command === "list") {
        printJson(io, await client.getChromeTabs())
        return 0
    }

    if (command === "open") {
        const [url] = rest
        if (!url) throw new UsageError("chrome open takes a URL")
        const request = {url, slot: values.slot, ...sizeOf(values.size), context: values.context as WayuseClient.ChromeOpenRequest["context"]}
        printJson(io, await (values.add ? client.addChromeTab(request) : client.openChromeTab(request)))
        return 0
    }

    if (command === "show") {
        printJson(io, await client.getChromeTab(await tabIdOf(client, values.tab)))
        return 0
    }

    if (command === "close") {
        printJson(io, await client.closeChromeTab(await tabIdOf(client, values.tab)))
        return 0
    }

    if (command === "capture") {
        const {jpeg, videoGeometry} = await client.captureChromeTab(await tabIdOf(client, values.tab))
        // Beside the image rather than in it: the standard output may be the image itself.
        if (videoGeometry) io.stderr.write(`video: ${videoGeometry}\n`)
        await writeOutput(io, values.output, jpeg)
        return 0
    }

    if (command === "html") {
        await writeOutput(io, values.output, await client.captureChromeHtml(await tabIdOf(client, values.tab)))
        return 0
    }

    if (command === "click") {
        const point = pointOf(rest, "chrome click takes <x> <y>")
        printJson(io, await client.clickChromeTab(await tabIdOf(client, values.tab), {...point, button: values.button}))
        return 0
    }

    if (command === "eval") {
        const [expression] = rest
        if (!expression) throw new UsageError("chrome eval takes an expression")
        const result = await client.evaluateChromeTab(await tabIdOf(client, values.tab), expression)
        if (format === "text") io.stdout.write(`${textOf(result)}\n`)
        else printJson(io, result)
        return 0
    }

    throw new UsageError(`unknown command: chrome ${command ?? ""}`)
}
