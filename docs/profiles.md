# Profiles

A profile is a file of variables that `wayuse` finds by its name.
It keeps the URL and the token of a server out of the project, and switches between servers.

```sh
npx wayuse --profile production status      # reads ~/.config/wayuse/production.env
```

```sh
# ~/.config/wayuse/production.env
WAYUSE_URL=https://wayuse.example.com/
WAYUSE_JWT=...
```

## THE FILE

`--profile <name>` reads `<name>.env` in the directory `wayuse` of the user's configuration directory.
That is `$XDG_CONFIG_HOME/wayuse/`, or `~/.config/wayuse/` without the variable.
The file has the form that `--env-file` reads.

`wayuse` neither makes the file nor checks its mode. A token is for its owner alone.

```sh
mkdir -p ~/.config/wayuse
chmod 700 ~/.config/wayuse
chmod 600 ~/.config/wayuse/production.env
```

## THE OPTION

`--profile` goes before the command. `--env-file` goes before it or after it.

| What sets a variable | Wins over |
|---|---|
| The environment | Every file. |
| `--env-file` | Every profile. |
| `--profile` | A profile named before it. |

A command of another package, such as `build`, gets the file of the profile as its `--env-file`.

A name takes a `/` for a directory under `wayuse`, and may not start with one.
`--env-file` takes a file anywhere.

## THE DEFAULT

Without `--profile` and `--env-file`, `wayuse` reads `default.env` in the same directory, when there is that file.

```sh
npx wayuse status                           # reads ~/.config/wayuse/default.env
npx wayuse --profile production status      # reads production.env alone
npx wayuse status --env-file .env           # reads .env alone
```

A file named on the command line stands in the place of `default.env`, and is not read over it.
The URL and the token are a pair. A token of one server is not sent to the URL of another file.

The environment still wins over `default.env`, as over every file.
A command of another package, such as `build`, reads no `default.env`.

## KEYS

The private key signs tokens, and no other command reads it.
So it may have a file of its own, apart from the tokens that every command reads.
A directory such as `keys/` keeps the two apart.

```
~/.config/wayuse/production.env             WAYUSE_URL and WAYUSE_JWT
~/.config/wayuse/keys/production.env        WAYUSE_JWT_PRIVATE_KEY and WAYUSE_JWT_PUBLIC_KEY
```

```sh
mkdir -p ~/.config/wayuse/keys
chmod 700 ~/.config/wayuse/keys
npx wayuse jwt keygen > ~/.config/wayuse/keys/production.env
npx wayuse --profile keys/production jwt sign --sub alice --format env >> ~/.config/wayuse/production.env
```

Then `~/.config/wayuse/*.env` are the tokens alone, and a copy of them to another machine takes no key along.
`wayuse` knows nothing of `keys/`. Any name does.
