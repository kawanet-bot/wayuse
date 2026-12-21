# The console

Open `/console/` in your browser.

| Page | What it is |
|---|---|
| `/console/` | Prompts for a token if needed, then opens the monitor. |
| `/console/monitor/` | View the host load and click a screenshot to interact with that screen. |
| `/console/vnc/#!?slot=HEADLESS-1` | View and control one screen over VNC. Unavailable with `auth: false`. |
| `/console/terminal/` | Choose a [named command](terminal.md#wayuse-run) to start in a terminal. |
| `/console/api/` | Try API requests and see the corresponding `wayuse` commands. |

The monitor and API pages show a terminal tab when `terminal.run` has at least one entry.

Set `console: false` to serve only the API and leave `htdocs/` empty.

The console stores the token in `localStorage` under `wayuse:jwt`.
Sign in with `/console/#!?jwt=<JWT>`. The browser omits the fragment from HTTP requests.
`npx wayuse jwt sign --sub <subject> --format url` prints such a link.
Console pages are public. API calls require a token unless `auth: false`.

## SIGN IN

By default, users paste a token to sign in. You can redirect them to your own sign-in page instead.

```ts
export default defineConfig({
    console: {
        signIn: "/sign-in/?next=",
    },
})
```

The console appends the encoded return path to `signIn`. For example, opening `/some/prefix/console/` redirects to

```
/sign-in/?next=%2Fsome%2Fprefix%2Fconsole%2F%23!%3Fjwt%3D
```

The sign-in page appends the JWT to the return path and redirects the browser there.

```
/some/prefix/console/#!?jwt=<JWT>
```

- Host the sign-in page on the same origin as the console. Relative URLs resolve against the console URL.
- The page must go only to a path of its own site. Such a path starts with `/` and has none of `/`, `\`, a tab or a line break as its second character. As a regular expression, `/^\/[^\/\\\t\r\n]/`. A browser reads `/\example.com` as it reads `//example.com`, as another site, and the token would go there.
- If the server rejects the returned token, the console prompts for a token to avoid a redirect loop.
- If a token expires during use, the console returns to the login page.

## ICON AND TITLE

The header of the pages shows an icon and a title, and the title is in the tab of the browser too. An image names its own:

```ts
export default defineConfig({
    console: {
        vars: {
            icon: "🚀",
            title: "my-wayuse",
        },
    },
})
```

`wayuse build` writes the values into the pages, where their HTML has `{{icon}}` and `{{title}}`. The image has the pages as they are shown.

- A value is text. A tag in it is shown as it is written.
- An empty string is a value, and shows nothing. Without a value, `icon` is `🖥️` and `title` is `wayuse`.
- Anyone can read a value in the page, as the pages need no token. `GET /wayuse/config` does not have them.

## CUSTOM

Every page loads a style sheet and a script from `custom/`, beside `console/`. Both are empty in the image, for a user of the image to put its own in their place.

| URL | In the image |
|---|---|
| `/custom/styles.css` | `/opt/wayuse/htdocs/custom/styles.css` |
| `/custom/script.js` | `/opt/wayuse/htdocs/custom/script.js` |

A page loads them after its own. A rule of the style sheet wins over one of the same weight, and the script runs after the page's.
The `<body>` of each page has an id, which tells the pages apart for both:

| Page | `<body id>` |
|---|---|
| `/console/` | `wayuse-login` |
| `/console/monitor/` | `wayuse-monitor` |
| `/console/api/` | `wayuse-api` |
| `/console/vnc/` | `wayuse-vnc` |
| `/console/terminal/` | `wayuse-terminal` |

- The two files are replaced by a directory mounted over `/opt/wayuse/htdocs/custom`, or by a web server in front that answers `/custom/` itself.
- The ids and the names of the two files are what the pages keep. The classes and the structure inside a page may change with any version.
- The monitor draws its screens after it has loaded. A script waits for an element it wants.
- The script runs in the page, so it can read the token the page keeps.

## FILES

`@wayuse/build` writes the console into the build directory as `rootfs/opt/wayuse/htdocs/console/`, laid out as its URLs are.
The image has it as `/opt/wayuse/htdocs/console/`, and [@wayuse/server](../packages/server/README.md) serves that `htdocs/`.

| Under `console/` | What it is |
|---|---|
| `index.html`, `monitor/`, `api/`, `vnc/`, `terminal/` | The pages. |
| `css/` | Their styles. |
| `js/` | Their scripts, built from `src/console/` and made small with terser. |
| `vendor/novnc.js` | [noVNC](https://github.com/novnc/noVNC), bundled into one file when the build directory is written. It is under the MPL 2.0, and its notices stay in the file. |
| `config.json` | Console settings loaded before sign-in. |
| `vendor/html-ele.js` | [html-ele](https://github.com/kawanet/html-ele), bundled the same way. The pages build their elements with it. |
| `vendor/xterm.js`, `vendor/xterm-addon-fit.js` | [xterm.js](https://github.com/xtermjs/xterm.js) and its fit addon, from the builds for the browser in their packages. They are under the MIT license, and their notices stay in the files. |
| `vendor/xterm.css` | The style sheet of xterm.js, as its package has it. |

Beside `console/`, the `htdocs/` of an image has [custom/](#custom), and `favicon.ico` and `favicon.png` for the browser.
The server serves the files of one directory without a token, the one its `--htdocs` names.
A file answers before the API does, so the directory takes no file at a path of the API, such as `slot/`.
A server that runs outside an image has no such directory, and no console. It has its API alone.

## ANOTHER WEB SERVER

The console is files and calls to the API, so another web server can serve it. Three things hold wherever it is served from:

- A page takes everything ahead of `console/` in its own URL as the root of the API. `/some/prefix/console/monitor/` calls `/some/prefix/slot/`.
- The API is on the origin of the pages. The server sends no CORS headers.
- The vnc page opens a WebSocket at `wayvnc/HEADLESS-1` under the same root, and the terminal page one at `exec`.
