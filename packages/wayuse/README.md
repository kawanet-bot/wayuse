# wayuse

[![npm version](https://img.shields.io/npm/v/wayuse)](https://www.npmjs.com/package/wayuse)

The API client and CLI for a wayuse container.

This package is the client alone. [@wayuse/build](../build/README.md) builds the image of the container, and [@wayuse/server](../server/README.md) runs inside it.
The [Quickstart](https://github.com/kawanet/wayuse/blob/main/docs/quickstart.md) goes from nothing to a container these commands talk to.

## SYNOPSIS

```sh
export WAYUSE_URL=http://127.0.0.1:9580/    # where @wayuse/server is reached
export WAYUSE_JWT=...                       # see TOKENS below

npx wayuse chrome open https://example.com/ # open the URL in Chrome, filling the screen
npx wayuse slot capture -o screen.png       # a PNG of the screen
npx wayuse chrome eval 'document.title'     # run JavaScript in the page
npx wayuse chrome capture -o page.jpg       # a JPEG of the page alone
npx wayuse slot list                        # every screen, as JSON
npx wayuse exec ps aux                      # run a command in the container
echo uptime | npx wayuse exec sh            # with its stdin from a pipe or a file
npx wayuse exec -t top                      # in a terminal, as docker exec -it does
```

`exec` runs a command only in an image built with `terminal.shell`: see [@wayuse/build](../build/README.md#configuration).
[docs/terminal.md](https://github.com/kawanet/wayuse/blob/main/docs/terminal.md#wayuse-exec) shows what it does with its stdin, and how it exits.

A server on the host, such as `wrangler dev`, is opened as `http://host.docker.internal:<port>/`.
The container and the server each need a setting for that: see [@wayuse/build](../build/README.md#a-server-on-the-host).

The same from a program. It uses web standards alone, so it runs in Node.js and in a browser:

```ts
import {createClient} from "wayuse"

const client = createClient({url: "http://127.0.0.1:9580/", token: process.env.WAYUSE_JWT})
const tab = await client.openChromeTab({url: "https://example.com/"})
const {value} = await client.evaluateChromeTab(tab.id, "document.title")
const png = await client.captureSlot(tab.sway.output)
```

## COMMAND

```
Usage: wayuse <command> [options]
  build [options]                 write the Docker build directory, with @wayuse/build
  auth me                         print the claims of WAYUSE_JWT, as the server reads them
  auth ticket                     print a ticket that stands in for the token on one WebSocket
  config                          print the configuration the image was built from
  slot list                       print every screen
  slot show [--slot <slot>]       print one screen
  slot capture [--slot <slot>] [-o <file>]
                                  write a PNG of one screen (default: to the standard output)
  slot clear [--slot <slot>]      close every window on one screen
  slot click <x> <y> [--slot <slot>] [--button <button>]
                                  click a pixel of the screen's capture, whatever is there
  slot key <keys> [--slot <slot>] send keys to the screen: "ctrl+l .. ctrl+v .. Return"
  slot vnc [--slot <slot>]        issue a one-time ticket, and print the URL and subprotocols a WebSocket connects with
  clipboard get                   print the text on the clipboard
  clipboard set <text>            put the text on the clipboard
  status                          print the load and the memory of the host
  chrome list                     print every tab of Chrome
  chrome open <url> [--slot <slot>] [--size <width>x<height>] [--context temporary] [--add]
                                  open the URL in a new window that replaces what is on the slot,
                                  or with --add in one more window over it
  chrome show [--tab <id>]        print one tab
  chrome close [--tab <id>]       close one tab
  chrome capture [--tab <id>] [-o <file>]
                                  write a JPEG of what one tab shows
  chrome html [--tab <id>] [-o <file>]
                                  write the tab's DOM as lightened HTML
  chrome click <x> <y> [--tab <id>] [--button <button>]
                                  click a pixel of the tab's capture
  chrome eval <expression> [--tab <id>] [--format text]
                                  evaluate JavaScript in the tab's page, and print the result, or its value alone
  exec [-t] [-w <dir>] <command> [<arg>...]
                                  run the command in the container, from <dir> with -w, and exit with its exit code,
                                  or with -t in a terminal, as docker exec -it does
  jwt keygen                      print a new key pair, as lines for an .env file
  jwt public-key                  print the public key of WAYUSE_JWT_PRIVATE_KEY
  jwt sign --sub <subject> [--aud <audience>] [--claim <name>[=<value>]]... [--format env|url]
                                  print a JWT signed with WAYUSE_JWT_PRIVATE_KEY, for the audience (default: wayuse):
                                  as it is, as a line for an .env file, or as a link that signs in to the console
  --env-file <file>               read variables from the file, as node --env-file does, after the command
  --profile <name>                read variables from ~/.config/wayuse/<name>.env, before the command
                                  (default: default, when there is that file and no --env-file)
  -v, --version                   print this package's version
  -h, --help                      print this usage
--slot is the first screen when left out. --tab may be left out while Chrome has one tab.
Environment:
  WAYUSE_URL                      where the server is reached (default: http://127.0.0.1:9580/)
  WAYUSE_JWT                      the token sent with each request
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
A server of an image built with `auth: false` asks for no token, and needs none of this.

```sh
npx wayuse jwt keygen > .env                                  # WAYUSE_JWT_PRIVATE_KEY= and WAYUSE_JWT_PUBLIC_KEY=
chmod 600 .env                                                # the private key is for its owner alone
npx wayuse jwt sign --sub alice --env-file .env               # a JWT for "alice"
npx wayuse jwt sign --sub alice --env-file .env --format env  # the same as a line for an .env file: WAYUSE_JWT=
npx wayuse jwt sign --sub alice --env-file .env --format url  # the same in a link that signs in to the console
npx wayuse jwt public-key --env-file .env                     # WAYUSE_JWT_PUBLIC_KEY= again, from the private key
```

`--env-file <file>` reads the variables of a file, as the option of the same name in Node.js does: the environment wins over it, and of two files the later one.
`--profile <name>` reads `~/.config/wayuse/<name>.env` the same way: see [docs/profiles.md](https://github.com/kawanet/wayuse/blob/main/docs/profiles.md).
Give the container `WAYUSE_JWT_PUBLIC_KEY`, and never the private key.
`jwt keygen` makes a new pair each time, and tokens signed with an earlier one stop working. Keep `.env` out of version control.

| Environment variable | Read by | Meaning |
|---|---|---|
| `WAYUSE_JWT_PRIVATE_KEY` | `wayuse jwt sign`, `wayuse jwt public-key` | The key tokens are signed with. |
| `WAYUSE_JWT_PUBLIC_KEY` | @wayuse/server | The key tokens are verified with. |

A token carries `aud`, `sub` and `iat`. It never expires unless it carries `exp`.
`aud` is `wayuse` unless `--aud` names another. It must be `auth.audience` of the image's configuration.
`--claim <name>` adds a claim set to true, and `--claim <name>=<value>` one set to a string.

`--format url` prints `<WAYUSE_URL>console/#!?jwt=<JWT>`, a link that signs in to the [console](https://github.com/kawanet/wayuse/blob/main/docs/console.md).
The server is not asked for it. Set `WAYUSE_URL` to where the browser reaches the server.

The same from a program:

```ts
import {generateKeyPair, signJwt} from "wayuse"

const {privateKey, publicKey} = generateKeyPair()
const jwt = signJwt({aud: "wayuse", sub: "alice"}, privateKey)
```

## SEE ALSO

- https://github.com/kawanet/wayuse
