# Ember V3 desktop checks

## Sandboxed measurements

Use the [private X11 instructions](../README.md#verify) with a working Chromium sandbox. The [lifecycle test](../tests/e2e/companion.spec.ts) starts with a disposable profile. With the ordinary package, it indexes one temporary note, requests a digest, checks the review signal, restores and minimizes again, pauses and denies the request, then checks the directory for unexpected writes. The separate acceptance target uses its agent exercise for working, review, pause, completion and blocked events. Both paths check mouse pass-through, focus, mute, motion, restore and teardown.

Use `RELAY_TEST_SUSTAINED=1` to sample each motion setting for 30 seconds. The [memory reader](../tests/e2e/renderer-memory.ts) starts a short, memory-only Chromium trace before and after each interval, reads the overlay renderer's process totals and closes the trace. It keeps no trace file. The readings exclude other processes and reject missing, malformed or zero values. A changed renderer PID fails the interval. CPU sampling starts after the first trace and ends before the second.

The `initialFootprintKiB` and `finalFootprintKiB` fields use Chromium's private footprint in bytes converted to KiB. RSS includes shared pages. The separate Linux private clean and dirty totals can be unavailable when sandboxing protects `smaps_rollup`. Never treat a missing value as zero or compare the two metrics as if they were interchangeable.

The [display test](../tests/e2e/ember-display.spec.ts) starts Electron at 125% scale. It changes the private display from 1600 × 950 to 1280 × 800 and back. The test checks that the visible overlay spans the correct work area, stays at its lower edge, leaves focus alone and disappears on restore. Electron reports one display here. The Xorg test below covers live scaling and a second virtual output.

## Private Xorg on the laptop

Use this check to measure the packaged renderer directly on the laptop while the normal desktop stays open. The [runner](../scripts/test-ember-x11.sh) starts an Xorg process with an authenticated local display, TCP disabled, an isolated device directory and a [dummy driver configuration](../scripts/xorg-dummy.conf). Fluxbox and xcompmgr run on that display. Temporary profiles and display credentials are removed on exit. The server uses the host CPU and memory. It cannot verify a physical connector, the GPU driver or a GNOME desktop transition.

Use the [desktop prerequisites](../README.md#verify) with Bubblewrap, Ubuntu's `xserver-xorg-core`, `xserver-xorg-video-dummy` and `xsettingsd` packages. The two commands `xsettingsd` and `dump_xsettings` must be on PATH. The server directory defaults to `/usr/lib/xorg`. If using trusted Ubuntu packages extracted locally, set `RELAY_XORG_DIR` to the absolute directory containing both `Xorg` and `modules/drivers/dummy_drv.so`. The tests need working unprivileged Bubblewrap and Chromium sandbox support.

```sh
npm run build
npm run test:ember:xorg
RELAY_BINARY="$PWD/release/linux-unpacked/relay" RELAY_TEST_SUSTAINED=1 npm run test:ember:xorg
```

Use the last command after [packaging](../README.md#linux-packaging). Adjust `RELAY_BINARY` to the sandboxed executable being tested. The Xvfb resize case runs separately with `bash scripts/test-ember-x11.sh`.

The [monitor test](../tests/e2e/ember-display.spec.ts) checks the private server process, display, authority path and dummy output before changing the layout. It waits for RandR and Electron to report a second output, moves RELAY to it, then minimizes. Removing that output must move Ember to the primary work area. The private settings daemon switches the live display from 100% to 200% and back. At each change the test checks the actual Electron scale, the window count, work area alignment, visibility and focus. Restoring RELAY must remove Ember and leave its title bar reachable.

## Physical monitors

This attended check needs a local composited Ubuntu Xorg login, two physical monitors in extended mode, `xdpyinfo`, `xrandr`, system Python 3 with PyGObject and GTK 3 introspection, and readable Linux DRM connector state under `/sys/class/drm`. The [preflight](../tests/e2e/physical-display.ts) checks active outputs and the X11 compositor before launching. Wayland, XWayland, private test servers and unsandboxed runs are ineligible. Some docks and virtual GPU drivers expose different connector names or remove the connector entirely on unplug. Record an unsupported configuration if the check cannot read a disconnected connector.

Note the original layout and scale before starting. Set both displays to 100% and make the display that will stay connected the primary one. Keep the terminal on that display. From a built checkout, run `npm run test:ember:physical`. To check a [packaged build](../README.md#linux-packaging), set `RELAY_BINARY` to its absolute executable path, for example

```sh
RELAY_BINARY="$PWD/release/linux-unpacked/relay" npm run test:ember:physical
```

The [test](../tests/e2e/ember-display.spec.ts) uses a temporary profile, leaves GPU acceleration at its normal setting and moves its own window. It reads the display configuration without changing it. Allow up to 90 seconds per prompt.

1. The window moves to the secondary display and minimizes. Check that Ember is visible at the lower edge without taking focus. Unplug that monitor when prompted. Disabling it in Settings leaves the physical connector attached and cannot satisfy the test.
2. Check Ember on the remaining display. When prompted, use desktop settings to change scaling to 200% and confirm the change. At the next prompt, return to 100% and confirm again. Keep the desktop panel visible if it was visible at the start.
3. The test restores RELAY and checks that the overlay disappears and the title bar is reachable. Reconnect the monitor and restore the original layout and scaling even if the test fails.

Record the tested revision or package checksum, desktop, GPU driver, Chromium compositing status, scale and work area at each step. Electron reports geometry in device-independent pixels. The overlay should span the work area and occupy its bottom 224 units. Report any clipping, flicker or focus change you observe even if the automated checks pass. The private Xorg test uses the same placement checks and disables GPU acceleration. It cannot establish how the physical desktop renders the overlay.

## Ubuntu XWayland shortcut

The local desktop shortcut for the extracted [alpha.15 build](STATUS.md#22-december-2026--antigravity-chat-and-paired-edits) uses X11 through GNOME's XWayland server. The original AppImage and supplied runtime are unchanged. Native Wayland launches still disable Ember. Only the shortcut selects X11 and sets the X11 environment for the child. Other applications keep their original desktop settings.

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


## Mounted alpha.17 on virtual displays

The [mounted package check](STATUS.md#22-december-2026--mounted-alpha17-and-offline-recovery) ran in an offline KVM guest with Xorg 21.1.22, the dummy driver, Fluxbox and xcompmgr. The guest ran the AppImage as a regular user. The [offline check](../scripts/check-offline.mjs) confirmed a read-only FUSE mount and active renderer sandbox. The separate startup check used 125% scale.

With both virtual displays at 100%, the test moved RELAY to the right display and minimized it. It disabled the right output, changed the live scale through the guest's private settings daemon, then restored RELAY. These are the physical pixel measurements from the guest's X server, with coordinates relative to its desktop origin.

| Step | Active display | Overlay width × height | Left, top |
| --- | --- | --- | --- |
| Minimize on right | 1280 × 800 | 1280 × 224 | 1600, 576 |
| Remove right display | 1600 × 950 | 1600 × 224 | 0, 726 |
| Switch to 200% | 1600 × 950 | 1600 × 448 | 0, 502 |
| Return to 100% | 1600 × 950 | 1600 × 224 | 0, 726 |

The lower edge matched the display in each measurement. Restore removed the overlay. The main window returned at (500, 20) with size 1100 × 720. The guest logged transient X11 compositor warnings. The [physical monitor check](#physical-monitors) remains open.
