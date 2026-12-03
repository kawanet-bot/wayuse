// The text wayuse-server prints for --help, and for arguments it cannot read. The build writes it into the README.

import {MAX_OUTPUTS} from "../screen/outputs.ts"
import {DEFAULT_CONFIG, DEFAULT_HTDOCS, DEFAULT_PORT} from "./defaults.ts"

export const SERVER_USAGE = `
Usage: wayuse-server [options]
  -p, --port <port>    the port to listen on (default: ${DEFAULT_PORT})
  -c, --config <file>  the resolved configuration (default: ${DEFAULT_CONFIG})
  --htdocs <dir>       the files a browser loads without a token (default: ${DEFAULT_HTDOCS})
  --env-file <file>    read variables from the file, as node --env-file does
  -v, --version        print this package's version
  -h, --help           print this usage
Environment:
  WAYUSE_JWT_PUBLIC_KEY  the key tokens are verified with: without it every request gets 503, unless the image checks no token
  WAYUSE_JWT_AUDIENCE    the aud a token must carry (default: wayuse)
  WAYUSE_SCREEN_OUTPUTS  the number of screens: other than 1 to ${MAX_OUTPUTS}, every request gets 503
`.trimStart()
