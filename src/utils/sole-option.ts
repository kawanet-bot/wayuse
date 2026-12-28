/** The --help or --version that is the only argument. Beside another argument, neither counts. */
export const soleOptionOf = (args: string[]): "help" | "version" | undefined => {
    if (args.length !== 1) return
    const [arg] = args
    if (arg === "--help" || arg === "-h") return "help"
    if (arg === "--version" || arg === "-v") return "version"
}
