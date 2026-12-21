# Global Core and provider checks · alpha.6

On 21 December 2026, main and origin/main agreed at `a06f0379d886a1969269f922e5aca30f48102d47`. This includes [personal chat](RELAY-CORE.md#conversation) at `401ce8e` and the provider checks at `0068a68`. All 28 other local branch tips and their remote counterparts were ancestors. This report and refreshed screenshots follow the tested revision as documentation only.

## Chat and provider boundaries

Personal chat opens without a folder selector, even with a project selected. The [desktop tests](../tests/e2e/core.spec.ts) kept an unfinished personal draft and a streaming answer across a folder change. They checked that a project message stayed out of the next personal prompt and that both histories reopened separately. Personal and project connections need independent activation. The [home](screenshots/personal-home.png) and [narrow view](screenshots/personal-core-360.png) show a fresh profile.

The [Antigravity diagnostic](ANTIGRAVITY.md#verified-surface) on the earlier build reported enabled tools for 1.6.1. That version is limited to catalog previews. On other versions RELAY checks the reported agent, model, review mode and empty tool list before writing the user event. A restricted primary can produce a fresh fallback preview. Changing the destination requires approval. No live prompt was submitted during this verification. Tests used isolated empty CLI profiles, a local server and a test executable.

## Clean checkout

A separate clone started and finished clean. Ran `npm ci --prefer-offline --no-audit --no-fund`, copied the matching browser cache and ran `npm run browser:install`. The test Electron copy used the existing system sandbox helper. See [host prerequisites and earlier limits](https://github.com/Hozaifah47/RELAY/blob/a06f0379d886a1969269f922e5aca30f48102d47/docs/HOST-VERIFICATION.md#packaging-and-display-checks). The toolchain was Node 24.24.0, npm 10.9.9, Electron 45.8.1 and SQLite 3.54.1.

| Check | Result |
| --- | --- |
| `npm test`, `test:workflows`, `test:ember` | 206 unit cases, 14 workflow cases, 10 supplied Ember cases and three integration cases passed. Focused checks overlap. |
| `test:cli-local`, `test:antigravity-local` | One Codex and OpenCode session contract and three Antigravity cases passed. |
| `bench:team`, `bench:og` | Two test worker runs took 188 ms and 168 ms. Both graph sizes passed. At 1,204 nodes retrieval used 300 tokens versus 54,696 whole with 3/3 recall and 10/11 cache hits. Warm median 6.18 ms. |
| `RELAY_TEST_CLI=1 npm run verify:foundation` | SQLite and FTS5 under Node and Electron, types, lint, formatting, 24 focused tests and 26 desktop cases passed. Four production and X11 cases ran separately. |
| `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh` | Four private X11 cases passed, including click-through and display resize at 125% scale. |

## Local package

`npm run dist:linux` produced `Relay-0.1.0-alpha.6.AppImage` with 130,782,725 bytes and SHA-256 `6c159b846d4121e519ed0b2597090afc64ab5cceeac8c7985cb29061345312b2`. The launcher, icon, migrations, notices and demo-content scan passed. Seven Ember files matched the source byte for byte.

The extracted AppRun used the [existing system sandbox helper](EMBER-REVIEW.md#ubuntu-xwayland-shortcut). With `RELAY_BINARY` set to that file, the following check passed standalone startup at 125% scale and 13 packaged cases.

```sh
RELAY_TEST_CLI=1 RELAY_TEST_STANDALONE=1 bash scripts/test-ember-x11.sh \
  clean.spec.ts core.spec.ts provider.spec.ts companion.spec.ts \
  ember-display.spec.ts objectgraph.spec.ts cli.spec.ts personal.spec.ts
```

The standalone run checked SQLite integrity, FTS5 and shutdown. Chromium recorded no web requests and ten samples found no owned TCP or UDP sockets. Sampling can miss brief connections. Xcompmgr emitted transient window warnings.


## Desktop

The trusted desktop shortcut now uses the extracted alpha.6 build through the [XWayland launcher](EMBER-REVIEW.md#ubuntu-xwayland-shortcut). Six launcher tests passed with temporary profiles. The existing user profile was preserved. The extracted build depends on a local link to the existing root-owned Chromium sandbox helper. The host lacks libfuse.so.2.

The same AppImage passed mounted acceptance in an offline KVM guest with Ubuntu userspace, Linux 7.0.0-48-generic, Xorg 21.1.22, virtual displays, Fluxbox and xcompmgr. A regular user ran the standalone check at 125% scale and four packaged startup and companion cases. The executable ran from a read-only FUSE mount. The renderer reported NoNewPrivs 1 and Seccomp 2 with its sandbox enabled.

Minimizing on the secondary 1280 × 800 display put Ember at 1280 × 224 +1600 +576. Disconnecting that display moved Ember to 1600 × 224 +0 +726 on the primary. Restoring RELAY removed it. This verifies virtual display hotplug. Physical Xorg, live scale changes and sustained laptop profiling remain [open](ROADMAP.md#phase-10).

## History

[Earlier checkpoints, reviews and package reports](https://github.com/Hozaifah47/RELAY/tree/a06f0379d886a1969269f922e5aca30f48102d47/docs) are preserved at the tested commit. Offline, run `git show a06f037:docs/STATUS.md` or `git show a06f037:docs/GATEWAY-REVIEW.md`. Continue with the [roadmap](ROADMAP.md) and [working agreement](../AGENTS.md).
