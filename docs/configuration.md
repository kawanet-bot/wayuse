# The configuration

`wayuse.config.ts` defines what an image of [@wayuse/build](../packages/build/README.md) holds.

```ts
import {defineConfig} from "@wayuse/build"

export default defineConfig({
    apps: {
        chrome: {},
    },
    terminal: {
        run: {
            bash: {command: "/usr/bin/bash", description: "Open a Bash shell"},
        },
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

@wayuse/build ships a `wayuse.config.ts` in [samples/quickstart/](../packages/build/samples/quickstart/) that writes out the defaults.
Beside it is a [docker-compose.yml](../packages/build/samples/quickstart/docker-compose.yml) that includes the `compose.yml` of its build.

```sh
cp node_modules/@wayuse/build/samples/quickstart/wayuse.config.ts .
cp node_modules/@wayuse/build/samples/quickstart/docker-compose.yml .
```

The copy of `wayuse.config.ts` is the project's own to edit.
The `docker-compose.yml` works only as a copy: Docker Compose looks for `.env` and `docker/wayuse` beside its file.

A configuration may import the sample instead of a copy, and change a part of it:

```ts
import config from "@wayuse/build/samples/quickstart/wayuse.config.mjs"

config.terminal!.sudo = true

export default config
```

The package has the sample as `.mjs` for this, as Node.js runs no `.ts` under `node_modules`.

## THE ITEMS

Every item may be left out.

| Item | Default | Meaning |
|---|---|---|
| `output.dir` | none | The build directory to write. Required, unless `--dir` gives it. |
| `output.runner` | `"compose"` | What runs the image: `"compose"` for Docker Compose, `"sh"` for the shell scripts, or `"devcontainer"` for an editor that opens a [dev container](container.md#dev-container). A build writes the files of that one alone. |
| `docker.from` | `"ubuntu:26.04"` | The image to build on, as `FROM` of a Dockerfile takes it. [samples/debian-13/](../packages/build/samples/debian-13/) builds on `"debian:trixie"`. Other images are not tested. |
| `docker.ports` | `["127.0.0.1:9580:9580"]` | The ports the host publishes, each as `docker run -p` takes it. The default is the server, for this host alone. |
| `docker.hostname` | the id of the container | The host name in the container, as `docker run --hostname` gives it. Not with `docker.uts`. |
| `docker.uts` | none | `"host"` gives the container the host name of the host, as `docker run --uts=host` does. Not with `docker.hostname`. |
| `docker.shmSize` | enough for the screens | The size of `/dev/shm`, as `docker run --shm-size` gives it. |
| `docker.homeVolume` | `<project>_home_<user>` | The Docker volume name for the user's home, shared by all three runners. |
| `docker.volumes` | none | Paths of the host to bind into the container, each as `docker run -v` takes it, such as `"./data:/data:ro"`. A path that starts with `./` or `../` begins at the directory of the configuration. A path that is missing is made. |
| `docker.mounts` | none | Paths of the host to bind into the container, each as `docker run --mount` takes it, such as `"type=bind,source=./data,target=/data,readonly"`. The paths are the same as of `docker.volumes`. A path that is missing is an error. |
| `devcontainer` | none | Properties of `devcontainer.json`, for `output.runner: "devcontainer"`. Each replaces the one of its name that a build writes. |
| `node.version` | the Node.js that runs `@wayuse/build` | Node.js in the image, as a full version. `"none"` installs none, for an image of `docker.from` that has Node.js, as in [samples/node-26/](../packages/build/samples/node-26/). |
| `apps.chrome` | not installed | Installs Google Chrome, with its HTTP API and authenticated DevTools WebSocket relay. |
| `apps.chrome.channel` | `"stable"` | `"stable"`, `"beta"` or `"unstable"`. |
| `apps.chrome.env` | `{}` | Environment variables for Chrome alone. Baked into the image, so no secrets. |
| `apps.chrome.userAgent` | Chrome's own | Chrome's User-Agent. |
| `apps.chrome.policies` | the two of the [sample](../packages/build/samples/quickstart/wayuse.config.ts) | Chrome's [managed policies](https://chromeenterprise.google/policies/). Given, they replace the defaults. |
| `apps.redir` | not installed | Installs [redir](https://github.com/troglobit/redir), which forwards TCP ports inside the container. |
| `apps.redir.ports` | `{}` | The ports to listen on, each with where it forwards to, such as `{8787: "host.docker.internal:8787"}`. |
| `timezone` | the time zone of the host that builds | IANA time zone of the container. |
| `user.name` | `"wayuse"` | The name of the user the container runs as. Its home is `/home/<name>`. |
| `user.uid` | the uid of the user that builds, or `1000` for one below it | The uid of that user. A directory the host mounts is then that user's in the container too. |
| `screen.outputs` | `1` | The number of screens, from 1 to 8. |
| `screen.width`, `screen.height` | `1280`, `960` | The size a screen has until a client resizes it. |
| `screen.minWidth`, `screen.minHeight` | `768`, `768` | The smallest size a client may resize a screen to. |
| `screen.maxWidth`, `screen.maxHeight` | `1920`, `1920` | The largest size a client may resize a screen to. |
| `packages` | `[]` | Additional apt packages, fonts among them. |
| `auth` | tokens are checked | `false` allows anonymous HTTP access and disables WebSockets. |
| `auth.audience` | `"wayuse"` | The `aud` a token must carry. |
| `console` | in the image | `false` leaves the [console](console.md) out of the image. |
| `console.vars` | `icon` and `title` | What the [console](console.md#icon-and-title)'s pages show as their icon and title. |
| `console.terser` | `true` | Makes the console's scripts small with terser. |
| `console.signIn` | none | Where the [console](console.md#sign-in)'s entry sends a visitor without a token. |
| `terminal` | none | Lets the server run commands in the container, as `wayuse exec` asks. Anyone with a token can then run any command there. |
| `terminal.run` | none | [Named commands](terminal.md#wayuse-run) for the console and `wayuse run`. Each value is an object. |
| `terminal.run.<name>.command` | required | An executable path or a shell command line in the container. |
| `terminal.run.<name>.description` | none | One line shown beside the name. |
| `terminal.sudo` | `false` | `true` lets `wayuse` run any command as root with sudo. Anyone with a token is then root in the container. |
