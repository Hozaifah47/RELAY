# RELAY · alpha.8

## 21 December 2026 · Local text tasks through Codex and OpenCode

Tested main `7155f51d92b67389cf88c8f74b98448cb3f10776` includes all branch tips present at integration. GitHub's pull request connector returned 404. A guarded fast-forward preserved history and the remote revision was checked before the clean run. This handoff changes only the status and roadmap.

[Local CLI tasks](RELAY-CORE.md#local-cli-tasks) use a fresh Codex App Server or OpenCode ACP session for each approved text turn. The [worker bridge](ARCHITECTURE.md#installed-cli-sessions) checks the reviewed input and forwards a single request to the selected loopback model. The CLI receives neither a project mount nor account credentials. Separate empty sessions still launch and stop independently.

### Local verification

The installed runtimes were Codex 0.179.0 and OpenCode 2.2.7. The [contracts](../tests/contract/cli-local.test.ts) ran both with a simulated model response. They compared the outgoing model request with the approved text and verified cancellation during startup and generation. A block applied while the CLI was opening prevented any new model request. The [desktop test](../tests/e2e/cli.spec.ts) checked approval refusal, independent stop, review, completion and recent task records. Controls were checked at desktop and narrow widths.

A separate test used the installed local Ollama server on loopback and `qwen2.5-coder:3b`. It ran in development and repeated through the extracted package with temporary profiles. Codex returned 48 for hours in two days and OpenCode returned 120 for minutes in two hours. Each request had a separate review limited to the synthetic task and local destination. Both CLIs used Qwen. No signed-in inference, external model service or project history was involved in these checks.

### Verification from main

Ubuntu x64, Node 24.24.0, npm 10.9.9, Electron 45.8.1 and SQLite 3.54.1. The independent clone used `npm ci --prefer-offline --no-audit --no-fund`, the matching Playwright browser cache and `npm run browser:install`. Temporary Electron and extracted package copies used the existing [system sandbox helper](EMBER-REVIEW.md#ubuntu-xwayland-shortcut). No host security settings changed.

| Checks | Results |
| --- | --- |
| `npm test`, `test:workflows`, `test:tools`, `test:team`, `test:gateway`, `test:og` | 214 unit, 14 workflow, 13 tool, 25 team, 22 gateway and 38 ObjectGraph cases passed. Suites overlap. |
| `test:cli-local`, `test:antigravity-local`, `test:ember` | Three installed CLI contracts, three isolated Antigravity checks and ten supplied plus three integration Ember tests passed. |
| `bench:team`, `bench:og` | Two fixture workers took 222 ms and 202 ms across two runs. With 1,204 nodes the selected packet used 298 tokens versus 54,694 whole. Recall was 3/3 with 10/11 cache hits, a 7.49 ms warm median and 8.07 ms dispatch. |
| `RELAY_TEST_CLI=1 npm run verify:foundation` | Runtime, types, lint, formatting, 24 focused tests, both builds and 26 desktop cases passed. The production-only check and three private X11 cases ran separately. |
| `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh` | Four cases passed, including 125% resize and mouse pass-through. |

The 102-file profile took 1,253 ms to open and 925 ms to reopen. Indexing took 49 ms and search took 37 ms. Process-tree RSS was 889,536 KiB idle and reached 1,114,212 KiB across seven two-worker samples. Shared pages may count more than once. The 1,000-node Yggdrasil view opened in 208 ms with median and p95 focus frame intervals of 16.7 and 16.8 ms.

### Linux package

`npm run dist:linux` produced `Relay-0.1.0-alpha.8.AppImage` locally with 130,786,862 bytes and SHA-256 `5f68fe4e7ca5a97b16ac764c65d1a5d65b801317ac2c1da0e99b9d44254c8eae`. The build verified its launcher, notices, migrations and demo-content exclusions. All seven bundled Ember files matched the supplied runtime.

Using the [package commands](../README.md#linux-packaging) with `RELAY_TEST_CLI=1`, the extracted app passed standalone startup at 125% scale, SQLite and FTS5 checks and 13 desktop cases. The cases covered clean profiles, Core, CLI turns, provider permissions, Ember, display resize, ObjectGraph and personal tools. No Chromium web requests or owned TCP or UDP sockets appeared in the ten standalone samples. Xcompmgr logged transient window warnings.

The identical AppImage ran as a regular user in an offline KVM guest with Ubuntu userspace, Linux 7.0.0-48-generic, Xorg 21.1.22, Fluxbox and xcompmgr. The read-only FUSE mount, renderer security checks, offline startup and six production cases passed. Removing the secondary virtual monitor moved Ember from 1280 × 224 at (1600, 576) to 1600 × 224 at (0, 726). Restoring RELAY removed the overlay.

The separate local launcher `release/desktop-alpha.8/relay-ember` passed six cases with temporary profiles. It depends on the existing system sandbox helper. The installed shortcut still targets alpha.7. The clean checkout ended unchanged. Release output stays outside Git. No stable tag.

### Remaining Phase 10 work

- Signed-in Codex and OpenCode tasks remain blocked. Verify a supported transport that can enforce destination, scope and native approval restrictions before enabling them.
- Antigravity 1.6.1 is still limited to catalog previews after the earlier `tools-enabled` result. The diagnostic approval was used. Any new live request needs a compatible runtime and fresh authorization.
- The laptop still has one Wayland panel. Physical multi-monitor placement, changing scale and sustained resource use on native composited Ubuntu Xorg need a suitable session. Repeat clean main verification after source changes.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md. Continue only the remaining Phase 10 checks from main. Preserve existing profiles, the local CLI route and all permission boundaries. Do not repeat a live request without fresh authorization.” Use low GPT-6.3 Astra effort for routine review and high for the remaining isolation and host work.

---

## Previous checkpoint · alpha.7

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
