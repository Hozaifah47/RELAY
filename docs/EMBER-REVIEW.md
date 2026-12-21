# Ember V3 desktop checks

## Sandboxed measurements

Use the [private X11 instructions](../README.md#verify) with a working Chromium sandbox. The [lifecycle test](../tests/e2e/companion.spec.ts) starts with a disposable profile. With the ordinary package, it indexes one temporary note, requests a digest, checks the review signal, restores and minimizes again, pauses and denies the request, then checks the directory for unexpected writes. The separate acceptance target uses its agent exercise for working, review, pause, completion and blocked events. Both paths check mouse pass-through, focus, mute, motion, restore and teardown.

Use `RELAY_TEST_SUSTAINED=1` to sample each motion setting for 30 seconds. The [memory reader](../tests/e2e/renderer-memory.ts) starts a short, memory-only Chromium trace before and after each interval, reads the overlay renderer's process totals and closes the trace. It keeps no trace file. The readings exclude other processes and reject missing, malformed or zero values. A changed renderer PID fails the interval. CPU sampling starts after the first trace and ends before the second.

The `initialFootprintKiB` and `finalFootprintKiB` fields use Chromium's private footprint in bytes converted to KiB. RSS includes shared pages. The separate Linux private clean and dirty totals can be unavailable when sandboxing protects `smaps_rollup`. Never treat a missing value as zero or compare the two metrics as if they were interchangeable.

The [display test](../tests/e2e/ember-display.spec.ts) starts Electron at 125% scale. It changes the private display from 1600 × 950 to 1280 × 800 and back. The test checks that the visible overlay spans the correct work area, stays at its lower edge, leaves focus alone and disappears on restore. Electron reports one display here. Physical monitor placement and a live scale change still need a multi-monitor Xorg session.

## Ubuntu XWayland shortcut

The local desktop shortcut for the extracted alpha.7 build uses X11 through GNOME's XWayland server. The original AppImage and supplied runtime are unchanged. Native Wayland launches still disable Ember. Only the shortcut selects X11 and sets the X11 environment for the child. Other applications keep their original desktop settings.

To reproduce, place the following executable file named `relay-ember` beside the extracted `squashfs-root` directory. Set the shortcut's Exec entry to its absolute path. The launcher requires a working Chromium sandbox. On the test host the extracted build used the already installed root-owned StageTimer sandbox helper via a local symlink. Removing that helper would affect the shortcut.

```sh
#!/bin/sh
set -eu
app="$(dirname "$(readlink -f "$0")")/squashfs-root/AppRun"
# Only use the X11 backend over a reachable local XWayland server.
case "${XDG_SESSION_TYPE:-}:${DISPLAY:-}" in
  wayland::[0-9]*)
    if LC_ALL=C timeout 2s /usr/bin/xdpyinfo -queryExtensions 2>/dev/null |
        awk '$1=="XWAYLAND"{x=1} $1=="Composite"{c=1} $1=="SHAPE"{s=1} END{exit !(x&&c&&s)}'; then
      unset WAYLAND_DISPLAY
      export XDG_SESSION_TYPE=x11 GDK_BACKEND=x11
      exec "$app" --ozone-platform=x11 "$@"
    fi
    ;;
esac
exec "$app" "$@"
```

The actual XWayland display reported Composite and SHAPE. A sandboxed Playwright launch through this wrapper with a disposable profile verified the X11 window PID, visible transparent Perch canvas, moving Roam sprite and teardown on restore. Launching the trusted shortcut through GNOME and minimizing the new window showed a 1920 × 224 Ember overlay along the bottom edge in the X11 window tree. Restore removed it. The regular window list omitted this overlay. The original packaged tests ran on private X11 with the sandbox enabled. All three passed, including title bar clicks, click-through, permission bubbles and teardown. The 10 supplied tests and three companion unit tests also passed. Native multi-display Xorg verification remains separate.

## Original Xorg integration

Verified 20 December 2026 on Ubuntu 26.04.1 x64 with Electron 45.8.1. See the [packaged capture](screenshots/ember-x11.png). The teal area is a separate test window receiving clicks below Ember. The permission request came from the existing local agent exercise.

## Integration

- [Main](../src/main/index.ts) attaches the [supplied controller](../Ember-Terminal-v3/ember-companion/index.cjs) once. Only a minimized window on Linux X11 can open the overlay. Off, restore and closing Relay destroy it. The controller uses the display work area, skips the taskbar, ignores mouse events and shows without focus.
- [Settings](../src/renderer/CompanionSettings.tsx) uses the existing validated preload and SQLite settings table. The default is Perch on the right with bubbles and trail enabled. Roam moves along the lower edge. Reduced motion or the corresponding system preference holds a still pose. No startup service, tray action or branding change was added.
- The [worker](../src/core/worker.ts) emits [fixed codes](../src/shared/companion.ts) through the supervisor. The session reports work, actual approval waits, interruption, completion and errors. Team verification, model requests, CLI starts and exits, digest decisions, blocked commands and native permission prompts also report transitions. A ready CLI reports readiness. Only an actual completed task can report completion. The newest event replaces the previous bubble. Short events expire after 4.5 seconds and review or blocked events after 9 seconds. Restore Relay to check pending work.
- The overlay receives fixed messages and preferences through its own one-way preload. It has no Relay bridge, approval action or access to prompts, logs, file paths or credentials. Its supplied runtime uses a sandbox, context isolation and a local content policy. The production resource allowlist in [package.json](../package.json) excludes the demo, generator, preview and tests.
- RELAY pauses renderer polling while hidden. Worker events continue without polling. Perch uses a 125 ms redraw timer and Roam uses 33 ms. Reduced motion schedules no animation loop. Restoring Relay leaves no idle Ember window.


See the [current package checks](STATUS.md#desktop) for the mounted AppImage and virtual monitor results.
