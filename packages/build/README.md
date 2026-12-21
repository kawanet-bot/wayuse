# @wayuse/build

[![npm version](https://img.shields.io/npm/v/@wayuse/build)](https://www.npmjs.com/package/@wayuse/build)

Generate a Dockerfile and launch files for Docker Compose, shell scripts or Dev Containers.

Follow the [Quickstart](https://github.com/kawanet/wayuse/blob/main/docs/quickstart.md) to start Chrome in a container and capture the screen.

## SYNOPSIS

Choose your browser settings, fonts and time zone in `wayuse.config.ts`.

```ts
import {defineConfig} from "@wayuse/build"

export default defineConfig({
    output: {dir: "docker/wayuse"},
    apps: {
        chrome: {
            channel: "stable",
            env: {LANGUAGE: "ja"},
        },
    },
    timezone: "Asia/Tokyo",
    packages: ["fonts-noto-cjk", "fonts-noto-color-emoji"],
})
```

## CONFIGURATION

Start from [the quickstart sample](samples/quickstart/wayuse.config.ts) or customize your own image.

| Feature | Example |
|---|---|
| Base image | `docker: {from: "debian:trixie"}` |
| Persistent home | `docker: {homeVolume: "myproject_home"}` |
| Host files | `docker: {volumes: ["./downloads:/home/wayuse/Downloads"]}` |
| Screens | `screen: {outputs: 2, width: 1920, height: 1080}` |
| Terminal | `terminal: {run: {bash: {command: "/usr/bin/bash"}}}` |

See the [configuration reference](https://github.com/kawanet/wayuse/blob/main/docs/configuration.md#the-items) for all options and defaults.

## COMMAND

```
Usage: wayuse-build [options]
  -c, --config <file>  the configuration to read (default: wayuse.config.ts, .mjs or .js)
  -d, --dir <dir>      the build directory to write (default: output.dir of the configuration)
  --env-file <file>    read variables from the file, as node --env-file does
  -v, --version        print this package's version
  -h, --help           print this usage
```

Install both packages to use `npx wayuse build`.

```sh
npm install -D wayuse @wayuse/build
npx wayuse build
```

## CONTAINER

Choose a runner with `output.runner`. Each writes its launch files beside the Dockerfile.

| Runner | Files | Sample |
|---|---|---|
| `"compose"` (default) | `compose.yml` | [Docker Compose](samples/quickstart/docker-compose.yml) |
| `"sh"` | `docker-build.sh` and `docker-run.sh` | [Shell scripts](samples/runner-sh/wayuse.config.ts) |
| `"devcontainer"` | `devcontainer.json` | [Dev Container with Node.js](samples/devcontainer-node-26/wayuse.config.ts) |

The [container guide](https://github.com/kawanet/wayuse/blob/main/docs/container.md) covers startup scripts, host networking and Chrome DevTools.

## SEE ALSO

- https://github.com/kawanet/wayuse
