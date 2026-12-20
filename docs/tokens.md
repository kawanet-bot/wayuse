# Tokens

[@wayuse/server](../packages/server/README.md) takes a JWT signed with Ed25519, and holds the public key alone.
The private key stays with whoever issues the tokens, outside the container.
[wayuse](../packages/wayuse/README.md) makes the key pair and signs the tokens with it.

## THE KEY PAIR

```sh
mkdir -p -m 700 ~/.config/wayuse
npx wayuse jwt keygen -o ~/.config/wayuse/sign.env
npx wayuse --profile sign jwt public-key -o ~/.config/wayuse/server.env
```

Keep the pair in `sign.env` and give the server only `server.env`. See [Profiles](profiles.md#keys).
JWT commands refuse to overwrite files. Omit `-o` or use `-o -` for standard output.

| Environment variable | Read by | Meaning |
|---|---|---|
| `WAYUSE_JWT_PRIVATE_KEY` | `wayuse jwt sign`, `wayuse jwt public-key` | The key tokens are signed with. |
| `WAYUSE_JWT_PUBLIC_KEY` | @wayuse/server | The key tokens are verified with. |

## A TOKEN

```sh
npx wayuse --profile sign jwt sign --sub alice               # a JWT for "alice"
npx wayuse --profile sign jwt sign --sub alice --format env  # the same as a line for an .env file: WAYUSE_JWT=
npx wayuse --profile sign jwt sign --sub alice --format url  # the same in a link that signs in to the console
```

The line of `--format env` goes into a profile of its own, apart from the keys. Every command reads `~/.config/wayuse/default.env` when no option names another:

```sh
npx wayuse --profile sign jwt sign --sub alice --format env -o ~/.config/wayuse/default.env
npx wayuse auth me  # the claims, as the server reads them
```

A token carries `aud`, `sub` and `iat`. It never expires unless it carries `exp`.
`aud` is `wayuse` unless `--aud` names another. It must be `auth.audience` of the image's [configuration](configuration.md#the-items).
`--claim <name>` adds a claim set to true, and `--claim <name>=<value>` one set to a string.

`--profile <name>` reads the variables of `~/.config/wayuse/<name>.env`, as `--env-file` of Node.js reads a file. The environment wins over it.
[Profiles](profiles.md) has the order the files are read in.

`--format url` prints `<WAYUSE_URL>console/#!?jwt=<JWT>`, a link that signs in to the [console](console.md).
The server is not asked for it. Set `WAYUSE_URL` to where the browser reaches the server.

## THE SERVER

By default, each HTTP API needs `Authorization: Bearer <JWT>`, and answers 401 without a valid one. Only `/ok` and the files of `--htdocs` are open.

The server verifies a token with a public key, which it reads from the environment of the container.
The key is given when the container starts, not when the image is built, so one image serves any number of key pairs:

```sh
docker run --env-file ~/.config/wayuse/server.env ... my-wayuse
```

With Docker Compose:

```sh
docker compose --env-file ~/.config/wayuse/server.env up -d
```

The `compose.yml` and `docker-run.sh` of a [build](container.md#docker-compose) pass on `WAYUSE_JWT_PUBLIC_KEY` alone, and name no private key.
The private key never goes to the container.

## WITHOUT TOKENS

An image built with `auth: false` opens its HTTP APIs to anyone who reaches the port. `GET /auth/me` answers `{"me": {}}`.
WebSockets and `POST /auth/ticket` are unavailable (404).

## OUT OF SERVICE

A key and an image have to agree. Where they do not, the server answers every request with `503` and the reason, `GET /ok` and the console among them.

| The image | The container | The server |
|---|---|---|
| checks tokens | has `WAYUSE_JWT_PUBLIC_KEY` | Serves. |
| checks tokens | has no key | Out of service. |
| built with `auth: false` | has no key | Serves, and asks for no token. |
| built with `auth: false` | has `WAYUSE_JWT_PUBLIC_KEY` | Out of service. |

So is a server whose configuration has `terminal` with `auth: false`, which the build refuses.
