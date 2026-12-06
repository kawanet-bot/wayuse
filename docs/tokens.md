# Tokens

[@wayuse/server](../packages/server/README.md) takes a JWT signed with Ed25519, and holds the public key alone.
The private key stays with whoever issues the tokens, outside the container.
[wayuse](../packages/wayuse/README.md) makes the key pair and signs the tokens with it.

## THE KEY PAIR

```sh
npx wayuse jwt keygen > .env                # WAYUSE_JWT_PRIVATE_KEY= and WAYUSE_JWT_PUBLIC_KEY=
chmod 600 .env                              # the private key is for its owner alone
npx wayuse jwt public-key --env-file .env   # WAYUSE_JWT_PUBLIC_KEY= again, from the private key
```

`jwt keygen` makes a new pair each time, and tokens signed with an earlier one stop working. Keep `.env` out of version control.
[Profiles](profiles.md#keys) shows a place for the pair outside the project, under `~/.config/wayuse/`.

| Environment variable | Read by | Meaning |
|---|---|---|
| `WAYUSE_JWT_PRIVATE_KEY` | `wayuse jwt sign`, `wayuse jwt public-key` | The key tokens are signed with. |
| `WAYUSE_JWT_PUBLIC_KEY` | @wayuse/server | The key tokens are verified with. |

## A TOKEN

```sh
npx wayuse jwt sign --sub alice --env-file .env               # a JWT for "alice"
npx wayuse jwt sign --sub alice --env-file .env --format env  # the same as a line for an .env file: WAYUSE_JWT=
npx wayuse jwt sign --sub alice --env-file .env --format url  # the same in a link that signs in to the console
```

A token carries `aud`, `sub` and `iat`. It never expires unless it carries `exp`.
`aud` is `wayuse` unless `--aud` names another. It must be `auth.audience` of the image's [configuration](configuration.md#the-items).
`--claim <name>` adds a claim set to true, and `--claim <name>=<value>` one set to a string.

`--env-file <file>` reads the variables of a file, as the option of the same name in Node.js does. The environment wins over it, and of two files the later one.
`--profile <name>` reads `~/.config/wayuse/<name>.env` the same way. [Profiles](profiles.md) has the order the files are read in.

`--format url` prints `<WAYUSE_URL>console/#!?jwt=<JWT>`, a link that signs in to the [console](console.md).
The server is not asked for it. Set `WAYUSE_URL` to where the browser reaches the server.

## THE SERVER

Every API needs `Authorization: Bearer <JWT>`, and answers 401 without a valid one. Only `/ok` and the files of `--htdocs` are open.

The server verifies a token with a public key, which it reads from the environment of the container.
The key is given when the container starts, not when the image is built, so one image serves any number of key pairs:

```sh
set -a; . ./.env; set +a
docker run -e WAYUSE_JWT_PUBLIC_KEY ... my-wayuse
```

In a `docker-compose.yml`, which reads `.env` by itself:

```yaml
services:
  wayuse:
    environment:
      WAYUSE_JWT_PUBLIC_KEY: "${WAYUSE_JWT_PUBLIC_KEY}"
```

The `compose.yml` and `docker-run.sh` of a [build](container.md#docker-compose) pass the public key on this way, and name no private key.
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
