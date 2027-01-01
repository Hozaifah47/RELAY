# Changelog

## Unreleased

## 0.1.0-alpha.47 · 2027-01-01

- Team can validate two checked drafts on separate local branches, inspect both commits and the combined diff, and merge with native approval. Recent tasks records interrupted or preserved workspace reviews.
- Hardened workspace review transitions against duplicate/reverse-pair preparation, stale owner `HEAD` moves, pre-creation capacity errors, and concurrent dismiss/reset interleaving across `publishPair`, `prepareDesktopReview`, `Delegation.publish`, and `worker.ts`.
- Refined UI styling to matte graphite with hairline dividers, crisp copper accent, bordered secondary actions, muted sage/brick unified diffs (`DiffBlock`), and structured `WirePreview` tables (keeping exact raw request text visible), while keeping the original Canvas 2D Yggdrasil tree unchanged.

## 0.1.0-alpha.46 · 2027-01-01

- Team can prepare two checked edits and commit them locally with separate native approvals. Review binds the current branch, base revision, both edits and the resulting Git tree. Unrelated staged files stay out of the commit.

- Bound Git reviews to the validated base, task commits and combined tree. Apply and rollback now protect partially staged changes and reject hidden index entries, switched branches and stale reports. Conflicting file and directory assignments produce a repair task.

- Added host-level sandboxed multi-file executor (`createSandboxedMultiFileExecutor`) and reviewed branch preview, apply, and rollback APIs (`previewValidatedBranches`, `applyValidatedBranches`, `rollbackAppliedBranches`) with literal pathspecs, symlink/hardlink/ignore/prefix-collision guards, atomic rollback on failure, owner-ref-bound review digests, and strict first-parent rollback verification.
- T3 diagnostics explain missing execution safeguards. New launches require request lookup, scoped reads and run-specific cancellation. Previously identified runs can still be checked through a trusted transport.

## 0.1.0-alpha.45 · 2027-01-01

- Fenced uncertain remote attempts across disconnects, retries, aborts and restarts using hashed provider account keys and matching terminal `remoteReceipt` evidence.
- Added `DeviceRegistry.reconcileRemote` and `matchesRemote` to verify exact device, attempt and epoch matches before releasing remote leases.

## 0.1.0-alpha.44 · 2027-01-01

- Added persistent local device controls, memory reservations, opt-in idle checks and device admission for managed model calls.
- Added host-side worker registration, heartbeat checks and fenced attempts. Remote dispatch remains disabled.
- Shared capacity and cooldowns across verified account aliases. Added an optional CLIProxyAPI text route with explicit endpoint checks and no CLI bridge.

## 0.1.0-alpha.43 · 2027-01-01

- Added request-ID lookup for lost T3 launch receipts on compatible, trusted transports. Explicit reconnect can check uncertain cancellation in the same process.
- Kept accounts reserved on missing, ambiguous, moved or contradictory evidence. Delayed replies cannot release a replacement reservation. Live T3 execution remains disabled.

## 0.1.0-alpha.42 · 2026-12-31

- Added [managed assignment controls](docs/ORCHESTRATOR.md) to team missions, including a manual hold, worker selection, live limits, pause, resume and reassignment.
- Recorded per-call execution identities and dependencies. Added a World Tree view of team receipts, account reservations and controlled T3 thread lifecycle tests. Live T3 dispatch stays disabled.
- Added a host API for isolated Git writers, combined validation and focused repair. Protected interrupted work from automatic replay.

## 0.1.0-alpha.41 · 2026-12-31

- Added explicit per-task ordered fallback support (`fallbacks` on `TaskDraft`) and a **Backup fallback** selector in Missions/Team without borrowing personal chat models or bypassing strict Antigravity, local CLI inspection, handoff, API, or account pins.
- Added block-only permission command aliases for the remaining governed tools (`routine`, `relay_note`, `digest`, `launch`, `compare`, `document`, `team`) in `permissionRequest()`.
- Tightened `MONITOR` prompt classification against additional mutating follow-up verbs (`restart`, `retry`, `pause`, `resume`, `approve`, `reject`, `deploy`, `merge`, `push`) and disambiguated Core fallback list keys and ARIA labels with provider names.

## 0.1.0-alpha.40 · 2026-12-31

- Added end-to-end ordered fallback chain settings (`fallbacks`, up to 4 backups) in Core with Add/Up/Down/Remove controls while keeping single-fallback profiles hash-compatible with existing `Always connected` grants.
- Updated ObjectGraph `contextSavings` accounting to compare identical `{ evidence, notes }` wrappers across authorized worker nodes only, enforce `nodes <= totalNodes`, include workspace `budget`, and surface routing/context metadata in both `ProviderTasks` and Mission `Run details`.
- Tightened `MONITOR` prompt classification so mutating follow-up verbs are not treated as read-only monitoring.

## 0.1.0-alpha.39 · 2026-12-31

- Added strictly ordered fallback chain routing (preferred, then fallback index order, then role/score) and routing reason visibility (`preferred`, `fallback`, `role` displayed as `role-matched`) in task previews.
- Added honest ObjectGraph token savings reporting (`selected/whole` tokens and `nodes/totalNodes`) directly in task previews using authorized nodes only.
- Added intent mode classification (`CHAT`, `PLAN`, `RESEARCH`, `EXECUTE`, `MONITOR`) and deterministic missing-detail checks to local prompt refinement.

## 0.1.0-alpha.38 · 2026-12-30

- Added local prompt refinement, editable drafts, ObjectGraph previews and reviewed memory notes in Missions.
- Added local T3 CLI diagnostics, cached limit summaries and a replaceable backend. Live T3 dispatch remains unavailable without enforceable tool isolation.
- Added reviewed permission commands, mission monitoring and a filtered relationship view in Yggdrasil.
- Verified strict Antigravity 1.6.6 startup. Kept dedicated chat preferences through supported upgrades.

## 0.1.0-alpha.37 · 2026-12-30

- Open pending reviews directly from the Missions list. Each conversation has its own live count and a separate shortcut to the chat.

## 0.1.0-alpha.36 · 2026-12-30

- Jump from Core or the mission inbox to the pending request, file or edit. Move between reviews without losing draft text or approving work.

## 0.1.0-alpha.35 · 2026-12-30

- Review failures, pending approvals and results together in the mission inbox. Dismiss one outcome without clearing another mission or approving work.

## 0.1.0-alpha.34 · 2026-12-30

- Review failed and interrupted runs in Core. Restore an editable request inside its mission without replaying it or exposing it as a general gateway fallback.

## 0.1.0-alpha.33 · 2026-12-30

- Reopen finished mission runs from Core. Notices survive restart and keep results out of personal chat.

## 0.1.0-alpha.32 · 2026-12-30

- Choose **Preview team** from a mission draft with a click or Tab then Enter. The team sees the follow-up only after approval.

## 0.1.0-alpha.31 · 2026-12-29

- Open a private team mission from Core with “Ask the team to…” or `/team`. Review the proposed team before any model receives the request.
- Keep team follow-ups in the same thread. Restore completed replies after restart without replaying pending previews.

## 0.1.0-alpha.30 · 2026-12-29

- Start the next ready assignment when a local worker finishes. The team can use the other approved model while its preferred model is busy. A single-worker team stays sequential.
- Allow one reassignment when a local worker is unavailable before replying. Keep both attempts in the receipt and keep planning, integration and final review on their selected models.

- Clarify that the OpenCode setup helper finds a saved profile offline and cannot verify renewal. Test that an offline result cannot open a task even when a previous sign-in warning disappears.

## 0.1.0-alpha.29 · 2026-12-29

- Give the local team reviewer a list of present exports and absent function names when the proposed module appears to omit part of the goal. Private cases stay local.
- Unload each local model between turns in the controlled counter test to reduce memory pressure.

## 0.1.0-alpha.28 · 2026-12-29

- Check up to six cases across multiple exports in one JavaScript edit. Keep cases local, show each export in approvals and withhold edits that fail any case.
- Present the original file as background and put the proposed replacement last in the local code review request.
- Exercise a mission edit from preview through reviewer rejection, repair, Apply, Undo and restart. The desktop check supports scripted responses and an optional two-model Ollama run.

## 0.1.0-alpha.27 · 2026-12-28

- Verify Yggdrasil reader switching in the packaged desktop with a Local task while keeping the exercise bridge exclusive to acceptance tests. Test the installed launcher with a fresh profile.
- Align confirmed Yggdrasil paths with the underlying branches and refine the canopy. Keep the selected source, actions and token meter visible at both reference desktop sizes.

## 0.1.0-alpha.26 · 2026-12-28

- Start an agent mission from Core with a task, an earlier message or `/mission`. Keep personal chat separate and return to the mission after restart.
- Review a request, run one agent or a local team and ask follow-ups inside the mission. Inspect the exact context before sending and forget a conversation when finished.

## 0.1.0-alpha.25 · 2026-12-28

- Draft a task from one chat message, check a model and resume editing from Core. Previewing keeps the rest of the conversation private.
- Keep the firefly Home button available on narrow screens. Explain why Codex may need more detail when reviewing an OpenCode summary.

## 0.1.0-alpha.24 · 2026-12-28

- Start a task or open memory directly from Core. Focus the newest review above the form, group task settings, show assignment states and keep earlier events under Run history.
- Inspect one source with OpenCode and review the exact summary and relative path for a fresh Codex session. Follow both steps in the terminal and inspect confirmed handoffs under F3 Memory → Agent handoffs.
- Require the reviewer to list unresolved defects. Only an empty list passes review. This prevents a separate approval flag from overriding a reported problem. The reviewer sees the current source proposal without earlier worker drafts.
- Exercise reviewer-requested changes in a real two-model desktop run. Check that a rejected draft stays out of the project and that revocation or a concurrent file change stops automatic repair.
- Verify two distinct local models through installed Codex and OpenCode in the packaged desktop. Check the approved model choices, edit, undo and saved call history after restart.

## 0.1.0-alpha.23 · 2026-12-27

- Start a team with `/team` or from a local task preview. Choose models for planning, coding and review. Allow one bounded run with dependencies, private function checks, two possible repairs and a separate decision to apply edits.
- Offer a single reviewed planning turn through strict Antigravity, the dedicated Codex account or a configured Codex or OpenCode API. Keep selected files and memory with local workers.
- Show assignments and review feedback while running. Keep call outcomes in Recent tasks without saving the task text or replaying work after restart.

## 0.1.0-alpha.22 · 2026-12-26

- Show whether a Team account prompt stayed local, may have reached the provider or received a reply. Preserve that information after restart and skip retry suggestions when delivery is uncertain.
- Test OpenCode 2.2.7 credential events offline. Verify that a label edit emits an update and that the event stream cannot distinguish renewal from refusal or a lost response.

## 0.1.0-alpha.21 · 2026-12-26

- Choose a 30-minute chat, chat until close or opt into automatic Antigravity connection at startup. End chat turns off automatic connection.
- Keep drafts while checking the account. Retry a failed connection without sending a message. Each launch keeps the local transcript and starts with empty model history.

## 0.1.0-alpha.20 · 2026-12-26

- Restore continuous personal chat with Antigravity 1.6.3. Show its connection first when installed and prefer Hydrogen High when available. Keep existing model choices, per-session review and strict tool denials. Agent tasks on this version remain preview-only.

- Reject saved OpenCode connections flagged for sign-in. Require renewal evidence on every account turn. Test that Team stops before opening a task when a simulated renewal response is lost.

- Add `npm run login:opencode -- --reauth` for a fresh device login after renewal fails. Verify the replacement offline and keep the previous profile in a private backup.

- Check renewal evidence in the OpenCode account adapter before releasing a prompt. Close a turn on denied authorization. Verify offline that a lost renewal reply blocks delivery across restart and a simulated authenticated model receives only the reviewed request.
- Lock the dedicated OpenCode profile during status and activation. Concurrent checks report a busy profile. Reproduce duplicate renewals offline and verify that an expired task copy delivers nothing.
- Test OpenCode credential recovery after a forced stop. Verify that the restarted CLI uses the replacement credential and that stale or interrupted renewals deliver no model requests.
- Add an OpenCode adapter for one reviewed Team turn. Test cancellation before and after delivery, permission changes, rejected tool events and credential renewal with a simulated Console. Desktop account execution remains disabled.
- Test OpenCode 2.2.7 with a simulated OAuth session. Verify that revoking a pending approval prevents delivery. Block mismatched requests, duplicate submissions and redirects in the test server.
- Add isolated OpenCode Console device sign-in for OpenCode 2.2.7 with offline status and recovery commands. Test the installed CLI against a simulated OAuth service. Native account tasks remain disabled.
- Verify that concurrent dispatches and replay after HTTP 503 cannot reuse one OpenCode-API approval. Exercise OpenCode's built-in provider separately with a synthetic key and a private test server.
- Test OpenCode v2 session permissions offline. Verify that a denied read keeps a synthetic file private and reproduce a retry after HTTP 503 even with a one-step agent.

### 0.1.0-alpha.19 candidate

- Support Codex 0.180.0 alongside 0.179.0 for dedicated Team tasks. Reject unknown versions and mismatches between the installed package and App Server. Check isolation offline with `npm run test:codex-local`.
- Verify one live Team reply using the dedicated login, with no project context or tools.

### 0.1.0-alpha.18 candidate

- Keep the disposable OpenCode desktop test profile in the project cache so copying the executable avoids memory-backed `/tmp`.
- Add `npm run test:opencode-desktop` to check private function tests, reviewed Apply and Undo with installed OpenCode and a simulated loopback reply.
- Add `npm run test:opencode-preflight` to check installed OpenCode startup without sending a prompt. Flag changes to the known capability fields and session settings for review.
- Add `npm run test:ember:physical` to guide an operator through monitor removal, live scaling and window restoration on a two-display Xorg desktop.
- Add continuous personal chat with one model for up to 30 minutes. Press Enter to send follow-ups, interrupt a reply or end the session. Earlier notes stay local. The transcript now shows the newest reply at the bottom.
- Stop reviewed OpenCode turns on malformed or oversized messages, mismatched response IDs and unapproved session settings. Accept valid UTF-8 split across reads.

### 0.1.0-alpha.17 candidate

- Add `npm run dist:linux:repro` to compare two Linux x64 AppImages with fixed timestamps and save the matching image and checksum. Exclude inferred update metadata from local Linux builds.
- Add an opt-in OpenCode and Ollama check for applying and undoing a real local edit. Replay the response with a different private expectation to verify that RELAY blocks the write.
- Check the mode and model once per reviewed OpenCode session and reject conflicting settings. Limit each session to a single approved turn.
- Stop a local or API task if OpenCode changes settings, requests an action or sends an unexpected update. A later text reply cannot complete that task. Dedicated OpenCode accounts remain disabled.

### 0.1.0-alpha.16 candidate

- Preserve an unverified Codex login in a separate private directory. Retry with `npm run login:codex -- --resume`. Add `--online` for workspaces that require verification with OpenAI.
- Add dedicated Codex sign-in and an explicit Team route for a single reviewed text reply. Require ordinary usage eligibility and verified tool isolation on Codex 0.179.0.
- Keep the account out of Core, automatic routing and file operations. Reject tool requests, model reroutes, duplicate completions, partial answers and inconsistent streamed replies. Device login, catalog and quota checks passed live. Model replies were simulated.
- Share private setup and status checks with Antigravity. Keep providers in separate login directories.

### 0.1.0-alpha.15 candidate

- Connect Antigravity from personal chat and prepare the latest unanswered message for review. Verify strict CLI startup before sending one approved prompt. Keep agent tasks on the separate zero-tool policy.
- Verify one live Hydrogen High reply in a disposable Core profile. No account or sample conversation ships with the app.
- Review two checked source edits together in Team. Each task keeps its own prompt, provider, checks and undo. One approval covers the two displayed diffs.
- Check both source revisions before writing and retain originals until both files and receipts are verified. An interruption flags the pair for inspection. RELAY never retries either edit automatically.

### 0.1.0-alpha.14 candidate

- Check a JavaScript draft against up to six local cases. Review the exact inputs at send time and read each outcome beside the proposed changes. Failed checks block applying the edit.
- Run each case in a fresh QuickJS runtime with time, memory and stack limits. Keep the arguments and expected results out of provider requests and saved receipts.

### 0.1.0-alpha.13 candidate

- Choose a project source in Team, inspect the outgoing snapshot and review a checked diff. A separate approval applies the change, including in Autopilot.
- Restore the original while the task remains available. RELAY refuses stale revisions, conflicting writes and undo after a later edit. History retains verification hashes without file contents.

### 0.1.0-alpha.12 candidate

- Request a new Markdown file from Team. Verify the draft inside the isolated Codex workspace or a temporary RELAY directory before saving.
- Review the exact content in Supervised mode or explicitly authorize one file on send in Autopilot. Block file creation per provider, track outcomes and preserve existing files on conflict.

### 0.1.0-alpha.11 candidate

- Make the RELAY agent visible to Antigravity in a private configuration directory. Recheck approval after startup and before writing the prompt.
- Add a signed-in startup check that sends zero prompt bytes. Antigravity 1.6.1 still advertises tools and remains catalog-only.

### 0.1.0-alpha.10 candidate

- Find Codex and OpenCode under a numeric nvm default when launching from the desktop without a terminal. Keep existing PATH choices first.

- Add a private Ubuntu Xorg test for Ember placement, monitor removal, live scaling and restore. Run sustained renderer measurements on the same server with `RELAY_TEST_SUSTAINED=1`.

### 0.1.0-alpha.9 candidate

- Add opt-in Codex-API and OpenCode-API tasks in Team. Each catalog check and send needs a new review of the destination. Choose the model explicitly.
- Keep the compatible service key out of CLI sessions and serialized provider state. Reject exact key echoes across streamed fragments and filter matching model IDs.

### 0.1.0-alpha.8 candidate

- Run reviewed text tasks through fresh Codex App Server and OpenCode ACP sessions using a local model. Keep existing terminal sessions, signed-in accounts and project directories separate.
- Recheck the session, destination, permissions and exact input before forwarding a request. Reject changed runtime versions and tool actions. Stop cancels the CLI and local model request.

### 0.1.0-alpha.7 candidate

- Keep the last ten delegated text task records per workspace. Check **Team → Recent tasks** after restart. Incomplete work is marked interrupted and never resubmitted automatically.
- Consolidate setup, operating limits and verification history around RELAY as a personal assistant.

### 0.1.0-alpha.6 candidate

- Limit Antigravity 1.6.1 to catalog previews after a live check reported enabled tools. For other versions, withhold the prompt until the CLI confirms the selected model, agent, review mode and empty tool list.
- Offer a reviewed fallback when a previously eligible model becomes restricted before dispatch.
- Verify mounted Linux startup using the running executable's FUSE mount and renderer security flags.

- Use `npm run login:antigravity` for isolated sign-in. Verify persistence before activating the profile and preserve existing sessions. Live replies remain unverified.
- Check Ember click-through, digest review, pause, denial, restore and teardown in the packaged app. Measure sandboxed renderer memory with Chromium and verify private X11 resizing at 125% scale.

### 0.1.0-alpha.5 candidate

- Keep personal history, drafts and in-progress replies available across folder changes. Open project chat explicitly from Settings for project history and Yggdrasil retrieval.
- Separate personal model access from project and task access. Both default to local only. Preserve global instructions and model choices across chats. Show older project preferences for reference.
- Check conversation isolation, approval boundaries, folder revocation, restart and blank production profiles. Restrict Vitest discovery to the test tree so cached checkouts cannot add duplicate cases.

### 0.1.0-alpha.4 candidate

- Open RELAY Core on launch. Search workspace conversations, review compiled prompts, switch models, interrupt replies and prepare missions while agent tasks continue.
- Add compatible streaming endpoints and local servers to reviewed text routing. Migration 013 keeps conversation history in the local profile.
- Start new profiles empty. Keep demo content, simulated providers and test transports out of regular builds.

### 0.1.0-alpha.3 candidate

- Added reviewed Antigravity text tasks, dynamic model and quota checks, bounded streaming and fallback previews. Migration 012 stores reviewed graph annotations.

### 0.1.0-alpha.2 candidate

- Documented an optional Ubuntu XWayland shortcut for Ember and verified sandboxed companion behavior.
- Added an optional installed Antigravity test covering ACP startup and the sign-in requirement.
- Added Linux title bar controls for Minimize, Maximize, Restore Down and Close. On narrow windows the controls move above navigation.
- Added storage measurements, safe cache cleanup and a persistent one-worker preference for team runs. Empty isolated CLI sessions now expire after ten minutes.
- Bounded note and packet caches, reused database statements, deferred Team loading and reduced live status traffic.
- Improved keyboard focus, contrast and narrow Settings layouts. Corrected singular note counts in the workspace and routine summaries.
- Removed the packaged launcher's automatic sandbox bypass. Prevented background downloads of spelling dictionaries. Added offline startup diagnostics, the Relay icon, bundled notices and AppImage content checks.

### Earlier development

- Added `/routines`, an inbox, time-zone schedules and reusable reminders, memory checks and local team plans. Migration 011 stores each occurrence and its delivery history.
- Added per-routine native consent, execution-time revocation checks and fresh team review. Interrupted handoffs and unconfirmed notifications stay available for inspection. Desktop notifications suppress duplicate Ember messages.

- Added `/file`, `/read` and `/calculator`, native tool reviews, screenshot previews, independent script checks, reviewed MCP comparison and project-scoped tool history.
- Added source citations, same-origin link review, private drafts during manual takeover and form rejection. Blocked redirects, downloads, submissions and uploads. Recheck permission after DNS resolution.

- Named the interactive memory map Yggdrasil. Migration 010 preserves saved zoom, List selection and filters.

- Added Ember V3 for minimized windows on composited Ubuntu Xorg. Perch, Roam, Off, corner, motion, trail and bubble settings persist locally. Fixed messages reflect real activity. The supplied artwork and Relay branding are unchanged.
- Added Yggdrasil with authorized file and node maps, receipt-backed highlights, reader and turn navigation, zoom, search and a canvas-free List view. Hidden windows release map buffers and pause agent polling.

- Added isolated session launch, status and independent stop controls for installed Codex and OpenCode on Linux x64. CLI task execution remains disabled.
- Added the local-only model gateway, reviewed anonymous destinations, bounded streaming, cancellation and per-turn usage evidence. Migration 008 stores receipts without prompts or responses.

- Added project-scoped team graphs, five routes, bounded task leases, directed messages, correction, cancellation and checkpoint handoff for local ACP fixtures.
- Added individual file reviews, verified creation, guarded rollback and interrupted-change handling. Added team acceptance tests, a two-process benchmark and desktop recovery coverage.

- Added isolated Codex installation checks, fixture model selection, editable local briefs, revision comparison and cancellation on correction.
- Added Observe, Supervised and Autopilot controls with workspace blocks, exact grants, delegation checks and revocation. Migration 007 expires old Calculator grants that lacked workspace identity.
- Bound fixture approvals to the reviewed bytes and directory. Added read-only reconciliation, explicit unverified closure and protection against sensitive prompt and stream content.

- Added scoped ObjectGraph indexing, typed relationships, source ranges, diagnostics, durable node exclusions and opt-in folder preferences. Existing note-only grants keep their scope.
- Added local packet previews with offline token counts, evidence checks, budget conflicts and revision-bound receipts. The Memory list distinguishes selection from confirmation and drops stale views after source changes.
- Added upgrade, disclosure and delivery regression tests, an offline benchmark and desktop coverage for reviewer approval, revocation, source navigation and turn selection.

- Replaced the sidebar and composer with a keyboard-driven terminal, resizable activity dock, project preferences and responsive inspector.
- Added reviewed prompt drafts, digest and fixture diffs, process timing, source selection, local comparison and Calculator permission controls.
- Bundled Source Serif 4 with its license and added desktop checks for shortcuts, approval flows, recovery and virtualized activity.

- Completed the Foundation safeguards for private SQLite files, atomic schema upgrades, ordered recovery events and interrupted effects.
- Bounded Relay Core requests, reserved room for cancellation and prevented automatic replay after worker failures.
- Restricted built renderer resources to the local application origin and rechecked IPC callers after native dialogs.
- Added the ten-phase roadmap, repeatable runtime and desktop checks, a pinned npm version and consistent Node selection in nested workspaces.
- Updated the packaging dependency lock and verified the Linux build and unpacked desktop flow.

### Earlier checkpoints

- Initialized the Relay project.
- Added offline note indexing, supervised Markdown export, restart recovery, Electron desktop tests and Linux packaging.
- Added a Codex App Server client and a local approval and recovery exercise.
- Added a local ACP team exercise with a task graph, isolated workspaces, integration tests, checkpoints and repair evidence.
- Added supervised local tools, a line-aware ObjectGraph parser and a role-filtered dependency resolver.
