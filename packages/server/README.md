# @wayuse/server

[![npm version](https://img.shields.io/npm/v/@wayuse/server)](https://www.npmjs.com/package/@wayuse/server)

The HTTP server that runs inside the wayuse container.

The image [@wayuse/build](../build/README.md) builds installs and starts it. It listens on port 9580 there.

## API

| Request | Response |
|---|---|
| `GET /ok` | An empty 200, for a health check. No token needed. |
| `GET /auth/me` | The claims of the token, as `{"me": {...}}`. |
| `POST /auth/ticket` | Issues a ticket that stands in for the token on one WebSocket: `{"protocols": ["v1.wayuse", "ticket.<UUID>"], "expires_in": 30}`. |
| `GET /wayuse/config` | The resolved configuration the image was built from, as JSON. |
| `GET /wayuse/status` | The load and the memory of the host. |
| `GET /slot/` | Every screen, as `{"data": [...]}`: its sway output, the windows on it, and the number of VNC clients. `wayvnc` is `null` while the screen's wayvnc is started again. |
| `GET /slot/HEADLESS-1` | One screen. |
| `GET /slot/HEADLESS-1/capture.png` | A PNG of the whole screen. |
| `DELETE /slot/HEADLESS-1` | Closes every window on the screen. |
| `POST /slot/HEADLESS-1/click` | Clicks a pixel of the capture, whatever is there: `{"x": 100, "y": 200, "button": "ctrl+button1"}`. |
| `POST /slot/HEADLESS-1/key` | Sends keys to the screen: `{"keys": "ctrl+l .. ctrl+v .. Return"}`. |
| `GET /clipboard` | The text on the clipboard, as `{"text": "..."}`. |
| `PUT /clipboard` | Puts `{"text": "..."}` on the clipboard. |

`button` and `keys` are in the notation of sway's bindsym. A key is the name of an X11 keysym, such as `Return` or `at`, or the character itself.
The modifiers are `shift`, `ctrl`, `mod1` (Alt) and `mod4` (Meta). In `keys`, two to ten dots pause for 100ms each.
The input of `/slot/` goes through wayvnc, so it reaches whatever is on the screen, Chrome's own address bar included.

An image with Chrome also has these. In one without, they answer 404 with `Application not installed: chrome`. A tab's id is the targetId of the Chrome DevTools Protocol.

| Request | Response |
|---|---|
| `GET /app/chrome/tab/` | Every tab, as `{"data": [...]}`. |
| `PUT /app/chrome/tab/` | Closes every window on the slot, sets the screen to the size, and opens the URL in a window that fills it. Returns the new tab. |
| `POST /app/chrome/tab/` | Opens the URL in one more window of the size, over what is on the slot. Returns the new tab. |
| `GET /app/chrome/tab/:id` | One tab. |
| `DELETE /app/chrome/tab/:id` | Closes the tab, and returns it as it was. |
| `GET /app/chrome/tab/:id/capture.jpg` | A JPEG of what the tab shows. `Page-Video-Geometry` tells where the page's main video is, as `880x495+16-427`. |
| `GET /app/chrome/tab/:id/capture.html` | The tab's DOM as it is now, as HTML lightened by [html-slim](https://github.com/kawanet/html-slim): no scripts, styles or comments. Structured data (`application/ld+json`) stays. |
| `POST /app/chrome/tab/:id/click` | Clicks a pixel of the capture: `{"x": 100, "y": 200, "button": "ctrl+button1"}`. |
| `POST /app/chrome/tab/:id/evaluate` | Evaluates `{"expression": "document.title"}` in the page, and returns `{"result": {"type": "string", "value": "..."}}`. An exception is a 400. |

The body of PUT and POST:

```json
{
  "url": "https://example.com/",
  "slot": "HEADLESS-1",
  "width": 1920,
  "height": 1080,
  "context": "temporary"
}
```

| Item | Default | Meaning |
|---|---|---|
| `url` | required | `http:`, `https:` or `about:`. |
| `slot` | the first screen | The screen the window opens on. |
| `width`, `height` | the size in the image's configuration | Within the bounds in the image's configuration, given together. |
| `context` | `"default"` | `"temporary"` opens the window in a context of its own, which shares no login and no cookie with any other. |

An error is answered as `{"error": {"message": "..."}}` with its status.
The server takes its routes from `/`. A reverse proxy may put a path ahead of them.

## TOKENS

Every API needs `Authorization: Bearer <JWT>`, and answers 401 without a valid one. Only `/ok` and the files of `--htdocs` are open.

An image built with `auth: false` asks for no token. Every API is open to whoever reaches the port, and `GET /auth/me` answers `{"me": {}}`. The server says so when it starts.

A key and an image have to agree. The server of an image that checks tokens is out of service without the key. So is that of an image built with `auth: false` that is given one. So is a server whose configuration has `terminal` with `auth: false`, which the build refuses. It then answers every request with `503` and the reason, `GET /ok` and the console among them.

The server verifies a token with a public key, which it reads from the environment of the container.
The key is given when the container starts, not when the image is built, so one image serves any number of key pairs:

```sh
npx wayuse jwt keygen > .env    # once: WAYUSE_JWT_PRIVATE_KEY= and WAYUSE_JWT_PUBLIC_KEY=
chmod 600 .env                  # the private key is for its owner alone
set -a; . ./.env; set +a
docker run -e WAYUSE_JWT_PUBLIC_KEY ... my-wayuse
```

In a `docker-compose.yml`, which reads `.env` by itself:

```yaml
services:
  wayuse:
    environment:
      WAYUSE_JWT_PUBLIC_KEY: "${WAYUSE_JWT_PUBLIC_KEY}"
```

The private key never goes to the container. [wayuse](../wayuse/README.md) makes the key pair and signs the tokens with it.

| Environment variable | Meaning |
|---|---|
| `WAYUSE_JWT_PUBLIC_KEY` | The key tokens are verified with. Without it, the server answers every request with `503`, unless the image checks no token. |
| `WAYUSE_JWT_AUDIENCE` | The `aud` a token must carry. Default: `wayuse`. |

## HTDOCS

The server serves the files of one directory without a token, the one `--htdocs` names.
In an image it is `/opt/wayuse/htdocs`, where @wayuse/build puts the [console](https://github.com/kawanet/wayuse/blob/main/docs/console.md). Its pages are at `/console/`.

A file answers before the API does, so the directory takes no file at a path of the API, such as `slot/`.
Without the directory, the server has its API alone.

## VNC

A screen is reached by VNC over a WebSocket, as noVNC speaks it, at the path of that screen: `ws://<host>/wayvnc/HEADLESS-1`.
A browser cannot send a token with a WebSocket, so a ticket of `POST /auth/ticket` stands in for it. The WebSocket offers its `protocols` as they are:

```js
new WebSocket("ws://<host>/wayvnc/HEADLESS-1", ["v1.wayuse", "ticket.<UUID>"])
```

The server answers with `v1.wayuse`. A ticket is for one connection, to whichever screen the path names, and expires in 30 seconds unused.
The server relays the WebSocket to the wayvnc of the screen, which listens inside the container alone.

An image lays out 1 to 8 screens. Given another number in `WAYUSE_SCREEN_OUTPUTS`, the server is out of service. It answers every request with `503` and the reason.

## EXEC

An image built with `terminal.shell` runs commands at `ws://<host>/exec`. In any other image, the path answers 404.
The WebSocket takes a ticket of `POST /auth/ticket`, as the one of a screen does.
The command runs as the server's user, in the server's directory and environment.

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

## LICENSES

This package is under the MIT license, but for what it carries of others:

- The key tables are made from X.Org's keysymdef.h and from keycodemapdb, the latter under its BSD license. Their notices are in [assets/LICENSE.xorgproto](assets/LICENSE.xorgproto) and [assets/LICENSE.keycodemapdb](assets/LICENSE.keycodemapdb).

## COMMAND

```
Usage: wayuse-server [options]
  -p, --port <port>    the port to listen on (default: 9580)
  -c, --config <file>  the resolved configuration (default: /opt/wayuse/wayuse.config.json)
  --htdocs <dir>       the files a browser loads without a token (default: /opt/wayuse/htdocs)
  --env-file <file>    read variables from the file, as node --env-file does
  -v, --version        print this package's version
  -h, --help           print this usage
Environment:
  WAYUSE_JWT_PUBLIC_KEY  the key tokens are verified with: without it every request gets 503, unless the image checks no token
  WAYUSE_JWT_AUDIENCE    the aud a token must carry (default: wayuse)
  WAYUSE_SCREEN_OUTPUTS  the number of screens: other than 1 to 8, every request gets 503
```

The access log goes to the standard error, one line per response and without a time.

## SEE ALSO

- https://github.com/kawanet/wayuse
