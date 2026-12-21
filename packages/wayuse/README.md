# wayuse

[![npm version](https://img.shields.io/npm/v/wayuse)](https://www.npmjs.com/package/wayuse)

Control Chrome, capture screens and run commands in a wayuse container from the CLI or JavaScript.

Follow the [Quickstart](https://github.com/kawanet/wayuse/blob/main/docs/quickstart.md) to start a container and set up your first connection.

## SYNOPSIS

```sh
# ~/.config/wayuse/default.env
WAYUSE_URL=http://127.0.0.1:9580/           # where @wayuse/server is reached
WAYUSE_JWT=...                              # see TOKENS below
```

```sh
npx wayuse chrome open https://example.com/ --wait load
npx wayuse slot capture -o screen.png       # a PNG of the screen
npx wayuse chrome eval 'document.title'     # run JavaScript in the page
npx wayuse chrome eval - < script.js        # a longer one, from a file
npx wayuse chrome capture -o page.jpg       # a JPEG of the page alone
npx wayuse slot list                        # every screen, as JSON
npx wayuse exec ps aux                      # run a command in the container
echo uptime | npx wayuse exec sh            # with its STDIN from a pipe or a file
npx wayuse exec -t top                      # in a terminal, as docker exec -it does
npx wayuse run                              # list the named commands in the image
npx wayuse run bash                         # open Bash in the sample image
```

`exec` and `run` require an image built with [`terminal`](https://github.com/kawanet/wayuse/blob/main/docs/configuration.md#the-items).
[The terminal](https://github.com/kawanet/wayuse/blob/main/docs/terminal.md) shows how to name commands and pass input.

A server on the host, such as `wrangler dev`, is opened as `http://host.docker.internal:<port>/`.
The container and the server each need a setting for that: see [docs/container.md](https://github.com/kawanet/wayuse/blob/main/docs/container.md#a-server-on-the-host).

Use the same API from Node.js or a browser. This Node.js example reads the token from the environment.

```ts
import {createClient} from "wayuse"

const client = createClient({url: "http://127.0.0.1:9580/", token: process.env.WAYUSE_JWT})
const tab = await client.openChromeTab({url: "https://example.com/", wait: "load"})
const {value} = await client.evaluateChromeTab(tab.id, "document.title")
const png = await client.captureSlot("HEADLESS-1")
```

## COMMAND

```
Usage: wayuse <command> [options]
  build [options]                 write the Docker build directory, with @wayuse/build
  help [build]                    print this usage, or that of @wayuse/build
  auth me                         print the claims of WAYUSE_JWT, as the server reads them
  auth ticket                     print a ticket that stands in for the token on one WebSocket
  config                          print the configuration reported by the server
  slot list                       print every screen
  slot show [--slot <slot>]       print one screen
  slot capture [--slot <slot>] [-o <file>]
                                  write a PNG of one screen (default: to STDOUT)
  slot clear [--slot <slot>]      close every window on one screen
  slot click <x> <y> [--slot <slot>] [--button <button>]
                                  click a pixel of the screen's capture, whatever is there
  slot key <keys> [--slot <slot>] send keys to the screen: "ctrl+l .. ctrl+v .. Return"
  slot vnc [--slot <slot>]        issue a one-time ticket, and print the URL and subprotocols a WebSocket connects with
  clipboard get                   print the text on the clipboard
  clipboard set                   put the text of STDIN on the clipboard, as it is
  status                          print the load and the memory of the host
  chrome list                     print the state of every tab of Chrome
  chrome open <url> [--slot <slot>] [--size <width>x<height>] [--context temporary] [--new-window] [--wait <event>]
                                  open the URL over the whole slot, in place of what is on it: --size is the slot's.
                                  --new-window opens one more window over what is there: --size is the window's
  chrome show [--tab <id>] [--wait <event>]
                                  print the state of one tab
  chrome close [--tab <id>]       close one tab
  chrome capture [--tab <id>] [-o <file>] [--wait <event>]
                                  write a JPEG of what one tab shows
  chrome html [--tab <id>] [-o <file>] [--wait <event>]
                                  write the tab's DOM as lightened HTML
  chrome click <x> <y> [--tab <id>] [--button <button>] [--wait <event>]
                                  click a pixel of the tab's capture
  chrome eval <expression> [--tab <id>] [--format text] [--wait <event>]
                                  evaluate JavaScript in the tab's page, and print the result, or its value alone.
                                  "-" as the expression takes it from STDIN: chrome eval - < file.js
  --wait <event>                  for a chrome command: answer after an event of the page, by its name in CDP:
                                  load, networkAlmostIdle. After open, click and eval it is the page they lead to
  exec [-t] [-w <dir>] <command> [<arg>...]
                                  run the command in the container, from <dir> with -w, and exit with its exit code,
                                  or with -t in a terminal, as docker exec -it does
  run [<name>]                    list named terminal commands, or run one by name in a TTY
  jwt keygen [-o <file>]          print a new key pair, as lines for an .env file
  jwt public-key [-o <file>]      print the public key of WAYUSE_JWT_PRIVATE_KEY
  jwt sign --sub <subject> [--aud <audience>] [--claim <name>[=<value>]]... [--format env|url] [-o <file>]
                                  print a JWT signed with WAYUSE_JWT_PRIVATE_KEY, for the audience (default: wayuse):
                                  as it is, as a line for an .env file, or as a link that signs in to the console
  -o, --output <file>             write to a file or - for stdout. JWT commands require a new file.
  --profile <name>                read variables from ~/.config/wayuse/<name>.env, before the command
                                  (default: default, when there is that file and no --env-file)
  --env-file <file>               read variables from the file, as node --env-file does, after the command
  -v, --version                   print this package's version
  -h, --help                      print this usage
--slot is the first screen when left out. --tab may be left out while Chrome has one tab.
Variables, from the environment or the file of a profile:
  WAYUSE_URL                      where the server is reached (default: http://127.0.0.1:9580/)
  WAYUSE_JWT                      the token sent with each request
  WAYUSE_JWT_PRIVATE_KEY          the key that jwt sign signs a token with
```

Use `--format` to choose an output format.

| Command | Default | Also |
|---|---|---|
| `clipboard get` | `text` | `json` |
| `chrome eval` | `json` | `text` for the value alone |
| `jwt keygen` | `env` | `json` |
| `jwt public-key` | `env` | `text`, `json` |
| `jwt sign` | `text` | `env`, `url`, `json` |

## EXIT STATUS

`wayuse` exits with `0` when the command succeeds.
It exits with `95` when it fails itself, such as for a wrong argument, a refused token or a server out of reach.
`exec` and `run <name>` return the exit code of the remote command.
A command of another package, such as `build`, exits with the code that package gives.

## TOKENS

@wayuse/server takes a JWT signed with Ed25519, and holds the public key alone.
The private key stays with whoever issues the tokens, outside the container.

```sh
mkdir -p -m 700 ~/.config/wayuse
npx wayuse jwt keygen -o ~/.config/wayuse/sign.env
npx wayuse --profile sign jwt public-key -o ~/.config/wayuse/server.env
npx wayuse --profile sign jwt sign --sub alice --format env -o ~/.config/wayuse/default.env
```

JWT commands refuse to overwrite files. Give the server only `server.env` and keep `sign.env` private.
The client reads `default.env` automatically.

- [docs/tokens.md](https://github.com/kawanet/wayuse/blob/main/docs/tokens.md) has the claims of a token, and how the server checks it.
- [docs/profiles.md](https://github.com/kawanet/wayuse/blob/main/docs/profiles.md) has the files of `--profile`, and the one read by default.

To issue a token from JavaScript, generate a key pair and sign the claims.

```ts
import {generateKeyPair, signJwt} from "wayuse"

const {privateKey, publicKey} = generateKeyPair()
const jwt = signJwt({aud: "wayuse", sub: "alice"}, privateKey)
```

## SEE ALSO

- https://github.com/kawanet/wayuse
