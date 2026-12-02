// The text wayuse-build prints for --help, and for arguments it cannot read. The build writes it into the README.

export const BUILD_USAGE = `
Usage: wayuse-build [options]
  -c, --config <file>  the configuration to read (default: wayuse.config.ts, .mjs or .js)
  -d, --dir <dir>      the build directory to write (default: output.dir of the configuration)
  --env-file <file>    read variables from the file, as node --env-file does
  -v, --version        print this package's version
  -h, --help           print this usage
`.trimStart()
