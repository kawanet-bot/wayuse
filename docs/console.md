# The console

An image that `@wayuse/build` builds has pages for a person, at `/console/` of its server:

| Page | What it is |
|---|---|
| `/console/` | The entry. It goes on to the monitor with a token the server accepts, and asks for one otherwise. |
| `/console/monitor/` | Every screen as a still picture, with the host's load. A click on a picture is sent as a click. |
| `/console/vnc/#!?slot=HEADLESS-1` | One screen over VNC, seen and operated in the browser. |
| `/console/terminal/` | A shell of the container in a terminal over the whole window, in an image with `terminal.shell`. |
| `/console/api/` | A form that tries each API, and shows its URL and the `wayuse` command that does the same. |

The monitor and the API page have tabs in their header, for each other and for the terminal. The tab of the terminal shows only in an image with `terminal.shell`.

An image leaves the console out with `console: false` in `wayuse.config.ts`. Its `htdocs/` is then empty, and its server answers the API alone.

The pages keep the token in the browser's `localStorage`, as `wayuse:jwt`.
A link of the form `/console/#!?jwt=<JWT>` signs in with the token in it. A browser sends what follows the `#` to no server.
`npx wayuse jwt sign --sub <subject> --format url` prints such a link.
The pages and their scripts need no token to load, as they carry no secret. Every API they call does.
In an image built with `auth: false`, the entry goes on to the monitor without one. The monitor still shows screen captures and accepts clicks, but has no VNC links.

## SIGN IN

Without a token, the entry asks for one to be pasted. An image can send the visitor to a page of its user's own instead, one that knows who is signed in:

```ts
export default defineConfig({
    console: {
        signIn: "/sign-in/?next=",
    },
})
```

`signIn` is the address of that page, written up to where the entry adds the path to come back to. Opened as `/some/prefix/console/`, the entry goes to:

```
/sign-in/?next=%2Fsome%2Fprefix%2Fconsole%2F%23!%3Fjwt%3D
```

The page adds a JWT at the end of what it was given, and goes there:

```
/some/prefix/console/#!?jwt=<JWT>
```

- The page is on the origin of the console. `signIn` is a path, or an address relative to the entry, and what comes back is a path.
- The page must go only to a path of its own site. Such a path starts with `/` and has none of `/`, `\`, a tab or a line break as its second character. As a regular expression, `/^\/[^\/\\\t\r\n]/`. A browser reads `/\example.com` as it reads `//example.com`, as another site, and the token would go there.
- A token that comes back and is refused is not sent for again. The entry shows the refusal and asks for a token.
- The other pages come back to the entry when the server refuses their token, so a token that has run out takes the same way.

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
| `config.json` | The `console` of the configuration, which the entry reads before it has a token. |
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
