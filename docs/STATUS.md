# RELAY · alpha.47 installed (project wrap-up checkpoint)

## 1 January 2027 · Multi-branch desktop review, concurrency hardening, UI v3 polish

Tested code commit `50da15230e9f2cece17fc315190438a4d9cffd4a` on `main` (pushed and matching `origin/main`), combining:
- Multi-branch workspace review & three-parent merge (`58bf1c3`)
- Workspace review receipt reconciliation & duplicate-preparation guards (`1801b8a`)
- Concurrent dismiss / project-reset guards across `publishPair`, `prepareDesktopReview`, `Delegation.publish`, and `worker.ts` (`7bebd42`, independently approved by Antigravity kul with zero blocking defects)
- UI v3 graphite/bone/copper polish (`50da152`): refined hairline dividers, clean unstretched wordmark, bordered secondary actions, muted sage/brick unified diffs (`DiffBlock`), structured `WirePreview` tables (keeping exact `<pre>` text visible for review), while preserving the original Canvas 2D Yggdrasil tree (`Yggdrasil.tsx`, `fibers.ts`, `yggdrasil-layout.ts`) untouched.

- **Verification on `50da152`:**
  - `npm test -- --maxWorkers=1`: **44/44 files, 658/658 tests** passed (`52.21s`).
  - `npm run bench:team`: **2/2** passed (`same`: peak 2, `95,284 KiB` RSS; `mixed`: peak 2, `97,784 KiB` RSS).
  - `npm run bench:og`: **2/2** passed (`tiny`: 1/1 recall, 103 tokens; `large`: 3/3 recall, 298 vs 54,694 whole tokens, `6.05 ms` warm median).
  - `npm run verify:foundation`: `check:runtime` (`Node 24.24.0`, `Electron 45.8.1`, `SQLite 3.54.1`), `typecheck`, `lint`, `format:check`, **4/4 files / 24/24** foundation & offline tests, both builds, and **50 passed / 3 skipped** E2E tests (skipped: production `clean.spec.ts` plus 2 physical multi-monitor Xorg tests).
- **Reproducible packaging & installed launcher:**
  - `npm run dist:linux:repro` produced two byte-for-byte identical `alpha.47` AppImages with SHA-256 `b5cdfac84b6b23b00aadebe0f61fb159bad0ba2bf582595f363cfa8b7dfd81de`.
  - Installed at `release/desktop-alpha.47/relay-ember` alongside `alpha.46`.
  - Packaged verification passed: standalone 125% offline check (zero Chromium web requests or owned TCP/UDP sockets in ten samples), **19/19** production desktop tests (`1.4m`; Yggdrasil 1,000 nodes open `165 ms`, median frame `16.7 ms`), and **3/3** installed Codex/OpenCode file & isolated-branch scenarios (`39.3s`).
  - Desktop shortcut `~/Desktop/RELAY.desktop` passed `desktop-file-validate`, points to `release/desktop-alpha.47/relay-ember`, and is trusted (`metadata::trusted: true`). Previous shortcut backed up at `.RELAY.desktop.alpha46-20270101T231652.bak`. User profile `~/.config/Relay` was untouched.
- **External blockers & parked work:**
  - Live authenticated T3 orchestration remains externally blocked: T3 `0.1.18` CLI and the desktop's read-only MCP grant cannot enforce text-only tool isolation or run-specific interrupts. Live remote worker dispatch remains intentionally disabled.
  - `feat/storage-lifecycle` remains parked at `1caa097`. Merged branches `feat/workspace-review` and `feat/ui-v3-polish` were removed after integration.
  - The owner paused development at this verified checkpoint. To resume later, check `docs/ROADMAP.md` for live T3 transport verification (when a trusted isolated transport is available) or remote worker transport work.

# RELAY · Desktop Git review

## 1 January 2027 · Two checked drafts in a local Git commit

Tested code commit `7e17b3684b386874a916e5985630a34246dd627b` on `feat/desktop-git-review`, fast-forwarded to `main` and verified against `origin/main`. The GitHub PR service lacked credentials.

- [Team Git review](RELAY-CORE.md#commit-two-checked-edits-locally) uses two native approvals. A private index assembles the checked drafts without creating temporary branches. The commit checks the owner branch, base, tree, file revisions, checkout permissions and effective or inherited group. Undo restores files individually. It leaves commit history intact.
- Independent Antigravity review identified the inherited group issue and missing cancellation coverage. A second review confirmed the corrections. The final run passed 647 tests across 44 files with `npm test -- --maxWorkers=1`. Both `npm run bench:team` scenarios reached two concurrent fixture workers. Both `npm run bench:og` cases passed.
- `npm run verify:foundation` passed runtime, types, lint, formatting, 24 foundation and offline tests, both builds and 49 desktop tests. Packaged startup and two display scenarios were skipped in this acceptance build. Installed Codex and OpenCode used scripted replies. This does not establish authenticated T3 overlap.
- On clean main, `SOURCE_DATE_EPOCH=1798820867 npm run dist:linux:repro` produced two matching alpha.46 AppImages with SHA-256 `5d5343784de0850b222bac0443d897d59ef4dc83c717148862ee50864737970e`.
- Installed alpha.46 alongside alpha.45. The installed launcher passed the 125% offline check with no Chromium web requests or owned TCP/UDP sockets in ten samples. It passed 19 production desktop cases including clean startup and both additional checked-pair cases (21 total). The private display logged X11 warnings without test failures. The desktop entry passed validation and is trusted. Its previous version is backed up as `.RELAY.desktop.alpha45-20270101T220827.bak`.
- Follow the [managed queue](ROADMAP.md#managed-orchestration-dependency-queue) for multi-branch workspace review. The current desktop supports a checked pair on one local branch. Arbitrary worker branches and live T3 dispatch remain disabled. Keep the storage prototype paused. Use High for approval boundaries and Low for routine review.

# RELAY · Reviewed Git integration

## 1 January 2027 · Validation and rollback safeguards

Tested code commit `4025999d78113f3c2f7654ebcdb0494c30b5f94b` on `feat/validated-branch-apply`. The runner initially identified the preceding revision. The Git reflog records the commit at 21:14:47 IST, before the unit log started at 21:15:00. The checkout remained clean.

- The [host review API](ORCHESTRATOR.md#workspace-and-memory-boundaries) now checks the exact validated base, tree and branch heads. Apply and undo lock the owner branch before changing files and preserve unrelated staged and unstaged edits. Undo requires the original in-process receipt.
- Added guards for ambiguous deletion requests, out-of-scope changes, hidden index entries, binary backup restoration and file versus directory conflicts. Independent Antigravity review found no remaining blockers in the reviewed paths.
- `npm test -- --maxWorkers=1` passed 645 tests across 44 files, including all 13 branch tests. Both `npm run bench:team` cases reached two simultaneous fixture workers. Both `npm run bench:og` cases passed with recall of 1/1 and 3/3. The large graph used 300 of 54,696 estimated tokens.
- `npm run verify:foundation` passed runtime checks, types, lint, formatting, 24 foundation and offline tests, both builds and 48 private X11 desktop tests. Packaged startup and two monitor scenarios were skipped. X11 reported BadRegion messages without test failures. Installed Codex and OpenCode used scripted replies with the serial queue. No authenticated T3 overlap or new live inference was verified.
- The PR service lacked GitHub credentials. Use fast-forward integration. No desktop package or launcher was changed. The installed release remains alpha.45. Keep the paused storage branch separate.
- Next, connect the [desktop review controls](ROADMAP.md#managed-orchestration-dependency-queue) to host-held branch previews, native approval and durable interruption records. Keep direct workspace assignments disabled until those checks pass. Use GPT-6.3 Astra High for this boundary and Low for routine review.

# RELAY · Sandboxed multi-file executor and reviewed branch apply

## 1 January 2027 · Host-level multi-file edits and reviewed branch apply

Tested code commit `6ee4b70b46a2e52133164adbbbff221122041321` (`6ee4b70`) on `feat/validated-branch-apply` (based on `main` at `fef6f63`, which includes the integrated `fix/t3-dispatch-readiness` fix).

- **Completed work:**
  - Extended [worktree.ts](../src/core/orchestrator/worktree.ts) with `stageAndCommitEdits`, `previewValidated`, `applyValidated`, and `rollbackApplied`, sharing private-index tree construction (`buildCombinedTree`) and validated snapshot checks (`verifySnapshots`) with `withCombinedWorktree`.
  - Added [branch-apply.ts](../src/core/orchestrator/branch-apply.ts) (`createSandboxedMultiFileExecutor`, `previewValidatedBranches`, `applyValidatedBranches`, `rollbackAppliedBranches`), exported from [index.ts](../src/core/orchestrator/index.ts), and added optional `manager`/`worktrees` parameters (rejecting pre-populated `worktrees`) on [workspace-run.ts](../src/core/orchestrator/workspace-run.ts).
  - Updated [ORCHESTRATOR.md](ORCHESTRATOR.md#workspace-and-memory-boundaries), [ROADMAP.md](ROADMAP.md#managed-orchestration-dependency-queue), and [CHANGELOG.md](../CHANGELOG.md). Desktop UI direct workspace assignments remain disabled until wired to explicit review controls.
- **Independent review (`…y-v1`) & fixes applied in `6ee4b70`:**
  - High: `rollbackApplied` now requires full hex commit OIDs, verifies `previousHead` is the exact first parent (`^1`) of `appliedCommit`, and recomputes `changedFiles` from Git history; `verifySnapshots` and `assertReportMatchesWorktrees` reject duplicate records and duplicate `taskId`s; post-apply `cleanup` failures are caught so `BranchApplyResult` is always returned after `HEAD` advances; `stageAndCommitEdits` rejects prefix collisions and `.gitignore`d write targets before touching disk and rolls back files, created dirs, and index state on any failure.
  - Medium: enabled `GIT_LITERAL_PATHSPECS=1` in `GitWorktreeManager.git()` (explicitly disabled only for `check-ignore`), bound `ownerRef` into `reviewDigest` and rechecked before apply, added `--ignored` overlap checks to `previewValidated` and `rollbackApplied`, and documented the Node `fs` exclusive-worktree ownership boundary.
  - Low: skipped empty commits on zero-diff applies, truncated diffs cleanly on UTF-8 boundaries, used `rmSync` in `finally` for private temp dirs, scanned commit messages with `containsSecret`, rejected non-editable worktree statuses, checked `output.edits` shape, rejected pre-populated `run.worktrees`, and refreshed the index stat cache before `git reset --keep` to avoid racy-git failures.
- **Verification on `6ee4b70`:**
  - `npm run typecheck`, `npm run lint`, and `npm run format:check` passed.
  - `npm test -- --maxWorkers=1` passed **44/44 files, 642/642 tests** (45.15s; `branch-apply.test.ts` 10/10, `orchestrator-worktree.test.ts` 20/20, `orchestrator.test.ts` 29/29).
  - `npm run bench:team` passed **2/2** (`same` peak 2, 89,064 KiB RSS; `mixed` peak 2, 91,356 KiB RSS).
  - `npm run bench:og` passed **2/2** (`tiny` 1/1 recall, 105 tokens; `large` 3/3 recall, 298 vs 54,694 whole tokens, 6.24 ms warm median).
- **Limitations & next step:**
  - `main` is at `fef6f63` (including `fix/t3-dispatch-readiness`); installed desktop remains at verified `alpha.45` (`bdde746`). No new E2E or AppImage build ran for this host-API branch.
  - `IntegrationReport` does not yet bind branch head OIDs or `combinedTree` for cross-run stale-report checks; unrelated staged index entries are unstaged by `git reset --keep` during rollback.
  - Live authenticated T3 execution remains externally blocked by T3 `0.1.18`. `feat/storage-lifecycle` remains parked (`1caa097`).
  - Next: wire reviewed branch preview/apply controls into the desktop UI (or integrate `feat/validated-branch-apply` into `main` first). Use GPT-6.3 Astra Low for routine review and High for isolation/permission changes.

# RELAY · T3 dispatch readiness checkpoint

## 1 January 2027 · Separate T3 CLI discovery from dispatch readiness

Tested code commit `b3c68bace8c287e1af74a6e960566715f8d2c319` (`b3c68ba`) on `fix/t3-dispatch-readiness` (based on `main` / installed `alpha.45` at `bdde746`).

- **Completed work:**
  - Added read-only local diagnostic `npm run check:t3` ([check-t3.mjs](../scripts/check-t3.mjs)) wrapping `inspectCli` (no OAuth, linked-environment probes, usage reads or prompts; omits addresses and account names; reports `dispatch: "unverified"` and `desktopGrant: "read-only"`).
  - Added [t3-readiness.ts](../src/core/adapters/t3-readiness.ts) `dispatchBlockers()` verifying host-enforced `textOnly === true`, own-object schema properties, permitted `required` keys (including rejecting required `limit` on `t3_thread_read`), and `"approval-required"` in `t3_thread_launch.properties.runtimeMode.enum`.
  - Updated [t3-backend.ts](../src/core/adapters/t3-backend.ts) to expose live `dispatchBlockers` and filtered `capabilities` in `getHealth()`, gate `supports("launch")`, `providers()` and `createThread()` on `canLaunch()`, recheck `lookup` in `locate()`, and allow reconciliation of already-identified runs when only `launch`/`lookup` tools are absent. Removed the redundant `this.state.preference !== "direct"` check after the early return at line 264 (fixed `TS2367`).
  - Updated [ExecutionSettings.tsx](../src/renderer/ExecutionSettings.tsx) to list missing safeguards when a connected T3 transport cannot dispatch. Updated [execution.ts](../src/shared/execution.ts), [ORCHESTRATOR.md](ORCHESTRATOR.md#t3-boundary), [README.md](../README.md), [CHANGELOG.md](../CHANGELOG.md), and [ROADMAP.md](ROADMAP.md#48-hour-priorities).
  - Expanded [t3-backend.test.ts](../tests/unit/t3-backend.test.ts) with 6 new readiness/recheck/reconciliation tests and updated the uncertain-launch reconnect assertion to verify the exact tool sequence `["orchestrator_capabilities", "t3_thread_launch", "orchestrator_capabilities", "t3_thread_list"]` (no replay of `t3_thread_launch`).
- **Independent review:** Delegated verification (`…411e`) independently passed `npm run check:t3` and ESLint, flagged the same `TS2367` and `t3-backend.test.ts:293` issues (both fixed in `b3c68ba`), and confirmed untrusted or malformed transports cannot start a task through `T3CodeBackend`.
- **Verification on `b3c68ba` (serialized on 3.2 GiB RAM host, ~804 MiB free):**
  - `npm run check:t3` passed (exit 0; T3 CLI `0.1.18`, `serviceInstalled: true`, `endpoint: "loopback"`, `dispatch: "unverified"`, `desktopGrant: "read-only"`; stderr emitted Node's `MODULE_TYPELESS_PACKAGE_JSON` warning for `t3-cli.ts`).
  - `npm run typecheck`, `npm run lint`, and `npm run format:check` passed.
  - `npm test -- --maxWorkers=1` passed **43/43 files, 632/632 tests** (44.87s; `t3-backend.test.ts` 52/52).
  - `tests/contract/t3-mcp.test.ts` passed **1/1** (221ms after the `t3-backend.ts` TS2367 fix; also 272ms in independent verification).
  - `npm run bench:team` passed **2/2** (`same` peak 2, 98,200 KiB RSS; `mixed` peak 2, 97,600 KiB RSS). `npm run bench:og` passed **2/2** (`tiny` 1/1 recall, 103 tokens; `large` 3/3 recall, 298 vs 54,694 whole tokens, 7.6 ms warm median).
  - `npm run verify:foundation` (private X11 via `/tmp/relay46-65xmhxZY/private`, `RELAY_TEST_SERIAL_QUEUE=1 RELAY_TEST_CLI=1 RELAY_TEST_MISSION=1 RELAY_TEST_OPENCODE=1`) passed Node `24.24.0` and Electron `45.8.1` SQLite checks, **4/4 files / 24/24** foundation & offline tests, and **48 passed / 3 skipped** E2E tests (skipped: production `clean.spec.ts` and 2 multi-display Xorg tests).
- **Limitations & next step:**
  - `main` and the installed desktop launcher remain at verified `alpha.45` (`bdde746`); no new AppImage was built or installed for this branch.
  - Live authenticated T3 execution remains externally blocked: T3 `0.1.18` CLI and the desktop's read-only MCP grant cannot enforce text-only tool isolation or run-specific interrupts.
  - `feat/storage-lifecycle` remains parked (`1caa097`).
  - Next: integrate `fix/t3-dispatch-readiness` into `main` (and package `alpha.46` if requested) or continue from the [48-hour priorities](ROADMAP.md#48-hour-priorities). Use GPT-6.3 Astra Low for routine review and High for provider isolation or recovery.

# RELAY · alpha.45 installed

## 1 January 2027 · Verified on clean main

The remote attempt recovery and fencing release (`3235acc` and version bump `e748b2b`) passed full verification and production packaging on clean `main`. This supersedes the pending-production note below.

- **Code & review:** `AgentRegistry.reservationKeys()` ([registry.ts](../src/core/orchestrator/registry.ts)) persists SHA-256 digests of provider-scoped profile and verified account aliases across transitive peers; `DeviceRegistry.reconcileRemote()` and `matchesRemote()` ([devices.ts](../src/core/infrastructure/devices.ts)) enforce strict `deviceId`, `attemptId`, `epoch`, and terminal status matching before releasing remote leases; `ParallelScheduler` ([scheduler.ts](../src/core/orchestrator/scheduler.ts)) tracks `deviceEpoch`, requires matching terminal `remoteReceipt` transport metadata, keeps unconfirmed attempts blocked across disconnects/restarts/aborts, and guards against late post-abort receipt races. Independent diff review cleared with no blocking bugs.
- **Checks on `main` (`e748b2b`):**
  - `npm run typecheck`, `npm run lint`, and `npm run format:check` passed.
  - `npm test -- --maxWorkers=1` passed **43/43 files, 626/626 tests** (including `orchestrator.test.ts` 29, `devices.test.ts` 6, `registry-identity.test.ts` 8, and `orchestrator-worktree.test.ts`).
  - `npm run bench:team` passed **2/2** (`peak: 2` concurrent ACP fixture sessions, ~91 MiB peak RSS). `npm run bench:og` passed **2/2** (`tiny` 1/1 recall; `large` 3/3 recall, 300 vs 54,696 whole tokens).
  - `tests/contract/t3-mcp.test.ts` passed **1/1**. `tests/contract/cli-local.test.ts` passed **9/9** against installed Codex `0.180.0` and OpenCode `2.2.7` with loopback replies (`managed-team-local.test.ts` skipped without `RELAY_TEST_OLLAMA=1`).
  - `npm run verify:foundation` (private X11 via `/tmp/relay45-rjmNzMZw/private`, `RELAY_TEST_SERIAL_QUEUE=1 RELAY_TEST_CLI=1 RELAY_TEST_MISSION=1 RELAY_TEST_OPENCODE=1`) passed Node `24.24.0` and Electron `45.8.1` SQLite checks, **4/4 files / 24/24** foundation & offline tests, and **48 passed / 3 skipped** E2E tests (skipped: production `clean.spec.ts` plus 2 multi-display Xorg tests).
- **Packaging & installed launcher:**
  - `SOURCE_DATE_EPOCH=1798752522 npm run dist:linux:repro` produced bit-for-bit identical AppImages with SHA-256 `9b2d8508000ad3492ca32fabbb72a21e3d329cdd78f25c51f548aed6e6b80069`.
  - Installed to `release/desktop-alpha.45/relay-ember` alongside `alpha.44`.
  - Standalone 125% offline check (`scripts/check-offline.mjs`) passed with zero Chromium web requests or owned sockets.
  - **19/19** production-compatible packaged Playwright tests passed (`clean` 1, `core` 4, `devices` 1, `managed-team` 1 with installed Codex/OpenCode loopback replies & serial queue, `provider` 4, `mission-chat` 2, `refinement` 4, `yggdrasil` 2). Note: `desktop.spec.ts` failed only because it expects the acceptance-only `"Run team fixture"` button, which production strips as verified by `clean.spec.ts`.
  - Antigravity kul separately repeated the offline check and six production suites (clean startup, Core, devices, managed team, provider and refinement). The command exited successfully and reported 15 passes. These cases overlap the earlier 19 and do not increase the unique test count. Another session removed the temporary log before the reviewer could inspect the full output. The installed checksum, desktop file and trust flag were independently rechecked.
  - Trusted desktop shortcut updated to `release/desktop-alpha.45/relay-ember`; backup saved at `.RELAY.desktop.alpha44-20270101T031232.bak`. Real user profile (`~/.config/Relay`, last modified before testing at `02:03`) was untouched.
- **Limitations & external blockers:**
  - No live paid-model inference, authenticated T3 execution, or live remote worker dispatch is claimed. T3 `0.1.18` CLI and the desktop's read-only MCP grant still cannot enforce text-only tool isolation or run-specific interrupts, so live T3 and remote worker dispatch remain intentionally disabled.
  - `feat/storage-lifecycle` remains parked (`1caa097`).
  - Temporary test artifacts (`/tmp/relay45-rjmNzMZw`, `test-results/`, `.cache/acceptance/`, `.cache/ember-results/`, `.cache/relay-alpha45-electron/`) were cleaned up after verification. Older `release/desktop-alpha.18`–`43` builds and cached directories (~13 GB) were preserved pending explicit owner confirmation per storage rules.

# RELAY · alpha.45 verification

## 1 January 2027 · Recovery after an uncertain remote call

On clean main `e748b2b86bf26f105a4ab8428a6e57b9b537c788`, the [scheduler](../src/core/orchestrator/scheduler.ts) holds the task and known account aliases across restart. The [device registry](../src/core/infrastructure/devices.ts) checks worker, attempt and epoch before releasing a reservation. A terminal receipt cannot supply missing work. See the [recovery contract](INFRASTRUCTURE.md#remote-attempt-recovery) and [regression tests](../tests/unit/orchestrator.test.ts).

- Antigravity kul ran `npm test -- --maxWorkers=1` with 626 passing tests, including the alias case after removal of a linking profile. Both cases passed in each of `npm run bench:team` and `npm run bench:og`. Two fixture workers overlapped. The large graph retrieved all three expected facts.
- `npm run verify:foundation` passed runtime, types, lint, formatting, 24 foundation tests and 48 desktop tests. Packaged startup and two display cases were skipped in the private X11 acceptance build. Codex and OpenCode used scripted responses in the serial queue. No new live model or authenticated remote execution was verified.
- `npm run dist:linux:repro` with the tested commit timestamp produced matching AppImages. The installed alpha.45 AppImage matched byte for byte with SHA-256 `9b2d8508000ad3492ca32fabbb72a21e3d329cdd78f25c51f548aed6e6b80069`.
- Next, verify isolated coding routes and dependent result collection from the [priority queue](ROADMAP.md#48-hour-priorities). Use GPT-6.3 Astra High for isolation work and Low for routine review.

The production-only verification is pending. An additional packaged test selected the acceptance-only team fixture and timed out on the intentionally omitted control. Keep that scenario in the acceptance build.

# RELAY · alpha.44 installed

## 1 January 2027 · Verified on clean main

The [device and gateway release](INFRASTRUCTURE.md) passed on clean main `99e39c4186119ee380e8ddf60e7e7f819d64eec2`. This supersedes the candidate notes below. Antigravity kul repeated the complete checks after integration.

- `npm test -- --maxWorkers=1` passed all 625 tests including three new manual device selection and workspace timing regressions. Both team benchmarks and both ObjectGraph benchmarks passed. Two concurrent workers were verified with fixtures.
- `npm run verify:foundation` passed runtime, type, lint, format, 24 foundation checks and 48 private X11 desktop tests. The production startup case ran separately on the installed package. Two multi-display cases were skipped. The installed Codex and OpenCode programs used scripted replies with the one-worker queue. No new live model, authenticated T3 or remote dispatch result is claimed.
- `SOURCE_DATE_EPOCH=1798760000 npm run dist:linux:repro` produced identical AppImages with SHA-256 `8fd8921b4979f3744fb393d764ddc83825a26156d50c93e0f7efd64168a58e8e`. The installed launcher passed standalone 125% offline verification and 15 packaged tests. The trusted desktop shortcut now points to alpha.44. Its backup is `.RELAY.desktop.alpha43-20270101T025305.bak`. Alpha.43 remains installed.
- Git fast-forwarded and synchronized main. The T3 pull-request integration had no GitHub credential. The storage prototype remains paused. Continue with the [48-hour priorities](ROADMAP.md#48-hour-priorities).

# RELAY · alpha.44 candidate

## 1 January 2027 · Device admission and optional gateway

Review follow-up `e9d7892` separates routing candidates from explicit device assignments and clears memory deferrals on workspace changes. Antigravity passed 58 focused checks on the earlier candidate and identified both issues. Three new regression cases are pending. Once the earlier acceptance run has ended, run the devices, orchestrator and workflows unit files and repeat full acceptance on the corrected revision. Keep heavy checks serialized.

Candidate `899b95902b53ffbd880a1badb58753e2a56f86b2` on `feat/device-scheduling` adds the [device registry](../src/core/infrastructure/devices.ts), [Settings](../src/renderer/DeviceSettings.tsx), [managed call admission](../src/core/managed-team.ts), [T3 environment check](../src/core/adapters/t3-backend.ts), [verified account aliases](../src/core/orchestrator/registry.ts) and [gateway configuration](CLIPROXY.md). The [infrastructure checklist](INFRASTRUCTURE.md) tracks the remaining gates.

- An intermediate build passed 609 unit tests, both team and ObjectGraph benchmarks, 24 foundation checks and 48 desktop tests on private X11. Three conditional skips covered packaged startup and two display configurations. The managed team used installed CLI programs with scripted replies and the one-worker setting. Fixture benchmark concurrency peaked at two.
- The subsequent five-file focused run passed 152 tests covering managed calls, devices, T3, workflows and identities. The revised code adds local slot recovery and native consent for the linked environment count. Repeat full acceptance against the candidate before integration. Keep alpha.43 installed until the package passes.
- T3 reported no linked environments. No live remote worker, gateway or concurrent authenticated RELAY dispatch was verified. Code belongs to the active Codex account. Antigravity owns test execution and independent review. The owner authorized the best available coordinator. GPT-6.3 Astra in the active Codex session manages assignments and integration while Antigravity handles independent verification.
- Resume with the [dependency queue](ROADMAP.md#managed-orchestration-dependency-queue). Confirm outstanding acceptance work has ended before launching another suite. Use GPT-6.3 Astra High for provider isolation and Low for routine review.

# RELAY · alpha.43

## 1 January 2027 · Reconnect without replaying a T3 launch

Tested commit `5d1dc90c5c6bdbde658367aca575c908956095ff` includes the [backend](../src/core/adapters/t3-backend.ts), [reservation store](../src/core/adapters/t3-leases.ts), [recovery tests](../tests/unit/t3-backend.test.ts) and [one-worker desktop test](../tests/e2e/managed-team.spec.ts).

- An explicit reconnect through a trusted compatible transport can locate a lost launch by its request ID and verify the original first run. It sends no prompt or interrupt during recovery. A missing, moved, ambiguous or contradictory result keeps the account unavailable. A lost cancellation response can be checked without restarting. A delayed receipt cannot release a newer reservation.
- Independent review identified stale thread copies, ambiguous first-run identity, uncertain cancellation and reused request IDs. The tests cover these cases and reopening SQLite with a lost launch. The T3 harness accepted an unused request ID and returned zero matches. Positive lookup and concurrent account results used controlled transports. The desktop MCP grant remains read-only. No authenticated T3 execution was verified.
- `npm test -- --maxWorkers=1` passed 568 tests. The focused T3 and MCP contract run passed 46 checks. `npm run bench:team` and `npm run bench:og` passed two cases each. Fixture team concurrency peaked at two.
- Before the interruption, the manual two-worker test passed with installed CLIs and scripted replies. After restart the host reported 3.2 GiB RAM and the overlap test timed out waiting for a second worker. The new `RELAY_TEST_SERIAL_QUEUE=1` mode checks non-overlap, queue controls, ordering and restart. The original overlap assertions remain enabled by default. With this flag and `RELAY_TEST_CLI=1 RELAY_TEST_MISSION=1 RELAY_TEST_OPENCODE=1`, `npm run verify:foundation` passed runtime, type, lint, format, 24 foundation checks and 47 desktop tests. Conditional skips covered production startup and two display configurations. No changes to the production resource limits.
- On clean main, `SOURCE_DATE_EPOCH=1798663000 npm run dist:linux:repro` produced matching AppImages with SHA-256 `99df71bec83050aa47e10f53d353f36ff83a5294d402dc583f960e143bf67833`. The installed launcher passed the standalone 125% offline test and all 22 packaged tests on a full repeat. The first run passed 21 and timed out opening the prompt editor. Three isolated repeats and the full repeat passed. The timing issue remains unexplained. The installed team test used actual Codex and OpenCode with scripted replies. No new local inference or authenticated account prompts were run for alpha.43.
- The trusted shortcut now points to `release/desktop-alpha.43/relay-ember`. The prior shortcut is backed up as `.RELAY.desktop.alpha42-20270101T020218.bak`. Alpha.42 remains available alongside alpha.43.

The T3 PR service lacked a GitHub credential. Git synchronization used a fast-forward. The local storage branch remains paused. The next [roadmap dependency](ROADMAP.md#managed-orchestration-dependency-queue) is a supported live local transport that enforces text-only execution. Keep live dispatch disabled until that boundary is verified. See [lost receipt recovery](ORCHESTRATOR.md#recovering-a-lost-receipt). Use GPT-6.3 Astra High for provider isolation and Low for routine review.

# RELAY · alpha.42

## 31 December 2026 · Managed assignments and automatic local sessions

Tested code `1c0f53db531644b42755bbd7a3353b8a0055ffa7` on `main`, including orchestration checkpoint `00b1050`. See [the operating guide](ORCHESTRATOR.md) and [remaining dependencies](ROADMAP.md#managed-orchestration-dependency-queue).

### Delivered

- Core and Missions retain control of a reviewed team. Each call starts a fresh session. Manual mode holds the plan, pause lets active work drain, and the user can reassign queued tasks within the reviewed pair. The one-worker setting overrides the queue.
- A controlled T3 transport exercises separate account and model selection, launch, waiting, collection and cancellation. RELAY persists a reservation before sending. Reopening the SQLite profile leaves running, unknown and mismatched runs reserved. A matching terminal run releases the account.
- [Git validation](../tests/unit/orchestrator-worktree.test.ts) exercises two concurrent writers on separate branches, detects conflicts and tests the combined contents without disturbing owner edits. This is a host API. Desktop workers return text and the existing reviewed file flow performs writes.
- The [World Tree view](../src/shared/orchestration-graph.ts) renders task receipts and dependencies without duplicating prompts and answers. The independent review identified early account release, hidden planning waits, concurrent error attribution, identical-model reassignment and a throttle-sensitive test fixture. The fixes are in the tested commit.

### Evidence

- Pinned Node 24.24.0, Electron 45.8.1. `npm test -- --maxWorkers=1` passed all 550 tests across 40 files. The local MCP contract passed. `npm run bench:team` passed twice with peak two fixture sessions. `npm run bench:og` passed both cases with 3/3 recall and an 8.62 ms warm median for 1,204 nodes.
- `RELAY_TEST_CLI=1 RELAY_TEST_MISSION=1 RELAY_TEST_MANUAL_QUEUE=1 npm run verify:foundation` on private X11 passed runtime, types, lint, formatting, 24 foundation checks and 46 desktop tests with four conditional skips. The first manual test used an exact text locator for a nested dropdown. Scoping the accessible combobox to the assignment queue fixed it.
- `SOURCE_DATE_EPOCH=1798662000 npm run dist:linux:repro` produced matching Linux AppImages with SHA-256 `0f7036cfad0da31b13b41ec829ccaa105dd8f32ad293208d065b463ec96c730c`. The installed `release/desktop-alpha.42/relay-ember` passed the private 125% offline launch, SQLite and FTS5 checks. No Chromium network requests or owned TCP/UDP sockets appeared in ten samples.
- All 22 installed Playwright checks passed with `RELAY_TEST_CLI=1 RELAY_TEST_OPENCODE=1`, including a clean profile, automatic team, OpenCode edit, chat, mission, permission, Yggdrasil and Ember checks. Two installed CLI workers overlapped using simulated replies. The dependent call began after its prerequisite and before the independent call finished.
- `npm run test:opencode-ollama` passed with local Qwen. The installed [coding mission](../tests/e2e/team-code.spec.ts) passed with `RELAY_TEST_MISSION=1 RELAY_TEST_OLLAMA=1 RELAY_TEST_PLANNER_FIXTURE=1 RELAY_TEST_REVIEWER=dolphin-phi:latest RELAY_TEST_COUNTER_FAULT=1`. OpenCode with Dolphin Phi caught the missing export. Codex with Qwen 2.5 Coder 3B repaired it. Antigravity planning was simulated. The first run exposed undefined optional fields in live receipts that vanished on save. After omitting them at creation, the second review, function checks, Apply, Undo and restart all passed.
- The trusted desktop shortcut now launches alpha.42. The previous launcher is available alongside it and the shortcut backup is `.RELAY.desktop.alpha41-20261231T022349.bak`.

### Queue interface checks

- R-02, R-15 and R-16 PASS. The controls name their actions and the pause message explains that the time limit continues.
- R-26 and R-35 PASS. [Playwright](../tests/e2e/managed-team.spec.ts) denied the first run with zero requests, held the approved plan, changed the limit, pinned a worker, paused running work, resumed, collected the result and reopened the mission.
- R-36 and R-38 PASS. Counts and session IDs come from the current job. The eight CLI session IDs were distinct. Responses in this concurrency test came from the loopback fixture.
- R-39 PASS. Native labelled selects and buttons worked by accessible name. The test checked keyboard navigation and result layout at 1,366, 1,024 and 360 pixels.
- Other visual blocks stayed outside this change.

### Remaining boundaries

No authenticated T3 run or simultaneous account count has been verified. Discovery reported three Codex and five Antigravity instances, one with no models. Discovery alone does not establish authentication. The installed T3 0.1.18 path cannot enforce tool isolation. Keep live execution disabled until the [transport and live test requirements](ORCHESTRATOR.md#t3-boundary) pass. A lost launch without thread and run identifiers remains blocked pending supported request lookup. The storage branch stays paused. Physical dual-monitor tests and unsupported cloud login remain outside this phase.

### Clean main verification and branch cleanup

After a fast-forward to `1c0f53d`, the clean checkout passed `npm run verify:foundation` with `RELAY_TEST_CLI=1 RELAY_TEST_MANUAL_QUEUE=1 RELAY_TEST_MISSION=1 RELAY_TEST_OPENCODE=1` on private X11. All 24 foundation tests and 47 desktop tests passed. Three conditional skips covered the separately tested production profile and two multi-display configurations. Both repeat AppImages matched the installed build byte for byte. The subsequent handoff changes documentation only.

The T3 PR service lacked a GitHub credential. Git synchronization succeeded. Removed 127 merged checkpoint branches and the merged orchestration branch locally and remotely at the owner's request. Verified all 128 tips remain reachable from main. Only the paused local `feat/storage-lifecycle` retains unique work. The next dependency is a supported tool-isolated T3 transport with request lookup. Use GPT-6.3 Astra High for that boundary and Low for routine review.

# RELAY · alpha.41

## 31 December 2026 · Per-task mission fallbacks, governed tool block aliases and alpha.40 review fixes

Integrated `feat/fallback-chain-and-context` (`e02977e7`, `alpha.40`) into `main` after an independent read-only review found no blockers or medium issues. Implemented explicit per-task mission fallbacks, remaining block-only permission aliases and all 5 minor/nit review follow-ups on `feat/mission-fallbacks-and-blocks`.

### Completed work

- **Per-task mission/delegation fallbacks**: Added optional `fallbacks: z.array(preference).max(4).optional()` to `taskDraft` in [delegation.ts (shared)](../src/shared/delegation.ts). Wired it through `fallbackChain()` in [delegation.ts](../src/core/delegation.ts) for non-pinned, non-manual, non-teamOnly tasks only (keeping personal chat settings isolated from project missions and leaving strict Antigravity, local CLI inspection, handoff, API, and account pins single-model). Added an optional **Backup fallback** selector in [ProviderTasks.tsx](../src/renderer/ProviderTasks.tsx).
- **Phase 7–8 block-only permission aliases**: Added block-only command targets in [requests.ts](../src/shared/requests.ts) for `routines`/`scheduled tasks` (`routine`), `notes`/`memory notes` (`relay_note`), `digest` (`digest`), `app launches` (`launch`), `comparisons` (`compare`), `documents` (`document`), and `teams`/`team runs` (`team`). No command expands permissions.
- **alpha.40 review follow-ups**: Added `restart`, `retry`, `pause`, `resume`, `approve`, `reject`, `deploy`, `merge`, and `push` to the `MONITOR` deny-list in [refinement.ts](../src/shared/refinement.ts); switched Core fallback React keys to `JSON.stringify([provider, id])` and included `ref.provider` in `aria-label`s in [Core.tsx](../src/renderer/Core.tsx).
- **Expanded tests**: Added 2-item ordered fallback routing through `converse()` in [conversation.test.ts](../tests/unit/conversation.test.ts), per-task `draft.fallbacks` preview routing in [delegation.test.ts](../tests/unit/delegation.test.ts), new block-only aliases in [requests.test.ts](../tests/unit/requests.test.ts), and additional `MONITOR` verb guards in [refinement.test.ts](../tests/unit/refinement.test.ts).

### Verification

- Toolchain: cached Node 24.24.0 under `.cache/relay-storage/`, Electron 45.8.1, SQLite 3.54.1 (`npm run check:runtime` passed for both runtimes).
- `npm run typecheck && npm run lint && npm run format:check`: **all passed**.
- `npm test -- --maxWorkers=1`: **38 files, 493 passed (0 failed)**.
- `tests/contract/t3-mcp.test.ts`: **1/1 passed** (208 ms).
- `npm run bench:team`: **2/2 passed** (`same` 238 ms, `mixed` 216 ms, peak child RSS ~97.9 MiB).
- `npm run bench:og`: **2/2 passed** (tiny 1/1 recall, 5.36 ms warm median; large 1,204 nodes, 3/3 recall, 10/11 cache hits, 12.76 ms warm median).
- Production & acceptance builds + `tests/unit/foundation tests/unit/offline`: **4 files, 24 passed (0 failed)**.
- Reproducible Linux packaging (`SOURCE_DATE_EPOCH=1798661000 npm run dist:linux:repro`): **both builds matched**, SHA-256 `28696a48c2d234d59528f75f6f518e8d93022600e05669c9dd58b786273667b4`.
- Installed launcher `release/desktop-alpha.41/relay-ember` (extracted alongside `alpha.40`, checksum OK, `/usr/lib/stagetimerio/chrome-sandbox` symlinked):
  - Standalone 125% offline check (`scripts/check-offline.mjs` over active Xwayland): **passed** (zero Chromium web requests, zero owned TCP/UDP sockets in 10 samples).
  - Production Playwright (`clean`, `provider`, `refinement`, `yggdrasil`, `core`, `mission-chat`): **14 passed, 0 failed, 3 conditional CLI skips** (13 passed on first pass + `mission-chat.spec.ts` confirmed passing in 9.4 s after a stray live-desktop keystroke `"l"` on `DISPLAY=:0`; `yggdrasil.spec.ts` confirmed `agentStart` absent in production; `Yggdrasil 1000 nodes`: open 269 ms, search/focus 132 ms, focus frames median 16.7 ms).
- Desktop shortcut `/home/hozaifah/Desktop/RELAY.desktop` backed up to `.RELAY.desktop.alpha40-20261231T013151.bak`, updated to `release/desktop-alpha.41/relay-ember` and verified `metadata::trusted: true`. Disk: 76 GiB free on `/`, 3.1 GiB free on `/tmp`, `.cache/` 900 MiB, `release/` 12 GiB.

### Limitations and next step

- `Xvfb`, `fluxbox` and `xcompmgr` are not installed in this shell, so private-X11-only Ember specs remain skipped and GUI Playwright runs share the live desktop (`DISPLAY=:0`).
- All checks used local fixtures and loopback servers; no live provider prompt ran. Live RELAY-to-T3 prompt dispatch remains blocked pending enforceable text-only tool isolation. Native OpenCode cloud execution remains disabled and automated storage cleanup remains paused.
- Next: review/integrate `feat/mission-fallbacks-and-blocks` (`alpha.41`) into `main`, then rerun full acceptance and private-X11 Ember specs on a host with `Xvfb`/`fluxbox`/`xcompmgr`.

---

# RELAY · alpha.40

## 31 December 2026 · Fallback chain settings, apples-to-apples context savings and alpha.39 review fixes

Integrated `feat/context-and-routing` (`a9aee0b4`, `alpha.39`) into `main` after an independent read-only review found no blockers. Resolved all 7 review follow-ups and completed end-to-end ordered fallback chain settings on `feat/fallback-chain-and-context`.

### Completed work

- **End-to-end ordered fallback chains**: Added optional `fallbacks: z.array(preference).max(4).optional()` and deduplicating `fallbackChain()` helper in [conversation.ts](../src/shared/conversation.ts) (omitted when 0–1 fallbacks exist so existing `Always connected` `chat:always` settings hashes remain unchanged). Wired `fallbackChain()` into pool filtering and `route()` in [delegation.ts](../src/core/delegation.ts) and added keyboard-accessible Backup fallbacks controls (Add, Up, Down, Remove) in [Core.tsx](../src/renderer/Core.tsx).
- **Apples-to-apples ObjectGraph context savings & budget**: Updated [delegation.ts](../src/core/delegation.ts) so `contextSavings.selected` and `whole` compare identical `{ evidence, notes }` JSON wrappers across authorized worker-visible nodes/notes only (`doc.view.nodes`), included workspace `budget`, reused the single tokenization pass for the budget check, and enforced `nodes <= totalNodes` in [delegation.ts (shared)](../src/shared/delegation.ts).
- **Shared metadata labels & Mission Run details parity**: Extracted `routeLabel()` and `contextSavingsLabel()` in [delegation.ts (shared)](../src/shared/delegation.ts) and rendered `contextSavings` on its own `<small>` line in both [ProviderTasks.tsx](../src/renderer/ProviderTasks.tsx) and [MissionChat.tsx](../src/renderer/MissionChat.tsx).
- **Prompt refinement & review fixes**: Tightened the `MONITOR` regex in [refinement.ts](../src/shared/refinement.ts) so mutating follow-up verbs (e.g. `"show my running missions and delete them"`) do not classify as read-only monitoring. Aligned `role` vs `role-matched` wording in [CHANGELOG.md](../CHANGELOG.md).
- **Expanded tests**: Added tests for duplicate fallbacks, `fallbackChain()` ordering, legacy `chat:always` hash preservation, `converse()` routing through `fallbacks`, `contextSavings` with attached `agent_notes`, `nodes <= totalNodes` schema validation, `MONITOR` mutating-verb guard, and `graph ... budget` E2E visibility in [conversation.test.ts](../tests/unit/conversation.test.ts), [delegation.test.ts](../tests/unit/delegation.test.ts), [refinement.test.ts](../tests/unit/refinement.test.ts) and [refinement.spec.ts](../tests/e2e/refinement.spec.ts).

### Verification

- Toolchain: cached Node 24.24.0 under `.cache/relay-storage/`, Electron 45.8.1, SQLite 3.54.1 (`npm run check:runtime` passed for both runtimes).
- `npm run typecheck && npm run lint && npm run format:check`: **all passed**.
- `npm test -- --maxWorkers=1`: **38 files, 493 passed (0 failed)**.
- `tests/contract/t3-mcp.test.ts`: **1/1 passed** (244 ms).
- `npm run bench:team`: **2/2 passed** (`same` 253 ms, `mixed` 206 ms, peak child RSS ~99 MiB).
- `npm run bench:og`: **2/2 passed** (tiny 1/1 recall, 2.45 ms warm median; large 1,204 nodes, 3/3 recall, 10/11 cache hits, 6.74 ms warm median).
- Production & acceptance builds + `tests/unit/foundation tests/unit/offline`: **4 files, 24 passed (0 failed)**.
- Acceptance E2E on active desktop (`DISPLAY=:0 WAYLAND_DISPLAY=wayland-0`, hardlinked temp Electron with `/usr/lib/stagetimerio/chrome-sandbox` symlinked, excluding `yggdrasil.spec.ts` which checks `RELAY_BINARY` as production): **30 passed, 0 failed, 18 skipped** (`PROFILE`: first 1726 ms, repeat 1715 ms, idle 867728 KiB, two-worker 1084940 KiB, index 57 ms, search 41 ms).
- Reproducible Linux packaging (`SOURCE_DATE_EPOCH=1798660000 npm run dist:linux:repro`): **both builds matched**, SHA-256 `63a46226b701531d4bdd173f1a830d2a6c5ee0f7b96a0cc8ac662d1e439f3ca1`.
- Installed launcher `release/desktop-alpha.40/relay-ember` (extracted alongside `alpha.39`, checksum OK, `/usr/lib/stagetimerio/chrome-sandbox` symlinked):
  - Standalone 125% offline check (`scripts/check-offline.mjs` over active Xwayland): **passed** (zero Chromium web requests, zero owned TCP/UDP sockets in 10 samples).
  - Production Playwright (`clean`, `provider`, `refinement`, `yggdrasil`, `core`, `mission-chat`): **14 passed, 0 failed, 3 conditional CLI skips** (13 passed on first pass + `refinement.spec.ts` test 1 confirmed passing in 4.9 s after live-desktop focus/keyboard interference on `DISPLAY=:0`; `yggdrasil.spec.ts` confirmed `agentStart` absent in production; `Yggdrasil 1000 nodes`: open 286 ms, search/focus 107 ms, focus frames median 16.7 ms).
- Desktop shortcut `/home/hozaifah/Desktop/RELAY.desktop` backed up to `.RELAY.desktop.alpha39-20261231T012425.bak`, updated to `release/desktop-alpha.40/relay-ember` and verified `metadata::trusted: true`. Disk: 76 GiB free on `/`, 3.1 GiB free on `/tmp`, `.cache/` 900 MiB, `release/` 12 GiB.

### Limitations and next step

- `Xvfb`, `fluxbox` and `xcompmgr` are not installed in this shell, so private-X11-only Ember specs remain skipped until run on a host with those packages.
- All checks used local fixtures and loopback servers; no live provider prompt ran. Live RELAY-to-T3 prompt dispatch remains blocked pending enforceable text-only tool isolation. Native OpenCode cloud execution remains disabled and automated storage cleanup remains paused.
- Non-turn/mission delegation still passes `[]` for `fallbacks` (configured fallback chains currently apply to personal chat turns without an active continuous session); extending ordered fallback chains to mission previews is the next feasible Phase 2–6 item.

---

# RELAY · alpha.39

## 31 December 2026 · Fallback chain ordering, context savings and prompt modes

Working branch `feat/context-and-routing` based on `main` (`295133a`, which includes `feat/t3-execution` / `alpha.38`).

### Completed work

- **Strictly ordered fallback chain routing**: Updated [route](../src/core/routing.ts) to sort candidates in explicit tiers: preferred model first, then configured fallback models strictly in chain order (`fallbackIndex` ascending, preventing role/latency/cost heuristics from reordering fallbacks), then remaining eligible models by role/remaining/latency/cost score. Added `routeReason` (`preferred`, `fallback`, `role`), `candidates` and `alternatives`, plus accurate preview log text in [delegation.ts](../src/core/delegation.ts) and visible labels in [ProviderTasks.tsx](../src/renderer/ProviderTasks.tsx).
- **Honest ObjectGraph token savings reporting**: Added optional `contextSavings` (`whole`, `selected`, `nodes`, `totalNodes`) to the [task schema](../src/shared/delegation.ts) and populated it in [delegation.ts](../src/core/delegation.ts) from the authorized worker view only (`doc.view.nodes`), comparing the serialized selective packet against full rendering of all authorized nodes without claiming savings when `selected >= whole`. Displayed in [ProviderTasks.tsx](../src/renderer/ProviderTasks.tsx).
- **Prompt refinement intent modes and missing-detail checks**: Added `RequestMode` (`CHAT`, `PLAN`, `RESEARCH`, `EXECUTE`, `MONITOR`), monitor-mode guidance and deterministic missing-detail checks in [refinement.ts](../src/shared/refinement.ts). Surfaced mode and collapsible `Check before running` guidance in [PromptReview.tsx](../src/renderer/PromptReview.tsx).
- **Expanded tests**: Added unit assertions in [delegation.test.ts](../tests/unit/delegation.test.ts) (strict fallback ordering across mismatched roles/latencies, fallback without `preferred`, `routeReason`, `contextSavings`) and [refinement.test.ts](../tests/unit/refinement.test.ts) (all 5 modes and missing-detail checks), plus a `Mode · PLAN` assertion in [refinement.spec.ts](../tests/e2e/refinement.spec.ts).

### Verification

- Toolchain: cached Node 24.24.0 under `.cache/relay-storage/`, Electron 45.8.1, SQLite 3.54.1 (`npm run check:runtime` passed for both runtimes).
- `npm run typecheck && npm run lint && npm run format:check`: **all passed**.
- `npm test -- --maxWorkers=1`: **38 files, 492 passed (0 failed)**.
- `tests/contract/t3-mcp.test.ts`: **1/1 passed** (146 ms).
- `npm run bench:team`: **2/2 passed** (`same` 214 ms, `mixed` 189 ms, peak child RSS ~98.7 MiB).
- `npm run bench:og`: **2/2 passed** (tiny 1/1 recall, 2.3 ms warm median; large 1,204 nodes, 3/3 recall, 10/11 cache hits, 6.61 ms warm median).
- Production & acceptance builds + `tests/unit/foundation tests/unit/offline`: **4 files, 24 passed (0 failed)**.
- Acceptance E2E on active desktop display (`DISPLAY=:0 WAYLAND_DISPLAY=wayland-0`, hardlinked temp Electron under `.cache/` with `/usr/lib/stagetimerio/chrome-sandbox` symlinked): **31 passed, 18 skipped, 1 expected wrapper artifact** (`yggdrasil.spec.ts:161` treated `RELAY_BINARY` as production and asserted `agentStart` absence; verified on production package below). `PROFILE`: first 1290 ms, repeat 953 ms, idle 944540 KiB, two-worker 1166684 KiB, index 44 ms, search 33 ms.
- Reproducible Linux packaging (`SOURCE_DATE_EPOCH=1798659456 npm run dist:linux:repro`): **both builds matched**, SHA-256 `1da6ed0fff528f1ae87991d818906f452cb132d933ba71ef61a81ba5e5c05faf`. Removed interrupted scratch `release/repro-Spn4NN` (420 MiB) and completed `release/repro-s9DW5A` after moving artifacts.
- Installed launcher `release/desktop-alpha.39/relay-ember` (extracted alongside `alpha.38`, checksum OK, `/usr/lib/stagetimerio/chrome-sandbox` symlinked):
  - Standalone 125% offline check (`scripts/check-offline.mjs` over active Xwayland display): **passed** (SQLite, FTS5, clean exit, zero Chromium web requests, zero owned TCP/UDP sockets in 10 samples).
  - Production Playwright (`clean`, `provider`, `refinement`, `yggdrasil`, `core`, `mission-chat`): **14 passed, 0 failed, 3 conditional CLI skips** (confirmed `agentStart` absent in production and `Yggdrasil 1000 nodes`: open 227 ms, search/focus 92 ms, focus frames median 16.7 ms).
- Desktop shortcut `/home/hozaifah/Desktop/RELAY.desktop` backed up to `.RELAY.desktop.alpha38-20261231T011011.bak`, updated to `release/desktop-alpha.39/relay-ember` and verified `metadata::trusted: true`. Disk: 76 GiB free on `/`, 3.1 GiB free on `/tmp`, `.cache/` 900 MiB, `release/` 11 GiB.

### Limitations and next step

- `Xvfb`, `fluxbox` and `xcompmgr` were not installed in this shell, so private-X11-only Ember specs (`companion.spec.ts` X11 cases and `ember-display.spec.ts` resize/Xorg cases) were skipped; run them on a host with those packages before release.
- No live provider prompt ran in this checkpoint; all checks used local fixtures and loopback servers. Live RELAY-to-T3 prompt dispatch remains blocked pending enforceable text-only tool isolation. Native OpenCode cloud execution remains disabled and automated storage cleanup remains paused.
- Next: review/integrate `feat/context-and-routing` into `main` (and repeat clean-checkout acceptance if integrated), then continue Phase 2–6 assistant continuity and Mission/Yggdrasil UX refinements.

---

# RELAY · alpha.38

## 30 December 2026 · T3 diagnostics and prompt refinement

Working branch `feat/t3-execution` based on `main` (`7a4df1e`) with offline compiler commit `93ec6d2` plus the full verified checkpoint below.

### Completed work

- **T3 local backend & MCP contract**: Added [AgentExecutionBackend](../src/core/adapters/execution.ts), [T3CodeBackend](../src/core/adapters/t3-backend.ts), [CLI diagnostics](../src/core/adapters/t3-cli.ts), [loopback OAuth MCP client](../src/core/adapters/t3-mcp.ts) and [Settings → T3 Code](../src/renderer/ExecutionSettings.tsx). Diagnostics stay offline at startup, parse `t3 v0.1.18`, reject remote T3 Connect endpoints, project bounded cached usage windows, keep OAuth registration/PKCE/tokens in memory inside the utility process and restrict the live MCP transport to read operations until native text-only tool isolation is enforceable.
- **Independent reasoning selection**: Extracted [personalReasoning](../src/shared/reasoning.ts) so conversational model choices stay separate from execution backends, preferring Antigravity Hydrogen (High) when discovered while preserving explicit selections and keeping new profiles offline.
- **Local prompt refinement & review**: Added [PromptReview](../src/renderer/PromptReview.tsx) (`Refine` button and `/refine` command) generating an editable prompt and three-node ObjectGraph plan offline. Saves both original and reviewed text into Missions without sending prompts or granting permissions. First-turn worker ObjectGraph context and memory note suggestions require separate approvals. Reviewed drafts preserve whitespace and slash text without triggering command parsing.
- **Reviewed permission commands & monitoring**: Added [permissionRequest / monitorRequest](../src/shared/requests.ts) and [PermissionReview](../src/renderer/PermissionReview.tsx) for direct user commands (blocks, Observe mode, revoke all grants, `/monitor`). Broader requests to expand access open Settings.
- **Yggdrasil relationship view**: Added [Relationships](../src/renderer/Relationships.tsx) with incoming/outgoing pagination (12 links per page), keyboard focus traversal and existing authorization filters alongside World Tree and Explorer modes.
- **Antigravity 1.6.6 strict-mode compatibility**: Updated [agy-preflight.test.ts](../tests/contract/agy-preflight.test.ts), [ANTIGRAVITY.md](ANTIGRAVITY.md) and [delegation.ts](../src/core/delegation.ts) to accept `1.6.6` alongside `1.6.1` and `1.6.3` while keeping ordinary tool-enabled startup blocked.
- **Fixes during verification**: Renamed the duplicate `.brief` dialog CSS class in [style.module.css](../src/renderer/style.module.css), [PromptReview.tsx](../src/renderer/PromptReview.tsx) and [PermissionReview.tsx](../src/renderer/PermissionReview.tsx) to `.reviewDialog` (fixing the 688 vs 720 px horizontal overflow in `Agents` across `gateway`, `permissions` and `provider` E2E specs). Replaced ES2024 `Promise.withResolvers` in [t3-backend.test.ts](../tests/unit/t3-backend.test.ts) with an ES2023 `Promise` constructor so `tsc --noEmit` passes.

### Verification

- `npm test -- --maxWorkers=1` (Node 24.24.0, umask 022): **38 files, 492 passed (0 failed)**.
- `tests/contract/t3-mcp.test.ts`: **1/1 passed** (521 ms, loopback OAuth exchange, wrong-state rejection, read-only tool discovery).
- `npm run bench:team`: **2/2 passed** (`same` 751 ms, `mixed` 588 ms, peak child RSS ~98 MiB).
- `npm run bench:og`: **2/2 passed** (tiny 1/1 recall, 7.62 ms warm median; large 1,204 nodes, 3/3 recall, 10/11 cache hits, 20.42 ms warm median).
- `npm run check:runtime && npm run typecheck && npm run lint && npm run format:check && vitest run tests/unit/foundation tests/unit/offline`: **all passed** (24/24 focused tests; Node 24.24.0 / Electron 45.8.1 / SQLite 3.54.1).
- Full acceptance E2E (`RELAY_TEST_X11=1 RELAY_TEST_ACCEPTANCE=1 npm run test:e2e` on private X11): **34 passed, 0 failed, 16 conditional skips** (`PROFILE` first 2716 ms, repeat 1981 ms, idle 768788 KiB, two-worker 991212 KiB, index 110 ms, search 86 ms; `Yggdrasil 1000 nodes` open 388 ms, search/focus 179 ms, focus frames median 16.7 ms).
- Reproducible Linux packaging (`SOURCE_DATE_EPOCH=1798653000 npm run dist:linux:repro` with cached Electron 45.8.1 archive): **both builds matched**, SHA-256 `b6f6fe4e392d974ad27fa492fcda101207bac941cf95964caf30009862ba732c`.
- Installed launcher `release/desktop-alpha.38/relay-ember` (extracted alongside `alpha.37`, checksum OK, system `/usr/lib/stagetimerio/chrome-sandbox` symlinked): standalone 125% offline check passed (zero Chromium web requests, zero owned TCP/UDP sockets in 10 samples). Production Playwright passed **17 passed, 0 failed, 3 conditional skips** (`clean` 1, `provider` 1, `refinement` 4, `yggdrasil` 2, `companion`/Ember 3 with roam CPU 1.08% / reduced 0%, `core` 4, `mission-chat` 2). Acceptance-only specs (`gateway`, `permissions`) confirmed excluded fixtures are absent in production.
- Desktop shortcut `/home/hozaifah/Desktop/RELAY.desktop` backed up to `.RELAY.desktop.alpha37-20261230T181224.bak`, updated to `release/desktop-alpha.38/relay-ember` and verified `metadata::trusted: true`. Duplicate `release/repro-wDpUxo/` removed. Disk: 77 GiB free on `/`, 3.3 GiB free on `/tmp`, `.cache/` 900 MiB, `release/` 11 GiB (older builds preserved pending explicit cleanup confirmation).

### Limitations and next step

- Live RELAY-to-T3 prompt dispatch remains blocked because installed T3 0.1.18 CLI/MCP exposes no enforceable text-only tool isolation flag; the live MCP client stays read-only. Contract tests exercise launch/run correlation/cancellation against a text-only fixture transport.
- No live provider prompt ran in this checkpoint; all desktop and contract checks used local fixtures and loopback servers. Native OpenCode cloud execution remains disabled. Automated storage cleanup remains paused.
- Next: review/integrate `feat/t3-execution` into `main` (and repeat clean-checkout acceptance if integrated), then continue Phase 2–6 assistant enhancements (fallback model chains, expanded ObjectGraph context budget visibility) while keeping T3 dispatch read-only until enforceable isolation exists.

---

# RELAY · alpha.37

## 30 December 2026 · Mission list reviews

Tested main `72088b3baf32bc2808c0469758a136672dcfa835`. [Missions](../src/renderer/MissionChat.tsx) opens a conversation from the title and a pending task from its live count. [Staged file coverage](../tests/e2e/mission-chat.spec.ts) checked keyboard access at 360, 1024 and 1366 pixels, denial with no write, then one verified file after approval. Corrected the test to recognize the loopback catalog prompt.

Clean exports with Node 24.24.0 passed `npm test -- --maxWorkers=1` (459), `npm run verify:foundation` (24 focused checks, 31 desktop cases, 15 conditional skips), `npm run bench:team` (two concurrent fixtures, 199 and 173 ms), `npm run bench:og` (3/3, 6.2 ms warm), command and mission team checks. `SOURCE_DATE_EPOCH=1798591248 npm run dist:linux:repro` with the pinned Electron archive produced matching SHA-256 `b0af7b5c2bfff34f155040d8948f28f6c3fa71ac0813cfa2c9aebbf1c1b002ed`. Standalone and installed offline checks passed, with 18 packaged and five installed scripted cases.

The first installed [coding run](../tests/e2e/team-code.spec.ts) closed during second review. On a fresh private display the same installed build passed with `RELAY_TEST_MISSION=1 RELAY_TEST_OLLAMA=1 RELAY_TEST_PLANNER_FIXTURE=1 RELAY_TEST_REVIEWER=dolphin-phi:latest RELAY_TEST_COUNTER_FAULT=1`. Real local OpenCode and Dolphin Phi caught the missing export. Codex and Qwen 2.5 Coder 3B repaired it. Review navigation, draft retention, Apply, Undo and restart passed. Antigravity was simulated. No live account prompt. Trusted launcher now points to alpha.37 with backup `.RELAY.desktop.alpha36-20261230T221324.bak`. Older releases remain pending activity checks.

Next is the owner’s T3 integration request. Keep RELAY responsible for memory, approvals and assistant identity. Keep storage automation paused.

## 30 December 2026 · Direct mission reviews

**Completed after Phase 10.** Tested main commit `a51a1ef6321bcab03dd2c7b14d2f12eb3a808e42`. Choose **Review mission** in Core or the inbox to focus the [pending review](../src/renderer/ProviderTasks.tsx) in its conversation. [Review order](../src/renderer/missionItems.ts) starts with an unsent request, followed by the newest checked edits and staged files. **Next review** cycles within that mission. Opening a review keeps the draft, focuses a heading and grants no approval. The notice turn and review task have independent IDs. See [mission chats](RELAY-CORE.md#mission-chats).

### Verification

- Clean staged and main exports with Node 24.24.0, offline dependencies and a private X11 display passed `npm test -- --maxWorkers=1` with 459 tests, including [multiple review IDs](../tests/unit/mission-items.test.ts). `npm run verify:foundation` passed runtime, types, lint, formatting, builds, 24 focused checks and 30 desktop cases with 15 conditional skips.
- Playwright [mission chat](../tests/e2e/mission-chat.spec.ts) verified keyboard focus at 360, 1024 and 1366 pixels. Narrow-window inspection prompted moving the request target above the model and provider warnings. [Team coding](../tests/e2e/team-code.spec.ts) with `RELAY_TEST_CLI=1 RELAY_TEST_MISSION=1 RELAY_TEST_PLANNER_FIXTURE=1` used installed CLIs and scripted responses to cycle between a follow-up preview and a pending edit, dismiss just the preview and verify the original file before approval. The [managed team](../tests/e2e/managed-team.spec.ts) command and mission checks passed. File review eligibility was tested in the unit suite.
- Main `npm run bench:team` measured 218 and 197 ms with two concurrent simulated workers. `npm run bench:og` found 3/3 targets among 1,204 nodes with 10/11 cache hits and a 6.30 ms warm median.
- `SOURCE_DATE_EPOCH=1798590109 npm run dist:linux:repro` with the verified Electron archive produced matching AppImages with SHA-256 `741bfd16454e8a089c4f679b79fd51427982339183b267adde5d44cbdda480e4`. Extracted and installed launchers passed `node scripts/check-offline.mjs` at 125% scale. Playwright passed 17 packaged and four installed checks with scripted responses.
- The installed coding exercise passed in 1.9 minutes with `RELAY_BINARY` pointing at the alpha.36 launcher and `RELAY_TEST_PLANNER_FIXTURE=1 RELAY_TEST_MISSION=1 RELAY_TEST_OLLAMA=1 RELAY_TEST_REVIEWER=dolphin-phi:latest RELAY_TEST_COUNTER_FAULT=1`. Installed OpenCode with real local Dolphin Phi caught the deliberately removed decrement export. Installed Codex with real local Qwen 2.5 Coder 3B restored it. Second review, function checks, direct edit navigation, draft retention, Apply, Undo and restart passed. Both models unloaded. Antigravity planning was simulated. No live account prompts were sent.

### Resume

The trusted desktop shortcut opens `release/desktop-alpha.36/relay-ember`. The backup is `.RELAY.desktop.alpha35-20261230T060037.bak`. Alpha.35 remains installed. User profiles and active sessions were left intact. Temporary exports were removed. The disk had 78 GiB free, `.cache/` used 614 MiB and `release/` used 9.7 GiB. Older releases remain pending ownership and activity checks. Storage automation stays paused.

Wait for the owner before the next milestone. Consider showing pending review counts and direct review links in the Missions list, keeping ordinary conversation access separate. Include a desktop exercise for a staged file. Keep external planning offline and the unsupported cloud route disabled.

Resume with “Read AGENTS.md and docs/STATUS.md. Continue from alpha.36 with external planning offline.” Use GPT-6.3 Astra Medium for interface work, High for orchestration or permissions and Low for routine review.

## 30 December 2026 · Mission inbox

**Completed after Phase 10.** Tested main commit `67e847e0497368cd8fbde6bdb4b8888fd220858e`. When multiple missions need attention, open [Mission inbox](../src/renderer/MissionInbox.tsx) in Core. The [workspace list](../src/renderer/missionItems.ts) puts unread failures first, then live reviews and unread results. A single mission keeps its shortcut. Opening or dismissing a notice acknowledges only its matching turn. A pending approval remains until resolved or unavailable. Each mission has one latest unread outcome. Earlier turns stay in [mission history](RELAY-CORE.md#mission-chats).

### Verification

- Clean exports of the staged tree and main used Node 24.24.0, offline dependencies and a private X11 display. `npm test -- --maxWorkers=1` passed 458 tests, including [stale IDs and edit review states](../tests/unit/mission-items.test.ts). `npm run verify:foundation` passed runtime, types, lint, formatting, builds, 24 focused tests and 30 desktop cases with 15 conditional skips. The branch shell stopped after the team checks, so the remaining suite ran separately against the same tree.
- Playwright with `RELAY_TEST_CLI=1 RELAY_TEST_MISSION=1` passed [mission chat](../tests/e2e/mission-chat.spec.ts) and [managed teams](../tests/e2e/managed-team.spec.ts). The team command passed without the mission flag too. An initial test assumed an already checked model needed a new catalog check. The corrected loopback exercise verified a pending request, a failed run surviving a newer success, individual dismissal, keyboard focus and no extra submissions. Inspected at 360, 1024 and 1366 pixels.
- On main, `npm run bench:team` took 192 and 186 ms with two concurrent simulated workers. `npm run bench:og` retrieved 3/3 targets among 1,204 nodes with 10/11 cache hits and a 6.16 ms warm median.
- `SOURCE_DATE_EPOCH=1798587738 npm run dist:linux:repro` with the verified Electron archive produced matching AppImages with SHA-256 `0a459704ea042d3916f2b2319537e07942f0d250c9594131a0b9622709dca2cb`. The extracted and installed launchers passed `node scripts/check-offline.mjs` at 125% scale. Playwright passed 17 packaged checks and four installed checks with scripted responses.
- The installed [coding mission](../tests/e2e/team-code.spec.ts) passed in 1.9 minutes with `RELAY_BINARY` set to the alpha.35 launcher and `RELAY_TEST_PLANNER_FIXTURE=1 RELAY_TEST_MISSION=1 RELAY_TEST_OLLAMA=1 RELAY_TEST_REVIEWER=dolphin-phi:latest RELAY_TEST_COUNTER_FAULT=1`. Antigravity planning was simulated. Installed OpenCode with real local Dolphin Phi caught a deliberately removed decrement export. Installed Codex with real local Qwen 2.5 Coder 3B repaired it. Second review, independent checks, Apply, Undo and restart passed. Both models unloaded. No live account prompts were sent.

### Resume

The trusted desktop shortcut opens `release/desktop-alpha.35/relay-ember`. Its backup is `.RELAY.desktop.alpha34-20261230T052021.bak`. Alpha.34 remains installed. Profiles and running sessions were left intact. Temporary verification exports were removed. The project disk had 79 GiB free, `.cache/` used 613 MiB and `release/` used 9.3 GiB. Older builds remain pending ownership and activity checks. Storage automation stays paused.

Wait for the owner before the next milestone. Consider taking the user directly to the pending review inside a long mission transcript, preserving draft text and requiring explicit approval. Keep external planning offline and the unsupported cloud route disabled.

Resume with “Read AGENTS.md and docs/STATUS.md. Continue from alpha.35 with external planning offline.” Use GPT-6.3 Astra Medium for interface work, High for orchestration or permissions and Low for routine review.

## 30 December 2026 · Mission recovery

**Completed after Phase 10.** Tested main commit `ff4526b7ed5f954c0bea62b64007aae71c9f1cb6`. Core now flags failed and interrupted runs with **Review mission**. The [recovery panel](../src/renderer/MissionChat.tsx) shows the affected model, available delivery evidence and next steps. If the outcome is uncertain, check the previous run before restoring its text. Existing drafts are protected. Commands cannot be restored. Choose any source file, context and team again and approve a fresh preview. No request is automatically retried. See [mission chats](RELAY-CORE.md#mission-chats).

### Verification

- Clean exports of the staged tree and main used Node 24.24.0, offline dependencies and a private X11 display. `npm test -- --maxWorkers=1` passed 456 tests. The [restart test](../tests/unit/delegation.test.ts) reopens an interrupted turn and receipt, checks the notice and dismisses it across another restart without another submission. An earlier branch shell exited after the unit run. The remaining checks passed separately and the clean main run repeated the suite.
- `npm run verify:foundation` passed runtime, types, lint, formatting, builds, 24 focused checks and 30 desktop cases with 15 conditional skips. On main, `npm run bench:team` measured 208 and 173 ms with two concurrent simulated workers. `npm run bench:og` found 3/3 targets among 1,204 nodes, with 10/11 cache hits and a 7.09 ms warm median.
- `RELAY_TEST_CLI=1 RELAY_TEST_MISSION=1` with Playwright on [mission chat](../tests/e2e/mission-chat.spec.ts) and [managed teams](../tests/e2e/managed-team.spec.ts) passed. The team command also passed without the mission flag. A loopback failure removed the unavailable model. Rechecking the catalog preserved the restored text, and preparing a new preview kept the total at three submissions. The initial test had assumed the failed model was still available. Recovery controls were inspected at 360, 1024 and 1366 pixels.
- `SOURCE_DATE_EPOCH=1798586318 npm run dist:linux:repro` using the verified Electron archive produced matching AppImages with SHA-256 `3f0fa56a64b1d9f2b7ab766ad935f5c8e75dc1296a836bb7de3ef6d58d4f86b7`. Both the extracted and installed launchers passed `node scripts/check-offline.mjs` at 125% scale. Playwright passed 17 packaged checks and four installed checks with scripted responses, including empty startup, mission recovery and team coordination.
- The installed [coding mission](../tests/e2e/team-code.spec.ts) passed in 1.8 minutes with `RELAY_BINARY` set to the alpha.34 launcher and `RELAY_TEST_PLANNER_FIXTURE=1 RELAY_TEST_MISSION=1 RELAY_TEST_OLLAMA=1 RELAY_TEST_REVIEWER=dolphin-phi:latest RELAY_TEST_COUNTER_FAULT=1`. The Antigravity planner was simulated. Installed Codex and OpenCode used real local Qwen 2.5 Coder 3B and Dolphin Phi. Dolphin Phi rejected the deliberately removed decrement export, Qwen restored it and the second review passed. Independent checks, Apply, Undo and restart passed. Both models unloaded. No live provider accounts were used.

### Resume

The trusted desktop shortcut opens `release/desktop-alpha.34/relay-ember`. The previous shortcut backup is `.RELAY.desktop.alpha33-20261230T045645.bak`. Alpha.33 is still installed. User profiles and existing sessions were left intact. All temporary exports were removed, including the previous inactive checkout after checking its identity and all 312 tracked files. The project disk had 79 GiB free. `.cache/` used 612 MiB and `release/` used 8.9 GiB. Older releases were left intact pending ownership and activity checks. Storage automation remains paused.

Wait for the owner before the next milestone. Consider a single view of outstanding mission results and failures across the active workspace, so one successful completion cannot hide an older failure. Preserve the exact turn ID when opening or dismissing a notice. Keep external planning offline and the unsupported cloud route disabled.

Resume with “Read AGENTS.md and docs/STATUS.md. Continue from alpha.34 with external planning offline.” Use GPT-6.3 Astra Medium for interface work, High for orchestration or permission changes and Low for routine review.

## 30 December 2026 · Mission completion notices

**Completed after Phase 10.** Tested main commit `b93c03059e7dd776875f3d14b77ade76de280ded`. Core now shows a count of successful [mission runs](RELAY-CORE.md#mission-chats) with **Open mission** or **Open latest** and **Dismiss**. A notice stores only the turn ID under a workspace and mission key. Opening or dismissing it clears that exact turn. Starting the next run supersedes the old notice. Existing completed missions from older versions do not generate alerts on upgrade. A finished run can still need file review.

### Verified on the branch and clean main

- Node 24.24.0 with offline dependencies passed 455 tests via `npm test -- --maxWorkers=1`. The [delegation tests](../tests/unit/delegation.test.ts) check replacement, stale dismissal, multiple missions, restart, forgetting and cancellation. `npm run verify:foundation` passed runtime, types, lint, formatting, builds, 24 focused checks and 30 desktop tests with 15 conditional skips. An initial ES2024 test helper was replaced for ES2023 compatibility. X11 emitted window warnings during successful runs.
- `npm run bench:team` measured 249 and 208 ms with two concurrent simulated workers. `npm run bench:og` found all three targets among 1,204 nodes with 10/11 cache hits and a 7.9 ms warm median, compared with 6.96 ms on alpha.32.
- `RELAY_TEST_CLI=1 RELAY_TEST_MISSION=1 bash scripts/test-ember-x11.sh managed-team.spec.ts mission-chat.spec.ts` passed. The [delayed reply test](../tests/e2e/mission-chat.spec.ts) used a loopback fixture. The notice preserved the focused draft, stayed out of personal history, survived restart and opened the matching mission by keyboard with no extra request. Screenshots confirmed both controls at 360, 1,024 and 1,366 pixels. The team test used installed Codex and OpenCode with scripted replies and also passed without the mission flag.
- `SOURCE_DATE_EPOCH=1798579151 npm run dist:linux:repro` with the verified Electron archive produced matching AppImages with SHA-256 `c22ee84893c56aeba6680bdd85bc2839fc2b803807de31ddb21f020d94737644`. The extracted and installed launchers passed offline startup at 125% scale, 17 packaged cases and four installed scripted cases.
- The installed [coding mission](../tests/e2e/team-code.spec.ts) passed in 2.8 minutes with `RELAY_BINARY` set to the installed launcher and `RELAY_TEST_PLANNER_FIXTURE=1 RELAY_TEST_MISSION=1 RELAY_TEST_OLLAMA=1 RELAY_TEST_REVIEWER=dolphin-phi:latest RELAY_TEST_COUNTER_FAULT=1 bash scripts/test-ember-x11.sh team-code.spec.ts`. The planner was simulated. Local Dolphin Phi caught a deliberately omitted decrement export and Qwen 2.5 Coder 3B restored it. Independent checks, review, Apply, Undo and restart passed. No live account prompts were sent.

### Resume

The trusted desktop shortcut opens alpha.33. Its backup is `.RELAY.desktop.alpha32-20261230T031630.bak`. Temporary checkouts were removed. The cache occupies 612 MB and retained builds occupy 8.5 GB. Storage automation remains paused.

Wait for the owner before the next milestone. Consider showing missions that need attention after a failed or interrupted run, with a way to inspect the failure before requesting a fresh preview. Never automatically replay an uncertain submission.

## 30 December 2026 · Team follow-ups in mission chat

**Completed after Phase 10.** Tested main commit `d64fd23b62ca71088857a8741dab9be89b4c658d`. Type a follow-up in an open mission. Choose **Preview team** or press Tab then Enter. Enter in the field still previews the usual mission request. Slash commands keep their own actions. The [team guide](RELAY-CORE.md#coordinate-a-team) covers Autopilot and local model setup. The new button and `/team` share one approval path. A preview cannot authorize a run or an edit.

### Checks on the feature branch and clean main

- With Node 24.24.0 and offline dependencies, `npm test -- --maxWorkers=1` passed 454 tests. `npm run verify:foundation` passed runtime, types, lint, formatting, builds, 24 focused checks and 30 desktop cases with 15 conditional skips. X11 logged window warnings during successful tests.
- On clean main, `npm run bench:team` measured 255 and 243 ms with two concurrent simulated workers. The [previous run](#29-december-2026--team-missions-from-chat) measured 203 and 169 ms. These single samples include process startup. `npm run bench:og` recovered 3/3 targets in 1,204 nodes with 10/11 cache hits and a 6.96 ms warm median.
- `RELAY_TEST_CLI=1 RELAY_TEST_MISSION=1 bash scripts/test-ember-x11.sh managed-team.spec.ts mission-chat.spec.ts` passed with installed Codex and OpenCode and scripted replies. The [team test](../tests/e2e/managed-team.spec.ts) checked disabled and empty states, Tab then Enter, the previous answer in the same mission and no extra request before approval. Without the mission flag the explicit command passed too. Screenshots at 360, 1,024 and 1,366 pixels showed the button and send arrow together.
- `SOURCE_DATE_EPOCH=1798576747 npm run dist:linux:repro` with the verified Electron archive produced matching AppImages with SHA-256 `b06b38520b60172fb4088840a353f7fb849af6de8e0383fd092f54da394227d8`. Offline startup at 125% scale passed on the extracted and installed app. All 17 packaged and four installed scripted cases passed.
- The separate installed [coding mission](../tests/e2e/team-code.spec.ts) passed in 1.9 minutes. With `RELAY_BINARY` set to the installed launcher, run `RELAY_TEST_PLANNER_FIXTURE=1 RELAY_TEST_MISSION=1 RELAY_TEST_OLLAMA=1 RELAY_TEST_REVIEWER=dolphin-phi:latest RELAY_TEST_COUNTER_FAULT=1 bash scripts/test-ember-x11.sh team-code.spec.ts`. Local Dolphin Phi caught the deliberately removed decrement export and Qwen 2.5 Coder 3B restored it. Review, independent checks, Apply, Undo and restart passed. The planner was simulated. No live account prompts were sent.

### Resume

The trusted launcher opens alpha.32. The previous shortcut is saved as `.RELAY.desktop.alpha31-20261230T021851.bak`. Temporary checkouts are gone. Retained installations and builds occupy 8.1 GB and the cache occupies 611 MB. Keep storage automation paused.

Wait for the owner before the next milestone. Consider a private completion notice in Core that reopens the finished mission without copying the result into personal chat.

## 29 December 2026 · Team missions from chat

**Completed after Phase 10.** Tested main commit `2fe54056e0f70d8c96b8a3c759d0d30e0d200389`. In Core, type “Ask the team to prepare a site outline” and choose **Preview team**. **Chat instead** keeps the request in the personal conversation. The [team guide](RELAY-CORE.md#coordinate-a-team) covers Autopilot, the workspace gateway and checked local models. Use `/team` with a follow-up in the mission to share its last saved exchange with the local team. Each run needs approval. File edits need separate review.

### Verification on clean main

- Node 24.24.0 with offline dependencies passed 454 tests with `npm test -- --maxWorkers=1`. `npm run verify:foundation` passed runtime, types, lint, formatting, builds, 24 focused tests and 30 desktop cases with 15 conditional skips. An earlier development run was interrupted and passed on retry. X11 emitted window warnings during desktop tests.
- `npm run bench:team` measured 203 ms for matching and 169 ms for mixed simulated sessions. `npm run bench:og` found 3/3 targets across 1,204 nodes with 10/11 cache hits and a 6.5 ms warm median.
- `SOURCE_DATE_EPOCH=1798502427 npm run dist:linux:repro` with the verified Electron archive produced matching AppImages with SHA-256 `8bb7834295a276f7a5b621bf622e62328a0bb86f03038eb89aad4d70eb77a9e1`. Offline startup at 125% scale passed for both launchers. The extracted build passed 17 cases and the installed launcher passed four scripted cases.
- The [team chat test](../tests/e2e/managed-team.spec.ts) used installed Codex and OpenCode with scripted replies. It exercised the natural language preview, cancellation without requests, overlapping assignments, private follow-up and restart. The development suite also covered the explicit command. The team view was checked at 360 and 1,366 pixels.
- A separate [coding mission](../tests/e2e/team-code.spec.ts) passed in two minutes through the installed launcher. Set `RELAY_BINARY` to the installed launcher and run `RELAY_TEST_MISSION=1 RELAY_TEST_PLANNER_FIXTURE=1 RELAY_TEST_OLLAMA=1 RELAY_TEST_REVIEWER=dolphin-phi:latest RELAY_TEST_COUNTER_FAULT=1 bash scripts/test-ember-x11.sh team-code.spec.ts --reporter=list`. The planner was simulated. Local Dolphin Phi caught a deliberately removed decrement export, Qwen 2.5 Coder 3B repaired it and Dolphin Phi approved. Six independent checks, Apply, Undo and restart passed. No live account submission was made. The two alpha.30 approvals are spent.

### Resume

The trusted shortcut opens alpha.31. The prior shortcut is saved as `.RELAY.desktop.alpha30-20261229T053912.bak`. Earlier launches and profiles remain intact. Temporary build copies were removed. The cache occupies 611 MB and retained releases occupy 7.7 GB. Storage automation stays paused.

This remains a Linux alpha. Wait for the owner before another milestone. Suggested next step for the personal assistant is to offer a team follow-up button in mission chat with the same preview and approval rules as `/team`.

## 29 December 2026 · Parallel missions and local reassignment

**Phase 10 is complete for the agreed Linux alpha scope.** Tested main commit `7c387a9c2f63ce49fe115246205d818bd42ca1b6`. The [manager](../src/core/managed-team.ts) can fill an idle slot as soon as a prerequisite finishes. It can assign work to either approved local model. The single-worker option keeps work sequential. One unavailable local assignment can move to the other idle model before any text arrives. RELAY records both attempts and checks permissions again. The original server may already have received the assignment. Planning, integration, repairs and review stay with their selected models. File changes still require approval. See [Coordinate a team](RELAY-CORE.md#coordinate-a-team).

### Live mission

The owner approved two separate, single-use Antigravity Hydrogen High plans with billing disabled. Each received the public increment exercise and fixed JSON planning instructions with no tools. The checks used the RELAY core in a temporary runner, separate from desktop automation. The workspace, sample source and three private cases stayed local. The installed CLIs were Antigravity 1.6.3, Codex 0.180.0 and OpenCode 2.2.7. No native OpenCode cloud account was needed.

- Before the update the planner and first local assignment succeeded. The next worker reported unavailable. RELAY stopped before review and the disposable file was unchanged.
- On the tested update the second plan completed in a six-call mission in 159 seconds. Qwen 2.5 Coder 3B and Dolphin Phi handled three assignments via local Ollama, Qwen combined the edit and Dolphin Phi approved it. All three private checks passed. The runner verified the unchanged original before Apply, checked the written file and undid the edit. It also verified the mission record. This run needed no reassignment.
- Both local models ran sequentially on the 6.9 GiB host with immediate unload. The second run limited local assignment generation to 256 tokens in the temporary runner. It does not establish the cause of the earlier failure. Neither approval carries forward.

### Desktop and clean main

- [Parallel work](../tests/e2e/managed-team.spec.ts) held one worker open until the other completed a prerequisite and began the dependent task. The team view passed at 360 and 1,366 pixels. [Recovery](../tests/e2e/team-code.spec.ts) used a simulated planner, scripted local replies and an HTTP 503. It verified one planning request, reassignment, review, repair, Apply, Undo and restart. Both checks used installed CLIs on a disposable project. Run with `RELAY_TEST_CLI=1 RELAY_TEST_MISSION=1 RELAY_TEST_PLANNER_FIXTURE=1 bash scripts/test-ember-x11.sh managed-team.spec.ts team-code.spec.ts --reporter=list` after building.
- Clean main with Node 24.24.0 and offline dependencies passed 451 unit tests via `npm test -- --maxWorkers=1`. `npm run bench:team` measured 285 and 260 ms with fixtures. `npm run bench:og` found 3/3 targets in 1,204 nodes with 10/11 cache hits and a 7.35 ms warm median. `npm run verify:foundation` passed runtime, types, lint, formatting, builds, 24 focused checks and 30 desktop tests with 15 conditional skips.
- `SOURCE_DATE_EPOCH=1798498937 npm run dist:linux:repro` with the verified Electron archive produced two matching AppImages. SHA-256 `8bee58fcfb0a895261ec64fec16f9d42b4524fe33b670a9402f78fb69b891e39`. The extracted app and installed launcher passed standalone offline startup at 125% scale. The private desktop passed 17 packaged cases and four installed cases.
- A separate installed mission with `RELAY_TEST_MISSION=1 RELAY_TEST_PLANNER_FIXTURE=1 RELAY_TEST_OLLAMA=1 RELAY_TEST_REVIEWER=dolphin-phi:latest RELAY_TEST_COUNTER_FAULT=1` passed in two minutes. The planner was simulated. Local Qwen and Dolphin Phi did the work. The loopback harness removed `decrement` from the combined draft. Dolphin Phi requested that missing export, Qwen repaired it and Dolphin Phi approved. Six independent checks, Apply, Undo and restart passed.
- The trusted desktop shortcut launches `release/desktop-alpha.30/relay-ember`. Alpha.29 remains installed and the previous shortcut backup is `.RELAY.desktop.alpha29-20261229T044000.bak`. The owner’s profile and running session were left alone.

### Next session

Read the [roadmap](ROADMAP.md#remaining-phase-10-checks) and [working agreement](../AGENTS.md). The owner removed physical dual-monitor testing and native OpenCode cloud login verification from release scope. Keep native account execution disabled and the unrelated storage prototype paused. Alpha.30 is a prerelease. Wait for the next instruction before starting another milestone. The priority is AI orchestration and the personal assistant, particularly going from an ordinary chat request to a reviewed mission with a private follow-up thread.

## 29 December 2026 · Offline OpenCode renewal evidence

**Phase 10 remains open.** Tested main commit `37be6c150283d4a8e7f06f1f1505151010ed3b32`. The [setup helper](../scripts/login-opencode.mjs) now says renewal is unverified. The [installed CLI test](../tests/contract/opencode-events.test.ts) found that OpenCode 2.2.7 reported a warning on a simulated `invalid_grant` while running. After shutdown, standalone offline status listed the connection without a warning on both the original disposable profile and a database copy. Successful issuance, HTTP 403 and disconnect also produced no offline warning. RELAY rejected all four reports before opening a task.

- `node_modules/.bin/vitest run tests/contract/opencode-{events,login}.test.ts --maxWorkers=1 --reporter=verbose` passed 10 cases with Bubblewrap and simulated services. No real account, external submission or local model inference ran in this checkpoint. Packaged CLI and Antigravity scenarios used fixtures.
- Clean main with Node 24.24.0 and offline dependencies passed 442 tests via `npm test -- --maxWorkers=1`. `npm run bench:team` measured 268 and 230 ms. `npm run bench:og` found 3/3 targets in 1,204 nodes with 10/11 cache hits and an 8.05 ms warm median. `npm run verify:foundation` passed runtime, types, lint, formatting, builds, 24 focused checks and 30 desktop tests with 15 conditional skips.
- `SOURCE_DATE_EPOCH=1798497370 npm run dist:linux:repro` with the verified Electron archive produced matching AppImages with SHA-256 `fad52c568a1643f6bd540f5b41637b8847fcff57b982924b73b4c90988dced93`. The extracted AppRun passed the standalone offline check and 17 packaged tests on private X11. The extracted files matched the installed alpha.29 directory after the same sandbox helper setup. The terminal helper runs outside the package. No launcher or profile change was needed.

Next, see [remaining Phase 10 checks](ROADMAP.md#remaining-phase-10-checks). The [public API](https://opencode.ai/docs/build/api) and [provider guide](https://opencode.ai/docs/cli/providers/) reviewed again on 29 December gave no supported non-secret way to bind renewal to the credential a task presents. Keep native account tasks disabled until that proof is available. Avoid repeating a live login to resolve this limitation. The current host has one Wayland display. Run the [attended Ember check](EMBER-REVIEW.md#physical-monitors) when two physical displays and a composited Xorg session are available. Storage automation remains paused.

## 29 December 2026 · Export review in mission chat

**Phase 10 remains open.** Tested main commit `6f1b1ee941ef30ec66a51c67886bf299499e7493`. The [reviewer](../src/core/managed-team.ts) gets a [parsed comparison](../src/core/export-review.ts) when a proposed module lacks a function name mentioned in an export goal. The model decides whether the name is required. Keep private checks for every important behavior. The comparison skips ambiguous and oversized inventories.

### Local model evidence

- In development, one prompt made Dolphin Phi claim both exports were missing. Another produced contradictory feedback. The [mission test](../tests/e2e/team-code.spec.ts) now checks for an explicit missing-export report and guards against the observed false accusation. Moving the review instruction after the comparison gave the correct finding in a direct local probe and the complete development mission (3.4 minutes).
- The installed alpha.29 mission completed nine local calls in 3.8 minutes. Installed Codex ran Qwen 2.5 Coder 3B and installed OpenCode ran Dolphin Phi through local Ollama. With only `increment` privately checked, Dolphin Phi reported “Missing export: decrement”. RELAY withheld the edit until Qwen repaired it and Dolphin Phi approved it. All six independent behavior checks passed. Automated approval applied the edit to a disposable file. Undo restored the original and restart preserved the record without replay.
- This [controlled test](RELAY-CORE.md#verify-a-reviewer-requested-repair) used `RELAY_TEST_COUNTER_FAULT=1`. The [loopback harness](../tests/e2e/counter-fault.ts) removed one export from the first combined draft and unloaded each model after its turn. No verdict or repair was scripted. This shows a parser-assisted review of an injected fault. Unassisted detection of arbitrary defects remains unverified. Other desktop integration tests used fixtures. No external account requests or live Antigravity turns ran.

### Clean main verification

- Node 24.24.0 with offline dependencies. `npm test -- --maxWorkers=1` passed 442 tests. `npm run bench:team` measured 266 and 223 ms with fixtures. `npm run bench:og` recovered 3/3 targets across 1,204 nodes with 10/11 cache hits and a 7.88 ms warm median.
- `npm run verify:foundation` passed runtime, type checks, lint, formatting, builds, 24 focused checks and 30 desktop tests with 15 conditional skips. A separate scripted CLI mission passed on the feature branch.
- `SOURCE_DATE_EPOCH=1798496130 npm run dist:linux:repro` with the verified Electron archive produced two matching AppImages. SHA-256 `4fef1733a343aee65b87318228761b704d3c47c6314ed277abae8e7c9f0b93da`. The extracted AppRun and installed launcher passed `node scripts/check-offline.mjs` at 125% scale. The private X11 suite passed 17 packaged tests. The installed launcher passed three additional cases covering an empty profile, mission follow-ups and scripted repairs.
- The trusted desktop shortcut launches `release/desktop-alpha.29/relay-ember`. Alpha.28 remains installed and its shortcut backup is `.RELAY.desktop.alpha28-20261229T035642.bak`. Existing sessions and personal profiles were left alone.

Next, address [remaining Phase 10 checks](ROADMAP.md#remaining-phase-10-checks). Check for supported OpenCode renewal evidence before enabling native account tasks. Physical Ember testing requires an attended two-display Xorg session. Keep external submissions and new sign-ins subject to separate approval. Leave storage automation paused.

## 29 December 2026 · Private export checks

**Phase 10 remains open.** Tested main commit `663d7bbddfdb4c7def8703d751e7f019a952d803`. Alpha.28 checks up to six cases across named exports in one JavaScript module. [Add case](RELAY-CORE.md#check-a-javascript-function) copies the last export name. Change it to test another function. Approvals display each resolved name and input. The local cases remain outside model requests. The original single-name format still works.

### Model evidence

- The installed alpha.27 desktop ran a real mission through Codex with local Qwen 2.5 Coder 3B and OpenCode with local Dolphin Phi. The reviewer quoted the original expression as a defect. After two repairs the draft was withheld. Alpha.28 puts the original file first as background and asks the reviewer to identify defects in the current replacement.
- In two development runs on the revised desktop, the same local models produced both working exports immediately. Each draft passed six independent QuickJS cases across negative, zero and positive inputs. Both **unassisted repair tests failed** because the reviewer had no change to request. Neither test applied the draft. Preserve the rejection assertion.
- On installed alpha.28, a direct run with the complete counter assignment also passed all six checks immediately. In a separate [controlled fault experiment](../tests/e2e/counter-fault.ts), the loopback harness removed the real coder’s `decrement` export from the first combined draft. With only `increment` checked, Dolphin Phi approved that broken draft. The independent checks detected three missing-export failures before Apply. This is a real reviewer limitation.
- **Private checks triggered a successful repair.** With `RELAY_TEST_COUNTER_FAULT=private`, the same injected omission failed RELAY’s second local check before peer review. The coder received a generic failure. The installed desktop completed eight real local calls in about a minute. Codex planned, each CLI took two assignments, Codex combined and repaired, and OpenCode approved. Both private cases and all six independent checks passed. Automated approval applied the edit to a disposable file, Undo restored the original and restart retained all eight calls without replay. No reviewer verdict or repair was simulated. The harness modified only the first combined draft. This verifies repair triggered by local checks. Independent reviewer detection remains unreliable.
- The host reported 6.9 GiB RAM. Swap use reached 3.5 GiB during model testing and nearly 4 GiB of 4 GiB during later regression tests with model weights still cached. The kernel reported zero OOM kills. Allow both models to unload before heavy builds and desktop suites. No external planning or provider account prompts ran. The installed CLIs used real local inference only for the runs identified above. Other CLI desktop checks used simulated model replies and the Antigravity test executable.

### Verification

- Clean exports with Node 24.24.0, offline npm dependencies and private X11. On main, `npm test -- --maxWorkers=1` passed 439 tests. `npm run bench:team` recorded 215 and 170 ms. `npm run bench:og` found 3/3 targets among 1,204 nodes with 10/11 cache hits and a warm median of 6.57 ms. `npm run verify:foundation` passed runtime, types, lint, formatting, builds, 24 focused checks and 30 desktop tests with 15 conditional skips.
- Three separate desktop cases passed on the feature branch. [OpenCode](../tests/e2e/opencode.spec.ts) blocked both a mismatch and a missing second export, then applied and undid a passing edit with identical model requests. Paired edits and scripted mission repair passed. The [case editor](screenshots/cases-1024.png) was checked at 360, 1024 and 1366 pixels, including keyboard case entry and narrow wrapping.
- `SOURCE_DATE_EPOCH=1798493332 npm run dist:linux:repro` with the verified Electron archive produced matching AppImages. SHA-256 `31721634bd4eb2c4c1aed30046a5991971d1e764c0d289055a209a31072716ce`. The extracted AppRun and installed launcher passed `node scripts/check-offline.mjs` at 125% scale. With `RELAY_BINARY` set, 17 packaged cases passed and the installed launcher passed four checks covering a clean profile, OpenCode and Yggdrasil.
- The trusted shortcut now launches `release/desktop-alpha.28/relay-ember`. Alpha.27 remains installed. The previous shortcut is backed up on the desktop as `.RELAY.desktop.alpha27-20261229T031401.bak`. No personal profile, running session or account setting was changed. The disposable exports and temporary builds were removed. The project filesystem had 82 GiB free, `.cache/` used 610 MiB and `release/` used 6.5 GiB. Older releases were left intact pending ownership and activity checks.
- Test-only revision `f528a67ef5928b672b69783c7f6a483bb63059ac` added the private variant and support for wrapped source and export lists. The full unit, benchmark and foundation suites passed again, plus the two installed CLI scenarios with scripted responses. No packaged application source changed. Follow the [local reproduction steps](RELAY-CORE.md#verify-a-reviewer-requested-repair).

Next, improve independent review of missing exports. Preserve the private checks and require a genuine reviewer rejection, a corrected draft and a second approval in the reviewer-only scenario. Keep external planning offline and storage automation paused. See [remaining Phase 10 checks](ROADMAP.md#remaining-phase-10-checks).

Resume with “Read AGENTS.md and docs/STATUS.md. Continue Phase 10 from alpha.28 with external planning offline.” Use GPT-6.3 Astra High for orchestration and Low for routine review.

## 28 December 2026 · Mission edit repair

**Phase 10 remains open.** Test commit `f77957b44ff1617c699fb2ea661560e9cd186656` adds a [mission entry path](../tests/e2e/team-code.spec.ts) for the [two-model repair check](RELAY-CORE.md#verify-a-reviewer-requested-repair) and a separate [scripted loopback reviewer](../tests/e2e/counter-reviewer.ts). Production code, the trusted alpha.27 launcher, user profiles and account settings are unchanged.

### Installed desktop result

On a private X11 display, `RELAY_BINARY="$PWD/release/desktop-alpha.27/relay-ember" RELAY_TEST_MISSION=1 RELAY_TEST_CLI=1 bash scripts/test-ember-x11.sh team-code.spec.ts --reporter=list` passed with installed Codex and OpenCode, automated approval dialogs and simulated model responses. No Antigravity process, provider account or real inference ran. The test used a new profile and a disposable counter module.

- The test entered a mission through the keyboard, selected the coder and reviewer and checked the approved scope. Codex planned, worked and combined. OpenCode requested the missing decrement export. The test held the repair response until the file was verified unchanged and Apply was unavailable. Codex repaired and OpenCode approved.
- Both exports passed negative, zero and positive cases. The mission retained the same mission ID from preview to completion and omitted the code from the chat answer. Apply wrote the checked draft. Undo restored the original. Restart preserved the six-call receipt without replay.

### Verification and next step

Node 24.24.0 and offline npm dependencies in a clean index export. `npm test -- --maxWorkers=1` passed 437 tests. `npm run bench:team` measured 255 and 209 ms. `npm run bench:og` found 3/3 targets among 1,204 nodes with 10/11 cache hits and a 7.27 ms warm median. `npm run verify:foundation` passed runtime, types, lint, formatting, builds, 24 focused checks and 30 desktop tests with 15 conditional skips. The exports were removed. At handoff the project disk had 83 GiB free, `.cache/` used 609 MiB and `release/` used 6.1 GiB.

The host exposed 3.2 GiB RAM with 1.1 GiB available at preflight and about 2 GiB free swap. Neither selected model was loaded. The existing two-model check previously used up to 3.9 GiB swap on a 6.9 GiB host. Run the [real mission repair command](RELAY-CORE.md#verify-a-reviewer-requested-repair) separately from builds on a machine with enough memory. Keep the rejection and behavior assertions intact. An immediate approval does not exercise repair. Keep external planning offline and storage automation paused.

Resume with “Read AGENTS.md and docs/STATUS.md. Continue Phase 10 from mission edit repair with external planning offline.” Use GPT-6.3 Astra High for orchestration and Low for routine review.

## 28 December 2026 · Packaged Yggdrasil reader verification

**Phase 10 remains open.** Tested main commit `48f994ae07a4a813e08764b5140d8b4849c9e487` separates the acceptance fixture from the [production reader check](../tests/e2e/yggdrasil.spec.ts). The trusted desktop shortcut now runs `release/desktop-alpha.27/relay-ember`. Alpha.26 remains available. The previous shortcut was backed up as `.RELAY.desktop.alpha26-20261228T233656.bak` beside the original. No running session or personal profile was changed.

The production check asserts that the exercise bridge is absent. It dispatches one ordinary Local task to a temporary loopback server, verifies its request contains no graph context, switches readers and checks that only the acknowledged turn restores highlights. Acceptance retains the Codex fixture. The production [empty-profile check](../tests/e2e/clean.spec.ts) also passed.

### Verification of 48f994a

- Node 24.24.0, offline npm install and a clean index export on a private X11 display. `npm test -- --maxWorkers=1` passed 437 tests. `npm run verify:foundation` passed runtime, types, lint, formatting, builds, 24 focused checks and 30 desktop cases with 15 conditional skips. `npm run bench:team` measured 294 and 241 ms. `npm run bench:og` found 3/3 targets among 1,204 nodes with 10/11 cache hits and an 8.33 ms warm median.
- `SOURCE_DATE_EPOCH=1798480779 npm run dist:linux:repro` using the verified Electron archive produced matching AppImages with SHA-256 `834bc23e89675cf57b044434437be5f3e34d64ff8055e8e9cf3739aff3798af8`. The extracted AppRun and installed launcher passed `node scripts/check-offline.mjs` at 125% scale.
- With `RELAY_BINARY` set to the extracted AppRun and CLI, OpenCode and mission checks enabled, Playwright passed all 16 packaged cases listed in the [previous handoff](#28-december-2026--yggdrasil-handoff). The installed launcher passed clean startup and both Yggdrasil cases separately. Installed Codex and OpenCode used simulated local responses. Antigravity used a test executable. No live account or real model inference ran for this update.
- Scoped interface check passed for keyboard selection, List, confirmed versus unconfirmed delivery and switching readers. Production API and UI code were unchanged. The interrupted verification export was checked for inactivity and removed. The successful run removed its export and scratch builds. At handoff the project filesystem had 83 GiB free, `.cache/` used 609 MiB and `release/` used 6.1 GiB. Older releases were left intact pending ownership and activity checks.

Next, verify a reviewed mission edit and repair with real local models when memory permits. The host reported 3.2 GiB of RAM. Keep external planning offline. The paused storage branch remains separate. See [remaining Phase 10 checks](ROADMAP.md#remaining-phase-10-checks).

Resume with “Read AGENTS.md and the latest checkpoint. Continue Phase 10 from alpha.27. Keep external planning offline.” Use high GPT-6.3 Astra effort for isolation and low for routine review.

## 28 December 2026 · Yggdrasil handoff

**Phase 10 remains open. Development paused for handoff.** Resume from main. The tested application commit is `96c1eb61be3a0c45114cac432f40f6707a614d1f`. The owner’s trusted desktop shortcut still opens the verified **alpha.26** [mission chat build](#28-december-2026--mission-chats). Alpha.27 has not been installed. No profile, sign-in, Always connected preference or running app was changed during this handoff.

### Resume here

1. Separate the exercise-only part of [the Yggdrasil reader test](https://github.com/Hozaifah47/RELAY/blob/96c1eb61be3a0c45114cac432f40f6707a614d1f/tests/e2e/yggdrasil.spec.ts#L113) from the production scenario. I ran the whole file against the packaged app. After the normal map and List checks it called `window.relay.agentStart` to create a fixture task. [Production excludes that bridge](../src/shared/protocol.ts#L268). Keep it excluded. Preserve the acceptance check for switching readers and the production check for an empty profile. Use a supported production task for packaged reader switching.
2. Verify the correction on a feature branch, integrate it and repeat checks from clean main. Rebuild the package. The disposable export was removed after verifying all 308 source files and checking inactivity. Use the [packaging instructions](../README.md) and record the new digest. Test the installed launcher before backing up and updating the shortcut under [the standing instructions](../AGENTS.md).
3. Continue prioritizing the assistant and managed teams. Verify a mission edit and reviewer-requested repair with sufficient memory. Keep external planning offline pending explicit approval. A single Wayland monitor and 3.2 GiB of visible RAM limited this session. [Remaining Phase 10 checks](ROADMAP.md#remaining-phase-10-checks) include physical Xorg displays and supported OpenCode renewal evidence.

### Alpha.27 verification

- Refined the canopy and inspector at [1,366 × 768](screenshots/yggdrasil-1366.png) and [1,024 × 700](screenshots/yggdrasil-1024.png). Foliage uses separate deterministic variation so it cannot move the curve used to show confirmed delivery. The graph checks now cover visible playback rows and the token meter. Recipient, revision and acknowledgment requirements remain unchanged.
- After Git fast-forward integration, all 104 remote heads checked were contained in main. Only the paused local storage branch remained separate. No stable tag was created.
- Clean main used Node 24.24.0, `npm ci --offline`, `npm test -- --maxWorkers=1` (437 passed) and `npm run verify:foundation` (runtime, type, lint, format, build, 24 focused checks and 30 desktop cases passed, 15 conditional skips). Private X11 emitted transient window warnings. The earlier alpha.26 ObjectGraph timeout did not recur.
- `npm run bench:team` measured 346 and 284 ms with fixtures. `npm run bench:og` retrieved 3/3 targets from 1,204 nodes with 297 of 54,693 tokens and an 11.21 ms warm median. On clean main the 1,000-node map opened in 253 ms and search plus focus took 116 ms.
- `npm run dist:linux:repro` produced matching AppImages with SHA-256 `30ecd7a1421064a4b55c07e0ed7c5a55966fb606c116542f9f945b003775f0fa`. Standalone 125% launch, SQLite, FTS5, network sampling and clean exit passed.
- With `RELAY_BINARY` set to the extracted AppRun, `RELAY_TEST_STANDALONE=1 RELAY_TEST_CLI=1 RELAY_TEST_OPENCODE=1 RELAY_TEST_MISSION=1 bash scripts/test-ember-x11.sh clean.spec.ts objectgraph.spec.ts yggdrasil.spec.ts core.spec.ts provider.spec.ts opencode.spec.ts handoff.spec.ts managed-team.spec.ts mission-chat.spec.ts --reporter=list` yielded **15 passed, 1 failed**. The failure is described above. Mission follow-ups, reviewed handoff, repair, ObjectGraph controls and the 1,000-node case passed. Installed Codex and OpenCode used simulated local replies. Antigravity used a test executable. No live accounts or real inference ran for alpha.27.

## 28 December 2026 · Mission chats

**Phase 10 remains open.** The trusted desktop shortcut now opens `release/desktop-alpha.26/relay-ember`. Quit an older running copy fully before opening it. The previous alpha.24 launcher and shortcut backup are preserved. No running app, sign-in or personal profile was changed.

Start in Core with `/mission` and a goal. In the [mission conversation](screenshots/mission-chat.png), review each request and choose one worker or a local team. [Setup, retention and follow-ups](RELAY-CORE.md#mission-chats) explain which text is saved and sent. Check the workspace connection and explicitly select Antigravity for a text-only reply. Always connected remains personal. A lead can split a bounded task into up to four assignments. RELAY manages the workers and reviews within one approved run. Applying edits needs separate review.

The release includes private task drafts at `439cb05`, mission conversations at `fc6fe2b` and the strict profile checks at **`90428cd5a22268a943845dccd9a0edb2400c4bb5`**. The latter was tested from a clean main index export using Node 24.24.0 and `npm ci --offline`. All 102 remote branch tips at integration were contained in main. The paused local storage prototype remains separate. The GitHub connector returned 404, so integration used a verified Git fast-forward.

### Alpha.26 verification

- `npm test -- --maxWorkers=1` passed 437 tests. `npm run bench:team` measured 242 and 190 ms with fixtures. `npm run bench:og` retrieved 3/3 targets from 1,204 nodes with 300 of 54,696 tokens and a 9.66 ms warm median.
- `npm run verify:foundation` passed runtime, type, lint, formatting, 24 focused tests, builds and 30 desktop cases with 15 conditional skips on private X11. The first clean run timed out after 3.5 seconds waiting for **Forget node**. The unchanged ObjectGraph test passed three times in isolation and again in the complete rerun. Cause unconfirmed. X11 emitted transient window warnings.
- `npm run dist:linux:repro` built two identical AppImages with SHA-256 `69600445741fd7c25b1e7996df384111a91ab8e8c03b6366c98af633eb8ceb31`. Checked for test content. Standalone 125% launch, SQLite, FTS5, network sampling and exit passed on both the extracted AppRun and installed wrapper.
- With `RELAY_BINARY` set to AppRun, `RELAY_TEST_STANDALONE=1 RELAY_TEST_CLI=1 RELAY_TEST_OPENCODE=1 RELAY_TEST_MISSION=1 bash scripts/test-ember-x11.sh clean.spec.ts core.spec.ts provider.spec.ts opencode.spec.ts handoff.spec.ts managed-team.spec.ts mission-chat.spec.ts --reporter=list` passed 13 cases. The installed launcher passed 12 excluding the dedicated OpenCode edit case. Reviewed the mission thread at 360 and 1,366 pixels. Denial sent nothing. A follow-up omitted unrelated personal text and reopening the conversation did not replay a request.
- Installed Codex and OpenCode used simulated loopback replies for the mission, review, repair and handoff. A disposable Antigravity executable checked strict mode and the personal chat boundary. No live external accounts or real model inference ran for alpha.26. The machine exposed 3.2 GiB RAM and around 1.3 GiB available after tests. Avoid loading Qwen or Dolphin alongside builds. Earlier real local results are recorded below.

Next, verify an end-to-end mission edit with real local inference on sufficient memory. Keep external planning offline. [Remaining release checks](ROADMAP.md#remaining-phase-10-checks) include live provider evidence and physical display testing. The Yggdrasil visual refinement and two-model repair still need work. No stable tag was created.

## 28 December 2026 · Reviewed handoffs

**Phase 10 remains open.** The verified desktop shortcut now starts `release/desktop-alpha.24/relay-ember`. Quit an older running version fully before opening it. The owner approved keeping this shortcut up to date after launcher tests. The previous launcher was backed up and desktop validation and trust checks passed. No profile or account settings were changed.

The three integrated checkpoints are `b127da5` for defect-based review, `8cd1d5e` for [reviewed handoffs](RELAY-CORE.md#hand-off-an-inspection-to-codex) and `09ca93288d88ed07b59fca4193f28c0ceabc0999` for the [Team workspace](screenshots/team-review.png). The three feature tips and all 99 remote heads checked were included in local main. The paused local storage prototype stays separate.

### Alpha.24 verification

- Rechecked all 302 tracked files in the interrupted export against the main index. The saved clean-run logs show 434 unit tests, 24 focused checks, runtime, types, lint, formatting, builds and 28 desktop tests passing with 15 conditional skips. Team benchmarks took 241 and 196 ms. ObjectGraph found 3/3 targets with 300 of 54,696 tokens and a 7.3 ms warm median.
- Two reproducible builds matched. Rechecked AppImage SHA-256 `09a6d7cc3a822f09d09a202f9e038ac149e209895d711baafab3207c31029a60`. After the earlier restart the old extraction had a truncated executable and failed startup. A fresh extraction passed standalone 125% launch, sandbox, network, SQLite and FTS checks. The previous restart cause is unknown.
- `RELAY_TEST_CLI=1 RELAY_TEST_STANDALONE=1 bash scripts/test-ember-x11.sh clean.spec.ts managed-team.spec.ts handoff.spec.ts core.spec.ts provider.spec.ts --reporter=list` with the extracted AppRun passed ten tests. The installed launcher passed the seven cases excluding Core and the standalone checks. X11 logged transient display warnings. Reviewed the task controls, keyboard focus, history, approval preview and confirmed F3 receipt at desktop and narrow widths.
- With the installed launcher, `RELAY_TEST_CLI=1 RELAY_TEST_OLLAMA=1 bash scripts/test-ember-x11.sh handoff.spec.ts --reporter=list` passed in 25.1 seconds. Both installed CLIs used local Qwen 2.5 Coder 3B. The inspection identified subtraction. Codex suggested addition but guessed an unseen line. This verified the reviewed transfer, not the accuracy of a proposed edit. No live external planner or CLI account ran.

The next local priority is a private, editable chat-to-task draft. Keep the two-model repair experiment separate from builds and avoid repeating the memory pressure of the earlier run. The [remaining checks](ROADMAP.md#remaining-phase-10-checks) still require physical displays and supported OpenCode renewal evidence. External planning stays offline.

## 28 December 2026 · Two local models in one packaged team

**Phase 10 remains open.** The unchanged alpha.23 desktop from `279f860` completed a coding task with two installed CLIs and two real local models. The [repeatable check](../tests/e2e/team-code.spec.ts) and [operator instructions](RELAY-CORE.md#repeat-the-two-model-edit) were verified at commit `09795b21d05e994986578f5ddc0ea61c82d56b42`. No new production build or sign-in was needed. The retained AppImage matched its recorded checksum. The desktop shortcut still points to alpha.21. Start the verified version with `./release/desktop-alpha.23/relay-ember` from this checkout.

### What the team did

The desktop check selected **Codex · qwen2.5-coder:3b** and **OpenCode / dolphin-phi:latest**. Both models were present in the local Ollama catalog with different IDs and digests. With the single-worker limit enabled, Qwen planned the fix, each model handled two assignments, Qwen combined the results and Dolphin Phi approved the draft. The private check confirmed that `increment(7741)` returned `7742`. The original file stayed unchanged until the test approved Apply. Undo restored the original. Reopening the disposable profile showed the same seven calls and no replay. The run took 2.7 minutes. No simulated planner, remote inference or CLI account was used in this case.

### Verification of the two-model check

- `RELAY_BINARY="$PWD/release/desktop-alpha.23/relay-ember" RELAY_TEST_OLLAMA=1 RELAY_TEST_REVIEWER=dolphin-phi:latest bash scripts/test-ember-x11.sh team-code.spec.ts --reporter=list` passed. The test used the real desktop controls, a disposable source file and automated approval dialogs. Scoped anti-slop review passed for the keyboard worker limit, exact model names in the dialog and saved call records. The private display compositor logged transient window warnings.
- A clean staged export used Node 24.24.0, npm 10.9.9 and `npm ci --offline --no-audit --no-fund`. `npm test -- --maxWorkers=1` passed 414 tests. `npm run bench:team` measured 220 and 197 ms. `npm run bench:og` found 3/3 targets among 1,204 nodes with 10/11 cache hits and a 6.86 ms warm median.
- `RELAY_TEST_X11=1 npm run verify:foundation` passed the runtime, TypeScript, lint, formatting, builds, 24 focused tests and 28 desktop cases on a private display. Fourteen cases were conditional skips. The original packaged `team-code.spec.ts` run with `RELAY_TEST_OLLAMA=1` and no reviewer override passed separately in 36.7 seconds with a simulated Antigravity planner and real local Qwen through both installed CLIs.

### Remaining work after the two-model check

This verifies one model pair and a small JavaScript change. Swap use briefly reached 3.9 GiB on the 6.9 GiB host. Run local inference separately from builds. The disposable checkout and profiles were removed. The project disk had 84 GiB free, `.cache/` used 606 MiB and `release/` used 4.8 GiB. Keep the paused storage prototype separate. Follow the [storage limits](../AGENTS.md#storage-on-every-run).

The owner kept external planning offline. Preserve Always connected for personal chat. Live external planning needs separate approval. Native OpenCode Console tasks remain disabled pending [provider renewal evidence](ARCHITECTURE.md#reviewed-opencode-account-turns). The physical Ember check still requires two extended monitors on Xorg. The next local coding check is to verify repair of a rejected edit across different models with the source protected until review.

Resume with “Read AGENTS.md and the latest checkpoint. Continue Phase 10 from the two-model check. Verify local repair and review. Keep external planning offline.” Use high GPT-6.3 Astra effort for isolation and low for routine review.

## 28 December 2026 · Managed coding teams

**Phase 10 remains open.** Tested main commit `279f860daa0a2b8b19788b8ac19707a3798c63ab` connects [Core and Team](RELAY-CORE.md#coordinate-a-team) to the [coordinator](ARCHITECTURE.md#managed-team-runs). Start the verified desktop from the repository with `./release/desktop-alpha.23/relay-ember`. The existing desktop shortcut still selects alpha.21.

Choose Autopilot, check the workspace models under F2 and type `/team` followed by a goal. For code, choose a preferred local coder, preview a source edit and open **Coordinate a team**. Select the lead and reviewer. The reviewer can use another model ID on the same server. One approval covers planning, dependent assignments, integration, review and up to two repairs within eleven calls and ten minutes. File writes require separate review. Stop cancels active turns. Recent tasks stores call metadata and review outcomes. Restart never replays the run. Keep profiles with these receipts on alpha.23 or later.

### Clean verification of 279f860

Repeated staged checks on 27 December from a clean export of main using Node 24.24.0, npm 10.9.9, `npm ci --offline --no-audit --no-fund` and checksum-verified Electron 45.8.1. On 28 December, recovered the matching image after a reboot and repeated packaged checks with disposable profiles. All 301 tracked files in the export matched the tested revision.

- `npm test -- --maxWorkers=1` passed 414 tests, including [31 team cases](../tests/unit/managed-team.test.ts). `npm run bench:team` measured 191 and 172 ms. `npm run bench:og` found 3/3 targets among 1,204 nodes with 10/11 cache hits and a 6.60 ms warm median.
- `node_modules/.bin/vitest run tests/contract/cli-local-account.test.ts` passed 24 cases. `npm run test:antigravity-local` passed five and `npm run test:opencode-preflight` passed three.
- `RELAY_TEST_X11=1 npm run verify:foundation` on private composited Xvfb passed runtime, types, lint, formatting, builds, 24 focused tests and 28 desktop cases with 14 conditional skips. Separate runs with `RELAY_TEST_CLI=1` and `RELAY_TEST_OPENCODE=1` passed [approval, routing and repairs](../tests/e2e/managed-team.spec.ts), both Codex account receipt cases, OpenCode edit and undo and Always connected revocation using simulated responses.
- With `RELAY_TEST_OLLAMA=1`, the [local contract](../tests/contract/managed-team-local.test.ts) ran real Qwen 2.5 Coder 3B through installed Codex and OpenCode. The team returned 42 and 63, then planned and corrected a JavaScript function and passed a private check. [Desktop coding](../tests/e2e/team-code.spec.ts) used a [strict Antigravity fixture](../tests/fixtures/agy.c) for planning and real local Qwen through both installed CLIs. The original file stayed unchanged until approval. Apply and undo both passed. Qwen sometimes wrapped the correct source in Markdown. The coordinator accepts one complete block before syntax, function and review checks. Mixed prose or multiple blocks fail.
- Scoped anti-slop review passed for team controls, feedback and receipts. The focus indicator stayed visible. Enter opened dependencies and receipt details. Task details fit at 1,366 and 360 pixels without horizontal overflow. Denying the first review sent no model request.
- `SOURCE_DATE_EPOCH=1798375650 npm run dist:linux:repro -- -c.electronDist="$zip"` produced identical Linux x64 AppImages with SHA-256 `d46d12a867df3bfc17f28ed5900155e62f910a08e91e92da11008d8c5e368e37`. All 13 packaged Playwright cases passed, including empty startup, both CLI catalogs, team coordination, chat, revocation and OpenCode edit and undo. `node scripts/check-offline.mjs` passed at 125% scaling through the extracted launcher. With `RELAY_BINARY` set to the absolute `release/desktop-alpha.23/relay-ember` path, `RELAY_TEST_STANDALONE=1 RELAY_TEST_OLLAMA=1 bash scripts/test-ember-x11.sh team-code.spec.ts --reporter=list` repeated offline startup and the real local coding run through the packaged app. The five calls, private check, reviewed edit and undo passed in 1.7 minutes. The virtual display compositor logged transient X11 window and region warnings.

### Remaining work after alpha.23

The owner kept external planning offline. No live account submission or sign-in ran. A strict Antigravity planner, dedicated Codex account or configured Codex-API or OpenCode-API model can receive the displayed goal once after explicit approval. Live planning remains unverified. Personal Always connected remains separate. Native OpenCode Console execution stays disabled pending [renewal evidence](ARCHITECTURE.md#reviewed-opencode-account-turns). The OpenCode model menu uses the configured service catalog. Only one local model ran real inference. Next, verify distinct coder and reviewer models locally when a second compatible model is available. Keep the [attended display check](EMBER-REVIEW.md#physical-monitors) for a two-monitor Xorg session.

Removed the verified 1.2 GiB disposable checkout and scratch extraction. The retained alpha.23 desktop, AppImage and checksum occupy 420 MiB under `release/desktop-alpha.23/`. At handoff, `.cache/` used 606 MiB, `release/` used 4.8 GiB including legacy builds and the project disk had 84 GiB free. Older artifacts with uncertain retention or launcher dependencies were left alone. The paused storage prototype `feat/storage-lifecycle` stays separate. Follow the [storage limits](../AGENTS.md#storage-on-every-run).

Resume with “Read AGENTS.md and the latest checkpoint. Continue Phase 10 from alpha.23. Prioritize managed coding work. Keep external planning offline and preserve Always connected.” Use high GPT-6.3 Astra effort for isolation and low for routine review.

## 27 December 2026 · Team account delivery recovery

**Phase 10 remains open.** The tested main commit is `386d8b871cfbd21b16eaad3b36d5dfc2fc003562`. [Team → Recent tasks](RELAY-CORE.md#dedicated-codex-account) now distinguishes a prompt that stayed local, a possible submission and a verified reply. Check the account before repeating a task with uncertain delivery. RELAY skips fallback preparation and the retry shortcut in that case.

The [delivery record](ARCHITECTURE.md#account-task-delivery) must be saved before the adapter can release text. Restart preserves the warning even if RELAY stopped between the write and the send. The receipt contains no prompt, reply or credential. Alpha.22 reads earlier receipts. Once this version records an account task, keep the profile on alpha.22 or later because older versions can reject the added field.

### Clean verification of 386d8b8

On 26 December, repeated staged checks on a clean export of main with Node 24.24.0, npm 10.9.9, `npm ci --offline --no-audit --no-fund` and checksum-verified Electron 45.8.1. Rechecked the retained image and logs on 27 December.

- `npm test -- --maxWorkers=1` passed 383 tests, including [receipt recovery](../tests/unit/delegation.test.ts) and [credential expiry during a write](../tests/unit/opencode-account.test.ts). `npm run bench:team` measured 232 and 251 ms. `npm run bench:og` found 3/3 targets among 1,204 nodes with 10/11 cache hits and a 6.86 ms warm median.
- Separate `node_modules/.bin/vitest run tests/contract/<name>.test.ts --reporter=verbose` runs passed [cli-local-account](../tests/contract/cli-local-account.test.ts) (24), [opencode-team](../tests/contract/opencode-team.test.ts) (7) and [opencode-route](../tests/contract/opencode-route.test.ts) (9). `npm run test:opencode-preflight` passed 3 checks and `npm run test:antigravity-local` passed 5.
- `RELAY_TEST_X11=1 npm run verify:foundation` on private composited Xvfb passed runtime, types, lint, formatting, builds, 24 focused tests and 28 desktop cases with 12 conditional skips. With `RELAY_TEST_CLI=1 RELAY_TEST_OPENCODE=1`, the two [account cases](../tests/e2e/cli.spec.ts) and [OpenCode edit and undo](../tests/e2e/opencode.spec.ts) passed separately.
- Scoped anti-slop review passed for the new messages. They state what RELAY knows and when to check the account. The tests checked preview widths of 1,366 and 360 pixels. At 360 pixels, Enter opened Recent tasks and the completed and stopped receipts fit without horizontal overflow.
- `SOURCE_DATE_EPOCH=1798292061 npm run dist:linux:repro -- -c.electronDist="$zip"` produced identical Linux x64 AppImages with SHA-256 `49861b1e7863d1ccc1b2ad24d5abfa0c0d18e2ce71a24c42bd3004d19e7756bb`. The extracted app used the system sandbox helper. `node scripts/check-offline.mjs` passed at 125% scaling. Eleven packaged Playwright cases passed, including empty startup, chat continuity, Always connected revocation, both account receipts and the OpenCode edit.

### Remaining work after alpha.22

One 126 MiB image and its checksum remain in `release/repro-alpha.22/`. The launcher still points to alpha.21. This run used disposable profiles and no live sign-in or model submission. The owner's Always connected setting stays in place. Both temporary checkouts, scratch builds and the extraction are gone. The disk had 85 GiB free, with 604 MiB in cache and 4.4 GiB in releases including earlier builds. The paused storage prototype `feat/storage-lifecycle` at `1caa097` stays separate. Follow the [storage limits](../AGENTS.md#storage-on-every-run).

Only the laptop panel was connected on Wayland. Run the [attended Ember check](EMBER-REVIEW.md#physical-monitors) when two extended physical displays are available on composited Xorg. Keep native OpenCode account tasks disabled pending [provider-supported renewal evidence](ARCHITECTURE.md#reviewed-opencode-account-turns). The offline receipt tests cannot establish which credential a live service accepted. Repeating a login or sending another prompt will not settle that question.

Resume with “Read AGENTS.md and the latest checkpoint. Continue Phase 10 from alpha.22. Keep account tests offline and preserve Always connected.” Use high GPT-6.3 Astra effort for isolation and low for routine review.

## 26 December 2026 · OpenCode credential events

**Phase 10 remains open.** Main revision `edbc6f65d8e9053c111ba0c86b57558b146d46a3` finishes the [credential event contract](../tests/contract/opencode-events.test.ts). Only tests and documentation changed. The [fixture](../tests/fixtures/opencode-events.py) used installed OpenCode 2.2.7 with a disposable login and simulated Console in a private network. The event checks used empty sessions without a model listener.

- Successful renewal, HTTP 403 and a lost response produced no `credential.updated` event and no status warning. Only the successful run presented the new token to the issuer. An explicit `invalid_grant` produced a warning and no update.
- Changing a disposable credential label emitted exactly one update for the expected credential in each run. The [stream comparison](ARCHITECTURE.md#opencode-credential-events) uses session IDs to mark the observation windows. Neither the event count nor a missing warning establishes renewal. The account adapter continues to require independent evidence.

### Clean verification of edbc6f6

Tested a staged export, then repeated acceptance on the exact main tree with Node 24.24.0, npm 10.9.9, `npm ci --offline --no-audit --no-fund` and checksum-verified Electron 45.8.1.

- `node_modules/.bin/vitest run tests/contract/opencode-events.test.ts --reporter=verbose` passed four cases. Separate runs of the [session](../tests/contract/opencode-session.test.ts) and [Team](../tests/contract/opencode-team.test.ts) contracts passed eight and seven cases. `npm run test:opencode-preflight` and `npm run test:antigravity-local` passed three and five checks respectively.
- `npm test -- --maxWorkers=1` passed 378 tests. `npm run bench:team` took 188 and 170 ms. `npm run bench:og` retrieved 3/3 targets from 1,204 nodes with 10/11 cache hits and a 5.92 ms warm median.
- `RELAY_TEST_X11=1 npm run verify:foundation` on private composited Xvfb passed runtime checks, types, lint, formatting, builds and 24 focused tests. The staged run passed 27 desktop cases with 12 conditional skips. Passing the private Xvfb process ID enabled the virtual resize check on clean main, which passed 28 desktop cases with 11 conditional skips. `npm run test:opencode-desktop` passed the isolated edit and undo.
- `SOURCE_DATE_EPOCH=1798242946 npm run dist:linux:repro -- -c.electronDist="$zip"` produced two identical Linux AppImages matching the [alpha.21 checksum](#clean-verification-of-9fc3bb6). The extracted app used the system sandbox helper. `node scripts/check-offline.mjs` and nine packaged Playwright cases passed, including a clean profile, Always connected revocation and an OpenCode edit. No test content was found in the package.

### Remaining work after event checks

This run used no live sign-in or external prompt and changed no launcher or user profile. The owner's Always connected setting stays in place. Removed the two disposable checkouts, build copies and package extraction. The project disk had 85 GiB free. Cache used 604 MiB and existing releases used 4.3 GiB. The paused storage prototype `feat/storage-lifecycle` at `1caa097` stays separate. Follow the [storage limits](../AGENTS.md#storage-on-every-run).

Keep native OpenCode tasks disabled. The next decision depends on a supported way to verify issuance and presentation without exposing credentials. Check for a provider-supported mechanism before doing more live work. Do not repeat a login or submit a prompt to test event counts. The [physical Ember check](EMBER-REVIEW.md#physical-monitors) needs two extended displays on composited Xorg. This host had one display on Wayland.

Resume with “Read AGENTS.md and the latest checkpoint. Continue Phase 10 from the OpenCode event results. Keep account tests offline and preserve Always connected.” Use high GPT-6.3 Astra effort for isolation and low for routine review.

## 26 December 2026 · Always connected

**Phase 10 remains open.** The verified code revision is `9fc3bb69ca9396c9122ea5b16f9ca23ad8daa487` on main and `feat/always-connected-chat`. The GitHub connector returned 404. Native Git push, fast-forward and fetch succeeded. The paused local storage prototype `feat/storage-lifecycle` at `1caa097` remains separate.

### Startup and privacy

The owner chose [Always connected](RELAY-CORE.md#continuous-personal-chat) with Antigravity Hydrogen High on this computer. Fully quit any older version and open the desktop shortcut. Wait for the model name before pressing Enter. A failed check keeps the draft in place. **Retry connection** checks the account again. **Turn off** or **End chat** cancels automatic connection.

Each launch checks the dedicated profile, CLI version, strict chat, model, quota and policy. Earlier messages stay in local history. Only new exchanges from the current session go into follow-ups. End chat before changing accounts inside a profile. The saved [profile check](ARCHITECTURE.md#relay-core) identifies the directory. It cannot detect a different account in that directory. New profiles start offline. The owner requested administrator access only for specific actions requested individually. No root permissions were granted and no tool policy changed.

### Clean verification of 9fc3bb6

- Tested a staged export, published the feature, then repeated acceptance from a clean export of the exact main commit. Compared the tracked files with the index. Used Node 24.24.0, npm 10.9.9, `npm ci --offline --no-audit --no-fund` and checksum-verified Electron 45.8.1. The first workspace launch failed before startup with an unprivileged bundled helper. The clean runs used the existing system sandbox helper.
- `npm test -- --maxWorkers=1` passed 378 tests. `npm run test:antigravity-local` passed five offline checks. `npm run bench:team` took 185 and 176 ms. `npm run bench:og` found 3/3 targets in 1,204 nodes using 299 of 54,695 tokens with 10/11 cache hits and a 6.55 ms warm median.
- On private composited Xvfb, `RELAY_TEST_X11=1 npm run verify:foundation` passed runtime checks, types, lint, formatting, builds, 24 focused tests and 28 desktop cases with 11 conditional skips. `RELAY_TEST_CLI=1` enabled all seven Core and provider cases. The [three-launch test](../tests/e2e/provider.spec.ts) verified opt-in, startup without a message, a simulated reply, revocation and retained local history at 360 px. X11 emitted transient teardown warnings.
- `SOURCE_DATE_EPOCH=1798242946 npm run dist:linux:repro` produced two matching Linux x64 AppImages with SHA-256 `ffa01e348950304e09957f709f140e5a7a911462aed07c9b6dda53b9c45b1385`. Tested the extracted package on private X11 with the system sandbox helper. No test markers were found. Standalone offline startup, FTS5, SQLite, clean exit and nine packaged cases passed. The installed launcher passed standalone startup and eight cases.
- The installed alpha.21 launcher connected a disposable RELAY profile to the dedicated Antigravity 1.6.3 account in 18.42 seconds after the editor appeared. Verified strict mode, `gemini-4-hydrogen-high`, Always connected, zero turns and zero tasks. No live model submission ran. The [earlier two-message test](#26-december-2026--live-antigravity-conversation) used alpha.20.
- After acceptance, saved only the approved startup preference in the existing profile. A read-only check matched the dedicated profile, CLI version, model and chat settings. Backed up the previous launcher and updated only the executable path to `release/desktop-alpha.21/relay-ember`. Desktop validation and GNOME trust passed. The new install uses 420 MiB. Both disposable build exports and the temporary app profile were removed. Kept earlier launcher backups and their target builds. The project drive had 85 GiB free and `/tmp` had 3.3 GiB free. Cache used 604 MiB and release files used 4.3 GiB.

### Remaining work

See the [two outstanding checks](ROADMAP.md#remaining-phase-10-checks). The available Wayland session has one physical display. Run the attended placement test on two extended physical monitors under composited Xorg. Keep native OpenCode account tasks disabled pending provider-supported evidence of isolated renewal and recovery without replay. No stable release tag. Use low effort for review and high for remaining Phase 10 work.

## 26 December 2026 · Live Antigravity conversation

**Personal chat verified on the packaged desktop. Phase 10 remains open.** Tested and pushed main revision `b08126d3a2e8c99d70453e215f6dc613ed082ccf`. The GitHub connector returned 404. Native Git push and fast-forward integration succeeded. All 89 remote tips at verification were included. The paused local prototype `feat/storage-lifecycle` at `1caa097` stays separate.

### Talking to RELAY

The installed desktop shortcut opens `release/desktop-alpha.20/relay-ember`. Quit an older process fully first. Click **Connect Antigravity** and approve the account check. Choose **Gemini Hydrogen (High)**, then **Start continuous chat** and **Start chat**. Press Enter for each new message. The grant ends after 30 minutes, on restart or when you choose **End chat**. [Personal chat](RELAY-CORE.md#continuous-personal-chat) starts offline each launch. Earlier messages remain available locally.

The installed Antigravity CLI moved to 1.6.3. The old 1.6.1-only check left continuous chat unavailable. The [updated adapter](../src/core/adapters/antigravity.ts) accepted strict startup on 1.6.3 and kept tool-enabled agent tasks preview-only. The [packaged live check](ANTIGRAVITY.md#verified-surface) used a fresh app profile, default instructions and the dedicated account. Both approved Hydrogen High replies completed. The second recalled the word from the first message. Both approvals are spent. Do not replay them.

### Clean verification of b08126d

- Used Node 24.24.0, npm 10.9.9 and a checksum-verified Electron 45.8.1 archive. Checked each file of `git -c tar.umask=0002 archive HEAD` against the index and ran `npm ci --offline --no-audit --no-fund`.
- `npm test -- --maxWorkers=1` passed 367 tests. `npm run bench:team` took 184 and 174 ms. `npm run bench:og` retrieved 3/3 targets from 1,204 nodes with 297 of 54,693 tokens, 10/11 cache hits and a 6.3 ms warm median.
- `npm run test:antigravity-local` passed five cases. Before integration, `npm run test:antigravity-catalog` returned eight models and two quota windows. `npm run test:antigravity-preflight` reproduced the original failure and passed after the fix. Both startup checks wrote zero prompt bytes.
- On private composited Xvfb, `RELAY_TEST_X11=1 npm run verify:foundation` passed runtime, type, lint, formatting, build and 24 focused checks. Desktop tests passed 28 with 10 conditional skips. With `RELAY_TEST_CLI=1`, the Core and provider suites passed all six, including the [360 px connection check](../tests/e2e/provider.spec.ts).
- With `umask 0002`, `SOURCE_DATE_EPOCH=1798240681 npm run dist:linux:repro -- -c.electronDist="$zip"` produced two identical images. SHA-256 was `621acc3c8f53702983c427a404dd7d06997aeedfaa9aab0121736723db6d810b`. The first virtual window manager did not become ready. A new display passed standalone SQLite, FTS5 and offline startup plus eight packaged checks across clean, Core, provider and OpenCode suites. The first live harness stopped at a selector timeout before sending anything. The corrected selector verified the exact model before both sends. X11 logged transient teardown warnings.
- The installed launcher passed seven clean, Core and provider checks. The approved shortcut update changed only the executable path. Desktop validation and GNOME trust checks passed. The previous shortcut is backed up in the ignored local launcher backup directory. Alpha.18 and the existing user profile remain in place. Both disposable exports and the live test profile were removed. The retained alpha.20 install uses 420 MiB. Free space was 86 GiB on the project drive and 3.3 GiB on `/tmp`. Cache used 604 MiB and release files used 3.9 GiB.

### OpenCode and remaining release work

The owner completed the approved [OpenCode 2.2.7 device sign-in](RELAY-CORE.md#dedicated-opencode-login). A second offline status check passed with owner-only permissions and an unchanged database. No OpenCode prompt ran. A separate offline comparison used copies of one synthetic login. Successful renewal, HTTP 403 and a dropped reply produced identical JSON and exit code zero. Only the successful case presented the replacement. An explicit `invalid_grant` response produced a connection status warning. Keep native account tasks disabled pending supported evidence of renewal, credential isolation and recovery without replay.

The host still had one display on Wayland. [Physical Ember placement](EMBER-REVIEW.md#physical-monitors) needs two extended displays on composited Xorg. Repeat final verification after any subsequent code changes.

## 26 December 2026 · Required OpenCode renewal evidence

**Phase 10 remains open.** Tested main revision `96b208be80ed90a745a077c79e9d179772d75f9c`. The GitHub connector returned 404. Native Git push and fast-forward integration succeeded. All 87 remote branch tips at verification were on main. The paused local storage prototype remains separate at `1caa097`.

Two regression tests failed before the fix. The [login verifier](../scripts/login-opencode.mjs) accepted an OAuth connection flagged for sign-in. The [account adapter](../src/core/adapters/opencode-account.ts) opened a session when the transport omitted renewal. The verifier now rejects any reported connection status, including the [documented](https://opencode.ai/docs/build/api) `needs_auth` warning. A [synthetic status response](../tests/fixtures/opencode-login.mjs) blocked replacement without revealing the provider message or URL.

Every [reviewed account turn](ARCHITECTURE.md#reviewed-opencode-account-turns) now requires matching renewal and task evidence. The [Team test](../tests/contract/opencode-team.test.ts) used installed OpenCode 2.2.7 with a simulated issuer and a separate task network. When the issuer retired the token and dropped the reply, Team recorded a credential failure, opened zero task sessions and delivered zero prompts. A second dispatch of the review was refused.

### Clean verification of 96b208b

- Checked every file from `git -c tar.umask=0002 archive HEAD` against the index. Used Node 24.24.0, npm 10.9.9, `npm ci --offline --no-audit --no-fund` and checksum-verified Electron 45.8.1.
- `npm test -- --maxWorkers=1` passed 366 tests. `npm run bench:team` measured 176 and 169 ms. `npm run bench:og` retrieved 3/3 targets from 1,204 nodes using 300 of 54,696 tokens with 10/11 cache hits and a 6.24 ms warm median.
- Serial Vitest runs for `tests/contract/opencode-{team,route,renewal,login}.test.ts` passed 7, 9, 3 and 2 cases respectively. `npm run test:opencode-preflight` passed 3 cases.
- On private composited Xvfb, `RELAY_TEST_X11=1 npm run verify:foundation` passed runtime, types, lint, formatting, builds, 24 focused tests and 28 desktop cases with 10 conditional skips. `npm run test:opencode-desktop` passed the reviewed edit and undo. X11 teardown and terminal color warnings occurred.
- `SOURCE_DATE_EPOCH=1798047101 npm run dist:linux:repro -- -c.electronDist="$zip"` with `umask 0002` produced two images identical to retained alpha.19. SHA-256 was `adbe51d294438925afd8d64c23aa83dadc2914775dba699ca6cebc78fcc78d83`. The extracted package passed offline startup, SQLite, FTS5, [empty profile](../tests/e2e/clean.spec.ts) and [OpenCode edit and undo](../tests/e2e/opencode.spec.ts) tests.
- Removed the staging and main exports, builds and extraction. Project drive free space was 86 GiB and `/tmp` had 3.4 GiB free. Cache used 603 MiB including short-lived logs. Retained releases used 3.5 GiB.

### Remaining work

No live device login or external prompt ran. The desktop still has no native OpenCode account transport. With separate approval, check [dedicated device login](RELAY-CORE.md#dedicated-opencode-login) and offline verification. A saved connection cannot prove live renewal. Require provider-supported renewal evidence, recovery and credential isolation before enabling tasks. Submissions require a separate decision. [Physical Ember placement](EMBER-REVIEW.md#physical-monitors) needs two extended displays on composited Xorg. The host still had one display on Wayland.

## 26 December 2026 · Fresh OpenCode sign-in

**Phase 10 remains open.** Tested main revision `56c5e671b1bb8bba89a61f9d7b2ef69aa04e4b21` adds [explicit sign-in after failed renewal](RELAY-CORE.md#dedicated-opencode-login). The GitHub connector returned 404. Git push and fast-forward integration succeeded. All 85 remote tips at verification were on main. The paused local prototype `feat/storage-lifecycle` at `1caa097` remains separate.

The [offline contract](../tests/contract/opencode-login.test.ts) used OpenCode 2.2.7 against a simulated Console. The issuer retired a token, dropped its response and rejected the old token on restart. The new `--reauth` command completed a fresh device login and [exchanged the two private directories](ARCHITECTURE.md#fresh-opencode-sign-in). The old database retained its inode and change time. Old history stayed out of the replacement. Busy profiles, failed verification and a pending login appearing during verification blocked the switch. No real sign-in or provider prompt ran.

### Clean verification of 56c5e67

Used a private `git -c tar.umask=0002 archive HEAD` export with every file checked against the index, Node 24.24.0, npm 10.9.9, `npm ci --offline --no-audit --no-fund` and checksum-verified Electron 45.8.1.

- `npm test -- --maxWorkers=1` passed 364 tests. `npm run bench:team` measured 182 and 177 ms. `npm run bench:og` found 3/3 targets among 1,204 nodes with 302 of 54,698 tokens, 10/11 cache hits and a 6.11 ms warm median.
- Serial Vitest passed two OpenCode login, 24 Codex account, five Antigravity, nine OpenCode delivery and three renewal tests. `npm run test:opencode-preflight` passed three checks. See the [offline commands](../README.md).
- On composited Xvfb, `RELAY_TEST_X11=1 npm run verify:foundation` passed runtime, type, lint, formatting and build checks, 24 focused tests and 28 desktop cases with 10 conditional skips. `npm run test:opencode-desktop` passed the reviewed edit and undo. The compositor logged transient X11 errors during teardown.
- With `umask 0002`, `SOURCE_DATE_EPOCH=1798047101 npm run dist:linux:repro -- -c.electronDist="$zip"` produced two images identical to the retained alpha.19 AppImage. SHA-256 was `adbe51d294438925afd8d64c23aa83dadc2914775dba699ca6cebc78fcc78d83`. The extracted package passed offline startup, SQLite, FTS5, [empty profile](../tests/e2e/clean.spec.ts) and [OpenCode edit and undo](../tests/e2e/opencode.spec.ts). The helper runs from the repository. The packaged desktop is unchanged.
- Removed both disposable exports, temporary builds and extraction. After cleanup the project drive had 86 GiB free and `/tmp` had 3.4 GiB free. Cache used 603 MiB including short-lived diagnostics. Retained releases used 3.5 GiB.

### Next checks

Keep native OpenCode account tasks disabled. There was no dedicated profile. Live device sign-in requires separate approval and cannot by itself verify renewal or credential isolation. Confirm provider-supported renewal evidence and recovery without prompt replay before enabling tasks. External submissions need their own approval. [Physical Ember placement](EMBER-REVIEW.md#physical-monitors) still requires two extended displays on composited Xorg. This host had one connected display on Wayland.

## 26 December 2026 · Isolated OpenCode delivery

**Phase 10 remains open.** Tested main revision `fcd8e0165b261013be84dc3f24cb259b1d07909a` includes the [account adapter](../src/core/adapters/opencode-account.ts) and [offline delivery contract](../tests/contract/opencode-route.test.ts). The GitHub connector returned 404. Git fetch, feature push and fast-forward integration succeeded. The owner-paused local branch `feat/storage-lifecycle` at `1caa097` remains separate.

- The [test transport](ARCHITECTURE.md#isolated-opencode-delivery) used installed OpenCode 2.2.7, two isolated networks and a host loopback model. Both the plain and synthetic bearer cases delivered one reviewed message. A 401, redirect or exact credential echo ended the turn after one request. None produced a reply or a second request.
- The [simulated issuer](../tests/fixtures/opencode-renewal.py) retired a refresh token and dropped its response. A fresh CLI received a refusal when it presented the retired token. Both status commands exited successfully. RELAY withheld the prompt because issuance alone could not prove that the CLI received the replacement.
- A [regression test](../tests/unit/opencode-account.test.ts) reproduced an authorization retry after the transport caught a denial. The adapter now closes that turn immediately. No second attempt can obtain the request body. The desktop still has no native OpenCode account transport. No real account sign-in or provider prompt ran.

### Verification on clean main

Used a private Git archive of the tested revision, Node 24.24.0, npm 10.9.9, `npm ci --offline --no-audit --no-fund` and checksum-verified Electron 45.8.1. The first staged command stopped after the CLI filter. Both the filter and the account suite passed on separate reruns and on clean main.

- `npm test -- --maxWorkers=1` passed 364 tests. `npm run bench:team` measured 205 and 191 ms. `npm run bench:og` retrieved 3/3 targets from 1,204 nodes using 302 of 54,698 tokens with 10/11 cache hits and a 6.88 ms warm median.
- Serial Vitest runs passed nine route, six Team, eight session, three renewal, one login and 24 simulated Codex account cases. `npm run test:opencode-preflight` passed three cases. The OpenCode filter in `cli-local.test.ts` passed five and excluded four. See the [offline commands](../README.md).
- On private composited Xvfb, `RELAY_TEST_X11=1 npm run verify:foundation` passed runtime checks, types, lint, formatting, builds, 24 focused tests and 28 desktop cases with 10 conditional skips. `npm run test:opencode-desktop` passed the simulated edit and undo. Transient compositor warnings occurred during window teardown.
- `SOURCE_DATE_EPOCH=1798047101 npm run dist:linux:repro -- -c.electronDist="$zip"` with `umask 0002` and `git -c tar.umask=0002 archive HEAD` produced two identical images. Both matched the [retained alpha.19 image](#24-december-2026--alpha19-package-verification) byte for byte. SHA-256 was `adbe51d294438925afd8d64c23aa83dadc2914775dba699ca6cebc78fcc78d83`. The extracted package passed offline SQLite and FTS5 startup, [empty profile](../tests/e2e/clean.spec.ts) and [reviewed OpenCode edit and undo](../tests/e2e/opencode.spec.ts) checks. No mounted guest was needed for this byte-identical package.

### Remaining checks

Only one physical display was connected. [Physical placement](EMBER-REVIEW.md#physical-monitors) still needs two on composited Xorg. The simulated recovery case proves that delivery stops after a lost rotation. Restoring access through a supported provider mechanism remains unverified. Keep native account tasks disabled. Live OpenCode sign-in and external submissions need separate approval.

The staging and clean exports, scratch builds and extraction were removed. After cleanup, the project drive had 86 GiB free, `/tmp` had 3.4 GiB free, `.cache` used 603 MiB including short-lived diagnostics and unchanged release files used 3.5 GiB.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md on main. Continue Phase 10 from isolated OpenCode delivery. Keep storage development paused and native account tasks disabled.” Use low GPT-6.3 Astra effort for routine review and high for the remaining integration checks.

## 26 December 2026 · OpenCode profile locking

**Tested main revision `fff78dcd47cb9e51b791458031e7b5fc8318d6a6` serializes [OpenCode profile checks and activation](ARCHITECTURE.md#concurrent-opencode-renewal).** The [terminal setup](../scripts/login-opencode.mjs) holds an advisory [directory lock](../src/core/adapters/opencode-profile.ts) through verification and any pending profile rename. A competing RELAY check reports a busy profile before opening the database. A different profile can proceed. Independent programs can ignore the lock.

- Two copies of one expired synthetic login raced to renew against a [simulated Console](../tests/fixtures/opencode-renewal.py). Both OpenCode 2.2.7 status commands exited successfully even though the second renewal was refused. The locked case produced one renewal and one busy response.
- The [task sandbox](../tests/contract/opencode-renewal.test.ts) copied the database from a read-only descriptor into a fresh namespace. A valid copy delivered one approved test request. An expired copy delivered none. The original database stayed unchanged and no task history was copied back.
- [Unit tests](../tests/unit/opencode-profile.test.ts) cover contention, cancellation, abrupt termination and unsafe directories. The [login contract](../tests/contract/opencode-login.test.ts) checks busy responses and retries for status and pending activation. No live account, provider prompt or desktop access change was involved.

### Verification of profile locking

The seven focused checks passed before integration. Clean exports of the exact main revision used Node 24.24.0, npm 10.9.9, `npm ci --offline --no-audit --no-fund` and checksum-verified Electron 45.8.1.

- `npm test -- --maxWorkers=1` passed 357 tests. `npm run bench:team` measured 195 and 162 ms. `npm run bench:og` retrieved 3/3 targets with 10/11 cache hits and a 6.74 ms warm median.
- Vitest passed the OpenCode session, Team, login and renewal contracts (8, 6, 1 and 3 cases). The parallel run hit a 10-second setup timeout while preparing the first Codex fixture. `node_modules/.bin/vitest run tests/contract/cli-local-account.test.ts --maxWorkers=1` passed all 24 cases with the same timeout. `npm run test:opencode-preflight` passed three cases and five OpenCode cases passed in `cli-local.test.ts`.
- `RELAY_TEST_X11=1 npm run verify:foundation` passed runtime checks, types, lint, formatting, builds, 24 focused tests and 28 desktop cases with 10 conditional skips. Private composited Xvfb exercised the 125% resize case. The compositor reported transient window warnings. `npm run test:opencode-desktop` passed the simulated edit and undo. The temporary checkout used the verified Electron archive and an existing Chromium sandbox helper.
- `SOURCE_DATE_EPOCH=1798047101 npm run dist:linux:repro -- -c.electronDist="$zip"` built two identical images per run. The first export used `0022` and differed from the retained package. For [alpha.19](#24-december-2026--alpha19-package-verification), use a private scratch directory, `umask 0002` and `git -c tar.umask=0002 archive HEAD` to preserve the original file modes. Both builds then matched the retained image byte for byte. SHA-256 was `adbe51d294438925afd8d64c23aa83dadc2914775dba699ca6cebc78fcc78d83`.

### Next Phase 10 checks

Keep native OpenCode account tasks disabled. Test an independently enforced network route offline. Require evidence of successful renewal before releasing reviewed text. Refused and interrupted renewals must send nothing even when the status command exits successfully. Live sign-in and external submissions need separate approval. [Physical Ember placement](EMBER-REVIEW.md#physical-monitors) still requires two displays on composited Xorg.

Disposable checkouts and scratch builds were removed. The project drive had 86 GiB free, with 603 MiB of cache including short-lived diagnostics. Existing release files (3.5 GiB) stayed unchanged. Keep [storage development paused](../AGENTS.md#storage-on-every-run). Only local branch `feat/storage-lifecycle` at `1caa097` remains outside main.

## 26 December 2026 · OpenCode credential recovery

**Tested main revision `e8cbae4012278ff0ac22f7335e5a4d50fec14a36` adds [four restart cases](ARCHITECTURE.md#opencode-credential-recovery) to the [OpenCode session contract](../tests/contract/opencode-session.test.ts).** OpenCode 2.2.7 ran inside Bubblewrap with disposable profiles, simulated device login and a private model. This checkpoint changes tests and documentation only. No live sign-in, provider prompt or change to desktop account access.

- The [fixture](../tests/fixtures/opencode-session.py) terminated the CLI after it used the new access token. On restart the CLI presented the replacement refresh token and delivered one reviewed test request. Restoring the old database produced a rejected renewal and zero deliveries.
- Standalone status attempted to renew an expired credential. The simulated Console closed the connection without responding. The CLI exited successfully and left no SQLite sidecars. A fresh server using only the recovered database renewed with the replacement and delivered once. Keep [production status](ARCHITECTURE.md#isolated-opencode-device-login) offline.
- When the CLI stopped before the renewal response, the restarted session was readable but its configured agent did not appear in 80 polls. The fixture withheld text. No renewal retry or model delivery was observed during that check. Later recovery remains unknown.

### Verification of credential recovery

The staged tree and clean main passed with Node 24.24.0, npm 10.9.9, `npm ci --offline --no-audit --no-fund` and checksum-verified Electron 45.8.1.

- `node_modules/.bin/vitest run tests/contract/opencode-session.test.ts --reporter=verbose --silent=false` passed eight cases. The [Team](../tests/contract/opencode-team.test.ts) and [login](../tests/contract/opencode-login.test.ts) contracts passed six and one respectively. `npm run test:opencode-preflight` passed three cases. Five selected OpenCode cases passed in `cli-local.test.ts`.
- `npm test -- --maxWorkers=1` passed 354 tests. `npm run bench:team` measured 207 and 174 ms. `npm run bench:og` retrieved 3/3 targets with 10/11 cache hits and an 8.86 ms warm median.
- `RELAY_TEST_X11=1 npm run verify:foundation` passed runtime checks, types, lint, formatting, builds, 24 focused tests and 27 desktop cases with 11 conditional skips on private composited Xvfb. `npm run test:opencode-desktop` passed the simulated edit and undo.
- `SOURCE_DATE_EPOCH=1798047101 npm run dist:linux:repro -- -c.electronDist="$zip"` produced two identical AppImages on clean main. Both matched the [retained alpha.19 image](#24-december-2026--alpha19-package-verification) byte for byte. SHA-256 was `adbe51d294438925afd8d64c23aa83dadc2914775dba699ca6cebc78fcc78d83`.

### Remaining Phase 10 work

Keep native OpenCode tasks disabled. Next, test concurrent attempts to refresh one synthetic login. Check whether a supported transport can serialize renewal, enforce the approved request and keep task history out of the dedicated profile. Do not promote a session database into a login. Live sign-in and external prompts need separate approval. [Physical Ember placement](EMBER-REVIEW.md#physical-monitors) requires two displays on composited Xorg. This host reported one connected display on Wayland.

Both disposable checkouts and duplicate builds were removed. No VM was created. The project cache returned to 603 MiB with 86 GiB free. Existing release files were unchanged. The paused storage prototype at `1caa097` on `feat/storage-lifecycle` is the only local branch outside main. Follow the [standing limits](../AGENTS.md#storage-on-every-run). Do not run or merge that prototype.

Resume with “Read AGENTS.md and the newest checkpoint. Continue Phase 10 with concurrent OpenCode renewal tests offline. Follow the storage limits.” Use high GPT-6.3 Astra effort for isolation and low for routine review.

## 26 December 2026 · Reviewed OpenCode Team turns

**Tested main revision `4ded4777f86f915e79131a4f7fc9d95f943c659d` connects [Team approval and cancellation](ARCHITECTURE.md#reviewed-opencode-account-turns) to the [single-turn adapter](../src/core/adapters/opencode-account.ts).** Only the [offline contract](../tests/contract/opencode-team.test.ts) registers the account transport. It uses installed OpenCode 2.2.7 with a simulated Console and model. No live account, external prompt or change to the desktop's provider list.

- An approved turn delivered the reviewed message once. Stale, concurrent and replayed dispatches could not send another request. A retry after HTTP 503 reached the model only once.
- Stop before delivery and a permission block while waiting each prevented delivery. Stop after delivery retained no reply. The CLI reported success on a denied read, but RELAY rejected the tool event.
- The [session test](../tests/contract/opencode-session.test.ts) required the renewed synthetic token after expiry. Refused renewal produced zero model requests. Live login, provider-side revocation and safe persistence of rotated credentials remain unverified.

### Clean verification of reviewed Team turns

Used Node 24.24.0, npm 10.9.9 and a clean checkout of the tested tree. A missing npm package required `npm ci --prefer-offline --no-audit --no-fund`. The cached Electron 45.8.1 archive matched its checksum.

- `node_modules/.bin/vitest run tests/contract/opencode-team.test.ts --reporter=verbose` passed six cases. The four session cases, [login](../tests/contract/opencode-login.test.ts), three preflight cases and five selected OpenCode CLI cases passed. One earlier login run rejected a pending database. Two isolated reruns and the clean checkout passed. The cause was not reproduced. The test now reports file metadata and SQLite sidecars on that failure.
- `npm test -- --maxWorkers=1` passed 354 tests, including [14 adapter checks](../tests/unit/opencode-account.test.ts). `npm run bench:team` measured 206 and 162 ms. `npm run bench:og` retrieved 3/3 targets with 10/11 cache hits and a 6.16 ms warm median.
- `RELAY_TEST_X11=1 npm run verify:foundation` passed runtime checks, types, lint, formatting, builds, 24 focused tests and 27 desktop cases with 11 conditional skips on private composited Xvfb. `npm run test:opencode-desktop` passed the simulated edit and undo.
- `SOURCE_DATE_EPOCH=1798047101 npm run dist:linux:repro -- -c.electronDist="$zip"` produced two identical builds. Both matched the [verified alpha.19 AppImage](#24-december-2026--alpha19-package-verification) byte for byte. SHA-256 was `adbe51d294438925afd8d64c23aa83dadc2914775dba699ca6cebc78fcc78d83`.

### Storage and next steps

The owner cleaned the host and paused automated storage development. Follow [the standing limits](../AGENTS.md#storage-on-every-run) on every account. The local-only draft on `feat/storage-lifecycle` at `1caa097` is unverified. Do not merge or use it for cleanup. A process in a different PID namespace can appear inactive. This run removed its disposable checkout and duplicate build outputs. The project cache held about 603 MiB after cleanup and 92 GB was free. Existing release files were left alone. No VM was created.

Continue Phase 10 with isolated restart tests for rotated credentials and interrupted renewal. Keep native account tasks disabled. [Physical Ember placement](EMBER-REVIEW.md#physical-monitors) still requires two displays on composited Xorg.

Resume with “Read AGENTS.md and the latest checkpoint. Continue Phase 10 from reviewed OpenCode Team turns. Keep provider tests offline and follow the storage limits.” Use low GPT-6.3 Astra effort for routine review and high for isolation checks.

## 25 December 2026 · OpenCode OAuth delivery

**Tested main revision `b13ddac7bf2763db9b378a823fa7637f8d443351` adds [offline OAuth delivery checks](ARCHITECTURE.md#opencode-oauth-delivery).** The [contract](../tests/contract/opencode-session.test.ts) uses installed OpenCode 2.2.7, a [simulated Console](../tests/fixtures/opencode-device.py) and a [private model](../tests/fixtures/opencode-session.py). Only the temporary database crosses from the login home to the server home. The test denies organization configuration at session startup. No real account or host profile was used and no live prompts were sent.

- After HTTP 503, the CLI made two attempts. The control delivered both. Consuming the approval before forwarding limited delivery to one.
- A different destination, session, model or message delivered nothing. Revoking a pending approval after the test server received the request also prevented delivery. The HTTP 307 redirect target received nothing.
- Direct TCP connections worked in the key control and failed before and after the OAuth session. The test server created a socket pair for each accepted OAuth request. The simulated model required the device token and received the reviewed body without CLI tracing or session headers.
- The text case returned the expected reply. A requested file read did not run, but the CLI still reported success. A successful session alone cannot establish task completion.

### Verification of OAuth delivery

Repeated acceptance on a clean local clone of main with Node 24.24.0, npm 10.9.9, `npm ci --offline --no-audit --no-fund` and the checksum-verified Electron 45.8.1 archive. After an interruption, the desktop and package checks resumed on that same clean revision.

- `node_modules/.bin/vitest run tests/contract/opencode-session.test.ts --reporter=verbose --silent=false` passed both isolated sessions. The [login contract](../tests/contract/opencode-login.test.ts) passed, `npm run test:opencode-preflight` passed three cases and the OpenCode selection in `tests/contract/cli-local.test.ts` passed five.
- `npm test -- --maxWorkers=1` passed 340 tests. `npm run bench:team` measured 289 and 213 ms. `npm run bench:og` retrieved 3/3 targets with 10/11 cache hits and a 7.8 ms warm median.
- On private composited Xvfb, `RELAY_TEST_X11=1 npm run verify:foundation` passed the runtime checks, types, lint, formatting, builds, 24 focused tests and 27 desktop cases with 11 conditional skips. `npm run test:opencode-desktop` passed the simulated edit and undo.
- `SOURCE_DATE_EPOCH=1798047101 npm run dist:linux:repro -- -c.electronDist="$zip"` produced two byte-identical builds matching the [mounted alpha.19 image](#24-december-2026--alpha19-package-verification). SHA-256 was `adbe51d294438925afd8d64c23aa83dadc2914775dba699ca6cebc78fcc78d83`.

Only tests and documentation changed. Native account tasks stay disabled. The offline check enforces a local approval in the test server. Live login, provider revocation and refresh remain unverified. Next, exercise RELAY’s own approval and cancellation paths against the simulated service and reject tool events even on a successful CLI outcome. [Physical Ember placement](EMBER-REVIEW.md#physical-monitors) requires two displays on composited Xorg. No stable release was tagged.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md. Continue Phase 10 from the offline OAuth delivery tests. Connect approval and cancellation to the simulated route. Keep native account tasks disabled and send no live prompts.” Use low GPT-6.3 Astra effort for routine review and high for isolation and hardware checks.

## 25 December 2026 · Isolated OpenCode device login

**Tested main revision `099cb53f4686d71ba1d0dc2e1ff9e16da3264046` adds `npm run login:opencode`.** The [command](../scripts/login-opencode.mjs) uses OpenCode 2.2.7 standalone device sign-in with a private profile. `--status` checks saved OAuth metadata offline. `--resume` rechecks a pending login before activation. The desktop does not use the credential. See the [operator instructions](RELAY-CORE.md#dedicated-opencode-login) and [isolation details](ARCHITECTURE.md#isolated-opencode-device-login).

The owner chose offline verification and GitHub publication. The [installed CLI contract](../tests/contract/opencode-login.test.ts) used a [simulated Console](../tests/fixtures/opencode-device.py) on private loopback. It verified setup, status without changes to the original database, pending recovery, refusal to overwrite and rejection of unsafe paths, loose permissions, hard links, SQLite sidecars and unsupported versions. The [status parser](../tests/unit/opencode-login.test.mjs) rejected key-only and ambiguous connections. This check created no real account profile and sent no live prompts.

### Clean checkout of the login revision

Used Node 24.24.0, npm 10.9.9 and `npm ci --offline --no-audit --no-fund`. The clean install left the Electron executable unextracted. Verified the cached Linux x64 zip against Electron 45.8.1's checksums and extracted it into the clean checkout before desktop testing.

- `node_modules/.bin/vitest run tests/contract/opencode-login.test.ts` passed on the feature branch and clean main. The clean run took 20.7 seconds. The Codex account contracts passed 24 cases after the shared setup change. OpenCode v2, `npm run test:opencode-preflight` and the OpenCode selection of `tests/contract/cli-local.test.ts` passed one, three and five cases.
- `npm test -- --maxWorkers=1` passed 340 tests. `npm run bench:team` measured 224 and 166 ms. `npm run bench:og` retrieved 3/3 targets with 10/11 cache hits and a 6.81 ms warm median.
- On private composited Xvfb with the existing Chromium sandbox helper, `RELAY_TEST_X11=1 npm run verify:foundation` passed runtime checks, types, lint, formatting, builds, 24 focused tests and 27 desktop cases with 11 conditional skips. `npm run test:opencode-desktop` passed the simulated edit and undo in 7.2 seconds.
- `SOURCE_DATE_EPOCH=1798047101 npm run dist:linux:repro -- -c.electronDist="$zip"` used the verified Electron archive. Both builds matched the [previously mounted alpha.19 AppImage](#24-december-2026--alpha19-package-verification) byte for byte. SHA-256 was `adbe51d294438925afd8d64c23aa83dadc2914775dba699ca6cebc78fcc78d83`. The login command runs from the repository. The desktop package is unchanged.

Native OpenCode account tasks remain disabled. Next, test the approved destination, revocation and single submission with a simulated OAuth session. Live sign-in remains untested. The [physical Ember check](EMBER-REVIEW.md#physical-monitors) requires two displays on composited Xorg. This session had one display on Wayland. No stable tag was created.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md. Continue Phase 10 from isolated OpenCode login. Keep provider checks offline and send no live prompts.” Use low GPT-6.3 Astra effort for routine review and high for isolation and hardware checks.

## 25 December 2026 · OpenCode provider retries and approval reuse

**Test revision `3539e6f` verified one delivery per review on the existing OpenCode-API route.** With the installed CLI and a simulated HTTPS service, two concurrent dispatches produced one model request. After HTTP 503, replay failed. A new preview alone sent nothing. A new approval delivered the reviewed text once and returned the simulated reply.

The [built-in provider experiment](ARCHITECTURE.md#opencode-provider-retries) connected a disposable synthetic key to OpenCode 2.2.7 inside Bubblewrap. On HTTP 503 the CLI tried twice. The simulated model received two requests in the control and one through the test server's single-use check. Changed text produced zero deliveries. A requested file read failed without exposing the marker, even though OpenCode reported success. The plain text case returned the expected reply.

The first nonempty integration list omitted device OAuth. A separate offline startup observation saw `key` and `env` after 0.2 seconds and `oauth/device` after 0.4 seconds for `opencode`. The [contract](../tests/contract/opencode-session.test.ts) now waits for device registration. The `opencode-go` entry exposed only `key` and `env`. No login was started and no external model or Codex prompt was sent.

### Verification on 25 December

- With Node 24.24.0 and npm 10.9.9, `node_modules/.bin/vitest run tests/contract/opencode-session.test.ts --reporter=verbose --silent=false` passed twice in fresh sandboxes after the final changes. `npm run test:opencode-preflight` passed three cases. `node_modules/.bin/vitest run tests/contract/cli-local.test.ts -t 'opencode|OpenCode'` passed five selected cases, including the [Team replay check](../tests/contract/cli-local.test.ts).
- `npm test -- --maxWorkers=1` passed 339 tests. `npm run bench:team` measured 223 and 184 ms. `npm run bench:og` retrieved 3/3 targets from 1,204 nodes with 10/11 cache hits and a 5.36 ms warm median.
- On private composited Xvfb with the existing Chromium sandbox helper, `npm run verify:foundation` passed runtime checks, types, lint, formatting, builds, 24 focused tests and 27 desktop cases with 11 conditional skips. `npm run test:opencode-desktop` passed the simulated edit and undo. Type checking, targeted ESLint and formatting passed again after adding sign-in discovery.

Only tests and documentation changed. The [alpha.19 package](#alpha19-package) remains at `19a50cb`. Native account tasks stay disabled. The single-use server was an offline experiment and did not handle a real credential. Next, check whether device OAuth can stay isolated while RELAY enforces the approved destination and single submission. The [physical Ember check](EMBER-REVIEW.md#physical-monitors) still requires two displays on composited Xorg. This session had one display on Wayland.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md on main. Continue Phase 10 from OpenCode device OAuth discovery. Keep native execution disabled until verified and send no live prompts.” Use low GPT-6.3 Astra effort for routine review and high for isolation or hardware checks.

## 24 December 2026 · OpenCode v2 permissions and retries

**Session denial worked offline. A one-step agent still retried after HTTP 503.** Test revision `3503875` adds a [contract](../tests/contract/opencode-session.test.ts) and [loopback fixture](../tests/fixtures/opencode-session.py) for the installed OpenCode 2.2.7 v2 server. No application, dependency or package changes. The verified alpha.19 AppImage still corresponds to `19a50cb`.

The control read a random marker from a disposable test file. With explicit session denial, seven permission decisions returned deny before the prompt. No tools were advertised and the same read failed without disclosing the marker. A one-step agent prevented a follow-up after that failed tool call. In a separate case the simulated model returned HTTP 503 and received the same text twice. See the [four cases](ARCHITECTURE.md#opencode-v2-session-permissions). These results apply to the local fixture. No account, external model or live Codex prompt was used.

Run `node_modules/.bin/vitest run tests/contract/opencode-session.test.ts --reporter=verbose --silent=false`. The test passed three consecutive reruns after adding a bounded wait for agent registration. Only read requests are polled. An empty session can exist before the registry is ready.

With Node 24.24.0 and npm 10.9.9, `npm run test:opencode-preflight` passed three cases after one startup timeout. `node_modules/.bin/vitest run tests/contract/cli-local.test.ts -t 'opencode|OpenCode'` passed four selected cases. `npm test -- --maxWorkers=1` passed 339 tests on an unchanged rerun after one personal tools timeout. `npm run bench:team` measured 201 and 165 ms. `npm run bench:og` retrieved 3/3 targets from 1,204 nodes with 10/11 cache hits and a 6.01 ms warm median.

On private Xvfb with Fluxbox, xcompmgr and `RELAY_TEST_X11=1`, `npm run verify:foundation` passed runtime checks, types, lint, formatting, builds, 24 focused tests and 27 desktop cases with 11 conditional skips. `npm run test:opencode-desktop` passed the simulated edit and undo case in 6.7 seconds. The first desktop attempt selected Wayland on Xvfb and failed at launch. The rerun explicitly selected X11 with the existing Chromium sandbox helper linked into a temporary Electron directory.

Next, verify that a supported OpenCode account transport can enforce one submission of the reviewed text even after a provider failure. Verify tool denial on that route before enabling it. The [attended Ember check](EMBER-REVIEW.md#physical-monitors) still needs two physical displays on composited Xorg. This machine has one connected display on Wayland.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md on main. Continue Phase 10 from the OpenCode v2 retry evidence. Keep native accounts blocked until verified and send no live prompts.” Use low GPT-6.3 Astra effort for routine review and high for isolation or hardware checks.

## 24 December 2026 · Alpha.19 package verification

**Mounted acceptance is complete for `19a50cb`.** The [alpha.19 package](#alpha19-package) ran in a 1,152 MiB KVM guest with no network adapter. The read-only FUSE mount, renderer sandbox, offline startup, SQLite, FTS5, clean exit and virtual display checks passed. Ember followed removal of the secondary output, scaled from 224 to 448 pixels and back, and closed on restore.

The first run passed six desktop cases and hit a 15-second timeout when relaunching the companion settings test. All seven cases passed on the unchanged rerun, including empty-profile startup. The run was interrupted during the subsequent OpenCode case. On 24 December the same guest image completed that case separately in 15.4 seconds with simulated loopback replies. The disposable profile was removed and the kernel recorded zero out-of-memory kills. No additional Codex prompt was sent.

The verification commit changes only the roadmap and this record. See the [two remaining checks](ROADMAP.md#remaining-phase-10-checks) and [resume instructions](#resume). No stable release has been tagged.

## 23 December 2026 · Live Codex reply

**The dedicated Codex Team route returned `READY` in 11.6 seconds.** The owner confirmed paid overages were disabled and authorized one prompt. RELAY verified the dedicated login, quota eligibility and nine visible models through the installed 0.180.0 App Server. A disposable [Team session](RELAY-CORE.md#dedicated-codex-account) selected the first catalog entry and verified the entire preview before dispatching `Reply with READY` once with RELAY's standard instructions. No project, file, memory, chat history or tools were included. No retry. The authorization is spent. No future live request is authorized by this result.

The live check used the Team backend. The desktop approval and denial checks used a simulated account. No credentials, user identifiers or private account files are included in this record.

### Codex 0.180.0 compatibility

Tested main revision `19a50cb22c5cb80b51a4308ca82152d865da2939` on the alpha.19 candidate. Alpha.18 accepted only 0.179.0. Compared the installed experimental App Server schema with 0.179.0 and verified a new empty thread with no login or external network. The server confirmed isolated dynamic tools, read-only operation, no sandbox network, user review, an ephemeral thread and empty workspace roots, instruction sources and turn history.

The [account adapter](../src/core/adapters/codex-account.ts) and [login command](../scripts/login-codex.mjs) accept 0.179.0 and 0.180.0 and require a matching runtime handshake. Other versions stay blocked for account use. Run `npm run test:codex-local` for offline installed discovery and thread isolation. Run `node_modules/.bin/vitest run tests/contract/cli-local-account.test.ts --maxWorkers=1` for the account contracts. Neither command submits a live task.

### Verification

On the fix branch, the two offline Codex tests and 24 account cases passed. The simulated Team desktop case checked both approval decisions, 1,366 and 360 pixel layouts and exclusion from Core. The build, 339 unit tests, both benchmarks and Foundation passed. Foundation ran 24 focused tests and 25 desktop cases with 13 conditional skips. Counts overlap.

Repeated acceptance in a clean clone of main at `19a50cb` with Node 24.24.0, npm 10.9.9, Electron 45.8.1 and `npm ci --offline --no-audit --no-fund`. The Codex tests and simulated desktop check passed again. No live task was repeated.

- `npm test -- --maxWorkers=1` passed 339 tests. `npm run verify:foundation` passed runtime checks, types, lint, formatting, builds, 24 focused tests and 25 desktop cases. Thirteen conditional cases were skipped. Yggdrasil opened 1,000 nodes in 149 ms.
- OpenCode startup, the desktop edit and four OpenCode-only contracts passed. The workflows, tools, team, gateway, ObjectGraph and local Antigravity suites passed 14, 13, 25, 22, 38 and 5 cases. Ember passed 10 runtime and 3 integration checks. `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh` passed four cases and `npm run test:ember:xorg -- ember-display.spec.ts --reporter=list` passed the virtual monitor case. Both skipped two display-specific cases.
- `npm run bench:team` measured 197 and 162 ms. `npm run bench:og` retrieved 3/3 targets from 1,204 nodes using 302 of 54,698 tokens, with 10/11 cache hits, 6.83 ms warm median and 9.07 ms dispatch.

### Alpha.19 package

`SOURCE_DATE_EPOCH=1798047101 npm run dist:linux:repro` with a verified cached Electron zip produced two identical Linux x64 AppImages. Electron-builder used its dependency traversal fallback. The package checks passed for the launcher, icon, migration and license files. The [build procedure](../README.md#reproduce-a-linux-appimage) produced `Relay-0.1.0-alpha.19.AppImage` with SHA-256 `adbe51d294438925afd8d64c23aa83dadc2914775dba699ca6cebc78fcc78d83`. The local distribution copy and checksum are under `release/repro-alpha.19/`. No stable tag or release upload.

The extracted desktop passed the simulated Codex account review on private Xorg with the host's existing Chromium sandbox helper linked only in the test extraction. The seven packaged Ember files matched their sources. X11 logged transient window errors.

### Resume

Two [Phase 10 checks](ROADMAP.md#remaining-phase-10-checks) still depend on the environment. This machine has one connected display on Wayland. The [attended Ember check](EMBER-REVIEW.md#physical-monitors) needs two physical displays in a composited Xorg login. OpenCode 2.2.7 still cannot confirm effective tool restrictions before a signed-in turn. Keep native OpenCode account tasks blocked.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md on main. Continue Phase 10 if the physical display setup or OpenCode capabilities changed. Do not send another Codex prompt.” Use low GPT-6.3 Astra effort for routine review and high for hardware or isolation checks.

## 23 December 2026 · GitHub synchronization

**GitHub integration is complete.** The owner authorized fetching, reconciling and publishing the verified commits. The first fetch found no upstream changes beyond `fc6e70c`. With no pull-request client available, one atomic push fast-forwarded [main to `27e0e60`](https://github.com/Hozaifah47/RELAY/commit/27e0e6074ae01469ff35824bed0987a5b0e42549) and published six checkpoint branches. No force push, tag, release upload or Codex prompt.

A fresh `git fetch --no-tags origin` and `git rev-list --left-right --count origin/main...main` confirmed zero commits on either side. Each branch matched its remote revision. `git branch -a --no-merged main` returned no branches.

| Published checkpoint           | Verified revision |
| ------------------------------ | ----------------- |
| `docs/alpha18-local-inference` | `c5ad4ba`         |
| `test/ember-physical-displays` | `a74c5ca`         |
| `test/opencode-preflight`      | `1333690`         |
| `test/opencode-desktop`        | `199ec59`         |
| `fix/opencode-desktop-memory`  | `372a1a2`         |
| `docs/alpha18-local-main`      | `27e0e60`         |

The [clean-main acceptance and packaging results](#23-december-2026--local-main-integration) still apply. Only the roadmap and status record changed after the tested revision `372a1a2`. The private recovery bundle and Linux package stayed local.

### Next decision

Check the [remaining Phase 10 prerequisites](ROADMAP.md#remaining-phase-10-checks) before scheduling more work. This machine still reports one display on Wayland and OpenCode 2.2.7. Run the [attended monitor check](EMBER-REVIEW.md#physical-monitors) when two physical outputs are available on composited Xorg. Keep native OpenCode account tasks disabled until effective tool restrictions are verifiable. GitHub authorization does not permit sending a Codex prompt. A live turn still needs separate approval and confirmed disabled overages.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md on main. Continue Phase 10 only if a remaining prerequisite has changed. Send no Codex prompt.” Use low GPT-6.3 Astra effort for routine review and high for hardware or isolation verification.

## 23 December 2026 · Local main integration

**Local main includes the nine pending commits.** Fast-forwarded `fc6e70c` to `372a1a2156ca79d81d9e5dbe631309c01a338de3`. All 70 local and 65 cached remote branch tips were ancestors of that revision or equal to it. The changes cover test tooling, test commands and documentation. No application code changed. The separate handoff commit updates only this record and the [roadmap](ROADMAP.md#remaining-phase-10-checks).

### Clean checkout

Cloned local main into a fresh directory, checked the exact revision and clean worktree, ran `git fsck --full` and installed 584 locked packages with `npm ci --offline --no-audit --no-fund`. Used Node 24.24.0, npm 10.9.9, Electron 45.8.1 and cached Chromium. All profiles and projects were disposable.

- `npm run build` and `npm run test:opencode-desktop` passed. Installed OpenCode 2.2.7 performed the [reviewed edit and undo](#23-december-2026--opencode-desktop-test-memory) with simulated loopback responses. The desktop case took 9.2 seconds.
- `npm run test:opencode-preflight` passed three cases. The installed startup check saw only mode and model. It sent no prompt. The OpenCode filter on `tests/contract/cli-local.test.ts` passed four cases and excluded four Codex or combined cases. No Codex prompt, live generation or external submission.
- `npm test -- --maxWorkers=1` passed 339 tests. The `test:workflows`, `test:tools`, `test:team`, `test:gateway`, `test:og` and `test:antigravity-local` scripts passed 14, 13, 25, 22, 38 and 5 cases. `npm run test:ember` passed 10 runtime and 3 integration checks. Counts overlap.
- `npm run bench:team` measured 198 and 169 ms. `npm run bench:og` retrieved 3/3 targets from 1,204 nodes using 301 of 54,697 tokens with 10/11 cache hits, 5.6 ms warm median and 5.72 ms dispatch.
- `npm run verify:foundation` passed the runtime check, types, lint, formatting, builds, 24 focused tests and 25 desktop cases with 13 conditional skips. Yggdrasil opened 1,000 nodes in 139 ms.
- `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh` passed four cases with two skips. `npm run test:ember:xorg -- ember-display.spec.ts --reporter=list` passed the private two-output test with two skips. X11 logged transient window errors. The physical test did not run.

### Linux package

Ran `SOURCE_DATE_EPOCH=1798014096 npm run dist:linux:repro` with the verified cached Electron zip. Electron-builder used its dependency traversal fallback. Both Linux x64 builds passed launcher, icon, migration and license checks. Both matched the [previously verified alpha.18 package](#23-december-2026--alpha18-clean-main-verification) byte for byte. SHA-256 was `7174a775a988b6a05b7e4f1a827627ed2c6d22a4698f2bf1b7ad1019ee9e8c71`.

The newly built AppImage ran in a 1,152 MiB KVM guest without a network adapter. Read-only FUSE mounting, the renderer sandbox, SQLite, FTS5, clean exit and seven production desktop cases passed. The empty-profile case found no demo content. The virtual secondary display was removed, Ember scaled from 224 to 448 pixels and back, and restore closed the overlay. The OpenCode edit and undo then passed in 16 seconds. The profile was removed and the kernel reported zero out-of-memory kills. The source checkout stayed clean.

### Resume from main

GitHub synchronization is pending. Cached `origin/main` remains at `fc6e70c`. No GitHub fetch, push or stable tag. Keep the recovery bundle private. From `release/`, run `sha256sum --check Relay-alpha.18-integrated-main.bundle.sha256` and `git clone --branch main Relay-alpha.18-integrated-main.bundle RELAY-recovered` into a new directory. The clone uses the bundle as its origin.

Start with the [remaining Phase 10 checks](ROADMAP.md#remaining-phase-10-checks). Check what changed before running more tests. The current host reports one connected display on Wayland. Virtual displays cannot prove physical unplug behavior. The local-only instruction excludes GitHub synchronization and live Codex generation. OpenCode account tasks stay disabled until the transport can confirm effective tool restrictions. Repeating the same local tests cannot settle those questions.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md on main. Continue Phase 10 only. Keep work local and send no Codex prompt. Check which prerequisites have changed first.” Use low GPT-6.3 Astra effort for routine review and high for the remaining Phase 10 integration and hardware checks.

## 23 December 2026 · OpenCode desktop test memory

**Phase 10 remains open.** Tested commit `7ae88c6a1cf7e3bbc4e35421621b2fc3dafb4a15` on `fix/opencode-desktop-memory` resolves the [previous test crash](#23-december-2026--opencode-desktop-edits). The [desktop test](../tests/e2e/opencode.spec.ts) now creates a unique profile under the checkout's ignored `.cache/` and removes it in `finally`. Use a disk-backed checkout with space for the executable. This changes the test and its instructions only. Application code, user profiles, permissions and packaging are unchanged.

### Controlled memory check

The 1,152 MiB KVM guest had no swap or network adapter. It ran the same [verified alpha.18 AppImage](#23-december-2026--alpha18-clean-main-verification) and installed OpenCode 2.2.7 with simulated loopback replies. The original test copied a 247 MiB executable into a profile on tmpfs. Reproduction logged a kernel out-of-memory kill of `relay` at the renderer crash. The first disk comparison was interrupted. Repeating it on the same guest image with only `TMPDIR` redirected to disk passed.

| Profile location and run         | Peak `/tmp` used (KiB) | Lowest available RAM (KiB) | Kernel OOM kills | OpenCode result  |
| -------------------------------- | ---------------------: | -------------------------: | ---------------: | ---------------- |
| Original, tmpfs                  |                253,884 |                      5,884 |                1 | Renderer crashed |
| Original, disk-backed `TMPDIR`   |                     80 |                    156,252 |                0 | Passed in 17.4 s |
| Fixed, disk-backed checkout      |                    208 |                    184,356 |                0 | Passed in 17.4 s |
| Fixed, after seven desktop cases |                    916 |                    136,620 |                0 | Passed in 20.7 s |

Measurements sampled `df -k /tmp` and `MemAvailable` every 250 ms during the OpenCode case. The kill count came from guest `/proc/vmstat`. Both fixed runs left `TMPDIR` unset, observed the executable inside the disposable cache profile and verified an empty cache afterward. The combined run also passed mounted sandbox and offline checks, empty startup, Core, Ember, virtual output removal, live scaling and restore. X11 still logged transient window errors. This verifies the test setup at the measured limit. It does not establish a minimum RAM requirement for normal use.

### Host verification

On Node 24.24.0, npm 10.9.9 and Electron 45.8.1, `npm run build` and `npm run test:opencode-desktop` passed. The desktop case took 9.1 seconds. `npm run test:opencode-preflight` passed three cases and `npm test -- --maxWorkers=1` passed 339. `npm run verify:foundation` passed runtime, types, lint, formatting, builds, 24 focused tests and 25 desktop cases with 13 conditional skips. Counts overlap. Yggdrasil opened 1,000 nodes in 195 ms.

`npm run bench:team` measured 204 and 165 ms. `npm run bench:og` retrieved 3/3 targets from 1,204 nodes using 296 of 54,692 tokens, with 10/11 cache hits, 6.18 ms warm median and 6.1 ms dispatch. No live generation, Codex prompt, external submission or new package.

### Handoff

This branch includes all 70 local and 65 cached remote branch tips. Main and cached origin/main remain at `fc6e70c`. No GitHub fetch, push, integration or tag. Keep the offline bundle private. From `release/`, run `sha256sum --check Relay-alpha.18-opencode-memory.bundle.sha256` and `git clone --branch fix/opencode-desktop-memory Relay-alpha.18-opencode-memory.bundle RELAY-recovered` into a new directory. The clone uses the bundle as its origin.

The host still has one connected display on Wayland. The [attended check](EMBER-REVIEW.md#physical-monitors) needs two physical displays in a composited Xorg login. Keep native OpenCode account tasks blocked until the transport verifies effective tool restrictions. A live Codex reply requires separate approval and confirmed disabled overages. When synchronization is authorized, check upstream before integrating and repeat acceptance and packaging on the exact clean main revision.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md on fix/opencode-desktop-memory. Continue Phase 10 only. Keep work local and send no Codex prompt.” Use low GPT-6.3 Astra effort for routine review and high for the remaining Phase 10 checks.

## 23 December 2026 · OpenCode desktop edits

**Phase 10 remains open.** Tested commit `7204ee78f3f2aa95e6337ee4c0fbb2f5f0eb12f4` on `test/opencode-desktop` includes the [startup check](#23-december-2026--opencode-startup-without-a-prompt) at `1333690`. This change adds a test and documentation. Application sources, lockfile, profiles and launcher are unchanged.

### Reviewed edits

- Run `npm run build` and `npm run test:opencode-desktop`. The [test](../tests/e2e/opencode.spec.ts) passed on the production desktop build with installed OpenCode 2.2.7, Bubblewrap, a disposable project and a simulated loopback model. It uses the [shared CLI fixture](../tests/e2e/installed-clis.ts) to install only OpenCode in the test profile. No account, live model, Codex prompt or external submission.
- The server received two identical requests. Each matched the operator preview and omitted the filename, directory, test input and expected results. QuickJS reported a mismatch for the first private expectation and RELAY withheld Apply. The second expectation passed against the same draft. The original stayed unchanged until review. Apply wrote the draft and Undo restored the original bytes.

### Offline recovery and packaging

Restored `1333690` from the previous private Git bundle, installed 584 packages with `npm ci --offline --no-audit --no-fund` and used cached Chromium and Electron. With Node 24.24.0, npm 10.9.9 and Electron 45.8.1, [two builds](../README.md#reproduce-a-linux-appimage) using `SOURCE_DATE_EPOCH=1798014096` matched the saved [alpha.18 image](#23-december-2026--alpha18-clean-main-verification) byte for byte. Electron-builder used its dependency traversal fallback.

Repeated `npm run dist:linux:repro` on the clean restored `7204ee7` checkout with the same epoch and verified Electron archive. Both new builds passed the package checks and matched the mounted image byte for byte. All four builds have SHA-256 `7174a775a988b6a05b7e4f1a827627ed2c6d22a4698f2bf1b7ad1019ee9e8c71`.

In a network-disabled KVM guest the mounted image passed read-only FUSE, renderer sandbox, offline startup, SQLite, FTS5 and exit checks. Seven production desktop cases passed, including an empty profile. Ember followed virtual output removal, scaled from 224 to 448 pixels and back, and closed on restore. X11 logged transient window errors. These virtual displays do not cover the physical test.

The OpenCode case then hit a renderer crash in the same 1,152 MiB guest. The unchanged test passed in 13 seconds in a separate 1,536 MiB guest with disk-backed temporary files, the same mounted image and no network adapter. The crash cause remains unconfirmed. To repeat that setup, point `TMPDIR` at a writable directory on disk and `RELAY_BINARY` at the AppImage. The disposable test profile includes a copy of the OpenCode executable.

### Local verification

At `1333690`, `npm run test:opencode-preflight` passed three cases. The OpenCode filter on `tests/contract/cli-local.test.ts` passed four and excluded four Codex or combined cases. The workflow, tools, team, gateway, ObjectGraph and local Antigravity suites passed 14, 13, 25, 22, 38 and 5 cases. Ember passed 10 runtime and 3 integration checks. Foundation passed 24 focused and 25 desktop cases with 12 conditional skips. `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh` passed four cases and skipped two display-specific cases. Counts overlap.

Updated the restored checkout to `7204ee7` from a local bundle. The first integrity check reported an unavailable pack index. A repeat `git fsck --full`, `git multi-pack-index verify` and `git verify-pack` passed. The worktree was clean. `npm test -- --maxWorkers=1` passed 339 cases and `npm run test:opencode-desktop` passed again in 11.6 seconds. `npm run bench:team` measured 209 and 180 ms. `npm run bench:og` retrieved 3/3 targets from 1,204 nodes using 296 of 54,692 tokens with 10/11 cache hits, 8.17 ms warm median and 8.79 ms dispatch.

`npm run verify:foundation` passed the runtime, types, lint, formatting, builds, 24 focused tests and 25 desktop cases. The 13 conditional skips include the separately tested OpenCode scenario. Yggdrasil opened 1,000 nodes in 191 ms.

### Handoff

All 69 local tips and 65 cached remote tips are contained in this branch. Main and cached origin/main remain at `fc6e70c`. No GitHub fetch, push, merge or tag. Keep the bundle private. From `release/`, run `sha256sum --check Relay-alpha.18-opencode-desktop.bundle.sha256` and `git clone --branch test/opencode-desktop Relay-alpha.18-opencode-desktop.bundle RELAY-recovered` into a new folder. Its origin points to the local bundle.

Next, run the [attended monitor check](EMBER-REVIEW.md#physical-monitors) on two physical displays under composited Xorg. This host has one connected display on Wayland. Keep native OpenCode accounts blocked until effective tool restrictions are verifiable. A live Codex reply needs separate authorization and confirmed disabled overages. When synchronization is authorized, check all upstream branches before integration and repeat acceptance and packaging from the exact clean main revision.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md on test/opencode-desktop. Continue Phase 10 only. Keep work local and send no Codex prompt.” Use low GPT-6.3 Astra effort for routine review and high for remaining Phase 10 verification.

## 23 December 2026 · OpenCode startup without a prompt

**Phase 10 remains open.** Tested commit `f494dc6bd275645756e4fe28dc9a032d2e1c9ace` on `test/opencode-preflight` includes the [guided monitor check](#23-december-2026--guided-physical-display-verification) at `a74c5ca`. This checkpoint adds a test command, contract coverage and documentation. Application sources, CLI behavior, profiles and the desktop launcher are unchanged.

### Startup and routing

- `npm run test:opencode-preflight` passed three cases in 1.24 seconds. One used installed OpenCode 2.2.7 under Bubblewrap with an empty home and no external network. The [contract](../tests/contract/cli-local-opencode-preflight.test.ts) wrapped the real ACP SDK transport. Only initialization and creation of an empty session were allowed. No prompt, model server or account was needed. Two simulated cases checked an extra request and changed session settings.
- The [startup fields](ARCHITECTURE.md#opencode-startup-check) included steering and child session updates. The only session settings were mode and model. These fields still give no evidence of effective tool restrictions. The preflight checks for changes to the known structure. It cannot authorize a signed-in turn. Keep native OpenCode account tasks blocked.
- The [routing test](../tests/unit/cli-bridge.test.ts) checks both CLI names, explicit opt-in for keyed API routes and the absence of a route without a configured provider. The first restricted run interrupted 18 simulated handshakes. With local process access, `node_modules/.bin/vitest run tests/unit/cli-bridge.test.ts tests/unit/opencode-review.test.ts --maxWorkers=1` passed all 32 cases.
- `node_modules/.bin/vitest run tests/contract/cli-local.test.ts -t 'opencode|OpenCode' --maxWorkers=1` passed four installed OpenCode contracts with simulated responses where applicable. Four Codex or combined cases were excluded. No Codex prompt, live model generation or external submission.

### Local verification

With Node 24.24.0, npm 10.9.9 and Electron 45.8.1, `npm test -- --maxWorkers=1` passed 339 unit tests. `npm run bench:team` measured 209 and 168 ms. `npm run bench:og` retrieved 3/3 targets from 1,204 nodes using 300 of 54,696 tokens with 10/11 cache hits, 6.7 ms warm median and 5.74 ms dispatch. `npm run verify:foundation` passed the runtime, types, lint, formatting, builds, 24 focused tests and 25 desktop cases. Twelve conditional cases were skipped. Yggdrasil opened 1,000 nodes in 208 ms. Counts overlap. No new package was built.

### Handoff

Main and cached origin/main remain at `fc6e70c`. No fetch, push, integration or tag. Keep the offline Git bundle private. From `release/`, run `sha256sum --check Relay-alpha.18-opencode-preflight.bundle.sha256` and clone into a new directory with `git clone --branch test/opencode-preflight Relay-alpha.18-opencode-preflight.bundle RELAY-recovered`. This clone uses the bundle as its origin.

The host still has one connected monitor on Wayland. The [attended check](EMBER-REVIEW.md#physical-monitors) needs two physical displays in a composited Xorg login. A live Codex reply requires separate approval and confirmed disabled overages. When synchronization is authorized, check all upstream branches before integrating and repeat acceptance and packaging on clean main.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md on test/opencode-preflight. Continue Phase 10 only. Keep work local and send no Codex prompt.” Use low GPT-6.3 Astra effort for routine review and high for remaining Phase 10 verification.

## 23 December 2026 · Guided physical display verification

**Phase 10 remains open.** Tested commit `c912cb93d1ef149d11e0d726adba5b12a865b438` on `test/ember-physical-displays` includes [local inference at `c5ad4ba`](#23-december-2026--alpha18-local-inference). The changes cover test tooling and documentation. RELAY application sources, the supplied Ember runtime, launcher and profiles are unchanged.

### Display checks

- Added [an attended Xorg procedure](EMBER-REVIEW.md#physical-monitors) and `npm run test:ember:physical`. The [preflight](../tests/e2e/physical-display.ts) checks the login, compositor, RandR outputs and active Linux DRM connectors. The [desktop test](../tests/e2e/ember-display.spec.ts) moves and minimizes a temporary window, waits for the operator to disconnect the secondary display and change scale, then restores the window. Only the existing private test controls display settings.
- This host had one active display on Wayland. The attended command refused the session before launching Electron. **No two-monitor hardware pass.** The [guard tests](../tests/unit/physical-display.test.ts) distinguish disabled and disconnected connectors and reject virtual outputs and stale display configurations.
- An initial GDK probe reported compositing even on bare Xvfb. With an explicit X11 backend and a minimal environment, it correctly reported false on bare Xvfb and true after starting xcompmgr on the same private display.
- With `RELAY_BINARY` set to the existing extracted alpha.18 launcher, `npm run test:ember:xorg -- ember-display.spec.ts companion.spec.ts clean.spec.ts --reporter=list` passed five cases, including empty startup, click-through and live display changes. The physical and Xvfb cases skipped. On the virtual secondary output the overlay measured 1280 × 224 at (1600, 576). On the primary it measured 1600 × 224 at (0, 726), then 800 × 224 at (0, 251) at 200%, then returned to the first primary bounds. These are logical units. Chromium reported software compositing. `bash scripts/test-ember-x11.sh ember-display.spec.ts --reporter=list` passed the Xvfb resize at 125%, with two skips. Both private runs logged transient X11 warnings. The existing desktop and reproducible images passed their checksum checks.

### Regression results

Used Node 24.24.0, npm 10.9.9 and Electron 45.8.1. Counts overlap. No Codex prompt, provider generation, external submission or host display change.

- `npm run test:ember` passed ten supplied and three integration tests. `npm test -- --maxWorkers=1` passed 339 tests including the three new guard cases.
- `npm run bench:team` measured 192 and 154 ms. `npm run bench:og` retrieved 3/3 targets from 1,204 nodes using 301 of 54,697 tokens with 10/11 cache hits, 6 ms warm median and 8 ms dispatch.
- `npm run verify:foundation` passed runtime checks, types, lint, formatting, builds, 24 focused tests and 25 desktop cases. Twelve conditional cases were skipped, including the new physical check. The 1,000-node Yggdrasil view opened in 137 ms.

### Handoff

Main and cached origin/main remain at `fc6e70c`. No fetch, push, integration or tag. Keep the local Git bundle private. In `release/`, run `sha256sum --check Relay-alpha.18-display-check.bundle.sha256` and clone to a fresh folder with `git clone --branch test/ember-physical-displays Relay-alpha.18-display-check.bundle RELAY-recovered`. The recovered clone uses the bundle as its origin.

Next, run the attended procedure on two physical displays under composited Xorg and record desktop, driver, focus and placement results. Keep native OpenCode accounts blocked pending effective tool restrictions. Live Codex generation still needs separate approval and confirmed disabled overages. Check upstream when synchronization is authorized and repeat clean acceptance and packaging on the integrated main revision.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md on test/ember-physical-displays. Continue Phase 10 only. Keep work local and send no Codex prompt.” Use low GPT-6.3 Astra effort for routine review and high for remaining Phase 10 verification.

## 23 December 2026 · Alpha.18 local inference

**Phase 10 remains open.** The [real local edit check](RELAY-CORE.md#repeat-the-local-model-check) that timed out earlier passed on clean main at `fc6e70c44508ef924da1f3e23ba831356b891f99`. The only changes since [clean acceptance at `2ec48a3`](#23-december-2026--alpha18-clean-main-verification) were documentation. Both checks below used the installed `qwen2.5-coder:3b` through Ollama at `http://127.0.0.1:11434/v1`, Node 24.24.0 and disposable profiles. No Codex prompt, signed-in generation or external submission.

### OpenCode edit and undo

`npm run test:opencode-ollama` passed in 24.71 seconds with npm 10.9.9 and OpenCode 2.2.7. Ollama began with no loaded models. The host had 1,951 MiB available before the run and 530 MiB afterward. Swap use rose from 1,025 to 1,990 MiB. Run inference separately from builds. The test and application timeouts were unchanged.

The [contract](../tests/contract/opencode-ollama.test.ts) checked that the one generation request matched the preview and excluded the path and private case values. The exact 36-character reply passed both QuickJS cases. The file matched the reply after Apply and the original after Undo. A second isolated OpenCode session replayed the response bytes with one private expectation changed. The outgoing text and draft hash stayed identical, the approval digest changed and RELAY refused the write after one mismatch. The original remained intact.

### Continuous chat with local Qwen

A separate, one-off Node probe exercised [continuous chat](RELAY-CORE.md#continuous-personal-chat) through Core. It followed the [conversation tests](../tests/unit/conversation.test.ts) with the real local provider and supplied the session approval in the harness. The [desktop test](../tests/e2e/core.spec.ts) covers the native approval flow with simulated responses.

1. Save an offline note with a distinct private marker. Start a personal session and ask the model to repeat a synthetic notebook label. The first request had empty history.
2. Ask for the label again without including it in the question. The follow-up contained exactly the earlier question and reply. Both answers matched the seven-character label. Neither request contained the private marker or profile path.
3. Disconnect, try the old session ID, then start a new session and reopen the database. RELAY rejected stale IDs after disconnect and restart. Both answers persisted. The probe counted exactly two generation requests in 9.7 seconds.

### Local handoff

This record is on `docs/alpha18-local-inference`. Main and cached origin/main were both at `fc6e70c`. Every branch tip visible before this handoff was reachable from main. No fetch, push or integration during this local run. The saved image passed `sha256sum --check Relay-0.1.0-alpha.18.AppImage.sha256` inside `release/repro-alpha.18/`. No application code, package or launcher changed. The full suites and packaging results remain in the clean acceptance record below.

The host still has one connected display on Wayland. Next, check physical placement, monitor removal, scaling and restore on two displays under composited Xorg. Keep native OpenCode account tasks blocked pending effective tool restrictions. A live Codex reply needs separate approval and confirmed disabled overages. Fetch and review branches before any later integration, then repeat clean verification if code changes. No stable tag.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md on docs/alpha18-local-inference. Continue Phase 10 only. Keep work local and send no Codex prompt.” Use low GPT-6.3 Astra effort for routine review and high for remaining Phase 10 work.

## 23 December 2026 · Alpha.18 clean main verification

**Phase 10 remains open.** Main contains [continuous chat](#23-december-2026--continuous-personal-chat) and [OpenCode message validation](#23-december-2026--opencode-message-validation) at `2ec48a343f3e816e605a012a8e8aee2f234c77eb`. The GitHub pull request connector returned 404. Git fetch and push worked. All 64 local and 64 remote branches were ancestors of the proposed revision or pointed to it. A fast-forward integrated the four pending commits, and a fresh fetch confirmed the revision on GitHub. This separate record changes documentation only. No stable tag.

### Clean acceptance

After integration, a fresh clone of main at the exact revision above passed `npm ci --offline --no-audit --no-fund` and `npm run browser:install` with cached dependencies. The checkout stayed clean. The host reported 3,233 MiB of usable RAM and one connected physical display. Tests ran in sequence using Node 24.24.0, npm 10.9.9 and Electron 45.8.1. Counts overlap across suites.

- `npm test -- --maxWorkers=1` passed 336 tests. `npm run test:cli-local -- --maxWorkers=1` passed 31, including installed Codex and OpenCode with isolated profiles, simulated replies and a disposable account server. The workflow, tools, team, gateway, ObjectGraph, local Antigravity and Ember suites in the [verification guide](../README.md#verify) passed.
- `npm run bench:team` measured 246 ms for a pair using the same runtime and 195 ms for the mixed pair. `npm run bench:og` retrieved all three targets from 1,204 nodes using 299 of 54,695 tokens. There were 10 cache hits across 11 reads. Warm median was 7.96 ms and dispatch took 7.13 ms.
- `npm run verify:foundation` passed runtime, type, lint, formatting and build checks, 24 focused tests and 25 desktop cases. Eleven conditional cases were skipped. `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh` passed four cases and skipped the Xorg-only case.
- The [resource test](../tests/e2e/resources.spec.ts) measured 1,277 ms first launch and 993 ms on restart. Summed process RSS was 895,204 KiB idle and peaked at 1,113,064 KiB across six samples with two simulated workers. Shared pages can be counted more than once. Yggdrasil opened 1,000 nodes in 227 ms and completed search and focus in 105 ms.

### Linux verification

On that revision, `SOURCE_DATE_EPOCH=1798014096 npm run dist:linux:repro` with a checksum-verified cached Electron archive produced two matching images. SHA-256 for `Relay-0.1.0-alpha.18.AppImage` was `7174a775a988b6a05b7e4f1a827627ed2c6d22a4698f2bf1b7ad1019ee9e8c71`. See [reproduction instructions](../README.md#reproduce-a-linux-appimage). The verified image and checksum are local in `release/repro-alpha.18/`. The packaged application archive matched the existing alpha.18 desktop launcher. The launcher and personal profiles were left unchanged.

- With the extracted AppImage, sandbox helper, `RELAY_TEST_STANDALONE=1` and `RELAY_TEST_CLI=1`, `npm run test:ember:xorg -- clean.spec.ts core.spec.ts provider.spec.ts companion.spec.ts ember-display.spec.ts objectgraph.spec.ts personal.spec.ts cli.spec.ts` passed 18 cases. The Xvfb-only resize case passed separately with `bash scripts/test-ember-x11.sh ember-display.spec.ts -g 'at 125%'`. No sample content appeared in a clean profile.
- Two network-disabled KVM guests verified the checksum, read-only FUSE mount, renderer sandbox, SQLite, FTS5 and clean startup. Ten startup samples per guest found no Chromium web requests or owned TCP or UDP sockets. The 1,024 MiB guest passed seven desktop cases including continuous chat, plus virtual display removal, scaling from 100% to 200% and back, and window restoration. The 1,152 MiB guest passed one reviewed OpenCode edit, private checks and undo with a simulated loopback response. Guest harnesses were local. Both guests shut down before their disposable disks were removed.

### Remaining Phase 10 work

The [optional real model check](RELAY-CORE.md#repeat-the-local-model-check) remains unverified on alpha.18. The earlier run timed out under memory pressure. Before this run the required model alone occupied about 1,841 MiB on disk and the host had 1,708 MiB available. No model was resident. Defer generation until memory recovers, then run `npm run test:opencode-ollama` separately from builds. The installed CLI and simulated model checks above do not establish real inference. No live account prompt was sent.

The [roadmap](ROADMAP.md#phase-10) still requires two physical displays. Live Codex replies need separate approval. Native OpenCode account tasks remain blocked until the runtime confirms effective tool restrictions. Repeat clean main checks if application code changes.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md on main. Continue Phase 10 from the alpha.18 clean verification record. Check available memory and physical displays first. Limit live Codex access to sign-in and catalog checks.” Use low GPT-6.3 Astra effort for routine review and high for remaining Phase 10 verification.

## 23 December 2026 · Continuous personal chat

**Phase 10 remains open.** Resume on `feat/continuous-personal-chat` with tested code `5b19740f46b5138c0ec4dec3608f4298c3ca2864`. The branch includes the [OpenCode validation work](#23-december-2026--opencode-message-validation). Main stays at `6ac7ac7`. No stable tag.

[Continuous personal chat](RELAY-CORE.md#continuous-personal-chat) sends new messages to one selected model after native approval. The session lasts up to 30 minutes. Follow-ups include bounded excerpts from answered turns in this session. Earlier offline notes, project files and automatic fallback are excluded. Settings changes, project chat, global Stop, disconnect and restart end the session. Individual review remains available.

The owner approved updating the desktop shortcut after packaged testing. The original entry is backed up locally in `.cache/chat18/RELAY.desktop.before`. Only its launch path changed to `release/desktop-alpha.18/relay-ember`. The executable and desktop entry passed validation. Quit the old app fully before reopening. Earlier packages, the running process and personal profile were left alone.

### Chat verification

- `npm test -- --maxWorkers=1` passed 336 tests. The [conversation tests](../tests/unit/conversation.test.ts) cover stale approval, scope changes, expiry, unavailable models and history isolation.
- `npm run verify:foundation` passed runtime, types, lint, formatting, 24 focused tests and 25 desktop cases. Eleven opt-in or environment-specific cases were skipped. The initial production run selected the oldest question after transcript reordering. The corrected test locates the question by content and verifies the resulting mission draft.
- `npm run bench:team` and `npm run bench:og` each passed two cases. The mixed pair took 183 ms. The 1,204-node graph retrieved 3/3 targets with a warm median of 6.33 ms.
- `npm run dist:linux` used a verified cached Electron archive. The candidate AppImage SHA-256 is `f5b89474d6d23d0570479c6a08f46b0e24dbef4d19175a35cdac7ecc4cc854f4`. Its extracted app archive matched the unpacked build. Test markers were absent. Standalone launch at 125% passed SQLite and FTS5 checks with no Chromium requests or owned network sockets sampled.
- With the packaged launcher, `RELAY_TEST_STANDALONE=1` and `RELAY_TEST_CLI=1`, all seven cases in `bash scripts/test-ember-x11.sh core.spec.ts clean.spec.ts provider.spec.ts` passed on a private display. The [loopback server](../tests/e2e/core.spec.ts) checked outgoing text. The [strict Antigravity simulator](../tests/e2e/provider.spec.ts) required prior context for the follow-up. No live account prompts or local model generations ran.

### Scoped chat UI review

- R-03 and C-4 PASS. The latest reply stayed in view at 360 × 640 and 1366 × 768 without horizontal overflow.
- R-25 and R-39 PASS. Against the existing ink background, secondary text measured 8.21∶1, the clay speaker label 7.37∶1 and body text 15.43∶1.
- R-26, R-32, R-35 and C-2 PASS. Packaged tests exercised connection, model selection, refusal, approval, keyboard focus, Enter, send arrow, interrupt, End chat and restart. The tested workflows reported no renderer errors.
- R-27 PASS. Clean startup, offline notes, cancelled approval, pending response, streaming, interruption and completed messages have distinct states.
- R-02, R-15, R-16, R-36, R-38 and C-5 PASS. Connect, Start continuous chat and End chat describe actual actions. The active model and cutoff come from the worker.
- R-05, R-11, R-20, C-1 and C-3 PASS. The existing terminal typography and square controls keep the composer consistent with commands. Low energy, a repeated question and reply rhythm and minimal motion keep focus on the latest response. The clay label identifies RELAY. Scrolling up suspends automatic following.
- Untouched areas include the application shell, companion artwork and project navigation.

### Remaining acceptance

Keep resource-intensive local generation separate from builds. The previous OpenCode and Ollama check timed out under memory pressure. Repeat the [real local edit](RELAY-CORE.md#repeat-the-local-model-check) when memory permits. Complete remaining isolated CLI and display checks, then integrate through the normal Git workflow and repeat acceptance, reproducible packaging and mounted guest checks from clean main. The [roadmap](ROADMAP.md#phase-10) tracks physical displays and provider restrictions.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md on feat/continuous-personal-chat. Continue Phase 10 only. Keep live Codex access limited to sign-in and catalog checks.” Use low GPT-6.3 Astra effort for review and high for remaining Phase 10 work.

## 23 December 2026 · OpenCode message validation

**Phase 10 remains open.** Resume on `fix/opencode-frame-validation` at tested code commit `bb6a02d8ec0589f74641be9970baa272cf2c5971`. The branch is on GitHub. Main remains at the [verified alpha.17 handoff](#23-december-2026--reproducible-linux-packages) at `6ac7ac7`. No new package, launcher change or stable tag.

The [reviewed stream](../src/core/adapters/reviewed-stream.ts) checks individual ACP frames, UTF-8, request IDs and session settings before SDK dispatch. A malformed frame cannot be followed by an accepted reply. OpenCode 2.2.7 exposed an optional default effort setting in reviewed mode. A separate, isolated no-prompt handshake still supplied no proof of effective tool restrictions. Keep native account execution blocked.

### Focused checks

- Seven new cases reproduced incorrect acceptance on the previous adapter. `node_modules/.bin/vitest run tests/unit/opencode-review.test.ts` passed 28 cases after the fix, including fragmented UTF-8 and rejection of unexpected effort selections.
- The initial validation rejected three installed CLI cases because it did not account for the default effort option. After the correction, `node_modules/.bin/vitest run tests/contract/cli-local.test.ts -t 'opencode|OpenCode'` passed all four selected cases. These used isolated OpenCode and simulated replies where applicable. Four other cases were excluded.
- `npm run typecheck` passed during development. Targeted ESLint and Prettier checks and `git diff --check` passed. No live account request was sent.
- `npm run test:opencode-ollama` reached the loopback model but timed out after 91 seconds under memory pressure. No edit was applied. This candidate still needs a successful real local reply.

### Pending before integration

When memory pressure subsides, repeat the [local model check](RELAY-CORE.md#repeat-the-local-model-check) separately from builds. Run `npm test -- --maxWorkers=1`, focused Phase 10 suites, both benchmarks, `npm run verify:foundation` and private desktop acceptance. Fix any failures before merging. Verify all branch tips and repeat acceptance, reproducible packaging and mounted guest checks from the exact integrated main revision. The physical display and account restrictions in the [roadmap](ROADMAP.md#phase-10) still apply.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md on fix/opencode-frame-validation. Continue Phase 10 from the alpha.18 acceptance checks. Keep live Codex access limited to sign-in and catalog checks.” Use low GPT-6.3 Astra effort for review and high for the remaining Phase 10 work.

## 23 December 2026 · Reproducible Linux packages

**Phase 10 remains open.** Main reached `fd3108002c2fb636a6e12e2fa3d32508fe2e9198` from `build/reproducible-appimage`. The GitHub pull request connector returned 404. A fast-forward push and fresh fetch confirmed all 61 branch tips were included. This separate handoff records the clean checkout results. Application code, the dependency lockfile, installed launcher and personal profiles are unchanged.

### Reproduce the verified image

After the [clean setup](../README.md#run) at `fd31080`, run `SOURCE_DATE_EPOCH=1797970277 npm run dist:linux:repro`. This is the timestamp used for the comparison, taken from the preceding commit. The default follows HEAD. See the [Linux build instructions](../README.md#reproduce-a-linux-appimage) for prerequisites and the optional cached Electron archive. The two builds in the GitHub checkout and two builds in a fresh local clone produced the same result. A byte comparison across checkouts also passed.

- SHA-256 for `Relay-0.1.0-alpha.17.AppImage` was `bad481735530784724a02135c0b2559915faffda430f83a8ac5e51cc286a1ec3`. The image and checksum are local in `release/repro-SJw0jD/`. Run `sha256sum --check *.sha256` there. No binary was published.
- The [previous builds](#23-december-2026--clean-main-verification-for-alpha17) used different SquashFS creation times and timestamps on all 133 entries. The [new command](../scripts/reproduce-appimage.mjs) fixes both before electron-builder generates the embedded block map. The launcher, extracted contents, modes and symlink targets matched the earlier main package. The regular Linux command still uses the bundled compressor.
- A checkout with a GitHub remote also introduced `app-update.yml` during the first comparison. Linux builds now disable inferred publishing configuration. The [package check](../scripts/check-package.mjs) rejected the earlier test image containing this file. Invalid timestamps and unsupported arguments were rejected. This verifies repeatability with the same Linux x64 toolchain and permissions on one host. It does not establish cross-platform reproducibility.

### Clean main results

Used Node 24.24.0, Electron 45.8.1, electron-builder 26.18.0 and squashfs-tools 4.7.5. Repeated acceptance after `npm ci --offline --no-audit --no-fund` and `npm run browser:install` with cached dependencies. Suites overlap.

- `npm test` passed 316 tests. The workflow, tools, team, gateway, ObjectGraph, local Antigravity and Ember suites passed. The offline account suite passed 23 cases. The installed OpenCode filter passed four cases and excluded four Codex or combined cases. No live provider prompt was sent.
- `npm run bench:team` measured 210 and 182 ms. `npm run bench:og` retrieved all three expected items from 1,204 nodes with 295 of 54,691 tokens, 10/11 cache hits, 5.45 ms warm median and 7.48 ms dispatch.
- `npm run verify:foundation` passed SQLite checks, type checking, lint, formatting, builds, 24 focused tests and 24 desktop cases. Eleven conditional cases skipped. Yggdrasil opened 1,000 nodes in 194 ms. The private X11 run passed four cases with one skip. The extracted image passed 11 packaged cases under `npm run test:ember:xorg` with three skips.
- Two KVM guests with networking disabled verified the digest, read-only FUSE mount, renderer sandbox, SQLite, FTS5 and offline startup. The first passed six desktop cases and the virtual monitor removal, 100% to 200% scaling and restore sequence. The second passed one OpenCode edit and undo case using a simulated loopback reply. The guest harnesses were local.

### Next verification

The host still reported one panel on Wayland. Run the [physical monitor check](EMBER-REVIEW.md#private-xorg-on-the-laptop) when two displays are connected on composited Xorg. OpenCode 2.2.7 still lacks [proof of native tool restrictions](ARCHITECTURE.md#reviewed-opencode-sessions). Keep signed-in tasks blocked. Live Codex approval covers sign-in and catalog verification only. A text turn needs separate approval and disabled paid overages. Repeat clean main checks if code changes. No stable tag.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md on main. Continue Phase 10 only. Keep live Codex checks to sign-in and catalog access.” Use low GPT-6.3 Astra effort for routine review and high for remaining display and isolation work.

## 23 December 2026 · Clean main verification for alpha.17

**Phase 10 remains open.** The owner resumed GitHub synchronization. The six pending commits from four branches reached main at `b6d236973b35ad76d8a4ed0bfc3c28c851ce5bba`. All 59 local and 59 remote branch tips were ancestors of that revision. The GitHub pull request connector returned 404. Git accepted the fast-forward push and a fresh fetch confirmed the match. This follow-up on `docs/alpha17-main-verification` records the results separately. The local-only Git instructions in older checkpoints no longer apply.

### Clean checkout results

The candidate passed the regression suites before integration. A fresh clone of the exact main revision repeated the checks with Node 24.24.0, Electron 45.8.1, `npm ci --offline --no-audit --no-fund` and `npm run browser:install` from cache. The checkout stayed clean. Counts overlap.

- `npm test` passed 316 tests. The npm scripts `test:workflows`, `test:tools`, `test:team`, `test:gateway`, `test:og`, `test:antigravity-local` and `test:ember` passed.
- `node_modules/.bin/vitest run tests/contract/cli-local-account.test.ts` passed 23 offline account cases. The [OpenCode filter](../README.md#from-a-thought-to-a-task) passed four installed CLI cases with four Codex or combined cases excluded. No live account prompt was sent.
- `npm run test:opencode-ollama` passed before integration and again in 5.00 seconds on clean main. Installed OpenCode and loopback Ollama produced a real edit with synthetic input. The [test](../tests/contract/opencode-ollama.test.ts) verified the preview, Apply and Undo, then replayed the response against a changed private check. The second write was blocked.
- `npm run bench:team` measured 203 and 168 ms. `npm run bench:og` selected 301 of 54,697 tokens for 1,204 nodes with 3/3 recall, 10/11 cache hits, 5.79 ms warm median and 6.49 ms dispatch.
- `npm run verify:foundation` passed SQLite checks, type checking, lint, formatting, builds, 24 focused tests and 24 desktop cases. Eleven conditional cases skipped. Yggdrasil opened 1,000 nodes in 136 ms. `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh` passed four cases and skipped the Xorg-specific case.

### Linux package

`npm run dist:linux` used a checksum-verified Electron archive. The clean build and checksum are local under `release/main-b6d2369/`. SHA-256 for `Relay-0.1.0-alpha.17.AppImage` is `0f160d6ad60ee80ecbf961282efd730614a79d0969de392cd3450901669f450e`. The [earlier alpha.17 image](#22-december-2026--mounted-alpha17-and-offline-recovery) has a different hash. The extracted files, original sandbox helper and application archive matched byte for byte. The difference in the image container remains unexplained. The previous build and desktop launcher are unchanged.

- `npm run test:ember:xorg` passed 11 packaged cases with private composited Xorg. Three conditional cases skipped. The virtual secondary display, removal, live 100% to 200% scaling and restore passed. The private X11 run covered the separate 125% resize case. X11 logged transient window and drawable warnings.
- Two disposable KVM guests with networking disabled verified the new hash, read-only FUSE mount, renderer sandbox and [offline startup](../scripts/check-offline.mjs). The first repeated virtual display removal and scaling and passed six desktop cases. The second used OpenCode 2.2.7 and a simulated loopback reply. It checked the request against the preview, applied the exact 36-character edit and restored the original. The guest harnesses were local.

### Resume Phase 10

The laptop had one connected panel on Wayland. The next [physical check](EMBER-REVIEW.md#private-xorg-on-the-laptop) requires two monitors on composited Xorg. Signed-in OpenCode remains blocked until the [transport confirms tool restrictions](ARCHITECTURE.md#reviewed-opencode-sessions). Keep live Codex access limited to sign-in and catalog verification. A live turn requires separate approval and disabled paid overages. Repeat clean main acceptance and packaging after any code change. No stable tag.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md on main. Continue Phase 10 only. Keep live Codex checks to sign-in and catalog access.” Use low GPT-6.3 Astra effort for review and high for the remaining isolation and display work.

## 22 December 2026 · OpenCode and local Ollama on alpha.17

Phase 10 remains open. Tested checkpoint `40ffc275a76a2fc6ddf51c7a479a06ee53a83a8d` on `test/opencode-local-model` includes the [mounted package handoff](#22-december-2026--mounted-alpha17-and-offline-recovery) at `763b0c9`. Application sources remain at `e8c0df4`. This branch adds a test, an npm command and documentation. The app, dependency lockfile, launcher and personal profiles are unchanged. Local main and the cached origin/main remain at `d7d192c`. No fetch, push, external submission or Codex prompt.

### Local generation and replay

- `npm run test:opencode-ollama` passed in 18.4 seconds with installed OpenCode 2.2.7 and Ollama `qwen2.5-coder:3b` on loopback. The [contract](../tests/contract/opencode-ollama.test.ts) checked the request against the preview, withheld the path and private cases, checked the exact source edit and verified the file after Apply and Undo. Its first replay implementation failed to deliver a cloned response after the original session closed. The passing test records the incoming bytes in memory and replays them to a fresh isolated session.
- The second task kept the same outgoing text and draft hash. Changing one private expectation changed the approval digest. QuickJS reported one mismatch and one pass. RELAY refused Apply, kept the original file and recorded the rejection without the source or private values. Only the first task requested generation. Running the contract directly without `RELAY_TEST_OLLAMA` skipped it.
- The [manual workflow](RELAY-CORE.md#repeat-the-local-model-check) also passed in a one-off Playwright run using the extracted `release/desktop-alpha.17/relay-ember` on private Xvfb. A loopback relay compared the request to the preview before forwarding it to Ollama. It checked the resulting 36-character edit against the applied file and verified the original after undo. This used a separate real local generation. The mounted guest test used a simulated reply.
- Model output varied. Both desktop attempts with the earlier task returned Markdown fences. RELAY correctly blocked Apply, so neither satisfied the successful edit test. With the example in the revised task, one run timed out and a fresh attempt passed in 1.7 minutes. The host reported 3.2 GiB of memory and substantial swap use. No application timeout or format check changed. Run this separately from builds.

### Regression checks

Used Node 24.24.0, npm 10.9.9 and Electron 45.8.1. The suites overlap.

- `npm test -- --maxWorkers=2` passed all 316 unit tests. `node_modules/.bin/vitest run tests/contract/cli-local.test.ts -t 'opencode|OpenCode'` passed four installed OpenCode cases with simulated responses where applicable. Four Codex or combined tests were excluded.
- `npm run bench:team` measured 240 and 197 ms. `npm run bench:og` selected 297 of 54,693 tokens for 1,204 nodes with 3/3 recall, 10/11 cache hits, a 6.76 ms warm median and 8.2 ms dispatch.
- `npm run verify:foundation` passed Node and Electron SQLite checks, TypeScript, lint, formatting, 24 focused tests, builds and all 24 enabled desktop cases. Eleven conditional cases were skipped. The 1,000-node Yggdrasil view opened in 216 ms. No new package was built.

### Offline handoff

Keep the new bundle private. From its directory, run `sha256sum --check Relay-alpha.17-ollama.bundle.sha256`, then `git clone --branch test/opencode-local-model Relay-alpha.17-ollama.bundle RELAY-recovered` into a new directory. The clone's origin is the local bundle. The [earlier bundle](#recover-the-local-branch) stops at `763b0c9`.

Keep work local. Physical display acceptance needs two connected monitors on a composited Xorg session. This machine showed one connected output on Wayland. Keep signed-in OpenCode tasks blocked until effective tool restrictions can be verified. A live Codex turn needs separate approval and confirmation that paid overages are disabled. Before later integration, fetch when authorized, review all branches and repeat final acceptance and packaging on the exact main revision. No stable tag.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md on test/opencode-local-model. Continue Phase 10 only. Keep work local and send no Codex prompt.” Use low GPT-6.3 Astra effort for routine review and high for remaining Phase 10 work.

## 22 December 2026 · Mounted alpha.17 and offline recovery

Phase 10 remains open. The [previous local checkpoint](#22-december-2026--reviewed-opencode-session-checks) verified the extracted application. This run tested the same AppImage mounted read-only. No application code changed. The clean checkout remained at `e8c0df4c6094189c2d6adf5850ab6b04a2c1997e`. The local handoff branch `docs/alpha17-mounted` includes `85f3029` and all branch tips visible before this run. Local main and the cached origin/main remain at `d7d192c`. No fetch, push, external submission or Codex prompt.

### Mounted package results

The image in `release/` matched the clean build byte for byte. Both disposable KVM guests checked SHA-256 `e3fefdbe25109a5d9151ae37012d9b8f06b155e7711a4376677757d8c8533c58` before launching. Each guest ran Linux 7.0.0-48-generic with 1,792 MiB RAM, two virtual CPUs and no network adapter. Only guest loopback was available. No host project, account or desktop session was mounted.

- Both runs passed `RELAY_TEST_MOUNTED=1 node /test/check-offline.mjs` on private X11 with the AppImage selected as `RELAY_BINARY`. The [check](../scripts/check-offline.mjs) verified the live executable's read-only FUSE mount, renderer sandbox, 125% launch, SQLite integrity, FTS5 and normal exit. Neither startup showed Chromium web requests or app-owned TCP or UDP sockets in ten samples.
- The first guest verified [secondary placement, removal, scaling and restore](EMBER-REVIEW.md#mounted-alpha17-on-virtual-displays). Running `node node_modules/playwright/cli.js test companion.spec.ts clean.spec.ts core.spec.ts --timeout=100000 --output=/tmp/results --reporter=list` in the guest passed all six cases in 44.5 seconds. The [empty-profile test](../tests/e2e/clean.spec.ts) found no exercise bridges or sample content.
- The second guest used the installed OpenCode 2.2.7 executable, Bubblewrap 0.11.1 and Python 3.14.4. A one-off Playwright test adapted the [CLI desktop flow](../tests/e2e/cli.spec.ts) to OpenCode alone. A loopback server accepted one request matching the preview and rejected paths and distinctive private case values. Its simulated 36-character JavaScript reply passed both QuickJS cases. The test compared the applied file with that reply and verified undo against the original. One case passed in 7.7 seconds. The [earlier real local model result](#22-december-2026--local-opencode-function-checks-and-interrupted-writes) used alpha.16.

The guest setup and additional probes were local harnesses. The [packaging guide](../README.md#linux-packaging) covers the standard mounted check. This run reused the tested image and did not repeat the full source suites.

### Recover the local branch

Keep the local recovery bundle private. It carries Git history. The AppImage, dependency caches and disposable guests are separate. From the directory containing the bundle and its checksum, use a new destination directory.

```sh
sha256sum --check Relay-alpha.17-local.bundle.sha256
git clone --branch docs/alpha17-mounted Relay-alpha.17-local.bundle RELAY-recovered
git -C RELAY-recovered fsck --full
```

A clone from this file has the local bundle as its origin. Check remotes before any later synchronization. The GitHub repository alone does not contain these local checkpoints.

### Remaining Phase 10 work

Keep the branch local until synchronization is authorized. Before integration, fetch and check all branches again. Repeat final acceptance and packaging on the exact integrated main revision. No stable tag. The host had one connected output on Wayland. Physical two-monitor verification still needs a composited Xorg session. Signed-in OpenCode stays blocked pending effective tool restrictions. A live Codex turn needs separate approval and confirmation that paid overages are disabled.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md on docs/alpha17-mounted. Continue Phase 10 only. Keep work local and send no Codex prompt.” Use low GPT-6.3 Astra effort for routine review and high for remaining Phase 10 work.

## 22 December 2026 · Reviewed OpenCode session checks

Phase 10 remains open. The tested code is `e8c0df4c6094189c2d6adf5850ab6b04a2c1997e` on `fix/opencode-session-checks`. It includes the [local model checkpoint](#22-december-2026--local-opencode-function-checks-and-interrupted-writes) at `8069e0d`. The owner requested local work only. Local main and the cached origin/main remain at `d7d192c`. No network fetch, push, external model request or prompt to an installed Codex process during this run. All branch tips visible in the local repository were ancestors of the tested branch.

### What changed

The [OpenCode adapter](../src/core/adapters/acp.ts) verifies a single mode and model selection, allows one text turn and closes the reviewed session on unexpected ACP traffic. This applies to local and API tasks. A permission request cannot be followed by an accepted reply. A malformed update used to be logged and skipped by the SDK. RELAY now checks the decoded frame before dispatch. Read the [operator instructions](RELAY-CORE.md#local-cli-tasks) and [protocol limits](ARCHITECTURE.md#reviewed-opencode-sessions).

Ten of the original twelve [protocol cases](../tests/unit/opencode-review.test.ts) failed before the fix. All 15 passed after adding coverage for conflicting mode fields, duplicate model selection and a partial response followed by a tool event. The [test peer](../tests/fixtures/opencode-review.cjs) runs locally. An independent, network-isolated startup check on installed OpenCode 2.2.7 found child session updates and steering in extension metadata and only model and mode settings for a new empty session. Nothing confirmed effective tool restrictions. Signed-in tasks remain blocked.

### Local branch verification

Ran the suites on the working branch and in a fresh local clone of the exact code commit. The clean clone used Node 24.24.0, npm 10.9.9, Electron 45.8.1, `npm ci --offline --no-audit --no-fund` and `npm run browser:install` with the cached browser. Suites overlap.

- `node_modules/.bin/vitest run tests/contract/cli-local.test.ts -t 'opencode|OpenCode'` passed four [installed OpenCode contracts](../tests/contract/cli-local.test.ts). The empty session refused direct turns, resume and approvals. The local and API task paths used simulated replies and disposable profiles. Four Codex or combined cases were excluded.
- `npm test` passed 316 cases. The `npm run` suites `test:workflows`, `test:tools`, `test:team`, `test:gateway`, `test:og` and `test:antigravity-local` passed 14, 13, 25, 22, 38 and five respectively. `test:ember` passed ten supplied and three integration tests.
- In the clean clone, `bench:team` measured 233 and 185 ms. `bench:og` used 300 of 54,696 tokens for 1,204 nodes with 3/3 recall, 10/11 cache hits, a 6.57 ms warm median and 7.89 ms dispatch.
- The initial branch run of `npm run verify:foundation` passed runtime checks, types, lint, formatting, builds, 24 focused tests and 24 desktop tests. In the clean clone, the same command passed its checks through the builds, then the verification process terminated with exit 143 after desktop case 31 of 35. The log recorded no failed assertion. The cause is unknown.
- Reran the entire desktop suite against the same clean build with `RELAY_TEST_ACCEPTANCE=1 node_modules/.bin/playwright test`. All 24 enabled cases passed. Eleven conditional cases were skipped. No timeouts were changed. The repeat run measured 1,279 ms for first launch, 866 ms for reopening, 33 ms for indexing and 26 ms for search. Yggdrasil opened 1,000 nodes in 228 ms.
- `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh` passed four cases on both runs, including the private display resize.

### Local Linux package

In the clean clone, `npm run dist:linux -- "-c.electronDist=$zip"` used the cached Electron archive after checksum verification. The clean AppImage is 131,279,043 bytes, SHA-256 `e3fefdbe25109a5d9151ae37012d9b8f06b155e7711a4376677757d8c8533c58`. The production scan passed, the new peer's markers were absent and seven packaged Ember files matched the supplied runtime.

With `RELAY_BINARY` set to the extracted AppRun using the [existing helper](EMBER-REVIEW.md#ubuntu-xwayland-shortcut), `RELAY_TEST_STANDALONE=1 npm run test:ember:xorg -- clean.spec.ts core.spec.ts provider.spec.ts companion.spec.ts ember-display.spec.ts objectgraph.spec.ts personal.spec.ts` passed 11 cases with three conditional skips. Startup at 125%, SQLite, FTS5 and shutdown passed. Ten startup samples detected no Chromium web requests or app-owned TCP or UDP sockets. Two virtual displays, removal and scaling from 100% to 200% and back passed. The compositor logged transient X11 warnings. The clone stayed clean.

The ignored `release/Relay-0.1.0-alpha.17.AppImage` and its checksum are available on this machine. Run `./release/desktop-alpha.17/relay-ember` for the side-by-side launcher. A one-off private Xvfb test used this launcher with installed OpenCode, a disposable project and a simulated loopback reply. It verified the outgoing preview, withheld the private cases, applied the checked 36-character JavaScript answer and restored the original. The installed shortcut and earlier launchers are unchanged.

### Remaining Phase 10 work

Keep these commits local until synchronization is authorized. Before integration, fetch and check all branch tips again. Repeat final acceptance and packaging on the exact integrated main commit, including the mounted-image check. This candidate was tested extracted. No stable tag. Signed-in OpenCode needs a transport that confirms effective restrictions before a prompt. A live Codex reply requires separate approval and confirmed disabled overages. One physical display was connected on Wayland. The two-display composited Xorg check still needs suitable hardware.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md on local branch fix/opencode-session-checks. Continue Phase 10 only. Keep work local, preserve agent isolation and send no Codex prompt.” Use low GPT-6.3 Astra effort for routine review and high for the remaining Phase 10 engineering.

## Previous checkpoint · alpha.16

## 22 December 2026 · Local OpenCode function checks and interrupted writes

Phase 10 remains open. This documentation checkpoint on `docs/local-function-verification` stays local at the owner's request. Main and the fetched `origin/main` matched at [`d7d192c`](https://github.com/Hozaifah47/RELAY/commit/d7d192ce2f7c3d2b1792d0cbb45520e3b9cf7da8). All existing branch tips were integrated before the documentation branch was created. The only change from [tested code `46083ca`](https://github.com/Hozaifah47/RELAY/commit/46083ca9a4ade9924605902df783775281d44577) to that main revision was the previous status record. No application code, credentials, installed shortcut or user profiles changed in this run.

### Live local model

The [reproduction steps](RELAY-CORE.md#repeat-the-local-model-check) use installed OpenCode 2.2.7 and local Ollama `qwen2.5-coder:3b`. The temporary project contained a synthetic one-line JavaScript file. The loopback check required one user message matching the preview and rejected the project path, filename and distinctive private case values. No Codex prompt, signed-in generation or external model request was sent.

- The first packaged run timed out during generation. The machine had 3.2 GiB of RAM and used about 3 GiB of swap during the test. Product limits stayed unchanged.
- A Node 24.24.0 run through the [OpenCode adapter](../src/core/adapters/cli-provider.ts) received raw JavaScript. The [isolated checks](ARCHITECTURE.md#local-function-checks) passed for `increment(7741) = 7742` and `increment(-1) = 0`. Applying matched the exact reply. Undo restored the original and the receipt excluded the source, path and private cases.
- The packaged retry passed in 44.3 seconds on private Xvfb with the model warm. The launcher was `release/desktop-alpha.16/relay-ember`. Its application archive matched the clean build of `46083ca` byte for byte. A disposable Team profile with automated native dialogs verified both cases, exact application of the 36-character reply `export const increment = x => x + 1;` and undo.
- A negative run with a deliberately wrong private expectation returned fenced JavaScript. RELAY rejected the format before running cases. A new request produced valid JavaScript, one mismatch and one pass. The headless test verified a rejected receipt, no apply digest, refusal of a direct apply attempt, no file tool run and unchanged source. No response was rewritten.

### Recovery and regression checks

An isolated Node process used simulated replies for [two-file recovery](ARCHITECTURE.md#two-file-recovery). It exited with status 73 on the first permission recheck after the first replacement, before the second write. Two successive fresh processes opened the same disposable profile. Both saw two uncertain receipts, one uncertain tool record, the changed first file with its original retained, the untouched second file and no active task or replay.

The live and process-exit checks used one-off local harnesses. The following tracked regression tests passed on the same source revision.

```sh
node_modules/.bin/vitest run tests/unit/source-check.test.ts
node_modules/.bin/vitest run tests/unit/delegation.test.ts -t 'pair|two checked|passing checks|failed diff|missing check evidence|mismatched inputs|withholds results|interrupted edit'
```

All 16 [worker tests](../tests/unit/source-check.test.ts) and 19 selected [delegation tests](../tests/unit/delegation.test.ts) passed. The [desktop regression](../tests/e2e/cli.spec.ts) uses simulated model replies. See the [previous clean verification](#22-december-2026--verified-codex-device-login-and-catalog) for the full suites and package checks. Those suites were not repeated for this documentation-only checkpoint.

### Remaining Phase 10 work

The owner requested local work only. Keep the docs branch unpushed until synchronization is authorized. Keep signed-in OpenCode blocked pending effective tool restrictions. A live Codex reply needs separate approval and confirmation that paid overages are disabled. One display was connected on Wayland. Two physical displays on composited Xorg remain unverified. Repeat clean acceptance and packaging after code changes. No stable tag.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md on the local docs/local-function-verification branch. Continue Phase 10 only. Keep work local, preserve the separate CLI profiles and send no Codex prompt.” Use low GPT-6.3 Astra effort for routine review and high for remaining Phase 10 work.

## 22 December 2026 · Verified Codex device login and catalog

Phase 10 remains open. Tested main [`46083ca`](https://github.com/Hozaifah47/RELAY/commit/46083ca9a4ade9924605902df783775281d44577) includes the isolated account route and the login recovery fix. The GitHub PR connector returned 404. A guarded fast-forward and fetch confirmed integration before testing. This record supersedes the earlier pending sign-in result.

### What ran live

The owner authorized [dedicated Codex sign-in](RELAY-CORE.md#dedicated-codex-account), catalog and quota checks only. Codex 0.179.0 completed device authentication. The original setup discarded its temporary directory when verification failed. The updated helper kept the subsequent login inactive until verification. With the same private login, the offline App Server timed out checking the workspace after 15 seconds. An authorized networked `account/read` succeeded. `npm run login:codex -- --resume --online` activates a pending profile after rechecking the login file and executable revisions. The successful recovery used the underlying `scripts/login-codex.mjs` command directly.

The [account adapter](../src/core/adapters/codex-account.ts) then returned a ready catalog with nine models and two quota windows. No Codex prompt, project context or conversation history was submitted. A live signed-in reply remains unverified by the owner's choice. The ordinary terminal profile was left separate. The dedicated login lives on the original computer. Git carries the source, tests and instructions only.

For a future status check, `npm run login:codex -- --status` stays offline. If the workspace needs online verification, `npm run login:codex -- --status --online` contacts OpenAI with the dedicated login. Never put a code, account identifier, credential or quota balance in the repository.

### Regression checks

The [recovery test](../tests/contract/cli-local-account.test.ts) simulates a failed check, verifies that the pending profile stays hidden from Team, rejects unsafe permissions and an existing destination, and checks that recovery preserves the original file. A clean clone ran `npm ci --prefer-offline --no-audit --no-fund`, `npm run browser:install` and the [verification commands](../README.md#verify) with disposable profiles. Suites overlap.

- `npm test` passed 301 cases. The `npm run` suites `test:cli-local` and `test:antigravity-local` passed 30 and five. `test:ember` passed ten supplied tests and three integration cases. Workflows, tools, team, gateway and ObjectGraph passed 14, 13, 25, 22 and 38 cases respectively.
- `bench:team` measured 217 and 201 ms. `bench:og` selected 300 of 54,696 tokens across 1,204 nodes with 3/3 recall, 10/11 cache hits, a 6.87 ms warm median and 6.42 ms dispatch.
- `RELAY_TEST_CLI=1 npm run verify:foundation` passed runtime, types, lint, formatting, builds, 24 focused and 30 desktop tests. Five conditional tests ran in other configurations. `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh` passed four Xvfb cases. The 102-file profile opened in 1,246 ms and reopened in 979 ms. Yggdrasil opened 1,000 nodes in 209 ms.
- `npm run dist:linux -- "-c.electronDist=$zip"` used the verified Electron cache. The clean AppImage was 131,279,093 bytes with SHA-256 `a9edffe6e28296e4e67613606ad4631a346913098ce62a4252fd272a8e3aa89e`. Its container checksum differs from the prior build. The extracted files, application archive and original Chromium helper matched the [earlier alpha.16 build](#22-december-2026--isolated-codex-account-replies). The fix updates repository login scripts outside the packaged application. Use `./release/desktop-alpha.16/relay-ember` on this machine. The installed desktop shortcut still targets alpha.15.
- The [packaged Xorg command](#linux-packaging) passed 17 cases. The network-disabled KVM guest passed a read-only FUSE mount check, renderer sandboxing, secondary display removal, restore and six desktop cases. Standalone checks verified 125% startup, SQLite, FTS5 and clean exit. The independent checkout ended unchanged.

### Remaining Phase 10 work

Native signed-in OpenCode stays blocked pending effective tool restrictions. Live Codex generation and a real model passing isolated JavaScript checks remain unverified. The owner limited the latest live check to Codex sign-in and metadata. Do not send a prompt without separate approval. The physical multi-monitor Xorg check needs suitable hardware. Repeat clean verification after code changes. No stable tag.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md. Continue Phase 10 only from main. Keep the dedicated Codex login separate, preserve agent file boundaries and require fresh authorization before external submissions.” Use low GPT-6.3 Astra effort for routine review and high for remaining Phase 10 engineering.

## 22 December 2026 · Isolated Codex account replies

Phase 10 remains open. Tested main [`f505edb`](https://github.com/Hozaifah47/RELAY/commit/f505edbc063bc3c5541f7fd07aa10a2eff290d7a) contained all local and remote branch tips at integration. The GitHub PR connector returned 404. A guarded fast-forward and a fresh fetch confirmed the revision.

### Account boundary

The [dedicated Codex account](RELAY-CORE.md#dedicated-codex-account) is an experimental Team option for a single reviewed text reply on Codex 0.179.0. Select a model explicitly. A fresh approval is required for each catalog check and each send, including in Autopilot. The installed terminal login, Core chat, file tasks and automatic routing stay separate. See [isolation and permission checks](ARCHITECTURE.md#isolated-codex-account-tasks).

- The installed App Server confirmed a fresh, ephemeral, read-only thread with isolated dynamic tools. It rejected an empty JSON login in the offline status test. The networked CLI must enforce the confirmed thread restrictions. RELAY cannot cap charges.
- The [account contracts](../tests/contract/cli-local-account.test.ts) use a disposable CLI double for signed-in replies. Seven new negative cases reproduced acceptance of duplicate, malformed, wrong-turn, rerouted, tool-output, partial-only and moderated replies before the fix. All 22 account cases passed after the fix, including cancellation, quota rejection and grant revocation.
- The [desktop review](../tests/e2e/cli.spec.ts) showed the destination, instructions and quota warning at 1366 and 360 pixels. Denial preserved the preview. A separate approval received the simulated reply and token count. No account route appeared in Core.

### Clean verification

Node 24.24.0, npm 10.9.9 and Electron 45.8.1. The independent clone ran `npm ci --prefer-offline --no-audit --no-fund` and `npm run browser:install`. Suites overlap.

- `npm test` passed 301 cases. The `npm run` suites `test:workflows`, `test:tools`, `test:team`, `test:gateway` and `test:og` passed 14, 13, 25, 22 and 38 cases. `test:cli-local` passed 29 cases, `test:antigravity-local` five and `test:ember` ten supplied plus three integration cases.
- `bench:team` measured 216 and 169 ms. `bench:og` selected 297 of 54,693 tokens with 1,204 nodes, 3/3 recall, 10/11 cache hits, a 6.13 ms warm median and 7.48 ms dispatch.

### Dedicated sign-in

Device authentication is pending. The signed-in model catalog and reply have only been simulated. No live Codex prompt was submitted. Keep device codes, login files, private account details and quota information out of Git.

- `RELAY_TEST_CLI=1 npm run verify:foundation` passed runtime checks, types, lint, formatting, builds, 24 focused cases and 30 desktop cases. Five conditional cases ran in other configurations. `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh` passed four private Xvfb cases.

The 102-file profile opened in 984 ms and reopened in 682 ms. Indexing took 43 ms and search took 28 ms. Process-tree RSS measured 855,968 KiB idle and reached 1,075,444 KiB across six two-worker samples. Shared pages can count multiple times. The earlier feature run under memory pressure took 8,486 ms to open and 3,263 ms to reopen. Yggdrasil opened 1,000 nodes in 187 ms on clean main with median and p95 focus intervals of 16.7 and 16.8 ms.

### Linux packaging

`npm run dist:linux -- "-c.electronDist=$zip"` used the checksum-verified Electron cache. The clean AppImage is 131,279,111 bytes with SHA-256 `b4d06b2c07a14f84ef85f321fada397879c6165782d2d910dbdd338205d1ca46`. The two build containers had different hashes. Their application archives matched byte for byte. The production scan passed and seven bundled Ember files matched the supplied runtime.

With `RELAY_BINARY` set to the extracted AppRun, `RELAY_TEST_CLI=1 RELAY_TEST_STANDALONE=1 npm run test:ember:xorg -- clean.spec.ts core.spec.ts provider.spec.ts companion.spec.ts ember-display.spec.ts objectgraph.spec.ts cli.spec.ts personal.spec.ts` passed 17 cases, including the account review and virtual monitor changes. Xvfb covered the separate resize case. The compositor reported transient X11 warnings.

The network-disabled KVM guest passed read-only FUSE mounting, renderer sandbox checks, secondary display placement, removal, restore and six desktop tests. Both standalone checks passed SQLite, FTS5, 125% launch and clean shutdown. They observed no Chromium web requests or app-owned TCP or UDP sockets in ten startup samples.

The clean build and checksum are in the ignored `release/desktop-alpha.16/` directory on this laptop. With `RELAY_BINARY` set to its `relay-ember` launcher, `RELAY_TEST_CLI=1 bash scripts/test-ember-x11.sh clean.spec.ts core.spec.ts companion.spec.ts cli.spec.ts provider.spec.ts` passed 13 cases. The launcher uses the [existing system helper](EMBER-REVIEW.md#ubuntu-xwayland-shortcut). The installed shortcut still points to alpha.15. The independent checkout stayed clean.

### Remaining Phase 10 work

- Complete the dedicated Codex sign-in and verify catalog access. One live synthetic text turn needs separate approval and confirmation that paid overages are disabled.
- OpenCode 2.2.7 ACP still lacks confirmed effective tool restrictions. Keep native signed-in tasks blocked and preserve the isolated local and API routes.
- A real model passing the isolated JavaScript function checks and two physical monitors on composited Xorg remain unverified. Repeat clean verification after code changes. No stable tag.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md. Continue Phase 10 only from main. Preserve the isolated CLI sessions and file permission boundaries. Check sign-in status without exposing credentials. Require fresh authorization for external submissions.” Use low GPT-6.3 Astra effort for routine review and high for the remaining isolation and native checks.

## Previous checkpoint · alpha.15

## 22 December 2026 · Antigravity chat and paired edits

Tested main [`0ea66a6`](https://github.com/Hozaifah47/RELAY/commit/0ea66a644a5bd5d5e46e615c89edb9146d45e696) includes [`e5d173e`](https://github.com/Hozaifah47/RELAY/commit/e5d173e98091cd0dcaff63bbf7a081b3305b70f6) and all branch tips checked at integration. Phase 10 remains open.

### Replying through Antigravity

**Connect Antigravity** checks the dedicated account from personal chat and prepares the latest unanswered message for review. **Review reply request → Allow once** sends one inspected prompt. User-selected models take precedence. Connections start offline on restart. Project chat uses its own connection. See [setup and limits](ANTIGRAVITY.md) and the [provider boundary](ARCHITECTURE.md#installed-cli-sessions).

- The updated `npm run test:antigravity-preflight` passed with the dedicated account after an interrupted first run. Both CLI 1.6.1 checks wrote zero prompt bytes. A delegated task stopped at `tools-enabled`. Core verified `strict-chat`. The CLI still lists tools. This route relies on native strict approvals, explicit deny rules and isolation. RELAY closes stdin after one user frame, never approves tools and rejects unexpected steps.
- With owner-confirmed disabled billing and explicit consent for one synthetic message, a disposable Core database received **READY** from `gemini-4-hydrogen-high`. The provider reported 642 total tokens. The one-off check verified the default identity, empty history, preferences and project context before dispatch and checked the saved answer. No user conversation was sent. No live Helium turn or autonomous work was tested. Any further external test requires fresh authorization.
- The [desktop test](../tests/e2e/provider.spec.ts) uses a simulated private executable to check cancellation, the saved message, native review and the streamed reply. A group-writable test binary was rejected during development. The fixture now uses owner-only permissions. No production permission check was relaxed for the test.

### Two-file review

[Choose a second checked edit](RELAY-CORE.md#review-two-edits-together) in Team. One native decision covers both diffs. RELAY rechecks both originals, keeps recoverable copies until verification and gives each edit a separate undo. An interruption between writes can leave a partial result. Inspect both files before continuing. The [desktop case](../tests/e2e/cli.spec.ts) uses installed Codex and OpenCode with simulated model replies. See [wide](screenshots/pair-1366.png) and [narrow](screenshots/pair-360.png) reviews and the [recovery tests](../tests/unit/delegation.test.ts).

### Clean checkout

After the feature branch passed, a fresh clone of the exact main revision used Node 24.24.0, npm 10.9.9 and Electron 45.8.1. Ran `npm ci --prefer-offline --no-audit --no-fund` and `npm run browser:install`. Suites overlap.

- `npm test` passed 301 cases. The `npm run` suites `test:workflows`, `test:tools`, `test:team`, `test:gateway` and `test:og` passed 14, 13, 25, 22 and 38 cases. `test:cli-local` passed seven, `test:antigravity-local` five and `test:ember` ten supplied plus three integration tests.
- `bench:team` measured 232 and 175 ms. `bench:og` selected 299 of 54,695 tokens across 1,204 nodes with 3/3 recall, 10/11 cache hits, a 7.11 ms warm median and 9.71 ms dispatch.
- `RELAY_TEST_CLI=1 npm run verify:foundation` passed runtime checks, types, lint, formatting, builds, 24 focused cases and 29 desktop cases. Five conditional cases ran in other configurations. `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh` passed four cases on Xvfb, including the separate 125% resize test.
- First and repeat launch measured 1,246 and 984 ms. Indexing took 41 ms and search took 29 ms. Process-tree RSS measured 881,204 KiB idle and peaked at 1,102,636 KiB across six two-worker samples. Shared pages can count more than once. The 1,000-node Yggdrasil view opened in 213 ms. Median and p95 focus frame intervals were 16.7 and 16.8 ms.

### Package and launcher

`npm run dist:linux -- "-c.electronDist=$zip"` used the checksum-verified cached Electron archive. The clean `release/Relay-0.1.0-alpha.15.AppImage` is 131,274,962 bytes with SHA-256 `1d2ee55666e9ba0ae8e97cf219097b97810868658d610d8de972e1e79f82a597`. The AppImage hashes differed between builds, but both contained identical `app.asar` files. The production content scan passed. Seven bundled Ember files matched the supplied runtime.

With `RELAY_BINARY` pointing to the extracted AppRun and the [existing sandbox helper](EMBER-REVIEW.md#ubuntu-xwayland-shortcut), `RELAY_TEST_CLI=1 RELAY_TEST_STANDALONE=1 npm run test:ember:xorg -- clean.spec.ts core.spec.ts provider.spec.ts companion.spec.ts ember-display.spec.ts objectgraph.spec.ts cli.spec.ts personal.spec.ts` passed 16 cases, including virtual display removal and live scaling. Xvfb covered the separate resize case. The compositor logged transient X11 warnings.

An offline KVM guest with 1,792 MiB of memory and Linux 7.0.0-48-generic passed the read-only FUSE mount, renderer sandbox, virtual secondary display removal, restore and six desktop cases. Both standalone checks passed 125% launch, SQLite, FTS5 and clean shutdown. Neither observed Chromium web requests or app-owned TCP or UDP sockets in ten samples. The clean checkout remained unchanged.

With `RELAY_BINARY` set to `release/desktop-alpha.15/relay-ember`, `RELAY_TEST_CLI=1 bash scripts/test-ember-x11.sh clean.spec.ts core.spec.ts companion.spec.ts cli.spec.ts provider.spec.ts` passed 12 cases. The authorized desktop shortcut now targets this launcher. Desktop file validation and its trust flag passed. Previous launchers and the existing profile were preserved. Quit an older running instance before launching the update.

### Remaining Phase 10 work

Review [native CLI boundaries](ARCHITECTURE.md#installed-cli-sessions) for signed-in Codex and OpenCode without sharing host profiles or weakening approvals. A live model passing the isolated JavaScript function checks and a two-physical-display Xorg session remain unverified. No stable tag. Repeat clean acceptance after code changes. Use high GPT-6.3 Astra effort for isolation work and low for routine review.

## 22 December 2026 · Local checks for agent edits

Phase 10 remains open. Tested main [`7071c95`](https://github.com/Hozaifah47/RELAY/commit/7071c95eb710c1d9c2aab32f4394fdf0d6c0836e) includes the recovered [alpha.13 checkpoint](#22-december-2026--reviewed-source-edits) and the [function check workflow](RELAY-CORE.md#check-a-javascript-function). A fresh fetch found every local and remote branch tip in main after fast-forward integration.

### What changed

In Team, choose **Source edit · review changes → Add function check**. Pick a synchronous export from a standalone `.js` or `.mjs` module. Review up to six cases alongside the outgoing prompt. Each case stays local and runs on the returned draft in its own [QuickJS runtime](ARCHITECTURE.md#local-function-checks). Results appear [above the diff](screenshots/behavior-1366.png). A mismatch, error, unavailable worker or timeout blocks Apply. Successful checks still need a separate edit decision in all modes that allow writes.

Cases use JSON scalar inputs and expected values. Imports, host APIs, asynchronous results, project tests and type checking are outside this check. Other supported files retain syntax and stage verification. History records the outcomes and draft digest without test inputs, source, filename or return values. Stop, permission changes and stale sources invalidate in-flight work. A failed apply cannot recreate missing evidence. Dismissal or restart clears undo.

### Clean main verification

The feature branch passed before integration. A fresh clone of main used Node 24.24.0, npm 10.9.9 and Electron 45.8.1. Ran `npm ci --prefer-offline --no-audit --no-fund`, then `npm run browser:install` with the cached matching browser. The suites overlap.

- `npm test` passed 288 tests, including [worker isolation](../tests/unit/source-check.test.ts) and [edit authorization and recovery](../tests/unit/delegation.test.ts). Ran `npm run` with `test:workflows`, `test:tools`, `test:team`, `test:gateway` and `test:og`. All passed with 14, 13, 25, 22 and 38 cases respectively.
- `test:cli-local` passed seven cases using installed Codex 0.179.0 and OpenCode 2.2.7 with simulated responses. `test:antigravity-local` passed five offline cases. `test:ember` passed ten supplied and three integration cases.
- `bench:team` took 260 and 199 ms with two test workers. `bench:og` used 297 tokens versus 54,693 across 1,204 nodes, with 3/3 recall, 10/11 cache hits, a 6.34 ms warm median and 6.72 ms dispatch.

The initial clean desktop run overlapped a local Ollama check. Playwright found **Restore checkpoint** but exceeded the four-second click timeout. The model turn also timed out. Swap usage exceeded 3 GiB and some launches took over 15 seconds. Both runs used disposable profiles. No application or test timeouts were changed.

The same clean checkout repeated the suites separately from generation. `RELAY_TEST_CLI=1 npm run verify:foundation` passed Node and Electron SQLite, FTS5, types, lint, formatting, builds, 24 focused cases and 28 desktop cases. Five conditional cases ran in other configurations. `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh` passed four Xvfb cases, including 125% resizing. The [CLI desktop case](../tests/e2e/cli.spec.ts) exercised the form, withheld inputs from the simulated model, checked the native prompts and applied by keyboard. The [case editor](screenshots/cases-1024.png) and [narrow review](screenshots/behavior-360.png) use disposable data.

First and repeat launch took 3,122 and 986 ms. Indexing took 94 ms and search took 61 ms. Process-tree RSS measured 835,380 KiB idle and reached 1,052,848 KiB over five two-worker samples. Shared memory may count more than once. Yggdrasil opened 1,000 nodes in 225 ms. Median and p95 focus frame intervals were 16.7 ms.

### Linux package

The first feature build hit a GitHub DNS failure. The retry and clean build used `npm run dist:linux -- "-c.electronDist=$zip"` with the cached Electron 45.8.1 Linux x64 archive checked against the pinned package's checksums. No publishing. The clean `release/Relay-0.1.0-alpha.14.AppImage` is 131,270,786 bytes, SHA-256 `b2a6b2124e7732dab4d95bacd5b9535812a84506398d0484ad4ea76ada654a1e`. The feature and clean AppImages differed. Both contained identical `app.asar` bytes. The demo scan passed and seven bundled Ember files matched the supplied runtime.

With `RELAY_BINARY` set to the extracted AppRun using the [existing sandbox helper](EMBER-REVIEW.md#ubuntu-xwayland-shortcut), `RELAY_TEST_CLI=1 RELAY_TEST_STANDALONE=1 npm run test:ember:xorg -- clean.spec.ts core.spec.ts provider.spec.ts companion.spec.ts ember-display.spec.ts objectgraph.spec.ts cli.spec.ts personal.spec.ts` passed 15 cases including the packaged worker, virtual monitor removal and live scaling from 100% to 200% and back. Xvfb covered the separate resize check. The compositor logged transient X11 errors.

An offline KVM guest running Linux 7.0.0-48-generic passed the read-only FUSE mount, renderer sandbox, secondary monitor placement, removal, restore and six desktop cases. Both standalone runs passed 125% startup, SQLite, FTS5 and shutdown. Neither observed Chromium web requests or app-owned TCP or UDP sockets in ten samples. The clean checkout remained unchanged.

### Launcher and local model

The side-by-side launcher `release/desktop-alpha.14/relay-ember` uses the clean package and a copy of the existing wrapper. With `RELAY_BINARY` set to this launcher, `RELAY_TEST_CLI=1 bash scripts/test-ember-x11.sh clean.spec.ts core.spec.ts companion.spec.ts cli.spec.ts provider.spec.ts` passed 11 cases. The desktop shortcut, previous launchers and existing user profiles were left alone.

Two separate one-off checks used private Xvfb, automated dialog choices, synthetic source and disposable profiles. The loopback harness checked the outgoing messages against the previews and rejected project paths, filenames and distinctive local case values.

- Local Ollama `qwen2.5-coder:3b` returned fenced source through Codex in two isolated `.mjs` attempts. On the shorter `.js` request it returned fenced JavaScript through Codex and fenced JSON through OpenCode. Both failed the source format check. Neither offered Apply or changed the file. **A successful function check using a live model reply remains unverified.** Do not strip fences or bypass validation. No native account or external generation was used.
- With a simulated raw JavaScript reply through the same installed CLIs, a deliberate mismatch on the Codex task blocked Apply and preserved the file. Both OpenCode cases passed. A separate review applied the exact draft and undo restored the original. The tracked [desktop test](../tests/e2e/cli.spec.ts) exercises a simulated passing edit. The [delegation suite](../tests/unit/delegation.test.ts) covers rejection and undo.

### Remaining Phase 10 work

Start with conflict and interruption tests for a coordinated multi-file proposal in an isolated workspace. Verify every base revision before writing. Simulate a change to the second file, loss of the final receipt and restart after the first write. Preserve intervening edits, require inspection of uncertain effects and verify that no action replays. Keep live apply limited to one file until recovery passes.

Native account tasks remain blocked until each transport can enforce the permissions. Antigravity 1.6.1 remains catalog-only. A live turn needs a compatible version and fresh unbilled authorization. Only one physical output was connected. Two physical displays on composited Xorg and final verification after further code changes remain open. No stable tag.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md. Continue Phase 10 from main. Start with multi-file conflict and recovery tests. Preserve existing profiles, the launcher and permission boundaries.” Use low GPT-6.3 Astra effort for routine review and high for the remaining orchestration and isolation work.

## Previous checkpoint · alpha.13

## 22 December 2026 · Reviewed source edits

Phase 10 remains open. Main `d544209f2e3874df6f655aed56efae2b3f5d9ce7` includes the [single-file source workflow](RELAY-CORE.md#review-a-source-edit). A fresh fetch confirmed the commit and all branch tips were in main. The [handler](../src/core/source-edit.ts) checks the source revision before sending, applying and undoing. The user reviews the proposed replacement separately, even in Autopilot. Syntax and staging checks in this revision do not test behavior. Recovery limits are in the [architecture notes](ARCHITECTURE.md#reviewed-source-edits).

### Recovered verification record

The previous session's clean checkout and logs identify this exact main revision. They report Node 24.24.0, npm 10.9.9 and Electron 45.8.1. The suites overlap.

- `npm test` passed 264 cases. The workflow, tool, team, gateway and ObjectGraph suites passed 14, 13, 25, 22 and 38. `test:cli-local` passed seven installed CLI cases with simulated replies, `test:antigravity-local` passed five offline cases and `test:ember` passed ten supplied and three integration cases.
- `bench:team` took 218 and 177 ms. `bench:og` retrieved 298 tokens versus 54,694 across 1,204 nodes, with 3/3 recall, 10/11 cache hits, a 7.42 ms warm median and 9.29 ms dispatch.
- `RELAY_TEST_CLI=1 npm run verify:foundation` passed runtime, type, lint, format, build, 24 focused and 28 desktop cases. Five conditional cases were skipped. `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh` passed four Xvfb cases. First and repeat launch took 995 and 710 ms. Process-tree RSS was 880,208 KiB idle and peaked at 1,094,204 KiB over five two-worker samples, including shared pages.
- `npm run dist:linux` produced the unpublished 130,897,746-byte AppImage. Recomputed SHA-256 matched the build log at `d6764633358af85af83887d2c6fd906532d0801fa7738b1cb695c44a8bcba1d4`. Private Xorg passed 15 extracted package cases. The offline guest reported a read-only FUSE mount, renderer sandbox, SQLite, FTS5, clean exit, no observed network activity and six desktop passes. The alpha.13 launcher passed 11 private X11 cases.

### Local model follow-up

The original one-off harness stopped on a syntax error. A corrected disposable copy ran on private Xvfb with `release/desktop-alpha.13/relay-ember`, installed Codex and OpenCode, synthetic JSON and local Ollama `qwen2.5-coder:3b`. A loopback relay matched both messages to their previews and rejected paths and filenames. Both responses were 11 characters. Each changed the count as requested, matched the bytes read after application and restored the original after undo. Dialogs were automated. No signed-in generation, external model submission or existing profile was used. The tracked [desktop test](../tests/e2e/cli.spec.ts) uses simulated replies.

Next, add bounded behavioral checks alongside the diff. Native account execution, a compatible Antigravity turn, physical display testing and final main verification remain open. No stable tag.

## Previous checkpoint · alpha.12

## 22 December 2026 · Scoped agent files

Phase 10 remains open. Tested main `82c816829ec366e96bb1faffe384c4cb7eeea449` includes the [file workflow](https://github.com/Hozaifah47/RELAY/commit/d8f2ad305f805384dadfcad5cce4541b394d77f1) and a test timing adjustment. Guarded fast-forwards included all local and remote branch tips. A fresh fetch confirmed the revision. The [operator guide](RELAY-CORE.md#delegate-a-markdown-file) covers Team, permission modes and recovery.

### First file workflow

- [Team](../src/renderer/ProviderTasks.tsx) defaults to replies. With a selected folder, request a single new Markdown document. Observe blocks runs and writes. Supervised shows the exact draft and target in a second dialog. Autopilot can grant one new file at send time. The choice resets after preview. Settings can block file creation for an individual provider without blocking replies.
- [Codex](../src/core/adapters/codex.ts) uses App Server file operations at a fixed path inside the task sandbox. [RELAY](../src/core/agent-file.ts) stages OpenCode and other eligible providers in disposable directories. The agent cannot choose the target, mount the project or run host commands. Only RELAY can publish. It checks permissions, folder identity and the content digest, creates exclusively and verifies by reopening the file.
- [Task tests](../tests/unit/delegation.test.ts) cover denial, concurrent grants, revocation, changed folders, links, conflicts, incomplete receipts and restart. History keeps the generated name and state. An interrupted write requires inspection. Unsaved drafts are transient and writes never replay automatically.

### Verification

The feature branch passed the full suite before integration, including four private Xorg and six production cases. The first package run at `d8f2ad3` hit a five-second Playwright timeout on the OpenCode save while a guest was running. The unchanged package passed alone. Two [CLI assertions](../tests/e2e/cli.spec.ts) now allow 15 seconds. The workflow passed three consecutive runs with no change to product timeouts or grants.

A fresh clone of main used Node 24.24.0, npm 10.9.9 and Electron 45.8.1. Ran `npm ci --prefer-offline --no-audit --no-fund` and `npm run browser:install`. The following suites overlap.

| Commands                                                                           | Results                                                                                                                                                                                                       |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`, `test:workflows`, `test:tools`, `test:team`, `test:gateway`, `test:og` | 233 unit, 14 workflow, 13 tool, 25 team, 22 gateway and 38 ObjectGraph cases passed.                                                                                                                          |
| `test:cli-local`, `test:antigravity-local`, `test:ember`                           | Seven installed CLI cases, five isolated Antigravity cases and ten supplied plus three integration Ember tests passed. The [CLI contracts](../tests/contract/cli-local.test.ts) used simulated model replies. |
| `bench:team`, `bench:og`                                                           | Paired workers took 209 ms and 163 ms. At 1,204 nodes, retrieval used 300 tokens versus 54,696 for the entire graph. Recall was 3/3 with 10/11 cache hits, a 5.90 ms warm median and 4.64 ms dispatch.        |
| `RELAY_TEST_CLI=1 npm run verify:foundation`                                       | Runtime checks, types, lint, formatting, builds, 24 focused cases and 28 desktop cases passed. Five conditional cases ran separately.                                                                         |
| `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh`                           | Four Xvfb cases passed, including 125% resizing.                                                                                                                                                              |

The test profile opened in 1,115 ms and reopened in 707 ms. Indexing took 32 ms and search took 25 ms. Process-tree RSS was 871,300 KiB idle and reached 1,093,976 KiB over five two-worker samples. RSS can count shared memory multiple times. Yggdrasil opened 1,000 nodes in 208 ms. Median and p95 focus frame intervals were 16.7 ms.

### Package and launcher

`npm run dist:linux` produced an unpublished `Relay-0.1.0-alpha.12.AppImage` of 130,791,027 bytes with SHA-256 `02d68f315b63752e24ea9eb2b4a65b96a2b86a1b5cdd17a4cfa1dc6343f6f24d`. The demo scan passed. Seven Ember files matched the supplied runtime byte for byte. The extracted `app.asar` was identical to the first build's archive.

- The extracted package used the [existing system sandbox helper](EMBER-REVIEW.md#ubuntu-xwayland-shortcut). With `RELAY_BINARY` set to AppRun, `RELAY_TEST_CLI=1 RELAY_TEST_STANDALONE=1 npm run test:ember:xorg -- clean.spec.ts core.spec.ts provider.spec.ts companion.spec.ts ember-display.spec.ts objectgraph.spec.ts cli.spec.ts personal.spec.ts` passed 15 cases on private composited Xorg. Xvfb covered the separate resize case. The compositor logged transient X11 window and region errors. The checkout stayed clean.
- An offline KVM guest on Linux 7.0.0-48-generic passed read-only FUSE startup, the renderer sandbox check and six desktop tests. On removal of the second virtual display, Ember moved back to the primary and disappeared on restore. Both standalone runs checked 125% startup, SQLite, FTS5 and clean exit. Neither saw Chromium web requests or app-owned TCP or UDP sockets in ten samples.
- The side-by-side launcher `release/desktop-alpha.12/relay-ember` passed 11 cases with disposable profiles. With `RELAY_BINARY` set to the launcher, the command was `RELAY_TEST_CLI=1 bash scripts/test-ember-x11.sh clean.spec.ts core.spec.ts companion.spec.ts cli.spec.ts provider.spec.ts`. The desktop shortcut now targets alpha.12 and retained its executable and trusted flags. The existing user profile and earlier builds stayed in place. Build output remains outside Git.

### Local model check

A separate, one-off check used the packaged launcher, installed Codex and OpenCode, and local Ollama with `qwen2.5-coder:3b`. It used a temporary profile, automated dialog choices and two synthetic checklist requests. A loopback relay compared each outgoing message with the preview before forwarding it to the local model. Neither request contained the project path. The first Codex save was denied and the folder stayed empty. A second review authorized the save. OpenCode used one explicit Autopilot grant. Two new Markdown files matched the two distinct streamed replies (93 and 131 characters). The temporary profile and files were removed. No signed-in generation or external model request was made. The [repeatable desktop case](../tests/e2e/cli.spec.ts) uses simulated replies.

### Remaining Phase 10 checks

Extend the isolated workflow to selected source snapshots and reviewed edits with conflict detection and verification. The current feature creates one new Markdown file per task. Arbitrary commands, changes to existing files and native account tasks remain blocked. Antigravity 1.6.1 still announces tools and stays catalog-only. A live turn needs a compatible version and fresh authorization for an unbilled submission. Verify two physical displays on composited Xorg and repeat acceptance and packaging on final main after further code changes. No stable tag.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md. Continue Phase 10 on main. Prioritize scoped CLI orchestration. Preserve the current launcher, profiles and permission boundaries.” Use low GPT-6.3 Astra effort for routine review and high for the remaining orchestration, isolation and hardware checks.

## Previous checkpoint · alpha.11

## 22 December 2026 · Antigravity startup and consent

Phase 10 remains open. Tested main `d3b84e38cfcf95602c1da9b9904be76062257774` includes all local and remote branch tips at integration. The tested branch reached main by fast-forward. A fresh fetch confirmed the revision.

### What changed

- The [sandbox](../src/core/adapters/isolation.ts) now mounts the RELAY definition read-only under the CLI's private configuration. On the installed CLI, `agy agents` listed the agent there and omitted it from the previous workspace location. No workspace trust change was needed.
- The [adapter](../src/core/adapters/antigravity.ts) rechecks authorization before launching and immediately before writing to stdin. The [local tests](../tests/contract/antigravity-local.test.ts) cover real offline discovery, a simulated revocation during startup, sign-in setup, ACP and signed-out refusal.
- The [opt-in preflight](ANTIGRAVITY.md#startup-check) shares the adapter's launch arguments and initialization checks. On 21 December, the dedicated account reported 60 tools at both mount locations. `npm run test:antigravity-preflight` confirmed `tools-enabled` for 1.6.1 with the listed `gemini-4-hydrogen-high` model and **zero prompt bytes**. No live generation was attempted. Sending remains blocked.

### Clean main verification

A fresh clone used Node 24.24.0, npm 10.9.9 and Electron 45.8.1. Ran `npm ci --prefer-offline --no-audit --no-fund` and `npm run browser:install`. Signed-in diagnostics ran separately on the feature branch. The automated suites below overlap.

| Commands                                                                           | Results                                                                                                                                                                                                   |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`, `test:workflows`, `test:tools`, `test:team`, `test:gateway`, `test:og` | 219 unit, 14 workflow, 13 tool, 25 team, 22 gateway and 38 ObjectGraph cases passed.                                                                                                                      |
| `test:antigravity-local`, `test:cli-local`, `test:ember`                           | Five Antigravity cases, five installed Codex and OpenCode cases and ten supplied plus three integration Ember tests passed. Model responses in automated tests were simulated.                            |
| `bench:team`, `bench:og`                                                           | Paired test workers took 220 ms and 170 ms across two runs. At 1,204 nodes, retrieval used 297 tokens versus 54,693 whole, with recall 3/3, 10/11 cache hits, a 6.61 ms warm median and 7.05 ms dispatch. |
| `RELAY_TEST_CLI=1 npm run verify:foundation`                                       | Runtime checks, types, lint, formatting, builds, 24 focused cases and 27 desktop cases passed. Five conditional cases ran separately.                                                                     |
| `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh`                           | Four Xvfb cases passed, including 125% resizing.                                                                                                                                                          |

Startup took 1,003 ms and reopening took 671 ms. Indexing took 35 ms and search took 28 ms. Process-tree RSS measured 890,028 KiB idle and reached 1,110,348 KiB across five two-worker samples. RSS can count shared memory more than once. Yggdrasil opened 1,000 nodes in 194 ms with median and p95 focus frame intervals of 16.7 ms.

### Linux package

`npm run dist:linux` produced an unpublished `Relay-0.1.0-alpha.11.AppImage` of 130,791,034 bytes with SHA-256 `059366e5cafbfa9b17fbfc8b5cf766ee6c5fa5202ddd9c4362f52bb2b147722e`. The package passed the demo scan. Seven bundled Ember files matched the originals.

- The extracted package used the [existing system sandbox helper](EMBER-REVIEW.md#ubuntu-xwayland-shortcut). With `RELAY_BINARY` set to AppRun, `RELAY_TEST_CLI=1 RELAY_TEST_STANDALONE=1 npm run test:ember:xorg -- clean.spec.ts core.spec.ts provider.spec.ts companion.spec.ts ember-display.spec.ts objectgraph.spec.ts cli.spec.ts personal.spec.ts` passed all 14 applicable cases on private composited Xorg. Xvfb covered the separate resize case. The compositor logged transient X11 window and region errors. The checkout stayed clean.
- An offline KVM guest on Linux 7.0.0-48-generic mounted the same image read-only with FUSE. The sandbox check, six desktop cases and removal of a second virtual monitor passed. Ember moved back to the primary display on disconnection and disappeared on restore. Both standalone runs checked 125% startup, SQLite, FTS5 and clean exit. Neither saw Chromium web requests or app-owned TCP or UDP sockets in ten samples.
- The side-by-side launcher `release/desktop-alpha.11/relay-ember` passed ten cases with disposable profiles. With `RELAY_BINARY` set to the launcher, the command was `RELAY_TEST_CLI=1 bash scripts/test-ember-x11.sh clean.spec.ts core.spec.ts companion.spec.ts cli.spec.ts provider.spec.ts`. The desktop shortcut now targets alpha.11 and retained its executable and trusted flags. The existing user profile and earlier builds stayed in place. Build output remains outside Git.

### Remaining Phase 10 checks

- Keep Antigravity 1.6.1 catalog-only. Repeat local discovery and authorized startup checks when the CLI changes. A compatible startup and fresh approval for an unbilled request are required before testing a live reply.
- Native account routing on Codex 0.179.0 and OpenCode 2.2.7 remains blocked. The available interfaces did not establish enforcement of the reviewed request and destination. Preserve the isolated [local and optional API routes](RELAY-CORE.md#local-cli-tasks).
- One physical panel was connected under Wayland. Check two physical displays on composited Xorg and repeat verification on final main after any further code change. No stable tag.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md. Continue Phase 10 only from main. Preserve the launcher, user profiles and CLI permission boundaries. Require fresh approval for external submissions and host changes.” Use low GPT-6.3 Astra effort for routine review and high for the remaining provider and display checks.

## Previous checkpoint · alpha.10

## 21 December 2026 · Desktop CLI discovery

Phase 10 remains open. Tested main `e15b7afa00f396a61e268c92ff6fb60c8c03ccad` includes every local and remote branch tip at integration. With no pull request client available, a fast-forward and fresh fetch confirmed the same commit on origin.

GNOME's launch environment omitted the Node installation that contained both CLI agents. [Discovery](../src/main/discovery.ts) now prefers supported PATH entries and checks the newest installed version matching a numeric nvm default if needed. It never runs shell startup scripts or changes PATH. Named aliases such as `lts/*` still require PATH. See the [discovery tests](../tests/unit/desktop-discovery.test.ts), [desktop checks](../tests/e2e/cli.spec.ts) and [local task instructions](RELAY-CORE.md#local-cli-tasks).

### Clean main checks

A fresh clone used Node 24.24.0, npm 10.9.9 and Electron 45.8.1 with `npm ci --prefer-offline --no-audit --no-fund` and `npm run browser:install`. The suites below overlap.

| Commands                                                                           | Results                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`, `test:workflows`, `test:tools`, `test:team`, `test:gateway`, `test:og` | 219 unit, 14 workflow, 13 tool, 25 team, 22 gateway and 38 ObjectGraph cases passed.                                                                                                                                    |
| `test:cli-local`, `test:antigravity-local`, `test:ember`                           | Five installed CLI contracts, three isolated Antigravity cases and ten supplied plus three integration Ember tests passed.                                                                                              |
| `bench:team`, `bench:og`                                                           | Two test workers took 196 ms and 173 ms across the two runs. At 1,204 nodes, selective retrieval used 300 tokens versus 54,696 whole. Recall was 3/3 with 10/11 cache hits, a 6.03 ms warm median and 7.80 ms dispatch. |
| `RELAY_TEST_CLI=1 npm run verify:foundation`                                       | Runtime, types, lint, formatting, 24 focused cases, builds and 27 desktop cases passed. Five conditional cases ran separately below.                                                                                    |
| `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh`                           | Four Xvfb cases passed, including 125% resizing, minimize, restore and click-through.                                                                                                                                   |

The resource test measured 1,007 ms to open and 686 ms to reopen. Indexing took 39 ms and search took 24 ms. Process-tree RSS was 892,244 KiB idle and reached 1,108,048 KiB across six two-worker samples. RSS may count shared memory multiple times. Yggdrasil opened 1,000 nodes in 194 ms with a 16.7 ms median and p95 focus frame interval.

### Linux package and launcher

`npm run dist:linux` produced an unpublished `Relay-0.1.0-alpha.10.AppImage` of 130,791,035 bytes with SHA-256 `e6ce56e6639083bf5b581627a19acccb8f140add835a7ad7a4cfce5cf9f964bb`. The package passed the demo content scan. Seven Ember resources matched the supplied runtime byte for byte.

With `RELAY_BINARY` set to the extracted AppRun and the existing [system sandbox helper](EMBER-REVIEW.md#ubuntu-xwayland-shortcut), the clean checkout passed all 14 applicable cases on private Ubuntu Xorg. The Xvfb case ran separately. The checkout stayed clean.

```sh
RELAY_TEST_CLI=1 RELAY_TEST_STANDALONE=1 npm run test:ember:xorg -- \
  clean.spec.ts core.spec.ts provider.spec.ts companion.spec.ts \
  ember-display.spec.ts objectgraph.spec.ts cli.spec.ts personal.spec.ts
```

An offline KVM guest on Linux 7.0.0-48-generic verified the same image mounted read-only with FUSE and the Chromium sandbox active. Six mounted desktop cases passed. Ember moved from the disconnected secondary output to the primary and disappeared on restore. Both standalone runs verified 125% startup, SQLite, FTS5 and clean exit. Neither saw a Chromium web request or an app-owned TCP or UDP socket in ten samples. The test compositor logged transient X11 window and region errors during window changes.

The side-by-side launcher `release/desktop-alpha.10/relay-ember` passed eight cases with disposable profiles using `RELAY_TEST_CLI=1 bash scripts/test-ember-x11.sh clean.spec.ts core.spec.ts companion.spec.ts cli.spec.ts` and `RELAY_BINARY` pointing to the launcher. The trusted desktop shortcut now targets that launcher. Existing profiles and older builds stayed in place. Release output and temporary test files remain outside Git.

### Local CLI exercise

A separate disposable test resolved installed Codex 0.179.0 and OpenCode 2.2.7 with PATH limited to `/usr/bin:/bin`. It copied only executables and minimal package metadata to a temporary nvm installation, opened Team in the packaged launcher and submitted two synthetic questions to local `qwen2.5-coder:3b`. No external model or signed-in account received a task.

Both tasks completed. The first run showed 48 hours for two days and an incorrect 240 minutes for two hours. A repeat through a temporary loopback listener verified one exact reviewed message per CLI. The raw replies were 48 and 120 and matched the display. Recent tasks showed both completions without saving the answers. The first incorrect answer was not captured at the server, so its cause is unconfirmed. Check answer accuracy separately from completion.

### Remaining Phase 10 work

- The installed Codex 0.179.0 App Server schema and OpenCode 2.2.7 ACP options did not establish a way to enforce one reviewed prompt and destination under native account authority. Keep native account tasks, project mounts and CLI tools blocked. The [opt-in API routes](RELAY-CORE.md#api-tasks-through-an-installed-cli) use separate credentials.
- [Antigravity 1.6.1](ANTIGRAVITY.md) remains limited to catalog previews because it announces enabled tools. Test a compatible version in isolation before requesting fresh authorization for a live, unbilled turn.
- The laptop had one connected panel under Wayland. Verify two physical displays in a composited Xorg desktop, then repeat acceptance and packaging on final main after any code change. No stable tag.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md. Continue Phase 10 only from main. Preserve the desktop launcher, existing profiles and reviewed CLI routes. Keep external submissions and host changes behind fresh approval.” Use low GPT-6.3 Astra effort for routine review and high for the remaining isolation and physical display checks.

## Previous checkpoint · alpha.9

## 21 December 2026 · Composited Xorg on the laptop

Phase 10 remains open. Tested main `7c90ca619bd2b7b4851f78eb514580483186afcf` contained all branch tips at integration. The GitHub connector returned 404 for the pull request. A guarded fast-forward and fresh fetch confirmed main. This checkpoint adds testing and documentation. The RELAY application, supplied Ember runtime and version are unchanged.

### Display and resource checks

The [new Xorg command](EMBER-REVIEW.md#private-xorg-on-the-laptop) runs Ubuntu Xorg 21.1.22 directly on the 8 GB laptop with its Intel Core i5-1135G7, Ubuntu 26.04.1 and Linux 7.0.0-48-generic. Bubblewrap isolated the server from the host's physical input and display devices. Fluxbox and xcompmgr managed two virtual outputs. The existing GNOME Wayland session stayed open. No host packages or settings changed.

- The [monitor test](../tests/e2e/ember-display.spec.ts) moved RELAY to the 1280 × 800 secondary monitor. Removing it returned Ember to the 1600 × 950 primary. Live scaling changed Electron's reported width from 1,600 to 800 logical pixels and back. At each step the overlay stayed visible, unfocused and aligned with the lower work area. Restore removed it and left the title bar reachable.
- An initial run observed one display before the second was ready. The test now waits for RandR and checks Electron separately. Xorg also refused repeated deletion of a driver-owned mode. The disposable server now owns cleanup. Four consecutive packaged cycles passed with `npm run test:ember:xorg -- ember-display.spec.ts --repeat-each=4`.
- The [lifecycle test](../tests/e2e/companion.spec.ts) verified click-through, the review signal, pause, denial, restore and shutdown. The rendered approval bubble stayed within the overlay. The title bar retained RELAY branding.

With the extracted clean build, `RELAY_TEST_SUSTAINED=1` sampled the Ember renderer for 30 seconds per setting. CPU is Electron's reported usage. Chromium private footprint excludes other processes. Linux private clean and dirty totals were unavailable in the sandbox. These are two short intervals on the dummy driver with GPU acceleration disabled.

| Motion  |    CPU | Private footprint at start | Private footprint at end |
| ------- | -----: | -------------------------: | -----------------------: |
| Roam    | 0.487% |                 32,852 KiB |               26,584 KiB |
| Reduced | 0.004% |                 25,320 KiB |               23,264 KiB |

### Verification of main

Fresh checkout with Node 24.24.0, npm 10.9.9 and Electron 45.8.1. Ran `npm ci --prefer-offline --no-audit --no-fund` and `npm run browser:install`. Verification used the existing [system sandbox helper](EMBER-REVIEW.md#ubuntu-xwayland-shortcut) for temporary Electron and extracted copies.

| Checks                                                                             | Results                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`, `test:workflows`, `test:tools`, `test:team`, `test:gateway`, `test:og` | 216 unit, 14 workflow, 13 tool, 25 team, 22 gateway and 38 ObjectGraph cases passed. Suites overlap.                                                                                         |
| `test:cli-local`, `test:antigravity-local`, `test:ember`                           | Five installed CLI contracts, three isolated Antigravity cases and ten supplied plus three integration Ember tests passed. No signed-in submissions or external model calls.                 |
| `bench:team`, `bench:og`                                                           | Two fixture workers took 228 ms and 201 ms. At 1,204 nodes, retrieval used 298 tokens versus 54,694 whole. Recall was 3/3 with 10/11 cache hits, a 7.40 ms warm median and 7.44 ms dispatch. |
| `RELAY_TEST_CLI=1 npm run verify:foundation`                                       | Runtime, types, lint, formatting, 24 focused cases, both builds and 27 desktop tests passed. Five environment-specific cases ran separately.                                                 |
| `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh`                           | Four Xvfb tests passed, including 125% resizing. The development build also passed four cases on private Xorg before integration.                                                            |

The 102-file profile opened in 1,218 ms and reopened in 941 ms. Indexing took 46 ms and search took 35 ms. Process-tree RSS measured 890,652 KiB idle and reached 1,117,172 KiB across seven two-worker samples. RSS can count shared memory more than once. Yggdrasil opened 1,000 nodes in 150 ms with median and p95 focus frame intervals of 16.7 and 16.8 ms.

### Packaged build

`npm run dist:linux` produced a fresh `Relay-0.1.0-alpha.9.AppImage` with 130,791,148 bytes and SHA-256 `49bb45071c12e671eec030ec0b25833539526ebc72cec089ebd773a85183284e`. The AppImage checksum differs from the previous build. A recursive comparison found identical extracted file contents, including the app archive and the original sandbox helper compared separately. Seven Ember resources matched the supplied runtime. The previous local package, checksum and launcher `./release/desktop-alpha.9/relay-ember` remain in place. The installed shortcut still points to alpha.7.

The extracted package used the following command with `RELAY_BINARY` pointing to its sandboxed AppRun. All 14 applicable cases passed. The Xvfb case ran separately. Standalone startup at 125% verified SQLite, FTS5, clean exit and no Chromium web requests or app-owned TCP or UDP sockets in ten samples.

```sh
RELAY_TEST_CLI=1 RELAY_TEST_STANDALONE=1 RELAY_TEST_SUSTAINED=1 \
  npm run test:ember:xorg -- clean.spec.ts core.spec.ts provider.spec.ts \
    companion.spec.ts ember-display.spec.ts objectgraph.spec.ts cli.spec.ts personal.spec.ts
```

The same image ran in a network-disabled KVM guest. It passed the read-only FUSE mount and renderer sandbox checks, standalone startup, secondary placement, primary placement, restore and six desktop cases. The clean clone ended unchanged.

### Remaining Phase 10 checks

- The physical desktop is still Wayland with one connected panel. Verify a second physical monitor, live scaling and restore under composited Xorg. The [hardware procedure](EMBER-REVIEW.md#private-xorg-on-the-laptop) is separate from the dummy-driver run.
- Signed-in Codex and OpenCode tasks still need a supported transport that enforces scoped permissions and native approvals. The installed versions remain Codex 0.179.0 and OpenCode 2.2.7. [API tasks](RELAY-CORE.md#api-tasks-through-an-installed-cli) use independent credentials.
- An offline version check found Antigravity 1.6.1 unchanged. Earlier diagnostic approvals were used and that version exposed tools. Keep sending blocked until there is a compatible version and fresh authorization.
- Repeat clean acceptance and packaging if code changes. No stable tag was created.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md. Continue Phase 10 only from main. Preserve the tested display and CLI paths. Keep external submissions and host changes behind fresh approval.” Use low GPT-6.3 Astra effort for routine review and high for the remaining integration and hardware work.

## Previous checkpoint · alpha.9 API tasks

## 21 December 2026 · Reviewed API tasks in Team

Phase 10 remains open. Tested main `16a82bb1f8fb99a7700b9fc3aca9e93b81cc3240` contains every branch tip present at integration. GitHub's PR connector returned 404 and the GitHub CLI was unavailable. The push fast-forwarded main and a fresh fetch confirmed the revision. This handoff changes only the roadmap and status.

[Team setup](RELAY-CORE.md#api-tasks-through-an-installed-cli) covers the optional **Codex-API** and **OpenCode-API** routes. They require an explicit model choice, a separate compatible service key and a trusted, unbilled HTTPS endpoint. The [worker](ARCHITECTURE.md#installed-cli-sessions) handles authentication. Each CLI receives the task in isolation without a project mount, host account or service key. Native account tasks remain blocked.

### What the tests established

- The [installed CLI contracts](../tests/contract/cli-local.test.ts) ran Codex 0.179.0 and OpenCode 2.2.7. They checked credentials, the exact request body, model selection, policy blocks and cancellation with simulated responses. [Unit coverage](../tests/unit/cli-bridge.test.ts) includes a key echoed across stream fragments.
- A separate temporary run of the two API contracts used Node HTTPS bound to `127.0.0.1` and a one-day localhost certificate trusted only by the test process. Each run verified bearer authentication on two catalog reads and one streaming POST. Temporary files were removed. No external inference, personal history or live provider key was used.
- The [desktop test](../tests/e2e/cli.spec.ts) checked that both Team prompts named the destination and omitted the test key. It declined each prompt and confirmed that personal chat excluded both routes. The desktop capture showed a separate external API label and endpoint alongside the local choices.

### Verification from clean main

The independent Ubuntu x64 clone used Node 24.24.0, `npm ci --prefer-offline --no-audit --no-fund` and `npm run browser:install`. Temporary Electron and extracted package copies used the existing [system sandbox helper](EMBER-REVIEW.md#ubuntu-xwayland-shortcut). Host settings stayed unchanged.

| Checks                                                                             | Results                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm test`, `test:workflows`, `test:tools`, `test:team`, `test:gateway`, `test:og` | 216 unit, 14 workflow, 13 tool, 25 team, 22 gateway and 38 ObjectGraph cases passed. Some suites overlap.                                                                                                                |
| `test:cli-local`, `test:antigravity-local`, `test:ember`                           | Five installed CLI contracts, three isolated Antigravity checks and ten supplied plus three integration Ember tests passed.                                                                                              |
| `bench:team`, `bench:og`                                                           | Two fixture workers took 190 ms and 203 ms in two runs. With 1,204 nodes, retrieval used 300 tokens versus 54,696 for the whole graph. Recall was 3/3 with 10/11 cache hits, a 5.88 ms warm median and 6.64 ms dispatch. |
| `RELAY_TEST_CLI=1 npm run verify:foundation`                                       | Runtime, type checks, lint, formatting, 24 focused cases, both builds and 27 desktop tests passed. One production case and three private X11 cases ran separately.                                                       |
| `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh`                           | Four private X11 cases passed, including 125% resize and mouse pass-through.                                                                                                                                             |

The 102-file profile opened in 1,040 ms and reopened in 710 ms. Indexing took 35 ms and search took 25 ms. Process-tree RSS measured 891,908 KiB idle and reached 1,116,600 KiB across five two-worker samples. Shared pages may count more than once. The 1,000-node Yggdrasil view opened in 212 ms with median and p95 focus frame intervals of 16.7 and 16.8 ms.

### Package checks

`npm run dist:linux` produced `Relay-0.1.0-alpha.9.AppImage` with 130,791,163 bytes and SHA-256 `0d3294b554f2aeca05a9e4f1091a3c1cc562b33692cffe440a54375174bae42f`. The launcher, icon, migrations and licenses passed inspection. Seven bundled Ember files matched the supplied runtime.

- The [packaging checks](../README.md#linux-packaging) with `RELAY_TEST_CLI=1` passed 14 extracted desktop cases. Standalone launch at 125% verified SQLite, FTS5 and clean shutdown. Ten samples showed no Chromium web requests or app-owned TCP or UDP sockets during the startup check.
- A separate packaged run sent two synthetic tasks to local Ollama `qwen2.5-coder:3b`. Codex returned 48 hours for two days and OpenCode returned 120 minutes for two hours. The installed CLIs used only the local service.
- The matching AppImage in a network-disabled KVM guest passed a read-only FUSE mount check, renderer sandbox checks, standalone startup and six desktop cases. The guest reported two virtual monitors. It verified secondary placement, primary placement and restore.
- The side-by-side launcher `./release/desktop-alpha.9/relay-ember` passed six desktop tests with temporary profiles. It depends on the existing system sandbox helper. The installed desktop shortcut still targets alpha.7. The package, launcher and checksum are local only. The clean checkout ended unchanged. No stable tag was created.

### Remaining Phase 10 work

- Verify a supported way to enforce scoped permissions and native approvals for signed-in Codex and OpenCode tasks. No live external service was configured for the separate API checks. A real submission needs separate authorization.
- Antigravity 1.6.1 remains restricted to catalog previews after the earlier `tools-enabled` result. Previous live approvals were consumed. A compatible version and fresh authorization are required before another diagnostic.
- The host has one physical Wayland panel. Sustained CPU and private memory on native composited Ubuntu Xorg, physical monitor switching, scaling and restore remain unverified. Repeat acceptance and packaging on the exact final main code revision after any changes.

Resume with “Read AGENTS.md, docs/STATUS.md and docs/ROADMAP.md. Continue Phase 10 only from main. Preserve the tested CLI routes, profiles and permission boundaries. Require fresh approval for external submissions.” Use low GPT-6.3 Astra effort for routine review and high for remaining isolation and host checks.

## Previous checkpoint · alpha.8

## 21 December 2026 · Local text tasks through Codex and OpenCode

Tested main `7155f51d92b67389cf88c8f74b98448cb3f10776` includes all branch tips present at integration. GitHub's pull request connector returned 404. A guarded fast-forward preserved history and the remote revision was checked before the clean run. This handoff changes only the status and roadmap.

[Local CLI tasks](RELAY-CORE.md#local-cli-tasks) use a fresh Codex App Server or OpenCode ACP session for each approved text turn. The [worker bridge](ARCHITECTURE.md#installed-cli-sessions) checks the reviewed input and forwards a single request to the selected loopback model. The CLI receives neither a project mount nor account credentials. Separate empty sessions still launch and stop independently.

### Local verification

The installed runtimes were Codex 0.179.0 and OpenCode 2.2.7. The [contracts](../tests/contract/cli-local.test.ts) ran both with a simulated model response. They compared the outgoing model request with the approved text and verified cancellation during startup and generation. A block applied while the CLI was opening prevented any new model request. The [desktop test](../tests/e2e/cli.spec.ts) checked approval refusal, independent stop, review, completion and recent task records. Controls were checked at desktop and narrow widths.

A separate test used the installed local Ollama server on loopback and `qwen2.5-coder:3b`. It ran in development and repeated through the extracted package with temporary profiles. Codex returned 48 for hours in two days and OpenCode returned 120 for minutes in two hours. Each request had a separate review limited to the synthetic task and local destination. Both CLIs used Qwen. No signed-in inference, external model service or project history was involved in these checks.

### Verification from main

Ubuntu x64, Node 24.24.0, npm 10.9.9, Electron 45.8.1 and SQLite 3.54.1. The independent clone used `npm ci --prefer-offline --no-audit --no-fund`, the matching Playwright browser cache and `npm run browser:install`. Temporary Electron and extracted package copies used the existing [system sandbox helper](EMBER-REVIEW.md#ubuntu-xwayland-shortcut). No host security settings changed.

| Checks                                                                             | Results                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`, `test:workflows`, `test:tools`, `test:team`, `test:gateway`, `test:og` | 214 unit, 14 workflow, 13 tool, 25 team, 22 gateway and 38 ObjectGraph cases passed. Suites overlap.                                                                                                                    |
| `test:cli-local`, `test:antigravity-local`, `test:ember`                           | Three installed CLI contracts, three isolated Antigravity checks and ten supplied plus three integration Ember tests passed.                                                                                            |
| `bench:team`, `bench:og`                                                           | Two fixture workers took 222 ms and 202 ms across two runs. With 1,204 nodes the selected packet used 298 tokens versus 54,694 whole. Recall was 3/3 with 10/11 cache hits, a 7.49 ms warm median and 8.07 ms dispatch. |
| `RELAY_TEST_CLI=1 npm run verify:foundation`                                       | Runtime, types, lint, formatting, 24 focused tests, both builds and 26 desktop cases passed. The production-only check and three private X11 cases ran separately.                                                      |
| `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh`                           | Four cases passed, including 125% resize and mouse pass-through.                                                                                                                                                        |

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

| Check                                                    | Result                                                                                                                                                                                            |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`, `test:workflows`, `test:ember`               | 210 unit tests, 14 workflow tests, ten supplied Ember cases and three integration cases passed. Focused suites overlap.                                                                           |
| `test:cli-local`, `test:antigravity-local`               | One installed CLI session test and three isolated sign-in and protocol tests passed.                                                                                                              |
| `bench:team`, `bench:og`                                 | Two test worker runs took 189 ms and 159 ms. Both graph sizes passed. With 1,204 nodes the packet used 299 tokens versus 54,695 whole, with 3/3 recall, 10/11 cache hits and 6.31 ms warm median. |
| `RELAY_TEST_CLI=1 npm run verify:foundation`             | Runtime, types, lint, formatting, 24 focused tests and 26 desktop cases passed. Four packaging or X11 cases ran separately.                                                                       |
| `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh` | Four private X11 cases passed, including click-through and 125% display resize.                                                                                                                   |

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
