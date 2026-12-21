# Phase 10 verification on 21 December 2026

## Tested revision

Main `0ed69129cdac4ad1ef3efcf0c4d1f6184a85bce4` contains the sandboxed Ember coverage from `e6200be`, the measurement guide from `8af4517` and the [isolated login command](ANTIGRAVITY.md#setup). GitHub's pull request connector returned 404. Before testing, every local and fetched branch tip was checked for inclusion, main was fast-forwarded and pushed, and the remote revision was verified. This report follows separately.

Tests ran from a clean, single-branch clone on Ubuntu 26.04.1 x64 with Node 24.24.0, npm 10.9.9, Electron 45.8.1 and SQLite 3.54.1. The host has an Intel Core i5-1135G7 and 7,237,200 KiB of visible RAM. Ran `npm ci --no-audit --no-fund --prefer-offline`, reused the matching cached Playwright browser and ran `npm run browser:install`. The [previous alpha.5 build](ALPHA5-VERIFICATION.md) remains separate. Use the revision and checksum to identify this test build.

## Authentication and model access

A host login persisted outside the sandbox but could not be reused inside it. Running the official login in the same isolated home and environment as the adapter resolved that difference. A second isolated process recognized the session. On the clean checkout, `npm run test:antigravity-catalog` reported ready and listed eight models. Discovery showed two quota windows. This check reads metadata only.

One separately authorized, text-only attempt with agy 1.6.1 on the earlier `8af4517` code stopped at a policy check. The adapter accepted no verified answer. The available evidence cannot establish the failing field, provider receipt or quota usage. No retry was made. The new stream diagnostics report fixed identifiers to the adapter caller. They preserve the strict model, agent, permission mode and empty tool requirements. Never log raw events or credentials. A new submission needs fresh authorization.

## Clean checkout results

| Command | Evidence |
| --- | --- |
| `npm test`, `npm run test:workflows`, `npm run test:ember` | 203 unit cases, 14 workflow cases, ten supplied companion cases and three integration cases passed. Suites can overlap. |
| `npm run test:cli-local`, `npm run test:antigravity-local` | One installed Codex and OpenCode contract and three Antigravity cases passed. The terminal setup and reuse test used a simulated CLI. Installed Antigravity tests used isolated empty profiles. |
| `npm run bench:team`, `npm run bench:og` | Two local fixture workers finished in 194 and 175 ms across two runs. Both graph sizes passed. With 1,204 nodes, selective delivery used 299 tokens versus 54,695 whole, recalled 3/3 items and had 10/11 cache hits. Warm median was 6.16 ms and dispatch took 6.17 ms. |
| `RELAY_TEST_CLI=1 npm run verify:foundation` | Node and Electron database checks, type checking, lint, formatting, 24 focused tests, both builds and 26 desktop tests passed. One production-only and three X11 cases were reserved for the separate runs. |
| `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh` | All four private X11 cases passed, including display resizing at 125% scale. |

On the 102-file profile, first launch took 1,012 ms and repeat launch took 687 ms. Indexing took 31 ms and search took 25 ms. The profile used 1,230,502 bytes. Process-tree RSS was 891,300 KiB idle and reached 1,115,232 KiB across five two-worker samples. Shared pages may count more than once. The activity view opened in 76 ms with 14 of 2,001 rows mounted. The 1,000-node Yggdrasil view opened in 206 ms. Focus frame intervals measured 16.7 ms at the median and 16.8 ms at p95.

## Packaging and display checks

`npm run dist:linux` produced `Relay-0.1.0-alpha.5.AppImage` locally with 130,782,823 bytes. The packaging check and an independent SHA-256 calculation agreed on `cbbe82621dd9bc225807f030593fc795b17f239df06fc9a8c5f9e771571bfd40`. The launcher, icon, migrations, licenses and demo-content checks passed. All seven packaged Ember files matched the supplied runtime.

**Mounted launch remains blocked.** The cached FUSE 2 library was scoped to one launch in a temporary home on a private display. Chromium rejected the mounted sandbox helper with exit 133. The installed host has FUSE 3. The original image, user profiles and desktop shortcut were left intact. No stable release tag was created.

For the sandboxed checks, a temporary Electron copy selected by `ELECTRON_OVERRIDE_DIST_PATH` and a separate AppImage extraction used the existing root-owned mode 4755 helper at `/usr/lib/stagetimerio/chrome-sandbox` through local symlinks. This machine-specific setup is described in the [launcher notes](EMBER-REVIEW.md#ubuntu-xwayland-shortcut). The original sandbox requirements remain in force.

With `RELAY_BINARY` pointing to the extracted `AppRun`, the packaged check used the following command.

```sh
RELAY_TEST_CLI=1 RELAY_TEST_STANDALONE=1 RELAY_TEST_SUSTAINED=1 \
  bash scripts/test-ember-x11.sh clean.spec.ts core.spec.ts provider.spec.ts \
  companion.spec.ts ember-display.spec.ts objectgraph.spec.ts cli.spec.ts personal.spec.ts
```

The standalone check passed at 125% scale with SQLite, FTS5 and a clean exit. Ten samples showed no Chromium web requests or owned TCP or UDP sockets. All 13 packaged cases passed, including blank profiles, CLI startup, digest review and denial, click-through, restore, teardown, model fixtures and receipt-backed graph views. Transient X resource warnings appeared. The clean checkout had no tracked or untracked changes afterward.

| Ember renderer, 30 seconds per mode | CPU | RSS (KiB) | Chromium private footprint, start → end (KiB) |
| --- | ---: | ---: | ---: |
| Roam | 0.442% | 123,332 | 32,880 → 26,772 |
| Reduced motion | 0.0042% | 118,900 | 25,184 → 23,232 |

The [measurement method](EMBER-REVIEW.md#sandboxed-measurements) uses Chromium memory traces. The separate Linux private clean and dirty counters remained inaccessible. Two samples per run cannot establish long-term memory behavior.

Xvfb, Fluxbox and xcompmgr exercised a 1600 × 950 to 1280 × 800 resize and back at a fixed scale. Electron still reported one display when XRandR exposed two logical monitors. The physical desktop has one Wayland panel. A native composited Xorg run with physical monitors and live scale changes remains open, along with mounted startup on a compatible host.
