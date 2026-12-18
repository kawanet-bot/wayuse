# The container

What [@wayuse/build](../packages/build/README.md) writes, and how its image runs.
The examples are of a project in the directory `myproject`, with the [sample](configuration.md#the-sample) of @wayuse/build copied into it.

## BUILD DIRECTORY

`npx wayuse build` writes the build directory, `docker/wayuse` in the sample. Among its files:

| File | What it is |
|---|---|
| `Dockerfile` | The image. |
| `compose.yml` | The service for [Docker Compose](#docker-compose). Only with `output.runner: "compose"`, the default. |
| `docker-build.sh`, `docker-run.sh` | The image and the container for a host [without Docker Compose](#without-docker-compose). Only with `output.runner: "sh"`. |
| `devcontainer.json` | The container for an editor that opens a [dev container](#dev-container). Only with `output.runner: "devcontainer"`. |
| `rootfs/` | What the image has, laid out as its file system. |
| `rootfs/opt/wayuse/wayuse.config.json` | The resolved configuration. The server reads it, and `GET /wayuse/config` answers with it. |
| `rootfs/opt/wayuse/package.json` | What npm installs into the image. |
| `rootfs/opt/wayuse/service.d/` | One script per process the container keeps running: see [STARTUP](#startup). |
| `rootfs/opt/wayuse/htdocs/console/` | The [console](console.md#files). The server serves `htdocs/` without a token. |

A build writes `rootfs/opt/wayuse/` anew, and its other files over those of the build before.
`rootfs/opt/wayuse/` has a `.gitignore`, so git keeps none of it.
Outside `rootfs/opt/wayuse/`, a file stays when the option that wrote it is removed. Remove it by hand.

The image installs @wayuse/server and the `wayuse` CLI from npm.
The `package.json` that the sample's build writes:

```json
{
  "name": "wayuse-image",
  "private": true,
  "dependencies": {
    "@wayuse/server": "^0.5",
    "html-slim": "^0.5.0",
    "node-pty": "1.2.0-beta.19",
    "wayuse": "^0.5"
  }
}
```

`html-slim` is there for `apps.chrome` alone. `node-pty` is there with `terminal`, for a command in a terminal.

@wayuse/build bundles [noVNC](https://github.com/novnc/noVNC) into the console, as `console/vendor/novnc.js`, for the console's vnc page.
noVNC is under the MPL 2.0. It comes from its own package and is in none of wayuse's, and its notices stay in the bundle.
[xterm.js](https://github.com/xtermjs/xterm.js) goes there the same way, as `console/vendor/xterm.js`, for the console's terminal page. It is under the MIT license.

## STARTUP

One script starts one process, and the directories the container looks in are what it runs:

| Directory | When its `*.sh` run | If one fails |
|---|---|---|
| `/etc/wayuse/prestart.d/` | Before the services, in name order, each to its end. | The container ends. |
| `/etc/wayuse/poststart.d/` | Beside the services, each left to end on its own. | The log names it. |
| `/etc/wayuse/service.d/` | Beside the services, and started again whenever one ends. | It is started again. |
| `/opt/wayuse/service.d/` | The services of the image itself, which a build writes. | It is started again. |

Each runs on every start of the container, as `wayuse`, with the variables the container was given.
A file is run as `bash <file>`, so no mode of its own is needed, and a name that does not end in `.sh` is left alone.
In the two `service.d` directories, a name with a space in it is left alone as well, and the log names it.
The screen is not there yet while `prestart.d` runs, so what needs the screen goes in one of the others.

`/home/wayuse` is a volume that outlives the container, so what a script puts there is there the next time, and a guard of its own is what keeps it from doing the work twice:

```sh
# /etc/wayuse/poststart.d/10-claude.sh
claude --version >/dev/null 2>&1 || curl -fsSL https://claude.ai/install.sh | bash
```

`~/.local/bin` is on the `PATH` of the server and of every command it runs, so what lands there is what `wayuse exec` finds.

A project bakes a script into the image by writing it under the build directory, outside `rootfs/opt/wayuse/`:

```sh
mkdir -p docker/wayuse/rootfs/etc/wayuse/poststart.d
cp 10-claude.sh docker/wayuse/rootfs/etc/wayuse/poststart.d/
npx wayuse build
docker compose up -d --build
```

Or it mounts a directory of its own over one of the three, and builds nothing:

```yaml
services:
  wayuse:
    volumes:
      - "./poststart.d:/etc/wayuse/poststart.d:ro"
```

`docker-run.sh` takes the same as options of `docker run`:

```sh
docker/wayuse/docker-run.sh -v "$PWD/poststart.d:/etc/wayuse/poststart.d:ro"
```

## DOCKER RUN

| `docker run` | Meaning |
|---|---|
| `--shm-size <size>` | sway keeps the screens in `/dev/shm`. The build writes the size they need into `compose.yml` and `docker-run.sh`. |
| `-e WAYUSE_SCREEN_OUTPUTS=<n>` | The number of screens, `HEADLESS-1` and up, from 1 to 8. Default: `screen.outputs`. Given another number, @wayuse/server answers every request with `503`. |
| `-e WAYUSE_JWT_PUBLIC_KEY=<key>` | The key @wayuse/server verifies tokens with. Without it, the server answers every request with `503`, unless the image is built with `auth: false`. |
| `-v <volume>:/home/wayuse` | Keeps the home of `wayuse` when the image is rebuilt. Chrome's profile is in it. |
| `--hostname <name>` or `--uts=host` | Optional. `GET /wayuse/status` then reports that name, or the host's, in place of the container's id. `docker.hostname` or `docker.uts` of the configuration gives it. |

The container runs as the user `wayuse`. In an image built with `terminal.sudo`, that user becomes root with `sudo`.
`user.name` of the configuration gives the user another name. Its home is then `/home/<name>`, where this page says `/home/wayuse`.
Its uid is `user.uid` of the configuration. Where the image of `docker.from` has a user of that name already, the container runs as that one, and a build stops unless its uid is `user.uid`. The default is the uid of the user that builds. On Linux, a directory of that user is then writable in the container when `-v` mounts it. A file the container makes there is that user's on the host.
Its `PATH` starts with `/home/wayuse/.local/bin`. A command installed there is found by `wayuse exec` and by the terminal, and stays in the volume.
The `wayuse` command is on the `PATH` too, as `/usr/local/bin/wayuse`. It reaches the server of the container with no `WAYUSE_URL`, and takes `WAYUSE_JWT` as it does on the host.
It keeps a session D-Bus, sway, wayvnc, Chrome and @wayuse/server running: one that exits is started again.
Each screen has a wayvnc of its own. One that exits is started again alone, and the VNC of the other screens stays connected.
tini is PID 1 in the image, so `--init` is not needed.

| Port | Listener |
|---|---|
| 9580 | @wayuse/server. Publish it with `-p` to reach the container from outside |
| 9222 | Chrome DevTools Protocol, on 127.0.0.1 inside the container |
| 5900 + n | wayvnc for `HEADLESS-n`, on 127.0.0.1 inside the container |

## DOCKER COMPOSE

For the sample, on a host named `myhost`, a build writes this `compose.yml`. Its header comments are left out here:

```yaml
volumes:
  # The home of wayuse outlives the image, with Chrome's profile in it.
  wayuse_home:

services:
  wayuse:
    build:
      context: "."
    hostname: "myhost-wayuse"
    # sway keeps the screens in /dev/shm.
    shm_size: "400m"
    extra_hosts:
      # A server on this host is http://host.docker.internal:<port>/
      - "host.docker.internal:host-gateway"
    ports:
      # From this host alone, the console is http://127.0.0.1:9580/console/
      - "127.0.0.1:9580:9580"
    environment:
      # A value from the shell or from the file of --env-file wins.
      WAYUSE_SCREEN_OUTPUTS: "${WAYUSE_SCREEN_OUTPUTS:-1}"
      WAYUSE_JWT_PUBLIC_KEY: "${WAYUSE_JWT_PUBLIC_KEY:-}"
    volumes:
      - "wayuse_home:/home/wayuse"
```

It gives the container what the [`docker run` table](#docker-run) names.
It passes on the `-e` variables there from the shell or from the file that `--env-file` names, or else the values the image has.
A variable the image does not read is left out, such as the key for an image built with `auth: false`.

The shell takes the public key from the file that `npx wayuse jwt keygen` writes, from where [Profiles](profiles.md#keys) keeps it:

```sh
export "$(grep ^WAYUSE_JWT_PUBLIC_KEY= ~/.config/wayuse/keys/local.env)"
WAYUSE_SCREEN_OUTPUTS=2 docker compose up -d --build
```

The container then has two screens.
Docker Compose also reads an `.env` beside the project's compose file, or the file that `--env-file` names.
Only the public key reaches the container, as `compose.yml` names no private key.

The ports are published as `docker.ports` of the configuration says, each in the form that `docker run -p` takes.
`"0.0.0.0:9580:9580"` publishes the server on every address of the host. A build writes them into `compose.yml` and `docker-run.sh`, and the image stays the same.
`docker.hostname` and `docker.uts` go there the same way.

The service is `wayuse` and the volume is `wayuse_home`. Docker Compose names the rest after the project:

| | In `myproject` |
|---|---|
| Image | `myproject-wayuse` |
| Container | `myproject-wayuse-1` |
| Volume | `myproject_wayuse_home` |

A build writes `compose.yml` again, so a setting of the project's own goes in the project's compose file, under `wayuse`.
Docker Compose merges it into the service of `compose.yml`. A variable written there wins over the shell and the file, and a port is added.
This one publishes the port of `apps.redir` for [Chrome DevTools Protocol](#chrome-devtools-protocol):

```yaml
include:
  - "docker/wayuse/compose.yml"

services:
  wayuse:
    ports:
      - "127.0.0.1:9222:9223"
    environment:
      WAYUSE_SCREEN_OUTPUTS: "2"
```

## WITHOUT DOCKER COMPOSE

[samples/runner-sh/](../packages/build/samples/runner-sh/) sets `output.runner` to `"sh"` to write two scripts without a `compose.yml`:

```ts
output: {dir: "docker/wayuse", runner: "sh"},
```

For the sample in `myproject` with that item, on a host named `myhost`, a build writes this `docker-run.sh`. Its header comments are left out here:

```sh
# A value in the environment wins, such as one that EnvironmentFile= of a systemd unit gives.
export WAYUSE_IMAGE=${WAYUSE_IMAGE:-"myproject-wayuse"}
export WAYUSE_SCREEN_OUTPUTS=${WAYUSE_SCREEN_OUTPUTS:-"1"}
export WAYUSE_JWT_PUBLIC_KEY=${WAYUSE_JWT_PUBLIC_KEY:-""}

# The container gets the variables named here alone, so a private key in the environment stays out.
exec docker run --rm --name myproject-wayuse-1 \
    --shm-size 400m \
    --add-host host.docker.internal:host-gateway \
    -p "127.0.0.1:9580:9580" \
    --hostname "myhost-wayuse" \
    -e WAYUSE_SCREEN_OUTPUTS \
    -e WAYUSE_JWT_PUBLIC_KEY \
    -v myproject_wayuse_home:/home/wayuse \
    "$@" \
    "$WAYUSE_IMAGE"
```

It gives the container what `compose.yml` gives, under the names Docker Compose gives them.
The variables come from the environment, such as from `EnvironmentFile=` of a systemd unit, which takes the file of the keys as it is.

`WAYUSE_IMAGE` gives the image another name. Give the same one to both scripts:

```sh
WAYUSE_IMAGE=my-wayuse docker/wayuse/docker-build.sh
WAYUSE_IMAGE=my-wayuse docker/wayuse/docker-run.sh
```

Their arguments go to `docker build` and `docker run` as options. A variable given with `-e` there wins over the script's:

```sh
docker/wayuse/docker-build.sh --pull
docker/wayuse/docker-run.sh -p 127.0.0.1:9222:9223 -e WAYUSE_SCREEN_OUTPUTS=2
```

To change an option they already give, write a script of the project's own.

## DEV CONTAINER

`output.runner: "devcontainer"` of the configuration has a build write `devcontainer.json`, and no `compose.yml`.
[samples/devcontainer/](../packages/build/samples/devcontainer/) writes it into `.devcontainer`, where an editor looks for it:

```ts
output: {dir: ".devcontainer", runner: "devcontainer"},
```

For that sample, a build writes this `devcontainer.json`. Its header comment is left out here:

```json
{
  "build": {
    "dockerfile": "Dockerfile"
  },
  "overrideCommand": false,
  "remoteUser": "wayuse",
  "runArgs": [
    "--shm-size=400m",
    "--add-host=host.docker.internal:host-gateway"
  ],
  "appPort": [
    "127.0.0.1:9580:9580"
  ],
  "mounts": [
    "source=${localWorkspaceFolderBasename}_wayuse_home,target=/home/wayuse,type=volume"
  ]
}
```

It gives the container what the [`docker run` table](#docker-run) names, but for the public key.
`overrideCommand` keeps the command of the image, which starts the server.
`remoteUser` is the user of the container. An image of `docker.from` may name another, as the images of Dev Containers do.
[samples/devcontainer-debian-13/](../packages/build/samples/devcontainer-debian-13/) builds on one of those, and runs as its user `vscode`.
[samples/devcontainer-node-26/](../packages/build/samples/devcontainer-node-26/) builds on one that has Node.js, and runs as its user `node`.
The volume is named after the folder that is open, as Docker Compose names it after the project.
On Linux, an editor may give the user of the container the uid of the user on the host. The image runs with that uid too.

`devcontainer` of the configuration takes properties of `devcontainer.json`.
Each replaces the whole property of its name that a build writes.
To add an option to `runArgs`, copy the ones the build wrote, and add it to them:

```ts
devcontainer: {
    runArgs: [
        "--shm-size=400m",
        "--add-host=host.docker.internal:host-gateway",
        "--env-file=${localWorkspaceFolder}/.env",
    ],
},
```

That `--env-file` gives the container the public key, from a file in the folder:

```sh
npx wayuse --profile keys/local jwt public-key > .env
```

`--env-file` passes on every line of the file. Keep the private key out of it.
A `--shm-size` copied there no longer follows the size of the screens.

## TEST A SAMPLE

Run the [Samples workflow](../.github/workflows/samples.yml) by hand to build and start each sample in a separate job.
To repeat one job locally, install Docker with Compose, curl and jq. With port 9580 free, run these commands from the repository root.

```sh
npm install
./builder/test-sample.sh runner-sh
```

Use any directory name from [samples/](../packages/build/samples/).
The test image installs the server and CLI from tarballs packed from the checkout. A regular build still installs them from npm.
The script uses a temporary configuration with `auth: false` and omits the terminal in `quickstart`, since a terminal requires authentication.
It checks for a hostname from `GET /wayuse/status` and at least one screen from `GET /slot/`, then removes the container and its home volume.

## CHROME DEVTOOLS PROTOCOL

Chrome listens on 127.0.0.1 inside the container, so `-p 9222:9222` alone reaches nothing.
`apps.redir` forwards another port to it:

```ts
export default defineConfig({
    apps: {
        chrome: {},
        redir: {ports: {9223: "127.0.0.1:9222"}},
    },
})
```

Publish that port to the host's `127.0.0.1` only. The host may give it any number, 9222 included:

```sh
docker run --rm --shm-size 400m -p 127.0.0.1:9580:9580 -p 127.0.0.1:9222:9223 my-wayuse
curl http://127.0.0.1:9222/json/version
```

`docker.ports` of the configuration takes the same two, for `compose.yml` and `docker-run.sh` alike:

```ts
docker: {ports: ["127.0.0.1:9580:9580", "127.0.0.1:9222:9223"]},
```

redir listens on every address of the container, one redir for each port.

A client of the protocol, such as Playwright or Puppeteer, connects to `webSocketDebuggerUrl` of the answer:

```json
{
  "Browser": "Chrome/...",
  "Protocol-Version": "1.3",
  "webSocketDebuggerUrl": "ws://127.0.0.1:9222/devtools/browser/<id>"
}
```

Chrome DevTools Protocol has no authentication, and it passes by the token of @wayuse/server.
Whoever reaches the port drives Chrome, reads its cookies and opens `file://` in the container.

Chrome takes a request whose `Host` header is an IP address or `localhost`, and refuses one with another name:

```sh
curl http://127.0.0.1:9222/json/version    # answered
curl http://localhost:9222/json/version    # answered
curl -H "Host: myhost:9222" http://127.0.0.1:9222/json/version
# Host header is specified and is not an IP address or localhost.
```

`webSocketDebuggerUrl` in the answer has the host and the port of the request.
A host that publishes the port as 9333 gets `ws://127.0.0.1:9333/devtools/browser/<id>`, so a client connects through the same port.

## A SERVER ON THE HOST

A development server on the host, such as `wrangler dev`, is opened in the container as `http://host.docker.internal:<port>/`.
On Linux a container does not reach the host's `127.0.0.1`, so two things are needed.

1. Give the container the host's name, with `docker run --add-host host.docker.internal:host-gateway`. The `compose.yml` and `docker-run.sh` of a build do it.

2. Make the server listen on more than `127.0.0.1`, which is where `wrangler dev`, like most development servers, listens by default:

   ```sh
   npx wrangler dev --ip 0.0.0.0 --port 8787
   ```

Then the page opens and is captured as any other:

```sh
npx wayuse chrome open http://host.docker.internal:8787/
npx wayuse slot capture -o screen.png
```

The address the server on the host listens on decides who reaches it:

| The server on the host listens on | From the container |
|---|---|
| `0.0.0.0` | Reached. The network the host is on reaches it too. |
| the address of Docker's bridge, which `ip -4 addr show docker0` tells, such as `172.17.0.1` | Reached, and by the containers alone. |
| `127.0.0.1` | Not reached: Chrome shows that the connection was refused. |

`apps.redir` gives the page the same server as `http://127.0.0.1:8787/`, where a page is in a secure context:

```ts
export default defineConfig({
    apps: {
        chrome: {},
        redir: {ports: {8787: "host.docker.internal:8787"}},
    },
})
```

```sh
npx wayuse chrome open http://127.0.0.1:8787/
```

redir looks the name up when it starts. Without `--add-host`, it ends at once and the supervisor keeps starting it again. The redirs of the other ports stay.

`docker run --network host` is another way: the container then shares the host's network, `127.0.0.1` included.
Its own ports are then the host's as well: 9580, on every address of the host, and 9222 and 5900 + n.

```sh
docker run --rm --shm-size 400m --network host -e WAYUSE_JWT_PUBLIC_KEY my-wayuse
npx wayuse chrome open http://127.0.0.1:8787/
```
