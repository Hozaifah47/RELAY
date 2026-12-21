# Relay development

## Phase 10 · Provider checks before prompt delivery · 21 December 2026

Tested code `0068a68` on `fix/antigravity-preflight`. [Antigravity 1.6.1](ANTIGRAVITY.md#verified-surface) reported enabled tools during a separately approved diagnostic on the earlier main revision. The prior authorization is consumed. This version supports catalog previews only. Other versions must confirm the expected model, agent, review mode and zero tools before receiving any prompt. No live message was sent during this verification. A blocked primary can offer an eligible alternative for a separate approval.

- `npm test` passed 206 unit tests. The installed CLI contracts, workflows, Ember, both benchmarks and `RELAY_TEST_CLI=1 npm run verify:foundation` passed with 24 focused cases and 26 desktop cases. The four private X11 cases passed via `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh`. The test Electron copy used the existing host Chromium sandbox helper. The new mounted startup check rejects extracted and unsandboxed launches.
- Next, integrate all tested tips on main, repeat acceptance and packaging on a clean checkout and record the exact checksum and desktop launcher. Keep physical display checks separate from virtual display results. No stable tag.

## Isolated sign-in and packaged Ember checks · 21 December 2026

Resume from main. Tested code `0ed6912` includes all earlier branch tips. This handoff changes documentation only. The [Phase 10 record](HOST-VERIFICATION.md) contains commands, exact SHA-256, performance results and remaining limits. The [roadmap](ROADMAP.md#10-optimization-testing-and-distribution) remains open.

- Dedicated [Antigravity sign-in](ANTIGRAVITY.md#setup) persisted across isolated processes. Eight models and two quota windows were discovered. One approved live attempt stopped at a policy check without a verified reply. The authorization was used. Never retry without fresh approval. The new adapter exposes a fixed error code for future diagnosis. Keep the permission checks intact.
- Clean main passed 203 unit tests, local CLI, workflow and Ember suites, both benchmarks, foundation with 26 desktop cases, four private X11 cases, offline standalone startup and 13 packaged cases. Sandboxed Chromium footprint measurements and 125% display resizing passed. The tested extraction depended on the existing system sandbox helper.
- The mounted image exited 133 on this host. Repeat with a supported sandbox setup on a compatible machine. Native Xorg multi-monitor and physical scaling checks still need hardware. No stable tag. The alpha.4 shortcut and prior alpha.5 launcher are unchanged. Lower GPT-6.3 Astra effort to low for review and use high for remaining Phase 10 diagnostics.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/HOST-VERIFICATION.md. Continue only Phase 10 from main. Preserve profiles. Use disposable profiles for testing. Do not repeat the live request without new authorization.”

## Personal chat and model access · 21 December 2026

Tested main `8b22857` includes `401ce8e` from `fix/global-core` and all earlier local and fetched branches. The [alpha.5 record](ALPHA5-VERIFICATION.md) contains commands, limits, benchmarks and the exact checksum. The handoff is documentation only.

- [Core](RELAY-CORE.md) keeps personal history and drafts separate from project chat. Use **Settings → Open project chat** for project history and automatic Yggdrasil context. Personal and workspace connections and repeat account approvals are independent. Existing profiles were left untouched.
- The clean checkout passed 192 unit tests, installed CLI contracts, workflows, Ember, both benchmarks, foundation with 26 desktop cases, three sustained private X11 checks, standalone startup, 11 sandboxed packaged checks and five wrapper cases. Blank profiles stayed empty on reopen. The production archive passed its demo-content scan.
- The local launcher is `release/desktop-alpha.5/relay-ember`. The existing desktop shortcut remains on alpha.4. The mounted image still failed Chromium sandbox startup. This host has one Wayland display. Native multi-monitor Xorg, physical scaling, sandboxed private-memory readings and a signed-in reply with a dedicated Antigravity profile remain open. No stable tag. Use low GPT-6.3 Astra effort for routine review and high for remaining [Phase 10](ROADMAP.md#10-optimization-testing-and-distribution) checks.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ALPHA5-VERIFICATION.md. Continue only the remaining Phase 10 checks from main. Preserve existing profiles and use disposable profiles for acceptance.”

## Clean main and desktop launcher · 21 December 2026

All branch histories through [RELAY Core](RELAY-CORE.md) are included in `f351c17c0f5f9ece3d8bfcf2bc0fbd220b204137` on main. This documentation-only update records the [exact artifact and verification procedure](CORE-VERIFICATION.md). A clean clone passed 189 unit tests, installed CLI checks, workflows, Ember, both benchmarks, foundation with 25 desktop cases, three private X11 cases, packaging, standalone startup and ten sandboxed packaged cases. The new launcher passed four more checks. The trusted shortcut points to alpha.4 and retains the user profile.

No signed-in generation or provider-native tool use was tested. Dedicated Antigravity sign-in, native multi-monitor Ubuntu Xorg, sustained performance and a sandboxed mounted launch remain open. See [Phase 10](ROADMAP.md#10-optimization-testing-and-distribution). Use low GPT-6.3 Astra effort for routine review and high for native acceptance. No stable tag.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/CORE-VERIFICATION.md. Continue the remaining Phase 10 host checks from main. Preserve the existing profile and verify empty startup with a disposable profile.”

## RELAY Core and clean startup · 21 December 2026

Tested code `d281b9d` on `feature/relay-core` includes [Antigravity](ANTIGRAVITY.md) and [RELAY Core](RELAY-CORE.md). [Conversation](screenshots/core-home.png) is the landing view. The shared provider interface supports reviewed text tasks, selectable primary and fallback models, streaming, interruption and bounded worker-visible graph context. Migration 013 preserves local messages and preferences. Normal builds exclude test agents and sample content. Existing user profiles are preserved.

- `npm test` passed 189 tests. Installed CLI and Antigravity contracts, workflows, Ember and both benchmarks passed. `RELAY_TEST_CLI=1 RELAY_TEST_UNSANDBOXED=1 npm run verify:foundation` passed 24 focused tests and 25 desktop cases. Three separately targeted cases covered blank production startup and private X11. All three companion cases passed there. After tightening the build guards, unit, installed CLI, type, lint and formatting checks passed again.
- `npm run dist:linux` verified the alpha.4 archive. After a private window manager startup failure, a fresh X11 display passed standalone offline startup and ten packaged cases using an existing system Chromium helper in the extraction. Test servers and a disposable CLI verified replies. Codex and OpenCode opened empty isolated sessions. Live provider replies, native Xorg and a default sandboxed mounted launch remain open.
- Next, verify every branch is included on main, repeat the complete suite in a clean checkout and record the exact package and shortcut results separately. See the [roadmap](ROADMAP.md#relay-core-and-production-cleanup).

## Antigravity adapter · 21 December 2026

Tested code `8a81981` on `feature/antigravity-agents`. See [setup, files and verification boundaries](ANTIGRAVITY.md). `npm test` passed 183 cases. Both CLI contracts, account metadata, workflows, Ember, both benchmarks and `RELAY_TEST_CLI=1 RELAY_TEST_UNSANDBOXED=1 npm run verify:foundation` passed with 24 desktop cases and two X11-only cases deferred to packaging. The installed CLI listed eight eligible IDs and two quota windows. The successful turn and cancellation used a compiled fixture in Bubblewrap. The dedicated profile and live generations remain unverified. Next, reuse this boundary for RELAY Core.

## Phase 10 · Ember desktop shortcut

20 December 2026 · The local alpha.2 shortcut now selects X11 on the available Ubuntu XWayland display. See the [launcher, checks and limitations](EMBER-REVIEW.md#ubuntu-xwayland-shortcut). The tested package at `ebe17e2` remains unchanged. `npm run test:ember` passed 13 cases. With `RELAY_BINARY` set to the launcher, `bash scripts/test-ember-x11.sh companion.spec.ts` passed three sandboxed cases. Perch, Roam and restoration also passed on the host display using a temporary profile. Physical Xorg checks remain open.

## Phase 10 · Clean main verification, native acceptance pending

On 20 December 2026, `feature/linux-readiness` and all preceding branches were integrated into `main` at `ebe17e2344a3525af7436ea9453a9b82ff37f687`. The tested code ends at `314f032`. The [final verification record](FINAL-VERIFICATION.md) is a separate documentation update. See the [roadmap](ROADMAP.md#10-optimization-testing-and-distribution) and [Linux controls](screenshots/title-bar.png).

- Clean clone, `npm ci`, `npm run browser:install`, both CLI contracts, workflows, Ember, `npm test` (167 passed), `RELAY_TEST_CLI=1 RELAY_TEST_UNSANDBOXED=1 npm run verify:foundation` (22 desktop cases and 24 focused tests), both benchmarks and `npm run dist:linux` passed. Codex and OpenCode opened empty sessions. Antigravity 1.6.1 negotiated ACP and required sign-in in isolation. Authenticated task execution remains blocked.
- The extracted alpha.2 passed the standalone offline check and 21 cases on disconnected X11. All four personal and terminal cases passed with host file ownership, covering 23 unique packaged cases in total. A cache-local FUSE library enabled a mounted run with four passing desktop cases using reduced Chromium isolation. Normal launch is blocked on this host. The [report](FINAL-VERIFICATION.md#artifact) records the exact hash, performance regressions, sustained companion samples and outstanding host checks. No stable tag.

**Resume only the remaining host checks.** Use **low** GPT-6.3 Astra effort for routine review and **high** for Phase 10 native acceptance. In a fresh account, say “Read AGENTS.md, docs/STATUS.md and docs/FINAL-VERIFICATION.md. Resume the remaining Phase 10 checks from main on a compatible Ubuntu Xorg host.”

## Phase 10 · Linux alpha candidate

Verified 20 December 2026 on `feature/linux-readiness` at `314f032`, including [window controls](screenshots/title-bar.png) at `30e8790`, storage, worker and package changes at `0654dd5` and baseline tests at `5c7cb8a`. See the [Linux acceptance procedure and measurements](RELEASE-REVIEW.md) and [roadmap](ROADMAP.md).

- `npm run test:cli-local` opened isolated Codex 0.179.0 and OpenCode 2.2.7 sessions. `npm run test:antigravity-local` verified Antigravity 1.6.1 over ACP v1 and the authentication refusal in a disposable profile. Host sign-in was checked separately. No model turn or project data was sent to a provider.
- `npm run test:workflows` passed 14 cases, `npm test` passed 167 tests and `npm run test:ember` passed 10 supplied and three integration tests. `RELAY_TEST_CLI=1 RELAY_TEST_UNSANDBOXED=1 npm run verify:foundation` passed Node and Electron SQLite checks, types, lint, formatting, 24 overlapping tests, production build and 22 desktop cases. Both X11-specific scenarios passed separately.
- `npm run bench:team` measured 194 and 172 ms. `npm run bench:og` passed both sizes with 3/3 recall in 299 tokens versus 54,695 whole for 1,204 nodes, 10/11 cache hits and a 5.08 ms warm median. The 2,001-event feed mounted 14 rows in 44 ms. Yggdrasil opened 1,000 nodes in 151 ms with a 16.7 ms median focus frame interval.
- `npm run dist:linux` with a private output directory built the unpublished alpha.2 candidate with SHA-256 `c1f1d60f967d763da0f0f5249dff59d71ea2af274e8d0dc0d242969c512fcb55`. The extracted launcher passed standalone startup and nine desktop, foundation, resource and companion cases under disconnected X11. The compositor emitted transient X resource warnings. Chromium isolation was reduced for disposable desktop tests only.
- All earlier local and remote branches are ancestors. Integrate the tested tree into main and repeat acceptance in a clean checkout. Native multi-monitor Ubuntu Xorg, a working Chromium sandbox and a FUSE-mounted launch remain outstanding. No stable tag.

## Phase 9 · Autonomous workflows complete offline

Verified 20 December 2026 on `feature/autonomous-workflows` at `9185782`, after the queue checkpoint `8f90bcd` and Phase 8 handoff `3fb66fa`. See the [workflow review](WORKFLOWS-REVIEW.md), [architecture](ARCHITECTURE.md#scheduled-work), [desktop inbox](screenshots/routines-1366.png) and [roadmap](ROADMAP.md).

- **Tools → Routines** and `/routines` support local reminders, memory checks and reusable fixture team plans. Keep Relay open with the workspace selected. Migration 011 stores the scoped schedule, inbox, unique occurrences and transition history. Each team run waits for fresh review. Unconfirmed effects require inspection. The terminal shows actual outcomes.
- `npm run test:workflows` passed 14 cases including daylight-saving gaps and folds, missed runs, restart, duplicate prevention, cancellation, denial, revocation and crash recovery. A batch of 32 schedules after 5,000 simulated days completed in 23 ms with a 3 ms inbox rebuild. `npm test` passed 161 tests. `npm run test:ember` passed 10 supplied and three integration tests.
- `RELAY_TEST_CLI=1 RELAY_TEST_UNSANDBOXED=1 npm run verify:foundation` passed SQLite 3.54.1 upgrade, WAL, FTS5, foreign keys and reopen under Node 24.24.0 and Electron 45.8.1, type checks, lint, formatting, 23 overlapping tests, production build and 20 desktop cases including isolated CLI sessions. The X11-only case passed separately. `RELAY_TEST_UNSANDBOXED=1 bash scripts/test-ember-x11.sh workflows.spec.ts companion.spec.ts` passed all five private-display checks.
- `npm run bench:team` passed both two-child profiles at 239 and 250 ms. `npm run bench:og` passed both sizes. The 1,204-node graph delivered 3/3 with 296 tokens against 54,692 whole, 10/11 hits and a 7.8 ms warm median.
- `node_modules/.bin/electron-builder --linux AppImage --publish never --config.directories.output=.cache/phase9-package` produced the unpublished alpha AppImage with SHA-256 `07adb1beec0ca3baef8aca38d573134b6714b35896641cd2d3674dbf6e06b436`. Migration 011 and the Luxon license matched source. The first private display failed to report its window manager before launch. Replaced a fixed delay with a bounded readiness check. `RELAY_BINARY="$PWD/.cache/phase9-package/linux-unpacked/relay" RELAY_TEST_UNSANDBOXED=1 bash scripts/test-ember-x11.sh workflows.spec.ts desktop.spec.ts companion.spec.ts` then passed all six cases, including clean-profile digest approval and restart.
- **Limits** · Tests used disposable profiles with reduced Chromium isolation. Native dialogs and OS notification delivery were simulated. The real minimized Ember path ran on private composited X11, with transient X resource warnings. Normal sandbox startup, real notification service, native Xorg and the mounted AppImage remain unverified. Packaging reported the default icon and missing desktop name. No live accounts, provider runs, host services or release tags.

**Paused before [Phase 10](ROADMAP.md#10-optimization-testing-and-distribution).** Lower GPT-6.3 Astra effort to **low** for routine review. Use **high** when authorized to start optimization, testing and distribution. Begin with reproducible baseline measurements and preserve the offline acceptance suite. To resume in another account, open the synchronized repository and say “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md. Continue RELAY with Phase 10 only.”

## Phase 8 · Personal assistant and external tools complete offline

Verified 20 December 2026 on `feature/personal-tools` at `6abb7b3`. The branch includes the Phase 5–7 checkpoints, the tools implementation at `d4c14a0` and the Yggdrasil rename at `c3dd75b`. See the [tool review and evidence](TOOLS-REVIEW.md), [Yggdrasil walkthrough](YGGDRASIL-REVIEW.md) and [roadmap](ROADMAP.md).

- **Tools** now handles selected text, CSV, Markdown and PNG files, verified counts, in-process MCP note comparisons, reviewed Calculator launches and cited static pages. The terminal accepts `/file`, `/read` and `/calculator`. Tool history stores scoped metadata through migration 009. Denial sent zero form requests. The restored launch grant started a disposable test executable. The real Calculator launch was denied. Manual takeover pauses automation on the snapshot and discards the draft on return.
- **F3 → Memory → Yggdrasil** retains the authorized ObjectGraph tree and confirmed delivery behavior. Migration 010 preserves existing map zoom, List mode and filter preferences. Only the original artwork in the supplied reference retains its earlier lettering. The [desktop](screenshots/yggdrasil-1366.png) and [compact](screenshots/yggdrasil-1024.png) captures show the current application.
- `npm run test:tools` passed 13 cases, including a repeat at handoff. `npm test` passed 147 tests. `npm run test:ember` passed 10 supplied tests and three integration tests. `RELAY_TEST_CLI=1 RELAY_TEST_UNSANDBOXED=1 npm run verify:foundation` passed SQLite 3.54.1 upgrade and reopen under Node 24.24.0 and Electron 45.8.1, types, lint, formatting, 23 overlapping tests, production build and 17 desktop cases including isolated CLI launches. The separate X11-only case passed in the package run.
- `npm run bench:og` passed both sizes. The 1,204-node case delivered 3/3 in 297 tokens against 54,693 whole, with 10/11 hits and a 7.72 ms warm median. Two earlier team benchmark failures did not reproduce on either rerun. The final `npm run bench:team` completed both profiles with two children in 194 and 165 ms. The earlier cause is unconfirmed.
- After the production build, `node_modules/.bin/electron-builder --linux AppImage --publish never --config.directories.output=.cache/phase8-yggdrasil` produced an unpublished alpha AppImage with SHA-256 `b958b045073b82494dd8ff4f693961c7ea8a760c6a799b4b8b8e95d244561ac3`. `RELAY_BINARY="$PWD/.cache/phase8-yggdrasil/linux-unpacked/relay" RELAY_TEST_UNSANDBOXED=1 bash scripts/test-ember-x11.sh personal.spec.ts terminal.spec.ts desktop.spec.ts companion.spec.ts objectgraph.spec.ts yggdrasil.spec.ts` passed all 10 cases on the private display. The packaged 1,000-node map opened in 151 ms. One cited local snapshot took 344 ms.
- **Limits** · Desktop tests used disposable profiles with reduced Chromium isolation. Normal sandbox startup, native composited Xorg and the mounted AppImage remain unverified. The private compositor emitted transient X resource warnings. Packaging reported the default icon and missing desktop name. No authenticated services, public page reads or live model calls were tested. Optional connectors follow M5. No release tag was created.

**Paused before [Phase 9](ROADMAP.md#9-autonomous-workflows).** Lower GPT-6.3 Astra effort to **low** for routine review. Use **high** for autonomous workflows once authorized. Begin with the schedule queue, time-zone boundaries and occurrence deduplication. Keep all existing consent and recovery checks.

## Phase 7 · Yggdrasil and Ember V3 complete offline

Verified 20 December 2026 at the Phase 7 checkpoint `1ebd57e`. The tested application commit is `b3bdc50` after the Phase 6 handoff at `5518103`. Integration into main was pending at this checkpoint. Neither GitHub CLI nor a PR connector was available.

- **Settings → Desktop companion** offers Perch, Roam and Off, corner, trail, motion and bubble controls. The [Ember review](EMBER-REVIEW.md) covers the fixed status channel, unchanged artwork, [desktop capture](screenshots/ember-x11.png), packaging and resource measurements. Preferences persist on Wayland while the overlay stays disabled. No branding or host changes were made.
- **F3 → Memory** opens the authorized project map for ObjectGraph folders. The [Yggdrasil review](YGGDRASIL-REVIEW.md) includes both reference sizes, keyboard and source checks, reader and turn switching, denial, revocation and stale context. Only matching confirmed delivery IDs glow. A 1,000-node file opened in 156 ms in one run. Resize took 62–91 ms. Opening 2,001 activity entries took 37 ms with 14 mounted.
- `npm run test:ember` passed 10 supplied tests and three integration tests. `npm run test:og` passed 38 tests. Both `npm run bench:og` cases passed. `npm test` passed 136 tests. `RELAY_TEST_CLI=1 RELAY_TEST_UNSANDBOXED=1 npm run verify:foundation` passed Node 24.24.0 and Electron 45.8.1 with SQLite 3.54.1, migrations and reopen, types, lint, formatting, 22 overlapping tests, build and 15 desktop scenarios including isolated Codex and OpenCode. The separate X11 scenario was skipped there and passed in both development and packaged runs of `bash scripts/test-ember-x11.sh`.
- `npm run dist:linux -- --config.directories.output=.cache/phase7-package` built an unpublished AppImage. Checked the unpacked executable and compared all seven production Ember files with the kit. The existing default Linux package icon remains. The host runs Wayland. Private Xvfb, Fluxbox and xcompmgr checks included actual click-through, approval, completion, interruption, blocked status, restoration in flight and quit while minimized. The compositor logged transient X resource warnings. Native composited Ubuntu Xorg, normal Chromium sandbox startup and sustained resource testing remain open. The sandbox exception was confined to disposable desktop tests. No live accounts or external model calls were used.

- One additional foundation run showed a missing final character in the local echo preview. The unchanged full rerun passed. One of three standalone repeats then timed out during resize. Added an input-value assertion before the existing exact preview check. With the same test-only sandbox exception, `bash scripts/test-ember-x11.sh gateway.spec.ts companion.spec.ts --repeat-each=3` passed 9/9 on the private display. Types, lint and formatting passed again. The cause of the two host-display failures remains unconfirmed.

**Next** — Wait for explicit authorization before [Phase 8](ROADMAP.md#8-personal-assistant-and-external-tools). Start with governed terminal tools. Keep future tool and scheduled task bubbles tied to actual lifecycle transitions. Use GPT-6.3 Astra High for Phase 8 and Low for routine review.

## Phase 6 · Model gateway and managed CLI sessions complete offline

Verified on 19 December 2026 at `3bec5ef` on `feature/model-gateway`, following the Phase 5 handoff at `44aa640`. Resume from the branch tip containing this record. Main integration is pending. No GitHub CLI or PR connector was available. See the [session controls, provider limits, test matrix and screenshots](GATEWAY-REVIEW.md), [adapter notes](ADAPTERS.md) and [roadmap](ROADMAP.md).

- **F2 → Installed CLI sessions** launches new Codex and OpenCode sessions. `npm run test:cli-local` passed with Codex 0.179.0 and OpenCode 2.2.7 together. Verified real session IDs and model selections, independent stop, fresh launch, stale stop protection and stop during startup. Bubblewrap isolates the CLI processes. OpenCode needs private loopback. The command sandbox blocked namespace creation, so the installed test ran outside it with the CLI isolation intact.
- **F2 → Model gateway** defaults to local echo. Preview and approve one exact message. The signed-out public destinations have separate metadata and submission reviews. `npm run test:catalog` passed two public deployment and endpoint metadata checks with GET only. `npm run test:gateway` passed 22 deterministic tests including missing credentials, zero quota, 429, cancellation, expiry, provider switching and prohibited fallback. Migration 008 keeps content-free receipts. No model result triggers Yggdrasil.
- `npm test` passed 130 tests including CLI policy and gateway cases. `RELAY_TEST_CLI=1 RELAY_TEST_UNSANDBOXED=1 npm run verify:foundation` passed Node 24.24.0 and Electron 45.8.1 SQLite 3.54.1 migration and reopen, TypeScript, lint, formatting, 22 overlapping tests, production build and 12 desktop scenarios. Fixed closed-section overflow. One parent command exited 143 after all scenarios passed. The standalone rerun exited 0 with 51.9 seconds of Playwright time. Native dialogs were stubbed. The Chromium exception reduced isolation for the disposable test profile. Normal sandbox startup and a new distribution build remain unverified.
- `npm run test:team` and both `npm run bench:team` cases passed. Two simultaneous fixture children took 482 ms with 96,056 KiB peak sampled child RSS for matching profiles and 394 ms with 95,184 KiB for mixed profiles. `npm run bench:og` passed both cases. The large selection delivered 3/3 required items in 298 tokens against 54,694 whole, with 10/11 cache hits and a 7.04 ms warm median. The tiny whole frame took 104 tokens against 122 selective. These are local observations during testing.
- **Limits** · The desktop controls isolated new processes only. Existing terminal sessions, authenticated task execution, native provider tools and project mounts are unavailable. Solo and Team turns still use fixtures. No personal profile, external generation, paid request, deployment or host setting change was used. The public operators' remaining quota, actual inference responses and retention are unverified. This alpha has no release tag.

**Paused before Phase 7.** Use GPT-6.3 Astra **low** for routine review and **high** for Interactive Yggdrasil when authorized. Start from the UI reference and existing authorized ObjectGraph retrieval and confirmed context receipt IDs. Keep model and CLI status separate from memory delivery.

## Phase 5 · Multi-agent orchestration complete offline

Verified on 19 December 2026 at `b447831` on `feature/mission-orchestration`. Resume from the branch tip containing this handoff. Integration into main remains pending. GitHub CLI and a PR connector were unavailable. See the [team guide, acceptance record, screenshots and benchmarks](TEAM-REVIEW.md), [roadmap](ROADMAP.md) and [adapter notes](ADAPTERS.md).

- Added scoped DAGs, five routes, two total active slots by default, leased attempts, bounded retries and repairs, directed delivery, correction, handoff and cancellation. Text missions stage new files. Native one-file review, conflict checks, protected rollback and recovery guard the selected destination. Prior OrpheTune checkpoints remain test-only.
- `npm run test:team` passed 25 tests. Both OpenCode-only and mixed ACP fixtures reproduced the failed backward seek, repaired playback and unchanged layout. Checkpoints survived restart. `npm test` passed 105 tests including the team subset. The command sandbox denied detached children and loopback, so the fixture suites ran outside it with disposable data.
- `RELAY_TEST_UNSANDBOXED=1 npm run verify:foundation` passed SQLite 3.54.1 upgrade and reopen under Node 24.24.0 and Electron 45.8.1, TypeScript, ESLint, Prettier, 22 overlapping tests, the production build and 10 desktop scenarios in 38.2 seconds of Playwright time. The native dialogs were stubbed. The test-only Chromium exception reduces isolation. Normal sandbox startup and a new distribution package remain unverified. No production sandbox or host settings changed.
- `npm run bench:team` observed two simultaneous ACP children in both cases. Same-profile and mixed runs took 194 and 167 ms with peak sampled child RSS of 95,432 and 97,292 KiB. `npm run bench:og` passed both cases. The large document delivered all three required items in 297 tokens against 54,693 for the whole frame, with 10 of 11 previews reused and a 4.06 ms warm median. The tiny whole frame used 100 tokens against 118 for selective delivery.
- Only bundled local ACP fixtures ran. No authenticated account, live ACP negotiation, external provider destination, paid call, provider-native tool or deployment was tested. Arbitrary patch merges remain unsupported. Existing target files block creation. Interrupted file effects need manual inspection. This alpha has no release tag.

**Paused before Phase 6.** Use GPT-6.3 Astra **low** for routine review and **high** for the model gateway and free-tier provider integration when authorized. Begin with the model-only interface and deterministic transport tests. Keep paid fallback and unapproved destinations blocked.

## Phase 4 · Codex integration and permissions complete offline

Verified on 19 December 2026 at `f8e257d` on `feature/codex-permissions`. See the [acceptance matrix, recovery guide and UI review](CODEX-REVIEW.md) and [roadmap](ROADMAP.md).

- `npm test` passed all 84 unit tests. `RELAY_TEST_UNSANDBOXED=1 npm run verify:foundation` passed the SQLite 3.54.1 upgrade and reopen under Node 24.24.0 and Electron 45.8.1, type checking, ESLint, formatting, 22 overlapping Foundation tests, the production build and eight Electron scenarios in 36.0 seconds of Playwright time.
- `npm run test:codex-local` verified installed Codex 0.179.0 metadata with filesystem and network restrictions. The disposable profile was signed out and listed 12 visible models. No host account, paid API, external submission, provider-native tool or live turn was tested. Only the local fixture can run turns. The probe stores no app credentials.
- `npm run bench:og` passed both delivery cases. The large document delivered all three expected pieces of evidence in 298 tokens against 54,694 for the normalized whole frame. Ten of eleven previews reused the assembly. The warm median was 11.09 ms and dispatch took 12.1 ms. The tiny document used 105 tokens against 123 for the selective version. Tests ran alongside the unit suite.
- Electron used disposable profiles and the test-only Chromium exception documented below. It reduces test isolation. No production sandbox or host settings changed. Normal sandbox startup and an updated distribution package remain unverified. This alpha checkpoint has no release tag.

**Paused before Phase 5.** Lower GPT-6.3 Astra effort to **low** for routine review. Use **`xhigh`** for multi-agent scheduling and recovery when Phase 5 is authorized.

## Phase 3 · Memory engine and ObjectGraph complete

Verified on 19 December 2026 at `402221c` on `feature/memory-engine`. See the [compatibility matrix, walkthrough and measurements](OBJECTGRAPH.md) and [interface review](MEMORY-REVIEW.md).

- The playback worker received timing-contract, audio-clock and seek-behavior in that order. The backward-seek warning survived dense disclosure. Neither theme nor the reviewer marker appeared in the delivered frame. The inspector separately exposes permitted typed links.
- Migration 006, note-only upgrade permissions, review grants, source checks, cache isolation, failed acknowledgments, consent, restart, rebuild and durable exclusions have regression coverage. File edits and ignore-rule changes cleared open evidence. Original fixture bytes remained unchanged.
- `npm test` passed 72 tests, including all 38 in `npm run test:og`. Both `npm run bench:og` cases passed. The 1,204-node case used 298 total tokens against 54,694 for the normalized whole frame. All three evidence checks passed and 10 of 11 previews reused the assembly. The tiny document used 103 tokens versus 121 for its selective alternative.
- `RELAY_TEST_UNSANDBOXED=1 npm run verify:foundation` passed SQLite upgrade and reopen under Node 24.24.0 and Electron 45.8.1, type checking, ESLint, formatting, the 22-test Foundation subset, the production build and seven desktop scenarios in 24.9 seconds of Playwright time. Both runtimes reported SQLite 3.54.1. `npm ls --all` passed and `npm audit` reported zero findings.
- On Ubuntu 26.04.1 the default Electron launch stopped at the Chromium SUID helper ownership and mode check. The test-only exception reduces isolation. No host permissions or production sandbox defaults changed. Tests used temporary profiles, stubbed native picker and consent responses, real SQLite, real files and a local message channel. No live provider or authenticated agent was tested.
- The terminal list uses receipt-backed checkmarks. The interactive canvas and synchronized Yggdrasil actions remain in Phase 7. The current reader is local to the utility process. Graph inputs remain disabled for external agents. This alpha checkpoint has no release tag.

The Phase 3 checkpoint preceded work on Codex integration and permissions.

## Phase 2 · Core interface complete

Checked on 19 December 2026 at `2b7d40f`. See the [interface review](INTERFACE-REVIEW.md), [1366 × 768 capture](screenshots/missions-1366.png), [1024 × 700 capture](screenshots/missions-1024.png) and [360 × 620 capture](screenshots/missions-360.png).

- The terminal, inspector, resize handle, command list and dock share the existing approval and snapshot APIs. Project settings survive restart. Prompt edits survive navigation within a project and clear when switching projects.
- `npm ci`, `npm ls --all`, `npm audit`, `npm test` and `RELAY_TEST_UNSANDBOXED=1 npm run verify:foundation` passed. The audit returned zero findings. All 53 unit tests and six Electron scenarios passed. The Foundation subset includes 22 of the 53 unit tests. The final accessibility rerun also passed type checking, ESLint, formatting, build and six Electron tests.
- The clean install's first launch took 14,952 ms. A repeat took 1,178 ms and its restarts took 730 and 745 ms. These measure test launch through prompt visibility and include Playwright overhead. The first result was an outlier of unknown cause. Investigate cold launches in Phase 10. Opening 2,001 events took 52 and 44 ms in the two runs, with 14 rows mounted. Measurements used the same Ubuntu hardware and test-only sandbox exception documented below.
- The native folder picker was stubbed. A mocked denial prevented a real calculator launch. Agent and team work used local fixtures. The previous packaging check applies to Phase 1. Normal sandboxed launch remains unverified on this host.
- Memory displays authorized sources. The process shortcut reports no confirmed delivery. ObjectGraph indexing, dispatch and receipts belong to Phase 3. The interactive Yggdrasil belongs to Phase 7.

The [roadmap](ROADMAP.md) records the effort recommendations for each phase.

## Phase 1 · Foundation complete

The [roadmap](ROADMAP.md) defines the ten phases and their exit checks. Foundation builds on the existing offline, adapter, team, tool and parser checkpoints. The tested code is at `44b1e45` on `feature/foundation`. The original milestone records below distinguish local exercises from live integrations.

### Verification on 19 December 2026

| Check | Result |
| --- | --- |
| Fresh source tree without Git metadata or dependencies | `npm ci` installed the lock using Node 24.24.0 and npm 10.9.9. `npm ls --all` passed. Both `npm audit` and `npm audit --omit=dev` reported zero findings. |
| Runtime storage | `npm run check:runtime` upgraded a version 1 profile, searched it and reopened it under Node 24.24.0 and Electron 45.8.1. Both reported SQLite 3.54.1 with WAL, foreign keys and FTS5. |
| Foundation | `RELAY_TEST_UNSANDBOXED=1 npm run verify:foundation` passed type checking, ESLint, Prettier, 22 focused tests, the production build and four Electron scenarios without a separate browser install. |
| Full regression suite | `npm run browser:install` provides Chromium for the local tool tests. `npm test` passed 51 tests in nine files, including the 22 focused cases and 19 ObjectGraph cases. |
| Desktop behavior | A temporary profile indexed sample notes and previewed two excerpts. Denial and Stop created no output. Approval created a digest with both links. Reopening and restart preserved it. The tests also ran the local team and agent exercises. |
| Failure handling | Tests covered failed migrations, newer and foreign databases, linked files, failed event insertion, interrupted writes, invalid replies, timeout, queue limits, blocked navigation and stale picker results. Terminating the test app's actual utility restored the pending mission with no additional file. |
| Linux regression | `npm run dist:linux` built an alpha AppImage. With the same test-only exception, `RELAY_BINARY="$PWD/release/linux-unpacked/relay" npm run test:e2e` passed all four scenarios. The app archive contained 166 entries. No profiles, databases or environment files were found. |
| Repository checks | The 76 tracked files passed a filename and credential-pattern scan. No local profiles, generated distributions or dependencies were tracked. The development server bound to loopback and opened a disposable profile. |

The first source launch in the clean run took 1,437 ms to reach the composer. Two restarts took 545 and 588 ms. The corresponding unpacked run took 3,265, 555 and 555 ms. These are single fixture samples, including Playwright startup. The package sample was `Relay-0.1.0-alpha.1.AppImage`, SHA-256 `5e874114c9dcb6ebb798661b5787b5a32e346b5f43bdb68263b0c3ee813482f5`. It was built in a disposable directory. No release was published or tagged.

### Limits and next step

- This Ubuntu host restricts unprivileged user namespaces. Electron refused normal startup because the local Chromium sandbox helper lacks the required ownership and mode. The desktop tests ran with reduced process isolation on disposable data. No host settings or application sandbox defaults changed. Validate normal sandbox startup and the mounted AppImage on a compatible host before release.
- The picker was stubbed. Provider traffic used local fixtures. No live accounts, credentials, paid calls or external actions were used in the tests. The packaged build still uses the default Electron icon. Final branding and desktop integration belong to the later interface and release checks.
- Revisit the packaging dependency overrides when updating Electron Builder. Check the lock, both audits, Linux packaging and the unpacked desktop tests together. The tested target is Ubuntu x64. Other operating systems are unverified.

## Earlier milestones

| Stage | Controls | Evidence | Pending |
| --- | --- | --- | --- |
| M1 | Offline extraction, scoped index, review, denial, pause, Stop, exclusive write, reopen and history | Four Vitest tests and Playwright passed on source build and unpacked Linux app | Normal OS sandbox launch blocked on this host. Native picker interaction, full keyboard sweep and long feed profiling pending |
| M2 | Local template, Codex stdio client, streamed fixture, approvals, usage and restart | Prompt edit, denied draft absent, approved result reopened, interruption and recovery passed in Electron | Live route blocked, auth unknown. Planner revisions, real provider isolation and model selection pending |
| M3 | OrpheTune fixture, ACP sessions, team map, room, task limits, repair and handoff | 11 total unit tests, Electron task map and evidence. Same and mixed profile fixtures passed. Conflict, restart and reassignment tested | Live ACP profiles, general task routing, patch application, full collaboration and resource profiling pending |
| M4 | Local static browser reader, application grant broker and in-process MCP comparison | 14 unit tests plus Electron workflow passed. The local server saw a single GET and no POST. A saved grant started a test program | Expose tool controls in the new dock. Manual takeover, scripts and wider review still pending |
| ObjectGraph | Revision 2 parser and scoped resolver | `npm run test:og` passed 19 cases, including playback order, dense warning, disjoint variants, fences, stale rows and cycles | Integrate the SQLite index, permission bindings, delivery receipts and offline benchmark |
| UI and M5 | Reference and kit inspected | AppImage packaging smoke test only | Warm terminal and Yggdrasil supersede the original shell. Daily operations and release verification follow |

## Earlier evidence

Node 24.24.0, npm 10.9.9, Electron 45.8.1, Ubuntu 24.04.5 x64, i5-1135G7 and 7,580 MiB RAM. The README lists commands. Used the test-only sandbox override, a temporary profile, a stubbed native picker and real local filesystem operations. The desktop test inspected 1366 × 768 and 390 × 720, denied and stopped two writes, checked both links, restarted, reopened and searched. The fixture measured 20 estimated retrieved tokens against 749 in the authorized corpus. FTS5 worked under Node, the Electron utility and the unpacked package.

An initial instrumented development build took 1,760 ms to display the composer and 495 ms on restart. After the write, Chromium reported working sets of 158632, 131704, 75428, 144868 and 113596 KiB for browser, GPU, network utility, renderer and core. These may count shared pages more than once. These are fixture samples, not idle or live agent benchmarks.

The local Chromium helper lacks setuid permissions and Ubuntu restricts user namespaces. No host changes were made. The GitHub connector returned 404, but Git fetch and push are available. No release tag until stable verification.

The implementation extensions live in `Relay-Codex-Kit/relay-briefs/`. Build the memory engine before Yggdrasil. Keep the original offline and protocol tests green.
