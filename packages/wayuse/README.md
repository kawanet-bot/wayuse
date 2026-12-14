# wayuse

[![npm version](https://img.shields.io/npm/v/wayuse)](https://www.npmjs.com/package/wayuse)

The API client and CLI for a wayuse container.

This package is the client alone. [@wayuse/build](../build/README.md) builds the image of the container, and [@wayuse/server](../server/README.md) runs inside it.
The [Quickstart](https://github.com/kawanet/wayuse/blob/main/docs/quickstart.md) goes from nothing to a container these commands talk to.

## SYNOPSIS

```sh
# ~/.config/wayuse/default.env
WAYUSE_URL=http://127.0.0.1:9580/           # where @wayuse/server is reached
WAYUSE_JWT=...                              # see TOKENS below
```

```sh
npx wayuse chrome open https://example.com/ # open the URL in Chrome, filling the screen
npx wayuse slot capture -o screen.png       # a PNG of the screen
npx wayuse chrome eval 'document.title'     # run JavaScript in the page
npx wayuse chrome eval - < script.js        # a longer one, from a file
npx wayuse chrome capture -o page.jpg       # a JPEG of the page alone
npx wayuse slot list                        # every screen, as JSON
npx wayuse exec ps aux                      # run a command in the container
echo uptime | npx wayuse exec sh            # with its STDIN from a pipe or a file
npx wayuse exec -t top                      # in a terminal, as docker exec -it does
```

`exec` runs a command only in an image built with `terminal.shell`: see [@wayuse/build](../build/README.md#configuration).
[docs/terminal.md](https://github.com/kawanet/wayuse/blob/main/docs/terminal.md#wayuse-exec) shows what it does with its STDIN, and how it exits.

A server on the host, such as `wrangler dev`, is opened as `http://host.docker.internal:<port>/`.
The container and the server each need a setting for that: see [docs/container.md](https://github.com/kawanet/wayuse/blob/main/docs/container.md#a-server-on-the-host).

The same from a program. It uses web standards alone, so it runs in Node.js and in a browser:

```ts
import {createClient} from "wayuse"

const client = createClient({url: "http://127.0.0.1:9580/", token: process.env.WAYUSE_JWT})
const tab = await client.openChromeTab({url: "https://example.com/"})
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
  config                          print the configuration the image was built from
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
  jwt keygen                      print a new key pair, as lines for an .env file
  jwt public-key                  print the public key of WAYUSE_JWT_PRIVATE_KEY
  jwt sign --sub <subject> [--aud <audience>] [--claim <name>[=<value>]]... [--format env|url]
                                  print a JWT signed with WAYUSE_JWT_PRIVATE_KEY, for the audience (default: wayuse):
                                  as it is, as a line for an .env file, or as a link that signs in to the console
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

`--format` chooses how a command prints its result:

| Format | What is printed |
|---|---|
| `json` | The result as JSON. |
| `text` | The value alone. |
| `env` | Lines for an `.env` file, such as `WAYUSE_JWT=<JWT>`. |
| `url` | A link that carries the value. |

These commands have more than one format. Any other prints JSON, or a capture as it is.

| Command | Default | Also |
|---|---|---|
| `clipboard get` | `text` | `json` |
| `chrome eval` | `json` | `text`: a string as it is, and any other value as JSON |
| `jwt keygen` | `env` | `json` |
| `jwt public-key` | `env` | `text`, `json` |
| `jwt sign` | `text` | `env`, `url`, `json` |

## EXIT STATUS

`wayuse` exits with `0` when the command succeeds.
It exits with `95` when it fails itself, such as for a wrong argument, a refused token or a server out of reach.
`exec` exits with the exit code of the command it runs.
A command of another package, such as `build`, exits with the code that package gives.

## TOKENS

@wayuse/server takes a JWT signed with Ed25519, and holds the public key alone.
The private key stays with whoever issues the tokens, outside the container.

```sh
mkdir -p ~/.config/wayuse/keys
npx wayuse jwt keygen > ~/.config/wayuse/keys/local.env            # WAYUSE_JWT_PRIVATE_KEY= and WAYUSE_JWT_PUBLIC_KEY=
npx wayuse --profile keys/local jwt sign --sub alice               # a JWT for "alice"
npx wayuse --profile keys/local jwt sign --sub alice --format env  # the same as a line for an .env file: WAYUSE_JWT=
npx wayuse --profile keys/local jwt sign --sub alice --format url  # the same in a link that signs in to the console
npx wayuse --profile keys/local jwt public-key                     # WAYUSE_JWT_PUBLIC_KEY= again, from the private key
chmod -R go-rwx ~/.config/wayuse                                   # a key and a token are for their owner alone
```

`--profile keys/local` reads `~/.config/wayuse/keys/local.env`, so the keys stay out of the project.
Put the line of `--format env` in `~/.config/wayuse/default.env`, and every command finds the token there.
Give the container `WAYUSE_JWT_PUBLIC_KEY`, and never the private key.

- [docs/tokens.md](https://github.com/kawanet/wayuse/blob/main/docs/tokens.md) has the claims of a token, and how the server checks it.
- [docs/profiles.md](https://github.com/kawanet/wayuse/blob/main/docs/profiles.md) has the files of `--profile`, and the one read by default.

The same from a program:

```ts
import {generateKeyPair, signJwt} from "wayuse"

const {privateKey, publicKey} = generateKeyPair()
const jwt = signJwt({aud: "wayuse", sub: "alice"}, privateKey)
```

## SEE ALSO

- https://github.com/kawanet/wayuse
