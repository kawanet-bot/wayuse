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

An image built with `apps.chrome` also has these. A tab's id is the targetId of the Chrome DevTools Protocol.

| Request | Response |
|---|---|
| `GET /app/chrome/tab/` | The state of every tab, as `{"data": [...]}`. |
| `PUT /app/chrome/tab/` | Closes every window on the slot, sets the screen to the size, and opens the URL in a window that fills it. Returns the new tab. |
| `POST /app/chrome/tab/` | Opens the URL in one more window of the size, over what is on the slot. Returns the new tab. |
| `GET /app/chrome/tab/:id` | The state of one tab: its URL and title, its window, and `document.readyState`. `?wait=load` answers after that event of its page. |
| `DELETE /app/chrome/tab/:id` | Closes the tab, and returns it as it was. |
| `GET /app/chrome/tab/:id/capture.jpg` | A JPEG of what the tab shows. `Page-Video-Geometry` tells where the page's main video is, as `880x495+16-427`. |
| `GET /app/chrome/tab/:id/capture.html` | The tab's DOM as it is now, as HTML lightened by [html-slim](https://github.com/kawanet/html-slim): no scripts, styles or comments. Structured data (`application/ld+json`) stays. |
| `POST /app/chrome/tab/:id/click` | Clicks a pixel of the capture: `{"x": 100, "y": 200, "button": "ctrl+button1"}`. |
| `POST /app/chrome/tab/:id/evaluate` | Evaluates `{"expression": "document.title"}` in the page, and returns `{"result": {"type": "string", "value": "..."}}`. |

The body of PUT and POST:

```json
{
  "url": "https://example.com/",
  "slot": "HEADLESS-1",
  "width": 1920,
  "height": 1080,
  "context": "temporary",
  "wait": "load"
}
```

| Item | Default | Meaning |
|---|---|---|
| `url` | required | `http:`, `https:` or `about:`. |
| `slot` | the first screen | The screen the window opens on. |
| `width`, `height` | the size in the image's configuration | Within the bounds in the image's configuration, given together. |
| `context` | `"default"` | `"temporary"` opens the window in a context of its own, which shares no login and no cookie with any other. |
| `wait` | not waited for | A lifecycle event of CDP's `Page` domain to answer after, by its own name: `DOMContentLoaded`, `load`, `networkAlmostIdle`, `networkIdle`. A 504 after 10 seconds without it. |

A window whose URL did not begin to load in 10 seconds is closed, and the answer is a 504. A page that did begin to load stays, also when `wait` ends in a 504.

The other requests of one tab take `wait` too, all but DELETE.

| Request | Where | The event is of |
|---|---|---|
| `GET /app/chrome/tab/:id`, `capture.jpg`, `capture.html` | `?wait=load` | the load the page has now. One that is over already is not waited for. |
| `POST .../click`, `POST .../evaluate` | `"wait": "load"` in the body | the page that the click or the expression leads to. Without a new page, it is the 504. |

An error is answered as `{"error": {"message": "..."}}` with its status.
The server takes its routes from `/`. A reverse proxy may put a path ahead of them.

## TOKENS

Send `Authorization: Bearer <JWT>` with HTTP requests. `/ok` and static files are public.

The server verifies a token with a public key, which it reads from the environment of the container.
The key is given when the container starts, not when the image is built, so one image serves any number of key pairs:

```sh
mkdir -p -m 700 ~/.config/wayuse
npx wayuse jwt keygen -o ~/.config/wayuse/sign.env
npx wayuse --profile sign jwt public-key -o ~/.config/wayuse/server.env
docker run --env-file ~/.config/wayuse/server.env ... my-wayuse
```

The private key never goes to the container. [wayuse](../wayuse/README.md) makes the key pair and signs the tokens with it.
[docs/tokens.md](https://github.com/kawanet/wayuse/blob/main/docs/tokens.md) has the rest, an image that asks for no token among them.

## HTDOCS

The server serves the files of one directory without a token, the one `--htdocs` names.
In an image it is `/opt/wayuse/htdocs`, where @wayuse/build puts the [console](https://github.com/kawanet/wayuse/blob/main/docs/console.md). Its pages are at `/console/`.

## WEBSOCKET AUTHENTICATION

VNC, exec and Chrome DevTools accept either `Authorization: Bearer <JWT>` or a one-time ticket. Sending both returns 400.
With `auth: false`, WebSocket upgrades and `POST /auth/ticket` return 404.

## VNC

To control a screen from a browser, pass the `protocols` from `POST /auth/ticket` to the WebSocket constructor.

```js
new WebSocket("ws://<host>/wayvnc/HEADLESS-1", ["v1.wayuse", "ticket.<UUID>"])
```

The server selects `v1.wayuse`. Tickets expire after one use or 30 seconds.
The server relays the WebSocket to the wayvnc of the screen, which listens inside the container alone.

## EXEC

Set `terminal.shell` to enable `ws://<host>/exec`.
The command runs as the server's user, in the server's environment, with `terminal.shell` as its `SHELL`.
It runs in the server's directory, unless the client names another.
It runs with pipes, or in a terminal when the client asks for one.
[docs/terminal.md](https://github.com/kawanet/wayuse/blob/main/docs/terminal.md#protocol) shows the messages on the WebSocket.

## CHROME DEVTOOLS

An image built with `apps.chrome` relays Chrome's browser DevTools Protocol at `ws://<host>/app/chrome/devtools/browser`.
Without `apps.chrome` or with `auth: false`, that path returns 404.

Connect with Puppeteer using `Authorization: Bearer <JWT>`. Pass `defaultViewport: null` to keep the window size, and call `browser.disconnect()` rather than `browser.close()` so the shared Chrome keeps running:

```js
import puppeteer from "puppeteer-core"

const browser = await puppeteer.connect({
    browserWSEndpoint: "wss://wayuse.example.org/app/chrome/devtools/browser",
    wsOptions: {headers: {Authorization: `Bearer ${process.env.WAYUSE_JWT}`}},
    defaultViewport: null,
})
const page = await browser.newPage()
await page.goto("https://example.com/")
await browser.disconnect()
```

With Playwright:

```js
import {chromium} from "playwright-core"

const browser = await chromium.connectOverCDP("wss://wayuse.example.org/app/chrome/devtools/browser", {
    headers: {Authorization: `Bearer ${process.env.WAYUSE_JWT}`},
})
const page = await browser.contexts()[0].newPage()
await page.goto("https://example.com/")
await browser.close()
```

Browser-side tools can also connect using a one-time ticket from `POST /auth/ticket`, as VNC does.
The server resolves `/json/version` inside the container on each connection and strips client authentication and `Origin` headers before forwarding to Chrome.
The frames pass as they are, and the server sends no ping on this WebSocket.
Behind a load balancer that closes an idle connection, the client sends a command such as `Browser.getVersion` now and then.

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
  WAYUSE_JWT_PUBLIC_KEY  the key tokens are verified with (required, unless the image is built with auth: false)
  WAYUSE_SCREEN_OUTPUTS  the number of screens, from 1 to 8 (default: screen.outputs of the configuration)
```

The access log goes to STDERR, one line per response and without a time.

## SEE ALSO

- https://github.com/kawanet/wayuse
