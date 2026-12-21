# Personal chat and project access · alpha.5

On 21 December 2026, all local and fetched branch tips were included in `main` at `8b22857ff28ae7d37b82ffc4a2c51535510ddd31`. This includes code checkpoint `401ce8e`. GitHub's pull-request endpoint returned 404. A guarded fast-forward preserved history and the push was confirmed before testing. This report follows in a documentation-only commit.

## What changed

[Personal chat](RELAY-CORE.md#conversation) opens on startup, even with a selected folder. A personal draft and running reply survived a folder change. The test checked the next outgoing request for earlier personal history and the absence of a private project message. A restart restored both histories separately. Folder revocation returned to Core and cleared the project and sources. The picker remained available in New mission.

The personal model connection, workspace gateway and Autopilot account approvals were tested independently. The repeat approval test allowed a second workspace catalog check and then denied a personal check without another provider call. The production app and the acceptance build have separate entry points. [The blank-profile checks](../tests/e2e/clean.spec.ts) reject seeded histories, exercise commands, example prompts and populated provider catalogs on first launch and reopen.

## Clean main checks

A separate clone of the verified main revision used Node 24.24.0, npm 10.9.9, Electron 45.8.1 and SQLite 3.54.1 on Ubuntu 26.04.1 x64. Ran `npm ci --no-audit --no-fund --prefer-offline`, copied the matching cached Playwright browser into the ignored cache, then ran `npm run browser:install`. The clean checkout stayed unchanged. See the [development prerequisites](../README.md#verify).

| Check | Result |
| --- | --- |
| `npm test`, `test:workflows`, `test:ember` | 192 unit tests, 14 workflow tests, ten supplied Ember cases and three integration cases passed. Some suites overlap. |
| `test:cli-local`, `test:antigravity-local` | The installed Codex and OpenCode sessions started and stopped independently. Antigravity negotiated ACP v1 and refused an unsigned session. The private headless profile also blocked unsigned use. |
| `bench:team`, `bench:og` | Two-child fixture runs took 198 and 164 ms. Both graph sizes passed. At 1,204 nodes the selective packet used 300 tokens versus 54,696 whole, with 3/3 recall, 10/11 cache hits, 6.24 ms warm median and 7.08 ms dispatch. |
| `RELAY_TEST_CLI=1 RELAY_TEST_UNSANDBOXED=1 npm run verify:foundation` | Node and Electron database checks, typing, lint, formatting, 24 focused tests, both builds and 26 desktop cases passed. The production-only and two private X11 cases ran separately. The sandbox exception applied only to disposable development profiles. |
| Sustained Ember | Three private X11 cases passed with the sandbox enabled. Used a temporary Electron copy selected by `ELECTRON_OVERRIDE_DIST_PATH` and the existing system helper described below. Ran `RELAY_TEST_ACCEPTANCE=1 RELAY_TEST_SUSTAINED=1 bash scripts/test-ember-x11.sh companion.spec.ts`. |

On an Intel Core i5-1135G7 with 7,237,200 KiB visible RAM, the automated 102-file profile measured 998 ms first launch, 866 ms repeat launch, 40 ms indexing, 37 ms search and 1,230,502 profile bytes. Process-tree RSS was 886,728 KiB idle and peaked at 1,103,324 KiB across five samples with two fixture workers. Shared pages can be counted repeatedly. See the [method](RELEASE-REVIEW.md). The activity view opened in 73 ms with 14 of 2,001 rows mounted. The 1,000-node Yggdrasil view opened in 207 ms with 16.7 ms median and p95 focus frame intervals.

The private X11 display used Xvfb, Fluxbox and xcompmgr. Over 30 seconds per mode, the Ember renderer measured 0.44% CPU and 128,196 KiB RSS in Roam, then 0.004% CPU and 127,400 KiB RSS with reduced motion. Private-memory readings were unavailable under sandboxing. Transient X resource warnings occurred.

## Linux package

`npm run dist:linux` produced `Relay-0.1.0-alpha.5.AppImage`, 130,782,843 bytes, with publishing disabled. SHA-256 for this build is `284ec18ed4171527cff1347f357b52f2edae847b5efcccd148540a04d6d59bfd`. The archive check verified the launcher, desktop entry, icon, migrations, bundled notices and absence of known demo content. All seven packaged Ember files matched the supplied runtime.

The host has one Wayland display and FUSE 3. With the cached FUSE 2 library scoped to the test process the image mounted, then Chromium refused its sandbox helper and exited with status 133. No sandbox bypass was added. The local extraction uses the existing root-owned helper through a symlink as described in the [launcher notes](EMBER-REVIEW.md#ubuntu-xwayland-shortcut). This dependency is specific to this machine. The original archive, existing profiles and installed alpha.4 desktop shortcut are unchanged.

The original image, checksum and the host-specific `release/desktop-alpha.5/relay-ember` launcher are local and ignored by Git. The [standalone check](../scripts/check-offline.mjs) at 125% scale passed startup, SQLite integrity, FTS5 and clean exit. Chromium recorded no web requests and ten process-tree socket samples found no TCP or UDP sockets. Short-lived sockets can escape sampling. The following 11 sandboxed cases passed against the extraction. Five additional cases passed through the local wrapper on the private display. These tests substitute native dialog responses and do not change the user's profile.

```sh
RELAY_BINARY="$PWD/release/desktop-alpha.5/squashfs-root/AppRun" \
  RELAY_TEST_CLI=1 RELAY_TEST_STANDALONE=1 bash scripts/test-ember-x11.sh \
  clean.spec.ts core.spec.ts provider.spec.ts companion.spec.ts objectgraph.spec.ts \
  cli.spec.ts personal.spec.ts --grep-invert 'X11 desktop passes'
RELAY_BINARY="$PWD/release/desktop-alpha.5/relay-ember" \
  bash scripts/test-ember-x11.sh clean.spec.ts core.spec.ts companion.spec.ts \
  --grep-invert 'X11 desktop passes'
```

## Remaining checks

A compatible native, composited multi-monitor Ubuntu Xorg session, private memory, physical scaling changes and a default sandboxed mounted launch remain open. Model replies used a local server or isolated test CLI. There was no dedicated Antigravity profile for a signed-in reply. Spending, external submissions and native provider tools remain outside this check. No stable release tag.
