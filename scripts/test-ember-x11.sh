#!/usr/bin/env bash
# Isolate window-manager automation from the user's desktop.
set -eu
unset RELAY_XVFB_PID RELAY_XORG_PID
xorg=
server=(Xvfb)
if [[ ${1:-} == --xorg ]]; then
  shift
  server=(bwrap xrandr xsettingsd dump_xsettings)
  xorg=${RELAY_XORG_DIR:-/usr/lib/xorg}
  if [[ ! -x "$xorg/Xorg" || ! -f "$xorg/modules/drivers/dummy_drv.so" ]]; then
    echo "Set RELAY_XORG_DIR to the Xorg directory containing the dummy driver." >&2
    exit 1
  fi
fi
for program in "${server[@]}" fluxbox xcompmgr xauth mcookie xdpyinfo wmctrl xdotool import; do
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
unset WAYLAND_DISPLAY DBUS_SESSION_BUS_ADDRESS
export DISPLAY=":$((100+$$%10000))"
touch "$XAUTHORITY"
xauth add "$DISPLAY" . "$(mcookie)"
if [[ -n $xorg ]]; then
  # X clients connect through the authenticated abstract Unix socket. The
  # server has its own /tmp and cannot access host input devices or VTs.
  bwrap --die-with-parent --unshare-user --uid 0 --gid 0 --unshare-ipc --unshare-pid \
    --clearenv --setenv PATH /usr/bin:/bin --ro-bind /usr /usr \
    --symlink usr/lib /lib --symlink usr/lib64 /lib64 --symlink usr/bin /bin \
    --dev /dev --proc /proc --dir /sys --tmpfs /tmp --dir /run \
    --ro-bind "$xorg" /usr/lib/xorg --ro-bind /etc/X11/xkb /etc/X11/xkb \
    --ro-bind "$PWD/scripts/xorg-dummy.conf" /etc/xorg.conf \
    --ro-bind "$XAUTHORITY" /auth -- /usr/lib/xorg/Xorg "$DISPLAY" -auth /auth \
    -config /etc/xorg.conf -nolisten tcp -noreset -novtswitch -sharevts \
    -extension GLX -logfile /tmp/xorg.log >"$temp/server.log" 2>&1 &
  export RELAY_XORG_PID=$!
else
  Xvfb "$DISPLAY" -auth "$XAUTHORITY" -screen 0 1600x950x24 -nolisten tcp +extension Composite &
  export RELAY_XVFB_PID=$!
fi
children+=("$!")
for attempt in {1..50}; do
  kill -0 "${children[0]}"
  if xdpyinfo >/dev/null 2>&1; then break; fi
  sleep .1
done
xdpyinfo >/dev/null
if [[ -n ${RELAY_XORG_PID:-} ]]; then
  xrandr --listmonitors | grep 'DUMMY0'
  xdpyinfo | grep 'X.Org version'
fi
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
kill -0 "${children[2]}"
