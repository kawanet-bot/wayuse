# Tokens

[@wayuse/server](../packages/server/README.md) takes a JWT signed with Ed25519, and holds the public key alone.
The private key stays with whoever issues the tokens, outside the container.
[wayuse](../packages/wayuse/README.md) makes the key pair and signs the tokens with it.

## THE KEY PAIR

```sh
mkdir -p ~/.config/wayuse/keys
npx wayuse jwt keygen > ~/.config/wayuse/keys/local.env  # WAYUSE_JWT_PRIVATE_KEY= and WAYUSE_JWT_PUBLIC_KEY=
chmod -R go-rwx ~/.config/wayuse                         # the private key is for its owner alone
npx wayuse --profile keys/local jwt public-key           # WAYUSE_JWT_PUBLIC_KEY= again, from the private key
```

`--profile keys/local` reads `~/.config/wayuse/keys/local.env`. The pair is then in no directory of a project, and in no version control.
[Profiles](profiles.md#keys) has more on the place. `--env-file <file>` after the command reads a file anywhere else.
`jwt keygen` makes a new pair each time, and tokens signed with an earlier one stop working.

| Environment variable | Read by | Meaning |
|---|---|---|
| `WAYUSE_JWT_PRIVATE_KEY` | `wayuse jwt sign`, `wayuse jwt public-key` | The key tokens are signed with. |
| `WAYUSE_JWT_PUBLIC_KEY` | @wayuse/server | The key tokens are verified with. |

## A TOKEN

```sh
npx wayuse --profile keys/local jwt sign --sub alice               # a JWT for "alice"
npx wayuse --profile keys/local jwt sign --sub alice --format env  # the same as a line for an .env file: WAYUSE_JWT=
npx wayuse --profile keys/local jwt sign --sub alice --format url  # the same in a link that signs in to the console
```

The line of `--format env` goes into a profile of its own, apart from the keys. Every command reads `~/.config/wayuse/default.env` when no option names another:

```sh
npx wayuse --profile keys/local jwt sign --sub alice --format env > ~/.config/wayuse/default.env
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

Every API needs `Authorization: Bearer <JWT>`, and answers 401 without a valid one. Only `/ok` and the files of `--htdocs` are open.

The server verifies a token with a public key, which it reads from the environment of the container.
The key is given when the container starts, not when the image is built, so one image serves any number of key pairs:

```sh
set -a; . ~/.config/wayuse/keys/local.env; set +a
docker run -e WAYUSE_JWT_PUBLIC_KEY ... my-wayuse
```

With Docker Compose, the shell needs the public key alone:

```sh
export "$(grep ^WAYUSE_JWT_PUBLIC_KEY= ~/.config/wayuse/keys/local.env)"
docker compose up -d
```

The `compose.yml` and `docker-run.sh` of a [build](container.md#docker-compose) pass on `WAYUSE_JWT_PUBLIC_KEY` alone, and name no private key.
The private key never goes to the container.

## WITHOUT TOKENS

An image built with `auth: false` asks for no token. Every API is open to whoever reaches the port, and `GET /auth/me` answers `{"me": {}}`. The server says so when it starts.

## OUT OF SERVICE

A key and an image have to agree. Where they do not, the server answers every request with `503` and the reason, `GET /ok` and the console among them.

| The image | The container | The server |
|---|---|---|
| checks tokens | has `WAYUSE_JWT_PUBLIC_KEY` | Serves. |
| checks tokens | has no key | Out of service. |
| built with `auth: false` | has no key | Serves, and asks for no token. |
| built with `auth: false` | has `WAYUSE_JWT_PUBLIC_KEY` | Out of service. |

So is a server whose configuration has `terminal` with `auth: false`, which the build refuses.
