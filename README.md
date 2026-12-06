# wayuse

A Wayland screen in a Docker container, shared by humans and AI agents.

Start with the [Quickstart](docs/quickstart.md): a project, a key, a container, and a screen that a command drives.

Three packages, one repository:

- [@wayuse/build](packages/build/README.md): Build the wayuse Docker image.
- [@wayuse/server](packages/server/README.md): The HTTP server that runs inside the wayuse container.
- [wayuse](packages/wayuse/README.md): The API client and CLI for a wayuse container.

More in [docs/](docs/):

- [The configuration](docs/configuration.md): Every item of `wayuse.config.ts`.
- [The console](docs/console.md): The pages an image has for a person.
- [The container](docs/container.md): What a build writes, and how its container runs.
- [Profiles](docs/profiles.md): Where `wayuse --profile` keeps the URL and the token of each server.
- [Tokens](docs/tokens.md): The key pair, what a token carries, and how the server checks it.
- [The terminal](docs/terminal.md): How an image runs a command for `wayuse exec` and the console.

## SEE ALSO

- https://www.npmjs.com/package/@wayuse/build
- https://www.npmjs.com/package/@wayuse/server
- https://www.npmjs.com/package/wayuse
- https://github.com/kawanet/wayuse
