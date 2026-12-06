#!/bin/bash
# Clears what a run before left in the container, and keeps the services of service.d running.
set -eu

# A name order that no locale changes, and no match for a directory with nothing in it.
export LC_COLLATE=C
shopt -s nullglob

# A socket left from before `docker restart` would pass for a running sway.
rm -rf "${XDG_RUNTIME_DIR:?}"/*

# Each service is a script of its own, so the set of them is what the directory holds.
services=()
for file in /opt/wayuse/service.d/*.sh; do
    services+=("bash $file")
done

exec /opt/wayuse/bin/supervise.sh "${services[@]}"
