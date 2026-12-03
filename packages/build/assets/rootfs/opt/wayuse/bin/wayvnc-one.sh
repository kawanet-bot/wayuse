#!/bin/bash
# Starts the wayvnc of one output: HEADLESS-n listens on 127.0.0.1:590n.
# Usage: wayvnc-one.sh <n>
set -eu

n=$1

until [ -S "$XDG_RUNTIME_DIR/$WAYLAND_DISPLAY" ]; do sleep 0.2; done

exec wayvnc --socket="$XDG_RUNTIME_DIR/wayvncctl-$n" --output="HEADLESS-$n" 127.0.0.1 "$((5900 + n))"
