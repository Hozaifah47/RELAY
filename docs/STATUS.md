# RELAY · alpha.7

## 21 December 2026 · Task history and local inference

Tested main `6f131b7e52203f07826e8b60e43789a5666a5d97` after [consolidating the guides](https://github.com/Hozaifah47/RELAY/commit/1d5a689200799b93b7d2a7bf54b27577bd685970). Every local and remote branch tip at integration was included. This verification record follows the tested code as a documentation change.

**Team → Recent tasks** keeps up to ten delegated task records per workspace across restarts. It records outcomes and reported usage without storing prompts or replies. A failed initial save blocks dispatch. Startup marks unfinished tasks interrupted and never retries them. Revoking a project removes that history. Chat has its own transcript. See [operation](RELAY-CORE.md#following-delegated-work) and [storage](ARCHITECTURE.md#installed-cli-sessions).

### Local model check

On a private display with a disposable profile, the packaged app queried the loopback Ollama catalog. A Qwen 2.5 Coder 3B model replied with a synthetic project name. The 16k configuration recalled it after the model switch. A separate task returned 32 for 15 + 17 while the conversation remained accessible. Both answers and the completed task record survived restart. The harness approved only the local catalog and these local model requests. No personal files, provider credentials or external generation were used.

### Clean checkout

Node 24.24.0, npm 10.9.9, Electron 45.8.1 and SQLite 3.54.1. The clone started and ended clean. Ran `npm ci --prefer-offline --no-audit --no-fund`, reused the matching browser cache and ran `npm run browser:install`. The test copy of Electron used the existing system sandbox helper.

| Check | Result |
| --- | --- |
| `npm test`, `test:workflows`, `test:ember` | 210 unit tests, 14 workflow tests, ten supplied Ember cases and three integration cases passed. Focused suites overlap. |
| `test:cli-local`, `test:antigravity-local` | One installed CLI session test and three isolated sign-in and protocol tests passed. |
| `bench:team`, `bench:og` | Two test worker runs took 189 ms and 159 ms. Both graph sizes passed. With 1,204 nodes the packet used 299 tokens versus 54,695 whole, with 3/3 recall, 10/11 cache hits and 6.31 ms warm median. |
| `RELAY_TEST_CLI=1 npm run verify:foundation` | Runtime, types, lint, formatting, 24 focused tests and 26 desktop cases passed. Four packaging or X11 cases ran separately. |
| `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh` | Four private X11 cases passed, including click-through and 125% display resize. |

## Desktop

`npm run dist:linux` produced an unpublished `Relay-0.1.0-alpha.7.AppImage` of 130,782,882 bytes with SHA-256 `83c662d8ee4a2dc3765aa755a57e86bfecd7bccd0e399e0d3b453115803989a6`. The package scan covered launcher, icon, migrations, notices and demo content. Seven Ember files matched the supplied runtime byte for byte.

The extracted AppRun passed the [standalone check](../README.md#linux-packaging) at 125% scale plus 13 cases with `RELAY_TEST_CLI=1` for clean profiles, Core, providers, companion, display, ObjectGraph, CLI and personal tools. No Chromium web requests or owned TCP/UDP sockets were observed during standalone startup. Sampling can miss brief connections. Xcompmgr logged transient window warnings.

An offline KVM guest used Ubuntu userspace, Linux 7.0.0-48-generic, Xorg 21.1.22, Fluxbox and xcompmgr. A regular user launched the identical AppImage from a read-only FUSE mount. Renderer sandbox checks, standalone startup at 125% scale and six mounted Core, startup and companion cases passed. Minimizing on the secondary virtual display placed Ember at 1280 × 224 +1600 +576. Disconnecting it moved Ember to 1600 × 224 +0 +726 on the primary. Restore removed it.

Six [launcher checks](EMBER-REVIEW.md#ubuntu-xwayland-shortcut) passed on temporary profiles. The trusted desktop shortcut now opens the extracted alpha.7 build. The previous user profile is unchanged. This host lacks libfuse.so.2 and the extraction uses a local symlink to the existing root-owned Chromium sandbox helper.

On the laptop's private X11 test display, 30 seconds of Roam averaged 0.43% CPU for the Ember renderer. Chromium private footprint went from 25,972 to 27,112 KiB. With reduced motion, a separate 30 seconds averaged 0.004% and footprint went from 25,172 to 23,228 KiB. These figures cover only the overlay renderer. They exclude the rest of RELAY and any model server.

## Remaining Phase 10 checks

- Codex 0.179.0 and OpenCode 2.2.7 started isolated sessions and stopped independently. Those sessions have no account or host network. Verify scoped authorization before enabling signed-in tasks.
- Antigravity 1.6.1 previously exposed tools during a text-only diagnostic. The adapter still blocks sends. [Check compatibility](ANTIGRAVITY.md) before seeking fresh authorization for any live prompt.
- This laptop runs Wayland with one internal panel. Physical monitor changes, live scale changes and sustained resource measurements under native composited Ubuntu Xorg remain open. [Roadmap](ROADMAP.md#phase-10).

## History

[Alpha.6 and the first mounted verification](https://github.com/Hozaifah47/RELAY/blob/1d5a689200799b93b7d2a7bf54b27577bd685970/docs/STATUS.md) · [Earlier checkpoints, reviews and reports](https://github.com/Hozaifah47/RELAY/tree/a06f0379d886a1969269f922e5aca30f48102d47/docs). Offline, use `git show 1d5a689:docs/STATUS.md` or `git show a06f037:docs/STATUS.md`. See [working agreement](../AGENTS.md).
