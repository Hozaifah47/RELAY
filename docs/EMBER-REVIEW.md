# Ember V3 desktop checks

## Sandboxed measurements

Use the [private X11 instructions](../README.md#verify) with a working Chromium sandbox. The [lifecycle test](../tests/e2e/companion.spec.ts) starts with a disposable profile. With the ordinary package, it indexes one temporary note, requests a digest, checks the review signal, restores and minimizes again, pauses and denies the request, then checks the directory for unexpected writes. The separate acceptance target uses its agent exercise for working, review, pause, completion and blocked events. Both paths check mouse pass-through, focus, mute, motion, restore and teardown.

Use `RELAY_TEST_SUSTAINED=1` to sample each motion setting for 30 seconds. The [memory reader](../tests/e2e/renderer-memory.ts) starts a short, memory-only Chromium trace before and after each interval, reads the overlay renderer's process totals and closes the trace. It keeps no trace file. The readings exclude other processes and reject missing, malformed or zero values. A changed renderer PID fails the interval. CPU sampling starts after the first trace and ends before the second.

The `initialFootprintKiB` and `finalFootprintKiB` fields use Chromium's private footprint in bytes converted to KiB. RSS includes shared pages. The separate Linux private clean and dirty totals can be unavailable when sandboxing protects `smaps_rollup`. Never treat a missing value as zero or compare the two metrics as if they were interchangeable.

The [display test](../tests/e2e/ember-display.spec.ts) starts Electron at 125% scale. It changes the private display from 1600 × 950 to 1280 × 800 and back. The test checks that the visible overlay spans the correct work area, stays at its lower edge, leaves focus alone and disappears on restore. Electron reports one display here. Physical monitor placement and a live scale change still need a multi-monitor Xorg session.

## Ubuntu XWayland shortcut

On 20 December 2026 the local desktop shortcut for the extracted alpha.2 build at `ebe17e2` was configured to use X11 through GNOME's XWayland server. The original AppImage and supplied runtime are unchanged. Native Wayland launches still disable Ember. Only the shortcut selects X11 and sets the X11 environment for the child. Other applications keep their original desktop settings.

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
- [Settings](../src/renderer/CompanionSettings.tsx) uses the existing validated preload and SQLite settings table. The default is Perch on the right with bubbles and trail enabled. Roam moves along the lower edge. Reduced motion or the corresponding system preference holds a still pose. No startup service, tray action or branding change was added. The existing Linux build still reports the default Electron package icon.
- The [worker](../src/core/worker.ts) emits [fixed codes](../src/shared/companion.ts) through the supervisor. The session reports work, actual approval waits, interruption, completion and errors. Team verification, model requests, CLI starts and exits, digest decisions, blocked commands and native permission prompts also report transitions. A ready CLI reports readiness. Only an actual completed task can report completion. The newest event replaces the previous bubble. Short events expire after 4.5 seconds and review or blocked events after 9 seconds. Restore Relay to check pending work.
- The overlay receives fixed messages and preferences through its own one-way preload. It has no Relay bridge, approval action or access to prompts, logs, file paths or credentials. Its supplied runtime uses a sandbox, context isolation and a local content policy. The production resource allowlist in [package.json](../package.json) excludes the demo, generator, preview and tests.
- RELAY pauses renderer polling while hidden. Worker events continue without polling. Perch uses a 125 ms redraw timer and Roam uses 33 ms. Reduced motion schedules no animation loop. Restoring Relay leaves no idle Ember window.

## Reproduction and evidence

Follow [setup and test prerequisites](../README.md#verify). The host desktop used Wayland. A private, authenticated Xvfb display with Fluxbox and xcompmgr provided composited X11 at 1600 × 950. Test tools were unpacked in ignored project storage. No system packages or session settings were changed.

1. `npm run test:ember` passed 10 supplied Node tests and three integration unit tests. These cover the sprite banks and timing, display changes, motion, unsupported sessions, preference validation and rejection of additional private fields.
2. After `npm run build`, run `bash scripts/test-ember-x11.sh`. Repeat with `RELAY_BINARY` set to the absolute path to the packaged `linux-unpacked/relay`. Both runs passed two [desktop scenarios](../tests/e2e/companion.spec.ts). The test used the documented disposable-profile Chromium exception and disabled GPU acceleration. Normal sandbox startup remains unverified on this host.
3. The test changed preferences, reopened Relay, minimized twice and checked the overlay count, focus, pixel alpha and absence of a Relay bridge. A real xdotool click inside the sprite reached the receiver. Changing the corner and mode moved the sprite. Working and review came from the local fixture through the actual broker. Restore during flight removed the overlay. A second minimize, two denials, interrupt and resume exercised pause and completion. A missing CLI produced a blocked event. Muting removed the message, reduced motion held the corner, Off closed the window, re-enabling created one window and quitting while minimized exited cleanly. The regular suite checked the Wayland guard. No authenticated agent was used.
4. `npm run dist:linux -- --config.directories.output=.cache/phase7-package` produced an unpublished AppImage. The unpacked package contained exactly the seven runtime files in the [supplier guide](../Ember-Terminal-v3/ember-companion/README.md#packaging). Every file passed byte comparison with its source. The supplied offline generator retains its original whitespace at line 50. AppImage SHA-256 was `f0f4fdfeeec0ac864daf0e22f9906f03a64422f0b49f25380022cffcf0b4be05`. The packaged checks ran the unpacked executable.

| Renderer sample | Roam RSS | Roam CPU | Reduced RSS | Reduced CPU |
| --- | ---: | ---: | ---: | ---: |
| Development | 115,892 KiB | 0.42% | 112,572 KiB | 0.00% |
| Packaged | 117,464 KiB | 0.50% | 114,400 KiB | 0.00% |

Electron process metrics sampled the Ember renderer alone over 1.5 seconds per mode on an Intel i5-1135G7 with 7,237,200 KiB visible memory. RSS includes shared pages. A zero CPU sample can miss brief work. These samples exclude the GPU, main process and compositor. xcompmgr logged transient X resource warnings during window churn. Both tests verified click delivery and window teardown. Native Ubuntu Xorg with compositing, multiple displays, scaling and sustained load remain Phase 10 checks. Session detection cannot guarantee that an X11 compositor is running. Set Off on a desktop without compositing.
