// The text wayuse prints for --help, and for arguments it cannot read. The build writes it into the README.

import {DEFAULT_URL} from "./cli-api.ts"

export const CLIENT_USAGE = `
Usage: wayuse <command> [options]
  build [options]                 write the Docker build directory, with @wayuse/build
  help [build]                    print this usage, or that of @wayuse/build
  auth me                         print the claims of WAYUSE_JWT, as the server reads them
  auth ticket                     print a ticket that stands in for the token on one WebSocket
  config                          print the configuration without named command lines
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
  WAYUSE_URL                      where the server is reached (default: ${DEFAULT_URL})
  WAYUSE_JWT                      the token sent with each request
  WAYUSE_JWT_PRIVATE_KEY          the key that jwt sign signs a token with
`.trimStart()
