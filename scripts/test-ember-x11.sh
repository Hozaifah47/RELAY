#!/usr/bin/env bash
# Isolate window-manager automation from the user's desktop.
set -eu
for program in Xvfb fluxbox xcompmgr xauth mcookie xdpyinfo wmctrl xdotool import; do
  command -v "$program" >/dev/null || { echo "Missing $program" >&2; exit 1; }
done
temp=$(mktemp -d)
children=()
cleanup() {
  for ((i=${#children[@]}-1; i>=0; i--)); do
    kill "${children[i]}" 2>/dev/null || true
    wait "${children[i]}" || true
  done
  rm -rf -- "$temp"
}
trap cleanup EXIT
export XDG_RUNTIME_DIR="$temp" XAUTHORITY="$temp/auth" XDG_SESSION_TYPE=x11
unset WAYLAND_DISPLAY
export DISPLAY=":$((100+$$%10000))"
touch "$XAUTHORITY"
xauth add "$DISPLAY" . "$(mcookie)"
Xvfb "$DISPLAY" -auth "$XAUTHORITY" -screen 0 1600x950x24 -nolisten tcp +extension Composite &
children+=("$!")
for attempt in {1..50}; do
  kill -0 "${children[0]}"
  if xdpyinfo >/dev/null 2>&1; then break; fi
  sleep .1
done
xdpyinfo >/dev/null
export RELAY_XVFB_PID="${children[0]}"
HOME="$temp" fluxbox -no-slit -no-toolbar -rc "$temp/flux" >"$temp/flux.log" 2>&1 &
children+=("$!")
xcompmgr -n &
children+=("$!")
for attempt in {1..100}; do
  kill -0 "${children[1]}"
  if wmctrl -m >/dev/null 2>&1; then break; fi
  sleep .1
done
wmctrl -m
kill -0 "${children[2]}"
if [[ "${RELAY_TEST_STANDALONE:-0}" == 1 ]]; then
  RELAY_TEST_X11=1 node scripts/check-offline.mjs
fi
if (( $# == 0 )); then set -- companion.spec.ts ember-display.spec.ts; fi
RELAY_TEST_X11=1 node_modules/.bin/playwright test "$@" --output=.cache/ember-results
