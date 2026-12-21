# @wayuse/build

[![npm version](https://img.shields.io/npm/v/@wayuse/build)](https://www.npmjs.com/package/@wayuse/build)

Build the wayuse Docker image.

## SYNOPSIS

`wayuse.config.ts` defines what the image holds:

```ts
import {defineConfig} from "@wayuse/build"

export default defineConfig({
    node: {
        version: "26.13.1",
    },
    apps: {
        chrome: {
            channel: "stable",
            env: {LANGUAGE: "ja"},
        },
    },
    timezone: "Asia/Tokyo",
    packages: [
        "fonts-noto-cjk",
        "fonts-noto-color-emoji",
        "fonts-noto-core",
        "fonts-morisawa-bizud-gothic",
        "fonts-morisawa-bizud-mincho",
    ],
})
```

Install this package beside [wayuse](../wayuse/README.md), whose `build` command runs it.
It writes the build directory, and Docker builds the image from it:

```sh
npm install -D wayuse @wayuse/build
npx wayuse build -d docker/wayuse
docker build -t my-wayuse docker/wayuse
docker run --rm --shm-size 400m -p 127.0.0.1:9580:9580 -e WAYUSE_JWT_PUBLIC_KEY -v my-wayuse-home:/home/wayuse my-wayuse
```

The [Quickstart](https://github.com/kawanet/wayuse/blob/main/docs/quickstart.md) goes from an empty directory to a running container, with the key and the token it needs.
It starts from the `wayuse.config.ts` and the `docker-compose.yml` that this package ships in [samples/quickstart/](samples/quickstart/).

## CONFIGURATION

Every item may be left out. [docs/configuration.md](https://github.com/kawanet/wayuse/blob/main/docs/configuration.md) has the details of each.

| Item | Default | Meaning |
|---|---|---|
| `output.dir` | none | The build directory to write. |
| `output.runner` | `"compose"` | What runs the image: `"compose"`, `"sh"` or `"devcontainer"`. |
| `docker.from` | `"ubuntu:26.04"` | The image to build on. |
| `docker.ports` | `["127.0.0.1:9580:9580"]` | The ports the host publishes. |
| `docker.hostname` | the id of the container | The host name in the container. Not with `docker.uts`. |
| `docker.uts` | none | `"host"` gives the container the host name of the host. Not with `docker.hostname`. |
| `docker.shmSize` | enough for the screens | The size of `/dev/shm`. |
| `docker.homeVolume` | `<project>_home_<user>` | The Docker volume name for the user's home, shared by all three runners. |
| `docker.volumes` | none | Paths of the host to bind into the container, as `docker run -v` takes them. |
| `docker.mounts` | none | Paths of the host to bind into the container, as `docker run --mount` takes them. |
| `node.version` | the Node.js that runs the build | Node.js in the image. |
| `apps.chrome` | not installed | Installs Google Chrome. |
| `apps.chrome.channel` | `"stable"` | `"stable"`, `"beta"` or `"unstable"`. |
| `apps.chrome.env` | `{}` | Environment variables for Chrome alone, such as `LANGUAGE`. |
| `apps.chrome.userAgent` | Chrome's own | Chrome's User-Agent. |
| `apps.chrome.policies` | the two of the [sample](samples/quickstart/wayuse.config.ts) | Chrome's [managed policies](https://chromeenterprise.google/policies/). |
| `apps.redir.ports` | `{}` | TCP ports to forward inside the container, with [redir](https://github.com/troglobit/redir). |
| `timezone` | the time zone of the host that builds | IANA time zone of the container. |
| `user.name` | `"wayuse"` | The name of the user the container runs as. |
| `user.uid` | the uid of the user that builds | The uid of that user. |
| `screen.outputs` | `1` | The number of screens, 1 to 8. |
| `screen.width`, `screen.height` | `1280`, `960` | The size of a screen when it starts. |
| `screen.minWidth`, `screen.minHeight` | `768`, `768` | The smallest size a client may resize a screen to. |
| `screen.maxWidth`, `screen.maxHeight` | `1920`, `1920` | The largest size a client may resize a screen to. |
| `packages` | `[]` | Additional apt packages, fonts among them. |
| `auth` | tokens are checked | `false` allows anonymous HTTP access and disables WebSockets. |
| `auth.audience` | `"wayuse"` | The `aud` a token must carry. |
| `console` | in the image | `false` leaves the [console](https://github.com/kawanet/wayuse/blob/main/docs/console.md) out of the image. |
| `console.vars` | `icon` and `title` | The icon and the title of the console's pages. |
| `console.terser` | `true` | Makes the console's scripts small. |
| `console.signIn` | none | Where the console sends a visitor without a token. |
| `terminal` | none | `{}` enables `wayuse exec` in the container. |
| `terminal.run` | none | [Named commands](https://github.com/kawanet/wayuse/blob/main/docs/terminal.md#wayuse-run) for the console and `wayuse run`. |
| `terminal.sudo` | `false` | `true` lets those commands run as root with sudo. |

## COMMAND

```
Usage: wayuse-build [options]
  -c, --config <file>  the configuration to read (default: wayuse.config.ts, .mjs or .js)
  -d, --dir <dir>      the build directory to write (default: output.dir of the configuration)
  --env-file <file>    read variables from the file, as node --env-file does
  -v, --version        print this package's version
  -h, --help           print this usage
```

`npx wayuse build` takes the same options and passes them on.
[docs/configuration.md](https://github.com/kawanet/wayuse/blob/main/docs/configuration.md#the-file) shows which file it reads, and [docs/container.md](https://github.com/kawanet/wayuse/blob/main/docs/container.md#build-directory) the files it writes.

## CONTAINER

A build writes `compose.yml` beside the `Dockerfile`. The compose file of the project includes it, as the sample's does:

```yaml
include:
  - "docker/wayuse/compose.yml"
```

With `output.runner: "sh"`, it writes two scripts in place of `compose.yml`. They run the image on a host without Docker Compose, such as from a systemd unit:

```sh
docker/wayuse/docker-build.sh
docker/wayuse/docker-run.sh
```

With `output.runner: "devcontainer"`, it writes `devcontainer.json`, for an editor that opens the project as a dev container.

A script a project drops into `/etc/wayuse/poststart.d/` runs on every start of the container, beside the services. `prestart.d` takes what must finish first, and `service.d` what must keep running:

```sh
# /etc/wayuse/poststart.d/10-claude.sh
claude --version >/dev/null 2>&1 || curl -fsSL https://claude.ai/install.sh | bash
```

An image built with `apps.chrome` and authentication enabled relays Chrome DevTools Protocol at `ws://<host>/app/chrome/devtools/browser` on the server's own port, so clients such as Puppeteer and Playwright connect with a Bearer token and no extra port mapping.

A development server on the host, such as `wrangler dev`, is opened in the container as `http://host.docker.internal:<port>/`:

```sh
npx wayuse chrome open http://host.docker.internal:8787/
npx wayuse slot capture -o screen.png
```

[docs/container.md](https://github.com/kawanet/wayuse/blob/main/docs/container.md) has the rest of each:

- [The options of `docker run`](https://github.com/kawanet/wayuse/blob/main/docs/container.md#docker-run), and the ports of the container.
- [The `compose.yml` a build writes](https://github.com/kawanet/wayuse/blob/main/docs/container.md#docker-compose), and a setting of the project's own over it.
- [The two scripts](https://github.com/kawanet/wayuse/blob/main/docs/container.md#without-docker-compose), and how to give them variables and options.
- [The `devcontainer.json`](https://github.com/kawanet/wayuse/blob/main/docs/container.md#dev-container), and properties of the project's own in it.
- [The scripts of the container](https://github.com/kawanet/wayuse/blob/main/docs/container.md#startup), and how a project bakes one into the image or mounts one over it.
- [Chrome DevTools Protocol](https://github.com/kawanet/wayuse/blob/main/docs/container.md#chrome-devtools-protocol), relayed over an authenticated WebSocket on @wayuse/server.
- [A server on the host](https://github.com/kawanet/wayuse/blob/main/docs/container.md#a-server-on-the-host), and what the container and the server each need for it.

## SEE ALSO

- https://github.com/kawanet/wayuse
