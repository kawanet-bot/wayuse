import type {ParseArgsOptionsConfig} from "node:util"

/**
 * Where the first positional argument is among the arguments, or their length without one. The options are those of parseArgs().
 */
export const positionalAt = (args: string[], options: ParseArgsOptionsConfig): number => {
    const takesValue = (name: string) => Object.hasOwn(options, name) && options[name]!.type === "string"

    // parseArgs() reads a letter no option has as its short as the name of an option.
    const nameOf = (short: string) => Object.keys(options).find(name => options[name]!.short === short) ?? short

    for (let at = 0; at < args.length; at++) {
        const arg = args[at]!
        if (arg === "--") return at + 1
        if (arg.length < 2 || arg[0] !== "-") return at

        if (arg[1] === "-") {
            // --name=value has its value in itself.
            if (!arg.includes("=", 3) && takesValue(arg.slice(2))) at++
        } else {
            // In a group as -abc, the first letter that takes a value ends it. What follows that letter is its value.
            const shorts = arg.slice(1).split("")
            if (shorts.findIndex(short => takesValue(nameOf(short))) === shorts.length - 1) at++
        }
    }

    return args.length
}
