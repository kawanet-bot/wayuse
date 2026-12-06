# The configuration

`wayuse.config.ts` defines what an image of [@wayuse/build](../packages/build/README.md) holds.

```ts
import {defineConfig} from "@wayuse/build"

export default defineConfig({
    apps: {
        chrome: {},
    },
    terminal: {
        shell: "/usr/bin/bash",
    },
})
```

## THE FILE

`npx wayuse build` reads the first of `wayuse.config.ts`, `wayuse.config.mjs` and `wayuse.config.js` in the current directory.
`-c` names another file. Without any of them, it prints the usage.
Node.js reads a `.ts` as the `type` of the nearest `package.json` says. With no `type`, it reparses the file as an ES module and prints a warning. A project of `"type": "commonjs"` takes `wayuse.config.mjs` instead.

`--env-file <file>` is read before the configuration, whose module may take values from the environment.

It writes to `output.dir` of the configuration, or to the directory `-d` gives. With neither, it stops and writes nothing.
It prints the path of every file it writes. [The container](container.md#build-directory) shows the files of the build directory.

## THE SAMPLE

@wayuse/build ships a `wayuse.config.ts` in [sample/](../packages/build/sample/) that writes out the defaults.
Beside it is a [docker-compose.yml](../packages/build/sample/docker-compose.yml) that includes the `compose.yml` of its build.

```sh
cp node_modules/@wayuse/build/sample/* .
```

The two files work only as copies. Node.js runs no `.ts` under `node_modules`, and Docker Compose looks for `.env` and `docker/wayuse` beside its file.

## THE ITEMS

Every item may be left out.

| Item | Default | Meaning |
|---|---|---|
| `output.dir` | none | The build directory to write, from the current directory. Required, unless `--dir` gives it. The sample writes to `docker/wayuse`. |
| `docker.publish` | `"127.0.0.1:9580"` | The address and the port of the host that `compose.yml` and `docker-run.sh` publish the server on. The default reaches it from this host alone. `"0.0.0.0:9580"` opens it to every network of the host. |
| `docker.hostname` | the id of the container | The host name in the container, as `docker run --hostname` gives it. Letters, digits and hyphens, joined by dots, up to 64. The console shows it in the title of each page. The sample names it after this host, with `-wayuse`. Not with `docker.uts`. |
| `docker.uts` | none | `"host"` gives the container the host name of the host, as `docker run --uts=host` does. Not with `docker.hostname`, as Docker refuses the two together. |
| `node.version` | the Node.js that runs `@wayuse/build` | Node.js in the image. A full version: ranges are refused. |
| `apps.chrome` | not installed | Installs Google Chrome. Without it, every API under `/app/chrome/` answers 404. The container has no GPU, so Chrome draws WebGL on the CPU with SwiftShader. |
| `apps.chrome.channel` | `"stable"` | `"stable"`, `"beta"` or `"unstable"`. The version is the channel's current one when the image is built. |
| `apps.chrome.env` | `{}` | Environment variables for Chrome alone, such as `LANGUAGE`. `-e` of the same name wins. Baked in, so no secrets. |
| `apps.chrome.userAgent` | Chrome's own | Chrome's User-Agent. Baked into the image, and no `-e` changes it. |
| `apps.chrome.policies` | the two of the [sample](../packages/build/sample/wayuse.config.ts) | Chrome's [managed policies](https://chromeenterprise.google/policies/), under Chrome's own names. Given, they replace the defaults, which keep Chrome to one profile. |
| `apps.redir` | not installed | Installs [redir](https://github.com/troglobit/redir) and keeps it running. It forwards TCP ports inside the container. |
| `apps.redir.ports` | `{}` | The ports to listen on, from 1024 up, each with where it forwards to. `{9223: "127.0.0.1:9222"}` forwards port 9223 to Chrome DevTools Protocol. Without one, redir is not installed. |
| `timezone` | the time zone of the host that builds | IANA time zone of the whole container. `"Etc/UTC"` for a host with none. |
| `screen.outputs` | `1` | The number of screens, `HEADLESS-1` and up: 1 to 8. `-e WAYUSE_SCREEN_OUTPUTS` wins, in the same range. |
| `screen.width`, `screen.height` | `1280`, `960` | The size a screen has until a client resizes it. |
| `screen.minWidth`, `screen.minHeight` | `768`, `768` | The smallest size a client may resize a screen to. |
| `screen.maxWidth`, `screen.maxHeight` | `1920`, `1920` | The largest size a client may resize a screen to. A larger screen needs more `--shm-size`. |
| `packages` | `[]` | Additional apt packages, fonts among them. |
| `auth` | tokens are checked | `false` builds an image whose server asks for no token. Every API is then open to whoever reaches its port, so publish the port to no one else. Given a key, its server answers every request with `503`. |
| `auth.audience` | `"wayuse"` | The `aud` a token must carry. `wayuse jwt sign --aud` signs for another one. |
| `console` | in the image | `false` leaves the [console](console.md) out of the image. Nothing of it is built or copied, and the image has the API alone. |
| `console.vars` | `icon` and `title` | What the [console](console.md#icon-and-title)'s pages show as their icon and title. A value is text, written into the HTML of the image. |
| `console.terser` | `true` | Makes the console's scripts, and the packages they load, small with terser. `false` writes them as they are. |
| `console.signIn` | none | Where the [console](console.md#sign-in)'s entry sends a visitor without a token, on the console's own origin. Without it, the entry asks for a token. |
| `terminal` | none | Lets the server run commands in the container, as `wayuse exec` asks. Anyone with a token can then run any command there. Without it, the server runs none. It is refused together with `auth: false`. |
| `terminal.shell` | required | The shell a [terminal](terminal.md) runs, as a path in the image, such as `"/usr/bin/bash"`. A command of `wayuse exec` has it as its `SHELL`. |
| `terminal.sudo` | `false` | `true` installs sudo, and lets `wayuse` run any command as root with no password. Anyone with a token is then root in the container. |
