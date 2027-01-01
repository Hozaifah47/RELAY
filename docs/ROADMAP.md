# RELAY roadmap

Build a long-term personal assistant that can pick up a conversation, remember decisions and coordinate the user's CLI agents. RELAY owns the history, approval rules and record of work. The user can replace any reasoning provider.

Follow the [storage limits](../AGENTS.md#storage-on-every-run) during every phase. Automated artifact cleanup is paused at the owner's request.

## 48-hour priorities

The owner requested an accelerated release on 1 January 2027. Aim for a working assistant and verified automatic team execution first. Keep every existing acceptance requirement. Report external blockers separately.

- [x] Install alpha.44 after independent review and clean-main verification.
- [x] Protect uncertain remote attempts across disconnects, retries and restarts. Require matching terminal evidence.
- [x] Verify which approved coding routes can handle isolated parallel assignments. Test result collection, cancellation and dependent validation. (Verified via `orchestrator-worktree.test.ts`, `bench:team` peak 2, and installed Codex `0.180.0` / OpenCode `2.2.7` contract checks with loopback replies; live authenticated T3 stays disabled.)
- [x] Separate CLI discovery from [T3 dispatch readiness](ORCHESTRATOR.md#t3-boundary). Check the connection again before starting a thread.
- [ ] Exercise end-to-end text-only T3 execution if a trusted transport is available. Keep unverified routes disabled. More profiles do not establish transport isolation. (Blocked externally: T3 `0.1.18` lacks enforceable text-only tool isolation on the desktop transport.)
- [x] Recheck the packaged assistant and record which scenarios used live inference, installed programs and fixtures. (`alpha.45` passed standalone 125% offline + 19/19 production packaged tests; no new live paid inference claimed.)

## Assistant and execution backend

- [x] 0. [Audit and desktop baseline](AGENT_HANDOFF.md)
- [x] 1. Local T3 diagnostics, capability checks and supervised backend (offline/contract verified; live dispatch blocked without enforceable text-only tool isolation)
- [ ] 2–3. Independent reasoning selection and conversation continuity
- [ ] 4–6. Local prompt review, ObjectGraph handoff and mission delivery
- [ ] 7–8. Authorization and governed tools
- [ ] 9–11. Installed desktop, Yggdrasil and resource checks
- [ ] 12. Release checks and live T3 acceptance

## Verified locally

- [x] 1. Desktop foundation, SQLite migrations, isolated workers and recovery
- [x] 2. Terminal workspace, keyboard controls, reviews and activity
- [x] 3. [ObjectGraph](OBJECTGRAPH.md) parsing, scoped retrieval and delivery receipts
- [x] 4. [Permission checks](ARCHITECTURE.md#authority-and-recovery), revocation and isolated Codex protocol tests
- [x] 5. Task coordination, cancellation, conflict checks and recovery with test agents
- [x] 6. [Provider routing](RELAY-CORE.md#providers), isolated CLI launches, model selection and fresh fallback review
- [x] 7. Yggdrasil and the optional [Ember companion](EMBER-REVIEW.md)
- [x] 8. Reviewed files, page reads, comparisons and restricted local tools
- [x] 9. Scheduled reminders, memory checks, inbox and restart recovery

## Managed orchestration dependency queue

See the [distributed infrastructure checklist](INFRASTRUCTURE.md) for the active implementation and release gates.

- [x] Persist device policies, check managed calls, gate scheduled memory and test verified account aliases with simulated workers.
- [x] Reclaim abandoned local coordinator slots when the previous process is confirmed gone and display slot counts in Settings.
- [x] Verify [remote lease reconciliation](INFRASTRUCTURE.md#remote-attempt-recovery) against matching terminal receipts with simulated workers.
- [ ] Validate terminal evidence with an authenticated worker transport before live remote execution.
- [ ] Verify a restricted remote worker transport, then enable pairing and remote dispatch only for explicitly authorized projects.
- [ ] Verify overlapping authenticated T3 executions with independent account evidence before enabling live automation.

- [x] [Verify alpha.43 recovery and packaged desktop](STATUS.md#1-january-2027--reconnect-without-replaying-a-t3-launch) with the one-worker queue on a constrained host.

- [x] [Verify alpha.42 on clean main](STATUS.md#31-december-2026--managed-assignments-and-automatic-local-sessions) with local repair, receipt recovery, installed desktop checks and reproducible packaging.

- [x] [Alpha.42 managed assignments](ORCHESTRATOR.md) with isolated local sessions, queue controls, scoped receipts and dependency-aware result collection.
- [x] Verify independent Git writers and combined validation in disposable repositories. Keep direct writes behind host authority.
- [x] Persist T3 reservations before launch and reconcile known terminal runs after an explicit reconnect using controlled transports.
- [x] [Alpha.43 request recovery](ORCHESTRATOR.md#recovering-a-lost-receipt) on controlled transports with request lookup, first-run verification and stale reservation protection.
- [ ] Verify a live local T3 transport that enforces text-only tools and exposes scoped request lookup. Keep dispatch disabled until verified.
- [ ] After that boundary is verified, run two authenticated T3 accounts from Core through collection, dependent validation and cancellation. Record observed concurrency and provider identity.
- [x] Implement host-level sandboxed multi-file executor and reviewed branch preview/apply/rollback ([branch-apply.ts](../src/core/orchestrator/branch-apply.ts), [ORCHESTRATOR.md](ORCHESTRATOR.md#workspace-and-memory-boundaries)). Desktop UI direct workspace assignments remain disabled until wired to explicit review controls.
- [x] Bind passed validation to the exact task commits and tree. Preserve staged and unstaged owner work through apply and rollback, including lock failures.
- [x] [Review two checked drafts on the current Git branch](RELAY-CORE.md#commit-two-checked-edits-locally). Bind the branch, base and tree to native approval and preserve unrelated staged changes.
- [x] Connect validated workspace runs to a host-owned desktop review showing the combined diff, task heads, and recovery state. Verified in `alpha.47` (`50da152`) with concurrency guards, UI v3 polish (preserving the original Canvas 2D Yggdrasil tree), reproducible AppImage packaging, and installed-launcher checks. Direct arbitrary worker branch assignments remain disabled pending trusted T3 isolation.

Use GPT-6.3 Astra High for provider isolation and recovery. Use Low for routine review.

## After Phase 10

- [x] [Alpha.41 per-task mission fallbacks, tool block aliases and review fixes](STATUS.md#31-december-2026--per-task-mission-fallbacks-governed-tool-block-aliases-and-alpha40-review-fixes) with explicit `TaskDraft.fallbacks`, `Backup fallback` UI, remaining block-only `Tool` aliases, tightened `MONITOR` guard, disambiguated fallback keys/labels and installed launcher.

- [x] [Alpha.40 fallback chain settings, context savings and review fixes](STATUS.md#31-december-2026--fallback-chain-settings-apples-to-apples-context-savings-and-alpha39-review-fixes) with end-to-end ordered `fallbacks` UI (preserving `Always connected` hashes), apples-to-apples `{ evidence, notes }` savings + budget reporting, Mission Run details parity, hardened `MONITOR` classification and installed launcher.

- [x] [Alpha.39 fallback chain ordering, context savings and prompt modes](STATUS.md#31-december-2026--fallback-chain-ordering-context-savings-and-prompt-modes) with strict tier routing, honest authorized ObjectGraph savings, intent mode classification, missing-detail checks and installed launcher.

- [x] [Alpha.38 T3 diagnostics, prompt refinement and Yggdrasil relationships](STATUS.md#30-december-2026--t3-diagnostics-and-prompt-refinement) with local ObjectGraph plans, reviewed permission commands, Antigravity 1.6.6 strict-mode verification and installed launcher.

- [x] [Alpha.37 mission list reviews](STATUS.md#30-december-2026--mission-list-reviews) and staged Markdown approval coverage.

- [x] [Alpha.36 direct mission reviews](STATUS.md#30-december-2026--direct-mission-reviews) with keyboard navigation between pending requests, edits and files while preserving drafts and approval boundaries.

- [x] [Alpha.35 mission inbox](STATUS.md#30-december-2026--mission-inbox) with workspace failures, pending reviews and unread results, plus individual dismissal.

- [x] [Alpha.34 mission recovery](STATUS.md#30-december-2026--mission-recovery) for failed and interrupted runs, with delivery checks, protected drafts and fresh approval before sending.

- [x] [Alpha.33 mission completion notices](STATUS.md#30-december-2026--mission-completion-notices) with workspace isolation, restart recovery and direct access from Core.

- [x] [Alpha.32 team follow-ups](STATUS.md#30-december-2026--team-follow-ups-in-mission-chat) from the mission composer with keyboard access and the existing review rules.

- [x] [Alpha.31 team missions from chat](STATUS.md#29-december-2026--team-missions-from-chat) with a private thread, approval preview, scoped follow-ups and verified desktop launcher.

## Phase 10

**Complete for the Linux alpha scope.** [Alpha.30 results](STATUS.md#29-december-2026--parallel-missions-and-local-reassignment) include live planning and the installed launcher.

- [x] Run ready assignments on two approved local workers, refill an idle slot without waiting for unrelated tasks and respect the one-worker option.
- [x] Verify a single local reassignment after unavailability, retaining failed calls and the original approval boundaries. Verify the assistant’s mission follow-up and restart behavior.

- [x] [Compare OpenCode offline status after restart](STATUS.md#29-december-2026--offline-opencode-renewal-evidence). Confirm a rejected renewal can lose its warning on both a database copy and the original profile. Reject every standalone status report before opening a native task.

- [x] [Verify mission edit repair](STATUS.md#28-december-2026--mission-edit-repair) with installed Codex and OpenCode using scripted replies. Check approval, Apply, Undo and restart.
- [x] [Ship alpha.28](STATUS.md#29-december-2026--private-export-checks). Verify private checks across exports and a real local repair of an injected omission through installed Codex and OpenCode, including Apply, Undo and restart.
- [x] [Verify alpha.29 reviewer-requested repair](STATUS.md#29-december-2026--export-review-in-mission-chat). The local reviewer used a parsed export inventory to identify an injected omission with only the other function checked privately. Verify repair, peer approval, Apply, Undo and restart on the installed launcher.

- [x] [Verify and install alpha.27](STATUS.md#28-december-2026--packaged-yggdrasil-reader-verification). The packaged reader check uses a production Local task. Both builds matched and the installed launcher passed before the trusted shortcut was updated.

- [x] Ship [alpha.26 mission chats](STATUS.md#28-december-2026--mission-chats) with separate workspace history, follow-ups, explicit strict Antigravity text selection and reviewed single-agent and team runs. Verify the packaged desktop and update the launcher.
- [x] Repeat the mission with local inference on the 6.9 GiB host, unloading models between turns. Verify reviewed edits in the mission conversation. Each live plan needs separate approval.

- [x] Verify [alpha.24](STATUS.md#28-december-2026--reviewed-handoffs) and install it on the desktop. Check a real local Qwen handoff with both installed CLIs.
- [x] Let the owner prepare an editable task from a personal message without sharing the whole conversation. Preserve the draft while checking models and clear it on workspace changes.
- [x] Refine Yggdrasil canopy density and inspector spacing against the reference while keeping only confirmed branches highlighted.

- [x] Verify [reviewed OpenCode to Codex handoffs](RELAY-CORE.md#hand-off-an-inspection-to-codex) with installed CLIs. Check the approval boundary, exact relative path, terminal activity and confirmed delivery under F3 Memory.
- [x] Put current reviews first in Team. Check Core shortcuts, keyboard focus, responsive handoff controls, Run history and the delivery view at 360 and 1,366 pixels.
- [x] Require an empty defect list from reviewers. Test rejection, malformed reviews, two automatic repairs, changed files and revoked access.
- [x] Repeat the [two-model repair experiment](RELAY-CORE.md#verify-a-reviewer-requested-repair) on a host with enough memory for both local models. The [alpha.29 run](STATUS.md#29-december-2026--export-review-in-mission-chat) used sequential model loading and an injected omission. Keep changes withheld until the reviewer accepts and the operator approves Apply.
- [x] [Verify alpha.23 on clean main](STATUS.md#clean-verification-of-279f860) at `279f860`. Reproduce the Linux AppImage and run the packaged launcher with real local Qwen through installed Codex and OpenCode, a simulated Antigravity planner, private checks, Apply and Undo.
- [x] [Verify two local models](STATUS.md#28-december-2026--two-local-models-in-one-packaged-team) on the packaged desktop. Qwen planned and coded through Codex. Dolphin Phi reviewed through OpenCode. Check the private result, reviewed Apply, Undo and restart without replay.
- [x] Connect [managed teams](RELAY-CORE.md#coordinate-a-team) to Core, Team and the installed CLI adapters. Support scoped automatic planning, assignments, review, repairs and one optional external planning turn.
- [x] Verify an [attended three-provider run](STATUS.md#live-mission) with a live, explicitly approved external planner and local coding and review. Keep multi-file changes and any expansion of automatic writes separately scoped.

- [x] [Verify alpha.22 on clean main](STATUS.md#clean-verification-of-386d8b8) at `386d8b8`. Reproduce the Linux AppImage and check completed and stopped tasks through the packaged desktop with a simulated Codex account.
- [x] Add [Always connected](STATUS.md#26-december-2026--always-connected) for personal Antigravity chat. Verify three durations, revocation, recovery, no automatic sends and startup with the dedicated Hydrogen High profile. Reproduce and install alpha.21 from clean main at `9fc3bb6`.
- [x] Make [personal conversation](RELAY-CORE.md#conversation) independent of project folders. Test history, model switching, prompt edits, project retrieval and concurrent work.
- [x] Add [continuous personal chat](RELAY-CORE.md#continuous-personal-chat). Verify scoped approval, follow-ups, interruption, disconnection and restart with [packaged offline tests](STATUS.md#23-december-2026--continuous-personal-chat).
- [x] Start new profiles empty. Keep simulations and sample data out of development and production.
- [x] Run tests, benchmarks and Linux packaging from a [clean main checkout](STATUS.md). Verify mounted sandboxed startup, private X11, virtual monitor changes and the desktop launcher.
- [x] Verify dedicated Antigravity login, model and quota discovery. Require an empty tool list for agent tasks. Check strict mode and deny tools for 1.6.1 chat.
- [x] Verify [Antigravity startup](ANTIGRAVITY.md#startup-check) with no prompt. Confirm isolated agent discovery and recheck permissions before writing to stdin.
- [x] Restore strict personal chat for Antigravity 1.6.3. Verify [two live Hydrogen High replies](STATUS.md#26-december-2026--live-antigravity-conversation), follow-up recall, disconnect, reproducible alpha.20 packages and the installed desktop shortcut. Both live message approvals are spent.
- [x] Verify [OpenCode Console device login](STATUS.md#opencode-and-remaining-release-work) with the dedicated profile, repeat offline verification and confirm the database stays unchanged.
- [x] Run a real local conversation and delegated text task through the packaged app. Verify continuity after switching models.
- [x] Keep a scoped task history with interruption recovery and no automatic resubmission.
- [x] Record [Team account delivery](ARCHITECTURE.md#account-task-delivery) before releasing text. Withhold the prompt on a failed write and suppress retry suggestions after an uncertain send. Cover restart, Stop and duplicate authorization offline.
- [x] Run installed Codex App Server and OpenCode ACP with a [reviewed loopback model](RELAY-CORE.md#local-cli-tasks). Verify exact forwarding, stream completion, cancellation, independent sessions and access revocation before sending. Keep signed-in accounts and project folders outside the CLI.
- [x] Add [API tasks in Team](RELAY-CORE.md#api-tasks-through-an-installed-cli) using separate service credentials. Verify explicit routing, fresh consent, credential handling and exact text through both installed CLIs with simulated responses and a local HTTPS test server.
- [x] Discover Codex and OpenCode under the numeric nvm default even when the desktop omits their directory from PATH. Verify both sessions and reviewed local tasks with a minimal desktop environment.
- [x] Support [one scoped Markdown file](RELAY-CORE.md#delegate-a-markdown-file) per delegated task. Verify native Codex sandbox staging, RELAY staging for OpenCode, operator review, one-use Autopilot grants, per-provider blocks and recovery without replay.
- [x] Support [reviewed single-file edits](RELAY-CORE.md#review-a-source-edit) for JavaScript, TypeScript and JSON. Verify syntax and isolated draft bytes, check conflicts at send, apply and undo, and keep source contents out of persistent receipts.
- [x] Add isolated [JavaScript function checks](RELAY-CORE.md#check-a-javascript-function) with fixed, reviewed inputs and bounded resources. Show evidence alongside the diff and block Apply on failure.
- [x] Verify [a real local JavaScript reply](RELAY-CORE.md#repeat-the-local-model-check) through installed OpenCode and the packaged Team workflow. Compare the request with its preview, withhold cases, check the unmodified reply and verify apply and undo.
- [x] Verify conflict handling and recovery before enabling [two-file apply](RELAY-CORE.md#review-two-edits-together). Check both revisions, retain originals on interruption and prevent replay after restart or receipt loss.
- [x] Add an opt-in [Codex account route](RELAY-CORE.md#dedicated-codex-account) for one explicit Team reply. Confirm tool isolation on the installed App Server and check account authorization, stream validation and cancellation with a simulated login.
- [x] Verify dedicated Codex device login, recovery after an offline workspace timeout, model discovery and quota access with the installed CLI. Keep the profile private and outside Git.
- [x] [Verify one live Codex Team reply](STATUS.md#23-december-2026--live-codex-reply) with separate approval and owner-confirmed disabled paid overages. Support the verified 0.180.0 handshake alongside 0.179.0. The approval is spent.
- [x] Restrict each [reviewed OpenCode session](ARCHITECTURE.md#reviewed-opencode-sessions) to one text turn. Test conflicting settings, permission requests, unexpected messages, cancellation and the installed CLI's empty-session boundary.
- [x] Reject malformed, oversized and unrelated replies before SDK dispatch. Check [reviewed settings and fragmented text](STATUS.md#23-december-2026--opencode-message-validation) with the installed CLI and a disposable peer.
- [x] Integrate continuous chat and OpenCode validation at `2ec48a3`. [Verify clean main](STATUS.md#23-december-2026--alpha18-clean-main-verification), including installed CLI tests, packaged chat, reproducible builds, mounted virtual displays and a simulated OpenCode edit and undo.
- [x] Repeat the [alpha.18 local inference checks](STATUS.md#23-december-2026--alpha18-local-inference) separately from builds. Verify an OpenCode edit, undo and rejected replay. Check two real personal chat replies, private note exclusion and session expiry on restart.
- [x] Verify the [mounted alpha.17 candidate](STATUS.md#22-december-2026--mounted-alpha17-and-offline-recovery) in offline guests. Check the renderer sandbox, virtual monitor removal, live scaling and an isolated OpenCode edit with a simulated reply.
- [x] Exercise the alpha.17 OpenCode session checks with [local Ollama](RELAY-CORE.md#repeat-the-local-model-check). Verify the extracted desktop edit and undo. Replay the same model output with a changed private check in the automated test.
- [x] Make the [OpenCode startup check](ARCHITECTURE.md#opencode-startup-check) repeatable without a prompt or account. Check the installed CLI and test that the transport guard refuses a third request.
- [x] [Test OpenCode desktop edits](STATUS.md#23-december-2026--opencode-desktop-edits) without Codex or a model download. Verify identical requests, private checks, blocked Apply on mismatch and reviewed apply and undo on the mounted alpha.18 package.
- [x] [Reproduce and resolve the desktop test memory failure](STATUS.md#23-december-2026--opencode-desktop-test-memory) at 1,152 MiB. Verify cleanup and repeat the mounted sequence with memory-backed `/tmp`.
- [x] Verify that [OpenCode 2.2.7 startup](ARCHITECTURE.md#opencode-startup-check) provides no confirmation of effective tool restrictions. Keep native account tasks blocked. The reviewed local and API paths remain separate.
- [x] Verify [OpenCode v2 session denial and retry behavior](ARCHITECTURE.md#opencode-v2-session-permissions) offline. Confirm the control reads a marker, the locked sessions withhold it and a one-step agent repeats the request after HTTP 503.
- [x] Test the [built-in OpenCode provider](ARCHITECTURE.md#opencode-provider-retries) with a synthetic key. Count retry attempts and deliveries independently. Verify that changed text stays local and that the desktop OpenCode-API route rejects concurrent reuse and replay.
- [x] Implement [isolated OpenCode device sign-in](RELAY-CORE.md#dedicated-opencode-login), offline status and pending profile recovery. Exercise the installed CLI against a private simulated OAuth service and keep account execution disabled.
- [x] Check [OpenCode OAuth delivery](ARCHITECTURE.md#opencode-oauth-delivery) offline. Verify direct connections to the simulated model fail and count deliveries after HTTP 503. Reject changes to destination, model, session or text, revoke a pending approval and block redirects.
- [x] Connect [Team approval and cancellation](ARCHITECTURE.md#reviewed-opencode-account-turns) to an isolated OpenCode OAuth session. Check Stop before and after delivery, permission changes, tool rejection, replay and successful or refused renewal with a simulated Console.
- [x] Verify [OpenCode credential recovery](ARCHITECTURE.md#opencode-credential-recovery) offline. Restart the CLI after rotation, reopen the recovered database alone, reject a stale copy and withhold text on interrupted renewal.
- [x] Lock OpenCode profile verification and activation. [Reproduce concurrent renewal](ARCHITECTURE.md#concurrent-opencode-renewal) offline. Verify that a task in a separate sandbox can use a renewed copy once, and that an expired copy delivers nothing.
- [x] Check [isolated OpenCode delivery](ARCHITECTURE.md#isolated-opencode-delivery) with the model outside the CLI network. Require matching renewal evidence before a prompt. Withhold text on refusal, lost response or credential mismatch.
- [x] Test a synthetic bearer credential at the loopback model. Block redirects and exact credential echoes. Reopen a profile after the issuer retires a token and drops its reply. Verify that a denied turn cannot be retried.
- [x] [Verify the delivery changes on clean main](STATUS.md#26-december-2026--isolated-opencode-delivery) at `fcd8e01`. Compare two reproducible builds with the retained alpha.19 package and repeat empty-profile and OpenCode desktop checks.
- [x] Support [fresh device sign-in](ARCHITECTURE.md#fresh-opencode-sign-in) after a lost OpenCode renewal. Verify offline that the old login survives and a failed check blocks replacement. Repeat [acceptance and packaging on clean main](STATUS.md#clean-verification-of-56c5e67) at `56c5e67`.
- [x] Reject flagged device logins and require evidence on [every OpenCode account turn](ARCHITECTURE.md#reviewed-opencode-account-turns). Verify that a lost renewal response prevents Team from opening a task or replaying a review. Repeat [clean acceptance and packaging](STATUS.md#clean-verification-of-96b208b) at `96b208b`.
- [x] Compare [OpenCode credential events](ARCHITECTURE.md#opencode-credential-events) with the simulated issuer across success, refusal, disconnect and invalid grant. Check the stream with a label change and verify all sessions remain empty.
- [x] Verify a live [Antigravity](ANTIGRAVITY.md) chat with explicit one-turn consent and owner-confirmed disabled billing. Hydrogen High replied through Core. Helium remains untested live.
- [x] Measure Ember renderer CPU and Chromium private footprint on the 8 GB laptop under [private composited Ubuntu Xorg](EMBER-REVIEW.md#private-xorg-on-the-laptop). Exercise two virtual outputs, monitor removal, live 100% to 200% scaling and restore.
- [x] Add a guided [physical display check](EMBER-REVIEW.md#physical-monitors). Require native Xorg, compositing, active physical connectors and a reported disconnect. Exercise the shared geometry checks on private Xorg.
- [x] Integrate all six pending alpha.17 commits, verify every branch tip and [repeat acceptance and Linux packaging on clean main](STATUS.md#23-december-2026--clean-main-verification-for-alpha17) at `b6d2369`. Verify the mounted image in offline guests.
- [x] [Reproduce the Linux x64 AppImage](STATUS.md#23-december-2026--reproducible-linux-packages) at `fd31080`. Compare four builds across two checkouts with a fixed timestamp, reject inferred update metadata and repeat mounted guest acceptance.
- [x] Integrate all nine pending alpha.18 commits on local main at `372a1a2`. Verify that every local and cached remote branch tip is included.
- [x] [Verify clean local main](STATUS.md#23-december-2026--local-main-integration) at `372a1a2`. Repeat acceptance, benchmarks, reproducible packaging and mounted desktop checks including the OpenCode memory fix.
- [x] [Verify alpha.19 on clean main](STATUS.md#24-december-2026--alpha19-package-verification) at `19a50cb`. Check the packaged Codex approval flow with a simulated account, reproduce the Linux image and complete mounted acceptance.
- [x] [Publish the ten pending commits and six checkpoint branches](STATUS.md#23-december-2026--github-synchronization) to GitHub. Fetch again and verify matching revisions on main and the checkpoint branches.

### Remaining Phase 10 checks

All agreed checks passed on the tested revision. Continue prioritizing the AI manager and personal assistant in subsequent work. Keep live account tests separate from offline scenarios.

The owner removed physical dual-monitor testing and native OpenCode cloud login verification from this release. Keep the [display procedure](EMBER-REVIEW.md#physical-monitors) optional and native account tasks disabled. Local CLI and configured API routes remain separate.

Repeat clean acceptance and packaging if the integrated code changes. Keep alpha builds marked as prereleases.

Use high GPT-6.3 Astra effort for orchestration and permission changes and medium for assistant interface work. Lower effort to low for routine review. See [earlier phase checklists](https://github.com/Hozaifah47/RELAY/blob/a06f0379d886a1969269f922e5aca30f48102d47/docs/ROADMAP.md) and [handoff instructions](../AGENTS.md#handoff-after-every-phase).

## Current development queue

| State | Assignment | Dependency |
| --- | --- | --- |
| COMPLETED | Lead audit, CSS dialog fix, ES2023 test fix, T3 diagnostics/MCP contract, prompt refinement, Yggdrasil relationships and alpha.38 package | Verified on `feat/t3-execution` |
| COMPLETED | Permission commands, mission monitoring and reasoning model selection checks | Existing Authority |
| COMPLETED | Installed `alpha.38` offline, core, mission-chat, Ember, Yggdrasil and refinement verification | Desktop launcher updated |
| COMPLETED | Integrate `feat/t3-execution` into `main` | Integrated at `295133a` |
| COMPLETED | Integrate `feat/context-and-routing` (`alpha.39`) into `main` | Independent review cleared; merged at `a9aee0b` |
| COMPLETED | `alpha.40`: fallback chain UI, apples-to-apples context savings + budget, Mission Run details parity, review fixes and package | Verified on `feat/fallback-chain-and-context` |
| COMPLETED | Integrate `feat/fallback-chain-and-context` (`alpha.40`) into `main` | Independent review cleared; merged at `e02977e` |
| COMPLETED | `alpha.41`: per-task mission fallbacks, remaining block-only tool aliases, `alpha.40` minor/nit fixes and package | Verified on `feat/mission-fallbacks-and-blocks` |
| READY | Review/integrate `feat/mission-fallbacks-and-blocks` (`alpha.41`) into `main` | Independent review |
| READY | Full acceptance & private X11 Ember spec rerun (`companion.spec.ts`, `ember-display.spec.ts`) | Host with `Xvfb`, `fluxbox`, `xcompmgr` |
| BLOCKED | Live RELAY to T3 prompt dispatch | Local endpoint and enforceable native text-only tool isolation |
