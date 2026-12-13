# Quickstart

A Wayland screen in a Docker container, with Chrome on it, driven from a shell and watched from a browser.
From nothing to a captured screen, in the time the image takes to build.

It needs [Node.js](https://nodejs.org/) 22.18 or later and [Docker](https://docs.docker.com/get-started/get-docker/).

## A PROJECT

```sh
mkdir my-wayuse && cd my-wayuse           # a directory of the project's own
npm init -y                               # a package.json to install into
npm pkg set type=module                   # Node.js reads wayuse.config.ts as an ES module
npm install -D wayuse @wayuse/build       # the CLI, and what writes the build directory
cp node_modules/@wayuse/build/samples/quickstart/wayuse.config.ts .    # the configuration, to start from
cp node_modules/@wayuse/build/samples/quickstart/docker-compose.yml .  # the compose file of the project
```

Every command below runs from that directory.

## A KEY AND A TOKEN

The server in the container takes a JWT signed with Ed25519, and holds the public key alone.
The private key stays on this side, and signs a token for whoever is to reach the server.

The key and the token belong to the user, not to the project, and are made once.
Skip this step where `~/.config/wayuse/keys/local.env` is there already. `jwt keygen` would write a new pair over it.
Where `XDG_CONFIG_HOME` is set, write `$XDG_CONFIG_HOME/wayuse` in the place of `~/.config/wayuse`, here and below.

```sh
mkdir -p ~/.config/wayuse/keys                           # where wayuse looks for both
npx wayuse jwt keygen > ~/.config/wayuse/keys/local.env  # the pair, in a file of its own
# a token for "guest", in the file every wayuse reads when no --profile names another
npx wayuse --profile keys/local jwt sign --sub guest --format env > ~/.config/wayuse/default.env
chmod -R go-rwx ~/.config/wayuse                         # a key and a token are for their owner alone
```

`--profile keys/local` reads `~/.config/wayuse/keys/local.env`, which is where the private key is.
The commands further down carry no token of their own. They find it in `default.env`.
[Profiles](profiles.md) has the rest, including a second server and the order the files are read in.

## THE IMAGE AND THE CONTAINER

```sh
# writes docker/wayuse/Dockerfile, etc. from wayuse.config.ts
npx wayuse build

# takes the public key alone from the file
export "$(grep ^WAYUSE_JWT_PUBLIC_KEY= ~/.config/wayuse/keys/local.env)"

# builds the image and starts the container
docker compose up -d --build
```

The first build installs Chrome, sway and wayvnc, and takes a few minutes. The ones after it are shorter.

The `docker-compose.yml` of the sample includes the `compose.yml` the build writes, which is where the service is.
The `export` line gives the shell the public key, and Docker Compose takes it from there. No key is copied into the project.
`compose.yml` passes on `WAYUSE_JWT_PUBLIC_KEY` and names no private key, so the private one stays out of the container.

[The sample configuration](../packages/build/samples/quickstart/wayuse.config.ts) is the whole image: Chrome and its policies, the fonts, the size of the screen, the time zone, the shell that `wayuse exec` runs.
It writes out the defaults, so every line is one to change or to delete, and [The configuration](configuration.md#the-items) has the table of them.

## THE COMMANDS

```sh
docker compose exec wayuse whoami             # from Docker's own side: the container answers wayuse
npx wayuse exec whoami                        # the same through the server, with the token
npx wayuse chrome open https://example.com/   # a page, filling the screen
npx wayuse chrome eval 'document.title'       # JavaScript in that page
npx wayuse slot capture -o screen.png         # a PNG of the whole screen
npx wayuse status                             # the load and the memory of the host
```

`exec` runs a command because the sample is built with `terminal.shell`. An image without it runs none. [The terminal](terminal.md) has the rest.
[wayuse](../packages/wayuse/README.md#command) has every command, and the same calls from a program.

## THE CONSOLE

```sh
# a link that signs a browser in, with the token in its fragment
npx wayuse --profile keys/local jwt sign --sub guest --format url
```

It prints `http://127.0.0.1:9580/console/#!?jwt=...`. Open that in a browser.

The browser keeps the token from then on, so `http://127.0.0.1:9580/console/` alone is enough afterwards.
The console shows each screen as a picture that refreshes, and behind its tabs a terminal and a page that tries every API.
[The console](console.md) has the pages, and how an image changes their icon, title and style.

## STOPPING

```sh
docker compose down     # stops the container; the image and the home of wayuse stay
docker compose down -v  # the same, and the home goes with it, Chrome's profile included
```

The home of `wayuse` is a Docker volume, so Chrome's profile and whatever is signed in there outlive the container.
A build writes `docker/wayuse/` again each time. To change the image, change the configuration and run the commands of [THE IMAGE AND THE CONTAINER](#the-image-and-the-container) again.
A new shell needs the `export` line again before `docker compose up`. A container started without it has no key, and its server answers every request with `503`.

## WHERE TO GO NEXT

| | |
|---|---|
| [@wayuse/build](../packages/build/README.md) | What builds the image, and how its container is started. |
| [wayuse](../packages/wayuse/README.md) | Every command of the CLI, the API client, and how tokens are made. |
| [@wayuse/server](../packages/server/README.md) | The HTTP API the container answers. |
| [The configuration](configuration.md) | Every item of `wayuse.config.ts`. |
| [The console](console.md) | The pages an image has for a person. |
| [The container](container.md) | What a build writes, and how its container runs, with and without Docker Compose. |
| [Profiles](profiles.md) | Where `wayuse --profile` keeps the URL and the token of each server. |
| [Tokens](tokens.md) | The key pair, what a token carries, and how the server checks it. |
| [The terminal](terminal.md) | How an image runs a command for `wayuse exec` and the console. |
