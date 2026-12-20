# Phase 10 · Clean main verification

On 20 December 2026, `main` and `origin/main` both pointed to `ebe17e2344a3525af7436ea9453a9b82ff37f687`. All 17 other local branch tips and the corresponding origin branches were ancestors. The last code change was `314f032`. This report follows the tested revision in a documentation-only commit.

**Linux alpha.2 passed offline automation. Native desktop acceptance is open.** The default launch on this host failed. Keep the stable tag on hold.

## Artifact

| Property | Value |
| --- | --- |
| File | `Relay-0.1.0-alpha.2.AppImage` |
| Bytes | 130,877,307 |
| SHA-256 | `1e553c49d93451f471289c57a159f19a12a74a102eca5f8809437b39663cdf5b` |
| Build | Ubuntu 26.04.1 x64, Node 24.24.0, npm 10.9.9, Electron 45.8.1, SQLite 3.54.1 |
| Hardware | Intel Core i5-1135G7, 7,237,196 KiB visible RAM |

The application was built locally with publishing disabled. The hash identifies this build. The earlier candidate has a different hash. The package check verified the launcher, desktop entry, original Relay mark, migrations and notices. All seven [Ember runtime files](../Ember-Terminal-v3/ember-companion/README.md#packaging) matched source byte for byte, including the artwork.

## Procedure and results

A fresh independent clone with a detached checkout of the exact main revision started clean. Ran `npm ci --no-audit --no-fund`, `npm run browser:install` and the [acceptance sequence](RELEASE-REVIEW.md#reproduction) with the private display tools on PATH. Only disposable desktop tests used `RELAY_TEST_UNSANDBOXED=1`. The production launcher contains no bypass.

| Check | Result |
| --- | --- |
| Installed runtimes | Both local contracts passed. Codex and OpenCode opened isolated sessions. Antigravity 1.6.1 negotiated ACP v1 and rejected session creation without credentials. No signed-in model call or native agent action was exercised. |
| Unit, schedules and Ember | 167 unit tests, 14 workflow cases, 10 supplied Ember tests and three companion integration cases passed. Targeted suites overlap the unit run. |
| Foundation | SQLite upgrade, WAL, FTS5, foreign keys and reopen under Node and Electron, type checks, lint, formatting, 24 focused cases, production build and 22 desktop cases passed. Two X11 cases ran separately against the package. |
| Team and ObjectGraph | Both two-child fixture profiles passed in 206 and 187 ms. Both graph sizes passed. The 1,204-node packet delivered 3/3 using 301 tokens against 54,697 whole, with 10/11 cache hits, a 6.42 ms warm median and 6.77 ms dispatch. |
| Interface | 14 of 2,001 events mounted in 61 ms. The 1,000-node view opened in 197 ms. Focus frame intervals were 16.7 ms at the median and 95th percentile. |
| Standalone | A fresh profile at 125% scale opened and closed normally, passed SQLite integrity and FTS5, recorded no Chromium web requests and showed no owned TCP or UDP sockets in ten samples. Short-lived sockets can escape sampling. Playwright opens its own automation connections separately. |

## Resource samples

Three private X11 development runs using 102 notes yielded the following medians. The [baseline](RELEASE-REVIEW.md#findings-from-development) used the same scenario. The first run uses a fresh profile and the second reopens it. OS caches were left intact.

| Metric | Baseline | Clean main |
| --- | ---: | ---: |
| First launch | 803 ms | 947 ms |
| Repeat launch | 492 ms | 621 ms |
| Idle process-tree RSS | 720,540 KiB | 767,100 KiB |
| Sampled two-worker peak RSS | 937,544 KiB | 1,000,384 KiB |
| Index / search | 38 / 26 ms | 35 / 28 ms |
| Profile | 1,222,177 bytes | 1,214,022 bytes |

The runtime response used 292 characters against 23,874 for a full search snapshot. Startup and sampled memory increased in this comparison. System load and shared pages affect the results. The 8 ms sampler can miss peaks. These runs establish no overall speed or memory improvement.

## Disconnected package

The first long-running command ended with SIGTERM after eight passing package cases. The separate rerun checked the image hash and used the same clean checkout and extraction. Of 23 cases, 21 passed with external networking disabled. Two stopped before their expected denial dialogs. The [executable check](../src/core/apps.ts) requires root ownership. Both `/usr/bin/mawk` and `/usr/bin/gnome-calculator` were mode 755 and UID 0 on the host, but appeared as UID 65534 in the unprivileged namespace. Relay correctly refused both. Repeating the personal and terminal suites under the host UID mapping on private X11 passed all four cases, including both affected tests. The local page used a loopback fixture and Calculator launch was denied. The separate disconnected run passed its 21 cases. This covers all 23 unique packaged scenarios across both environments. The suite covered [window controls and Ember](../tests/e2e/companion.spec.ts), permissions, digest review, restart, crash recovery, local tools, teams, schedules, memory and keyboard use. The clone was clean after acceptance. Xcompmgr reported transient X resource warnings during window changes.

| Ember renderer over 30 seconds | CPU | RSS | Private memory at start / end |
| --- | ---: | ---: | ---: |
| Roam | 0.433% | 123,164 KiB | 30,852 / 23,968 KiB |
| Reduced motion | 0.008% | 118,292 KiB | 21,608 / 18,768 KiB |

These samples exclude the compositor, GPU, main process and other renderers. Reduced motion holds a still pose. The test also exercised Perch, click-through, real activity codes, permission waits and overlay disposal. Animated Perch on physical Xorg remains a separate measurement.

## Linux host limits

The host was running GNOME Wayland with FUSE 3. Launching the image directly failed to load `libfuse.so.2`. Unpacking Ubuntu's `libfuse2t64` 2.9.9-9build1 into the ignored cache and setting the library path for the test allowed a real mount. Chromium rejected its sandbox helper on the default launch. The mounted image then passed the standalone check and four desktop and Ember scenarios on a private display with the disposable test exception. No system packages or policies changed.

Repeat [native host acceptance](RELEASE-REVIEW.md#host-acceptance-still-required) with a compatible Chromium sandbox and FUSE, composited Ubuntu Xorg, physical display changes and scaling. Confirm the Linux controls visually on the original Wayland desktop too. The [captured title bar](screenshots/title-bar.png) and click tests cover virtual X11. Ember intentionally stays off on Wayland. Native OS notification delivery and live provider tasks remain unverified.
