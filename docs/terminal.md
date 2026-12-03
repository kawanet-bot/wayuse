# The terminal

How an image runs a command for a client.
It runs one only when [@wayuse/build](../packages/build/README.md#configuration) has built it with `terminal.shell`.

## WAYUSE EXEC

```sh
npx wayuse exec ps aux                      # run a command in the container
echo uptime | npx wayuse exec sh            # with its stdin from a pipe or a file
```

`exec` passes its stdin to the command, unless the stdin is a terminal.
It exits with the exit code of the command it runs.
When its output closes first, as in `| head -1`, it exits with `141` and hangs up on the command. That is the code of a command killed by `SIGPIPE`.

## PROTOCOL

A client runs a command over a WebSocket at `ws://<host>/exec` of [@wayuse/server](../packages/server/README.md#exec).

The first message names the command, as text. Its arguments are given as they are, and no shell reads them:

```json
{"command": ["ls", "-l", "/tmp"]}
```

The server then sends what the command writes, in binary messages. The first byte of each is the channel: `1` for stdout and `2` for stderr.
The last message tells how it ended, as text. The server closes the WebSocket after it.

```json
{"code": 0}
{"code": 143, "signal": "SIGTERM"}
{"code": 127, "message": "nosuch: command not found"}
```

A signal ends a command with 128 and its number, as a shell says it. When the client leaves, the command is sent `SIGHUP`, and its pipes are closed.

The client sends the stdin of the command in binary messages, on channel `0`. A text message ends it:

```json
{"eof": true}
```

A client with no stdin to send sends it at once. Until then, a command that reads its stdin waits for more.

A client that cannot write the output out as fast as it comes asks for a pause, as text. The server then holds the output back. The command waits at a write when its pipe is full. Another message lets it go on:

```json
{"pause": true}
{"pause": false}
```

The server asks the client the same, while the command is slow to read its stdin.
Each side ignores any other message after the first.

## LIMITS

A command cannot open its stdin, stdout or stderr again by a path, such as `/dev/stderr`. It fails with `ENXIO`.
The server gives the command a socket for each, and Linux opens no socket by a path.
`echo hi >&2` writes to the same stderr without opening it, and works.
Docker gives a FIFO for each, and `echo hi > /dev/stderr` works there.
