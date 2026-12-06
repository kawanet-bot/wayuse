#!/bin/bash
# Clears what a run before left in the container, then runs the scripts of each directory it has for them.
set -eu

# A name order that no locale changes, and no match for a directory with nothing in it.
LC_COLLATE=C # Not exported, so a service keeps the locale the container was given.
shopt -s nullglob

# A socket left from before `docker restart` would pass for a running sway.
rm -rf "${XDG_RUNTIME_DIR:?}"/*

# The services wait for these, so each one runs to its end in turn.
for file in /etc/wayuse/prestart.d/*.sh; do
    echo "prestart: $file" >&2
    bash "$file"
done

# These run beside the services, each left to end on its own.
for file in /etc/wayuse/poststart.d/*.sh; do
    # set +e, so that one which fails is named with its status all the same.
    ( set +e; bash "$file"; echo "poststart: $file exited with $?" >&2 ) &
done

# Each service is a script of its own, so the set of them is what the directories hold.
services=()
for file in /opt/wayuse/service.d/*.sh /etc/wayuse/service.d/*.sh; do
    # supervise.sh takes each command as one string and splits it into words, which a name with a space would not survive.
    case $file in *[[:space:]]*) echo "service: $file is left out, as its name has a space in it" >&2; continue ;; esac
    services+=("bash $file")
done

exec /opt/wayuse/bin/supervise.sh "${services[@]}"
