# Phase 10 · Linux acceptance

This review records the earlier Linux candidate. See [current status](STATUS.md) for changes to Core, package checks and desktop acceptance.

## Reproduction

Use the [pinned toolchain](../README.md#run) in a clean checkout on Ubuntu x64. Install dependencies with `npm ci` and install the matching browser with `npm run browser:install`. See the [test prerequisites](../README.md#verify). The optional CLI scenario needs both local installations and Bubblewrap. It creates empty sessions with no account or prompt.

```sh
npm run test:cli-local             # optional, installed Codex and OpenCode
npm run test:antigravity-local     # optional, installed agy
npm run test:workflows
npm test
npm run test:ember
RELAY_TEST_CLI=1 npm run verify:foundation
npm run bench:team
npm run bench:og
bash scripts/test-ember-x11.sh resources.spec.ts -g 'measures first' --repeat-each=3
npm run dist:linux
```

Use the [extraction instructions](../README.md#linux-packaging) to get a unique `$work` directory. For extra isolation on a test machine with Bubblewrap, run the packaged checks on a disposable X11 display without external networking. The checkout and Node installation must be outside the temporary directory hidden by the mount.

```sh
mkdir -p .cache
RELAY_TEST_STANDALONE=1 RELAY_TEST_SUSTAINED=1 \
  RELAY_BINARY="$work/squashfs-root/AppRun" \
  bwrap --unshare-net --ro-bind / / --dev /dev --proc /proc --tmpfs /tmp \
  --ro-bind "$work" "$work" --bind "$PWD/.cache" "$PWD/.cache" -- \
  bash scripts/test-ember-x11.sh companion.spec.ts desktop.spec.ts foundation.spec.ts \
  resources.spec.ts team.spec.ts terminal.spec.ts workflows.spec.ts yggdrasil.spec.ts objectgraph.spec.ts \
  gateway.spec.ts permissions.spec.ts personal.spec.ts \
  --grep-invert 'selects a screenshot|terminal navigation'

RELAY_BINARY="$work/squashfs-root/AppRun" \
  bash scripts/test-ember-x11.sh personal.spec.ts terminal.spec.ts
```

The second command uses a private display with normal host ownership. Two tests need the real root-owned `mawk` and GNOME Calculator executables to reach permission review. An unprivileged Bubblewrap namespace can report owner 65534 for system files. Relay rejects them before the dialog. The two remaining cases in these suites also run in the disconnected group. See the [clean main results](FINAL-VERIFICATION.md#disconnected-package).

The [standalone check](../scripts/check-offline.mjs) uses a new profile at 125% scale and waits for a real window. It checks SQLite integrity, FTS5 and normal exit. It inspects Chromium's startup event log for web URLs and takes ten process-tree TCP and UDP samples 200 ms apart. Sampling can miss a short-lived socket. The separate Playwright phase opens local automation connections and simulates native responses.

On the development host, Chromium rejected the sandbox helper and the image runtime could not load `libfuse.so.2`. Desktop automation used the [disposable test exception](../README.md#verify) with `RELAY_TEST_UNSANDBOXED=1`. Extraction avoids the mount dependency. The shipped launcher has no sandbox exception.

## Findings from development

- A fresh profile tried to fetch Chromium spelling dictionaries. Disabling spellcheck alone still produced a request. Routing dictionary fallback to an unavailable local resource from session creation removed the request in a disconnected namespace.
- The default Linux package added an automatic sandbox bypass. The tracked [launcher](../build/AppRun) now forwards arguments to its sibling executable. A [build check](../scripts/check-package.mjs) extracts the actual image and verifies launcher bytes, desktop command, Relay artwork, migrations and license notices.
- [Memory measurements](../tests/e2e/resources.spec.ts) cover 102 Markdown files and two concurrent local ACP children. First launch uses a new profile. Repeat launch reuses that profile. Timings include automation up to a visible composer, with no forced eviction of operating-system caches. RSS sums can count shared pages repeatedly. An 8 ms sampling interval can miss short peaks.
- Ubuntu 26.04.1, Intel Core i5-1135G7, 7,237,196 KiB visible memory, 1366 × 768 desktop. The private X11 display uses Xvfb, Fluxbox and xcompmgr. Automated launches disable GPU acceleration. Provider timings are fixture measurements.
- The three-run baseline at `5c7cb8a` had median first and repeat launch times of 803 and 492 ms. Median idle process-tree RSS was 720,540 KiB and the median sampled two-worker peak was 937,544 KiB. Median indexing and search took 38 and 26 ms. The profile occupied 1,222,177 bytes.

- At `314f032` the same three-run protocol measured 925 and 590 ms, 725,912 and 943,028 KiB, 33 and 26 ms, and 1,214,022 bytes. The live status reply measured 292 serialized characters against 23,875 for the full search snapshot. Cache budgets and smaller replies did not translate into lower startup time or lower sampled RSS in this run.

## Interface review

The default frame delegated the window buttons to the desktop. The reported close-only layout occurred despite GNOME requesting all three buttons. The cause on Wayland remains unconfirmed. The Linux [title bar](screenshots/title-bar.png) now uses Electron's window controls overlay. CSS reserves the reported bounds and keeps navigation clickable. No renderer command can manipulate arbitrary windows. The [private X11 test](../tests/e2e/companion.spec.ts) clicks Maximize, Restore Down and Minimize, checks that Ember appears, then restores Relay and verifies teardown.

The anti-slop review covered Storage and workers during development. Energy 2, rhythm 2, motion 1. See [1366 × 768](screenshots/resources-1366.png), [1024 × 700](screenshots/resources-1024.png) and [360 × 620](screenshots/resources-360.png). These captures show a disposable workspace with a real pending review. The small window scrolls vertically.

| Checks | Result |
| --- | --- |
| R-02, R-15, R-16, R-28 | The controls name the action and scope. The journal explanation lists what changes and what persists. The sidebar uses singular text for one note. |
| R-03, R-32, R-39 | Keyboard traversal, Space, Enter, high contrast and reduced motion passed. Forced colors retained a three-pixel focus outline. The section fit all three widths without horizontal scrolling. |
| R-17, R-18, R-36, R-38 | The displayed counters come from SQLite and the live caches. A pending digest survived cleanup and restart. The new preference capped a previously saved parallel team at one worker. |
| R-23, R-25, R-33, R-34, R-37, R-40 | The section uses the existing terminal typography, warm palette, CSS Modules and native checkbox. The package icon reuses the Relay mark. Ember remains separate. |
| R-26, R-27, R-35 and C-1 to C-5 | Tab and Shift+Tab retained visible focus. Cleanup announced the journal result. Narrow labels wrapped. The desktop test recorded no renderer errors. |

## Host acceptance still required

Use a supported 8 GB Ubuntu laptop with working Chromium sandbox support, FUSE and a native composited Xorg session. Launch the mounted image with a clean profile and default flags. Repeat the approved digest, denial and restart checks. Follow the [Ember checklist](EMBER-REVIEW.md) on two physical monitors, change scale and primary display, minimize and restore, verify click-through, and record sustained CPU and private memory in both modes. Confirm actual desktop notification behavior only with separate authorization. Keep live accounts, spending and submissions outside these tests. Hold the stable tag until the host checks pass.
