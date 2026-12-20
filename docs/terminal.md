# The terminal

How an image runs a command for a client.
It runs one only when [its configuration](configuration.md#the-items) has `terminal.shell`.

## WAYUSE EXEC

```sh
npx wayuse exec ps aux                      # run a command in the container
echo uptime | npx wayuse exec sh            # with its STDIN from a pipe or a file
npx wayuse exec -t top                      # in a terminal, as docker exec -it does
npx wayuse exec -w /tmp ls                  # in a directory, as docker exec -w does
```

`exec` passes its STDIN to the command, unless the STDIN is a terminal.
With `-w` or `--workdir`, it runs the command in that directory. It is an absolute path, as with docker.
With `-t` or `--tty`, it runs the command in a terminal, and passes the keys typed. Its STDIN has to be a terminal.
The terminal in the container takes the size of this one, and follows it when this one is resized.
Ctrl-C ends the command there, and not `wayuse` here.
It exits with the exit code of the command it runs.
When its output closes first, as in `| head -1`, it exits with `141` and hangs up on the command. That is the code of a command killed by `SIGPIPE`.

## THE COMMAND

A command runs as the user `wayuse`, the user of the server, and with the server's environment.
It starts in `/home/wayuse`, the home of that user, unless `-w` names another directory. Its `SHELL` is `terminal.shell`.

Its `PATH` starts with `/home/wayuse/.local/bin`.
With `user.name` of the configuration, the user has that name, and `/home/<name>` is in place of `/home/wayuse`.
The home is a volume, so a command installed there outlives the container and is found the next time.

In an image built with `terminal.sudo`, `sudo` makes the command root, and asks for no password:

```sh
npx wayuse exec sudo apt-get update
```

A package that `apt-get` installs this way is in the container alone, and goes with it.
One to keep belongs in `packages` of the [configuration](configuration.md#the-items).

## THE CONSOLE

The [console](console.md) runs `terminal.shell` in the browser, at `/console/terminal/`.
The terminal fills the window, and shows the colors of `xterm-256color`. Its size follows the window and the zoom of the browser.
When the shell ends, a click starts another.

## PROTOCOL

A client runs a command over a WebSocket at `ws://<host>/exec` of [@wayuse/server](../packages/server/README.md#exec).
`wayuse exec` sends the Bearer token in the upgrade request. The browser terminal uses a one-time ticket.
In an image built without `terminal.shell`, that path answers 404.

The first message names the command, as text. Its arguments are given as they are, and no shell reads them:

```json
{"command": ["ls", "-l", "/tmp"]}
```

A first message with `cwd` runs the command in that directory. The server closes the WebSocket with 1008 for one that is not an absolute path:

```json
{"command": ["ls", "-l"], "cwd": "/tmp"}
```

The server then sends what the command writes, in binary messages. The first byte of each is the channel: `1` for STDOUT and `2` for STDERR.
The last message tells how it ended, as text. The server closes the WebSocket after it.

```json
{"code": 0}
{"code": 143, "signal": "SIGTERM"}
{"code": 127, "message": "nosuch: command not found"}
{"code": 126, "message": "/nosuch: no such directory"}
```

A signal ends a command with 128 and its number, as a shell says it. When the client leaves, the command and what it has started are sent `SIGHUP`, and its pipes are closed.

The client sends the STDIN of the command in binary messages, on channel `0`. A text message ends it:

```json
{"eof": true}
```

A client with no STDIN to send sends it at once. Until then, a command that reads its STDIN waits for more.

A client that cannot write the output out as fast as it comes asks for a pause, as text. The server then holds the output back. The command waits at a write when its pipe is full. Another message lets it go on:

```json
{"pause": true}
{"pause": false}
```

The server asks the client the same, while the command is slow to read its STDIN.
Each side ignores any other message after the first.

The server pings the WebSocket every 30 seconds, so that a load balancer in front of it does not close an idle one.
A WebSocket answers with a pong by itself. The server closes one that has not answered by the next ping.

### TTY

A first message with `tty` runs the command in a terminal of that size:

```json
{"command": ["top"], "tty": {"cols": 80, "rows": 24}}
```

The terminal is the STDIN, STDOUT and STDERR of the command, and its `TERM` is `xterm-256color`. The output comes on channel `1` alone.
The client sends the keys on channel `0`, and the terminal echoes them. A terminal has no end of its STDIN, so the server ignores `{"eof": true}`.
When the size of the terminal changes, the client sends the new one:

```json
{"tty": {"cols": 120, "rows": 40}}
```

A size is from 1 to 65535. The server closes the WebSocket with 1008 for a first message with any other, and ignores a later message with one.
The client asks for a pause of the output as it does with pipes. The server does not ask for a pause of the keys.
When the client leaves, the server closes the terminal, and the system hangs up on what runs in it.

## LIMITS

A command run with pipes cannot open its STDIN, STDOUT or STDERR again by a path, such as `/dev/stderr`. It fails with `ENXIO`.
The server gives the command a socket for each, and Linux opens no socket by a path.
`echo hi >&2` writes to the same STDERR without opening it, and works.
Docker gives a FIFO for each, and `echo hi > /dev/stderr` works there.
