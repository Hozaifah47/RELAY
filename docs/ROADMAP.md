# Relay roadmap

Relay is a local-first assistant for one Ubuntu user. This roadmap follows the ten-phase order requested on 18 December 2026. The [master brief](../Relay-Codex-Prompt.md) still governs engineering, permissions and verification. The [ObjectGraph brief](../Relay-Codex-Kit/relay-briefs/Relay-ObjectGraph.md) specifies memory semantics. The [UI brief](../Relay-Codex-Kit/relay-briefs/Relay-UI.md) and [reference image](../Relay-Codex-Kit/relay-briefs/Relay-Yggdrasil.png) supersede the original visual direction.

## Phase status and effort

**Phases 1–9 passed their offline exit checks by 20 December 2026.** The [verification record](STATUS.md) explains the host sandbox limitation. The [ObjectGraph matrix](OBJECTGRAPH.md), [Codex review](CODEX-REVIEW.md) and [team review](TEAM-REVIEW.md) distinguish local evidence from live coverage. The [Phase 6 review](GATEWAY-REVIEW.md) covers installed CLI sessions and anonymous model discovery. See the [Yggdrasil review](YGGDRASIL-REVIEW.md) and [Ember X11 checks](EMBER-REVIEW.md) for Phase 7, the [personal tools review](TOOLS-REVIEW.md) for Phase 8 and [routines and recovery](WORKFLOWS-REVIEW.md) for Phase 9. Phase 10 includes [Linux package checks and remaining host acceptance](RELEASE-REVIEW.md).

The effort column suggests a starting setting for GPT-6.3 Astra based on the work involved. These are engineering recommendations without comparative benchmarks. Use **low** for routine documentation and reruns. Raise effort for a difficult diagnosis, then lower it again when the diagnosis is complete.

| Phase | Status | Effort | Reason for the setting |
| --- | --- | --- | --- |
| 1. Foundation | Complete | High | Check process boundaries, durable writes and failure recovery together. |
| 2. Core interface | Complete | Medium | Work from the supplied reference and check each interaction at multiple sizes. |
| 3. Memory engine and ObjectGraph | Complete | `xhigh` | Trace scoped dependencies, invalidation and evidence across recipients. |
| 4. Codex integration and permission system | Complete offline | High | Verify consent, revocation and protocol behavior around real effects. |
| 5. Multi-agent orchestration | Complete offline | `xhigh` | Reason through concurrent work, recovery and conflicting edits. |
| 6. Model gateway and free-tier provider integration | Complete offline | High | Enforce destination, eligibility, usage and spending rules. |
| 7. Interactive Yggdrasil and Ember V3 | Complete offline | High | Combine layout, performance, receipt-backed highlighting and desktop lifecycle checks. |
| 8. Personal assistant and external tools | Complete offline | High | Test tool permissions, data exposure and external side effects. |
| 9. Autonomous workflows | Complete offline | High | Check recurrence, time zones, consent and crash-safe retries. |
| 10. Optimization, testing and distribution | Native display, mounted launch and live reply pending | High | Profile representative workloads and verify release artifacts. |

Announce each step before starting it. At every phase boundary, complete the [repository handoff](../AGENTS.md#handoff-after-every-phase) so another account can resume from the verified checkpoint. Report tests, limitations, Git state and a restart prompt. Remind the user to lower effort after demanding work and recommend the next phase's effort. Wait for an explicit instruction to begin the next phase.

## Initial audit and working agreement

The audit includes the work on `feature/objectgraph` at `302ddbd`, including `feature/governed-tools` at `7f897bc`. At the start of the audit, `main` was at `f593b92`. A checked item describes existing behavior with evidence. A fixture verifies a local protocol or scenario only. It provides no evidence of an authenticated provider connection. The older M1–M5 milestones are retained in project history.

| Phase | At audit | Reason |
| --- | --- | --- |
| 1. Foundation | Partial | Desktop, build, SQLite and IPC exist. Migration safety, process failure handling and reproducible clean setup need verification. |
| 2. Core interface | Partial | The existing composer, history and review screens work. The terminal layout is pending. |
| 3. Memory engine and ObjectGraph | Partial | Plain notes work. The parser and resolver pass fixture tests. The SQLite and delivery paths for .og are pending. |
| 4. Codex integration and permission system | Partial | A local App Server fixture exercises approvals and recovery. Live isolation and general grants are pending. |
| 5. Multi-agent orchestration | Partial | The ACP exercise supports two sessions, repair, conflict checks and handoff. General mission orchestration remains. |
| 6. Model gateway and free-tier provider integration | Pending | No model gateway, provider catalog or enforced free-tier route exists. |
| 7. Interactive Yggdrasil | Pending | No receipt-backed tree or synchronized Yggdrasil inspector exists. The React Flow team view serves a different purpose. |
| 8. Personal assistant and external tools | Partial | Offline digests, a local research reader, application grants and MCP comparison exist. Tool controls and broader personal workflows remain. |
| 9. Autonomous workflows | Pending | Scheduling, routines and a persistent inbox remain. |
| 10. Optimization, testing and distribution | Partial | Local tests and an early Linux package smoke run exist. Full release validation and performance targets remain. |

Implement one phase at a time. Run its exit checks and existing regressions. Document evidence and remaining limits in [STATUS](STATUS.md), commit tested changes on a focused branch and push without rewriting history. Use a pull request where available and honor branch protection. Stop at the phase boundary and wait for the user's instruction. Never buy access, publish, use live accounts or make external changes as part of an unattended test. Git synchronization is authorized.

## 1. Foundation

- [x] Maintain one strict TypeScript project with separate Electron main, preload, utility and React renderer builds. Keep core logic testable without Electron.
- [x] Keep a lockfile, Node version pin, ESLint, Prettier, Vitest, Playwright, sample notes and Linux build scripts. Ignore credentials, local profiles, databases, caches and distributions.
- [x] Store project state under OS app data with temporary test profiles. Keep one utility in charge of SQLite, file access and mission state.
- [x] Persist transitions and ordered events in one transaction. Record write intent before effect, verify artifact hashes, and require reconciliation after interruption.
- [x] Verify a clean locked install with the documented Node and npm versions. Separate the offline check from optional browser installation.
- [x] Verify foreign keys, WAL, FTS5 and schema upgrade behavior in Node and Electron. Reject unsupported versions and incomplete migration histories, roll back failed upgrades and preserve prior state.
- [x] Restrict renderer resources, navigation, permissions, new windows, IPC senders, argument shapes and results. Recheck trust after native dialogs.
- [x] Bound outstanding utility work. Handle invalid replies, stalled requests, crashes and shutdown without replaying effects or leaving outstanding promises.
- [x] Exercise an offline launch, an actual core restart and a full app restart. Check tracked files for credentials, generated output and profile records.

**Exit check** — A fresh install builds and passes static checks. An isolated desktop profile can index, preview, deny, stop, save, reopen and recover a digest. Failure tests cover migration rollback, IPC rejection and worker replacement. Record the host sandbox status explicitly.

## 2. Core interface

- [x] Preserve working mission history, folder attachment, approval, pause, stop, agent prompts, team graph, handoff, activity, memory and settings actions.
- [x] Replace the rail and chat composer with the reference's 48 px masthead, compact workspace, resizable dock, shortcut strip and real `relay >` entry. Keep Stop available at all sizes.
- [x] Build the pixel firefly and RELAY wordmark. Bundle Source Serif 4 and JetBrains Mono with licenses. Use matte charcoal, cream, sand, fired clay and warm gold. Reserve glow for verified Yggdrasil paths.
- [x] Link Missions, Agents, Memory and Tools. Show actual process state, task, elapsed time, measured usage, pending reviews, diffs and events. Use an em dash for unknown values.
- [x] Route ordinary goals, @mentions, attachments and slash commands through typed intents. Never interpret prompt text as shell input.
- [x] Support Ctrl+K, F1–F5, arrows, Enter, Escape, visible focus, keyboard equivalents, high contrast and reduced motion. Persist layout and filters per project. Use a drawer and tabbed dock below 1000 px.
- [x] Retain the authorized text list until graph delivery evidence is available. Show an honest empty state for missing providers, tasks and context.

**Exit check** — Run the current offline and agent flows from the redesigned shell. Check keyboard navigation, long logs and resizing at 1366 × 768, 1024 × 700 and narrow widths. Capture screenshots and fix clipping.

## 3. Memory engine and ObjectGraph

- [x] Index scoped Markdown and text with Chokidar, ignore rules, FTS5, hashes, line ranges and source revalidation. Preserve local edits, pinning, locking, exclusion markers, preview and approved exports.
- [x] Parse explicit and implicit nodes, preambles, typed blocks, attributes, headings, escapes, fences, terminators, reverse links, disjoint scopes and stale index rows. Preserve input text. Run `npm run test:og`.
- [x] Compute multi-source breadth-first closure and stable depth-first postorder. Respect depth, active requires links and visibility. Preserve warnings and policies and handle cycles and missing IDs.
- [x] Pin [ObjectGraph revision 2](https://arxiv.org/html/2604.27820v2) in a [compatibility matrix](OBJECTGRAPH.md). Document supported grammar, limits, disabled extensions and local diagnostics.
- [x] Extend the existing migrations for scoped document handles, variants, ordered blocks, normalized edges and revision-bound receipts. Prevent raw mixed-scope files from entering legacy search, comparison, preview or export.
- [x] Bind project, document, runtime, role, task and destination in Relay. Expose validated `search_index` and `resolve_context` operations. Filter before ranking, counting, caching or returning links. Recheck permissions and source revisions at dispatch and on source navigation.
- [x] Build a packet per recipient with the adjustable 2,000-token default, index and tool overhead, output reserve, budget conflicts and safe reuse. Compare adequate whole and selective views. Do not silently remove required evidence.
- [x] Distinguish retrieval, preview, dispatch, sent but unconfirmed, and confirmed delivery. Record scoped IDs, role, agent, mission, turn, reason, revision, measurement and acknowledgment without private text in permanent logs.
- [x] Invalidate dependent caches, summaries, receipts and projections after edits, role changes, revocation and forgetting. Prevent reimport after rebuild and restart. Add preference consent, typed relationships and provenance.

**Exit check** — Resolve the [playback fixture](../Relay-Codex-Kit/relay-briefs/playback.og) offline as a worker. Require timing-contract, audio-clock and seek-behavior exactly once in that order. Verify the backward-seek warning, reviewer isolation, stale revision and cache rejection, zero command execution, no source mutation and durable forgetting. Benchmark large and tiny documents with token estimates, offline tokenizer counts, index cost, latency, evidence recall and cache hits.

## 4. Codex integration and permission system

- [x] Exercise initialization, sessions, streamed messages, usage, fragmented replies, duplicate requests, interruption and recovery against a local Codex App Server fixture.
- [x] Deny unsupported provider tools and bind a local one-time file approval to a reviewed revision. Verify denied effects are absent.
- [x] Complete provider discovery, model selection, sign-in status and last-test information using supported protocols. The probe reports its own temporary profile. Live verification is pending.
- [x] Keep original, improved, per-agent, context and changes views. Support brief revisions, targeted regeneration, locked constraints, approval and correction invalidation.
- [x] Centralize Observe, Supervised and Autopilot policy. Enforce allow, ask and deny for tools, projects, workers, delegates, paths, domains, commands, destinations and actions. Make explicit denial final.
- [x] Support one-use, task, expiring and saved grants. Require fresh review for sensitive actions. Recheck revocation immediately before dispatch, stop owned process groups and reconcile uncertain effects.
- [x] Enforce isolation before allowing provider-native tools. The metadata probe uses a session-only profile and accepts no credentials. Native turns are blocked. Redact recognizable secrets from logs, previews and exports.

**Exit check** — Edit a scoped prompt, reject one action, grant another, mutate parameters, revoke mid-run and test a delegated request. Interrupt and restore without replay. Verify disk effects and absence of private markers. Separate fixture and authorized live results.

## 5. Multi-agent orchestration

- [x] Exercise ACP protocol sessions for OpenCode and Antigravity profiles, one or two active workers, dependency checks, separate directories and a review/repair loop.
- [x] Preserve the OrpheTune timing contract, failing-then-passing backward-seek test, layout hash, conflict preservation and checkpoint recovery tests.
- [x] Generalize the fixture scheduler to validated mission graphs, task leases, explicit states, cancellation, retries, two default repair rounds, time, call and token limits and checkpoint handoff.
- [x] Offer Auto, Solo, Pair, Parallel and Council. Select the smallest permitted route, constrain total active agents including the lead, reject recursive spawning and prevent message loops.
- [x] Support directed messages, questions, blockers, mentions, review requests and artifact links with unique IDs and delivery state. Preserve unaffected work after corrections.
- [x] Add isolated copies, selective integration diffs, combined tests, revision checks, authorized apply and protected rollback for new files. Existing files remain protected. Worktrees alone cannot enforce permissions.
- [x] Negotiate each ACP fixture independently, constrain replacements to identical local permissions and reject new external destinations.
- [ ] Live follow-up requiring authorization and enforceable isolation. Negotiate each installed ACP runtime separately and confirm new destinations before sending data. See the [coverage matrix](TEAM-REVIEW.md).

**Exit check** — Reproduce the OrpheTune scenario end to end with two sessions on one runtime and mixed profiles. Verify conflict safety, reassignment, message routing, limits, evidence after restart and actual coverage per connector.

## 6. Model gateway and free-tier provider integration

- [x] Define a provider-neutral model-only interface separate from agent sessions. Normalize models, capabilities, usage, errors and cancellation.
- [x] Discover eligible free-tier providers through official APIs and document model availability, limits, account prerequisites and data handling. Never assume free quota or included credits.
- [x] Require explicit destination and credential authorization. Enforce local-only and no-spend preferences. Block paid fallback and unsupported hard cost caps.
- [x] Support streaming, timeout, quota exhaustion, retries for safe reads, manual provider override and reassignment with a fresh scoped packet.
- [x] Expose submitted token estimates, provider-reported counts and unavailable figures separately. Route through the same permission broker and receipt contracts.
- [x] Launch and manage new installed Codex and OpenCode sessions under isolated Linux namespaces. Show real session IDs, status and selected models, with independent stop controls. Signed-in work and provider-native actions remain blocked.

**Exit check** — Exercise missing credentials, zero quota, rate limiting, cancellation, provider switch and prohibited fallback with deterministic transports. Run live checks only with authorization and record exact limits.

### Agent provider extension

- [x] Verify [Antigravity metadata](ANTIGRAVITY.md), isolated refusal, routing, reviewed context, annotations, fallback and streaming via test transports.
- [ ] Confirm dedicated sign-in and separately authorized quota-only live requests. Keep native tools blocked.

## 7. Interactive Yggdrasil

- [x] Build the reference's responsive 72/28 canvas and inspector split, project breadcrumb, search, zoom, fit, synchronized terminal tree, token meter and low-memory List mode.
- [x] Use stable IDs for deterministic Canvas 2D geometry, tapered ivory fibers and accessible DOM labels. Handle collision, clustering, duplicate names and non-tree links. Keep React Flow for team tasks.
- [x] Draw only authorized nodes. Distinguish a focus ring, dashed preview, unconfirmed dispatch and coral glow for confirmed receipt IDs. Connecting paths cannot imply ancestor delivery.
- [x] Select a process or turn to show its actual context and reasons, direct versus required status, source lines and freshness. Recheck access before opening source. Clear revoked or obsolete context in both views.
- [x] Cache layout, redraw changed layers only, stop hidden work and honor reduced motion. Retain project view preferences.
- [x] Add the supplied Ember V3 companion only while minimized. Verify Perch, Roam, Off, saved settings, fixed activity messages, transparency, click-through, restoration and teardown in development and packaged Electron on a private X11 desktop.

**Exit check** — In Playwright switch agents, roles and turns, inspect and revoke access, test empty and stale views, and prove no unconfirmed node glows. Benchmark 1,000 nodes, resize and long logs. Compare both specified desktop captures to the reference.

## 8. Personal assistant and external tools

- [x] Complete the deterministic no-network digest path independently of Git, credentials or an AI runtime.
- [x] Test a static local report, request counts after form denial, a previously approved test executable and in-process MCP comparison.
- [x] Connect the governed tools to the terminal. Support selected documents, PNG screenshots, reviewed links, Calculator and two fixed counting scripts with typed effects and verification.
- [x] Expand isolated reading to reviewed origins and cited snapshots. Check private addresses and block redirects, new tabs, downloads, uploads and submissions. Pause tool automation during manual snapshot review and keep drafts out of storage.
- [x] Review the in-process MCP comparison registration and both note revisions. Preserve provenance and verification outcomes in the result.
- [x] Route tool transitions through the existing Ember activity codes. Keep decisions inside Relay and pass no tool content to the overlay.
- [x] Document the [individual grants, limits and initial checks for optional connectors](TOOLS-REVIEW.md#optional-connectors-after-the-daily-use-milestone). Their implementation follows M5.

**Exit check** — Produce a cited report from a disposable site, reject a prepared submission and verify zero requests to the target. Launch a reviewed application without a model call. Verify denied scripts and tools have no effect.

## 9. Autonomous workflows

- [x] Add a SQLite schedule queue with time zones, next run, last result, pause, missed-run behavior and idempotent occurrence keys.
- [x] Support reminders, OS notifications, routines, reusable workflows, saved teams and a persisted review inbox. State when Relay must be running.
- [x] Connect actual scheduled task outcomes to Ember and avoid duplicate alerts when notifications are enabled.
- [x] Enforce limits, cancellation and consent at execution time. Queue sensitive actions for review even if a routine was previously approved.
- [x] Recover after crashes between intent and acknowledgment. Reconcile uncertain external actions before retrying. Preserve evidence and completion history.

**Exit check passed offline.** Restart across missed and repeated occurrences, test daylight-saving transitions and duplicate prevention, then revoke permissions and verify the next run is blocked. The [workflow review](WORKFLOWS-REVIEW.md) covers the real SQLite, Electron and minimized Ember paths and the simulated OS receipt.

## 10. Optimization, testing and distribution

- [x] Maintain Vitest and Electron regression suites, temporary profiles and an initial Linux AppImage build path. Retain early fixture measurements as historical evidence.
- [x] Measure first and repeat profile startup, idle and sampled two-worker peak memory, disk use, indexing, packet delivery, long feeds and Yggdrasil frame time on documented hardware. Distinguish live and fixture results.
- [x] Verify Linux title bar controls through real mouse clicks on a private X11 desktop, including Ember on minimize and teardown on restore.
- [x] Verify the [optional XWayland launcher](EMBER-REVIEW.md#ubuntu-xwayland-shortcut) with Perch, Roam and restore on Ubuntu GNOME.
- [x] Check installed [Antigravity ACP](ADAPTERS.md) in a disposable profile. Keep authenticated sessions pending enforceable isolation.
- [x] Verify the sandboxed Ember lifecycle, display resize at a fixed 125% scale and Chromium private footprint on a [private X11 display](HOST-VERIFICATION.md#packaging-and-display-checks).
- [ ] Repeat Ember checks under native composited Ubuntu Xorg with the normal sandbox, multi-monitor and scaling changes, real minimize and restore, and sustained CPU and private-memory measurements on an 8 GB laptop.
- [x] Profile rendering and indexing, bound caches, batch stream updates, shut down idle workers and offer safe cleanup and single-worker operation.
- [x] Run accessibility, high contrast, reduced motion, keyboard, resize, failure recovery, authority, no-network and missing-runtime regressions. Preserve screenshots and measured benchmarks.
- [x] Build the Linux alpha AppImage with original icons and licenses, verify clean-profile launch and repeat SQLite, FTS5, permissions, digest and restart checks inside the extracted runtime.
- [x] Update setup, architecture, adapters, permission limitations, compatibility, performance evidence and release notes.
- [x] Consolidate all branch history on main and repeat the offline suite, benchmarks and packaging from a clean checkout. See [exact revision, artifact and results](FINAL-VERIFICATION.md).
- [ ] Verify the mounted AppImage with the default Chromium sandbox on a compatible host. Use a semantic release tag only for a verified stable release.

**Exit check** — A clean checkout reproduces the build and acceptance suite. The packaged application runs offline without a control port or credentials. Report the exact branch, commit, synchronization state, tool versions, remaining limitations and tested artifact identity.

## RELAY Core and production cleanup

- [x] Default to [conversation](RELAY-CORE.md), with local history, search, preferences, edited previews, selective graph context and explicit mission conversion.
- [x] Share discovered models, usage, streaming and cancellation across conversations and text tasks. Verify switching and fallback review while background work continues.
- [x] Isolate test inputs, simulated providers and rehearsal controls. Verify fresh and reopened blank profiles.
- [x] Include all branch histories on main, repeat acceptance from the [clean alpha.4 checkout](CORE-VERIFICATION.md) and verify the desktop shortcut with temporary profiles.
- [x] Keep [personal chat](RELAY-CORE.md#conversation) across project switches. Require explicit project chat for project history and automatic graph context. Check separate model access, repeat approvals, streaming, revocation, empty profiles and restart.
- [x] Integrate all branches before final testing. Repeat the full offline suite and [alpha.5 package checks](ALPHA5-VERIFICATION.md) on a clean main checkout. Record sustained sandboxed private X11 results separately from native acceptance.
- [x] Verify dedicated [Antigravity sign-in](ANTIGRAVITY.md#setup) across isolated processes and read model and quota metadata.
- [x] Keep [Antigravity 1.6.1](ANTIGRAVITY.md#verified-surface) preview-only and check the tool list before releasing prompt text. Verify a restricted primary can yield a new fallback preview without a send.
- [ ] Verify a live Antigravity reply only with a compatible CLI and fresh authorization. The diagnostic identified enabled tools. Keep native Codex and OpenCode turns blocked until isolation enforces the same policy.
- [ ] Finish Phase 10 host acceptance above before a stable tag. Use high effort for isolation and native checks.

## Optional work after M5

- [ ] After core daily-use checks, stage optional calendars, draft email, storage, local inference, voice and selected-window interaction behind explicit grants. Document capabilities, tests and limits individually. See the [connector checklist](TOOLS-REVIEW.md#optional-connectors-after-the-daily-use-milestone).
