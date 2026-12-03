#!/bin/bash
# Clears what a run before left in the container, and keeps the given commands running.
# Usage: container-start.sh "<command> [<argument>...]" ...
set -eu

# A socket left from before `docker restart` would pass for a running sway.
rm -rf "${XDG_RUNTIME_DIR:?}"/*

exec /opt/wayuse/bin/supervise.sh "$@"
