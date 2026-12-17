# Relay | Codex implementation brief

**Build Relay in this repository.** Act as lead engineer and product designer. Read this file, applicable repository instructions, Git status and any existing `docs/STATUS.md`. Inspect the available tools, state a short plan, then implement and test the first incomplete milestone immediately. Continue in order while you can make progress. Keep the app runnable. Preserve existing work and ask only about decisions that materially affect scope, cost, data access or irreversible actions.

## 1. Product contract

Relay is a local-first personal desktop assistant for one user on Ubuntu, 8 GB RAM, 1366 × 768. I give it a goal in ordinary language. It chooses a direct tool, a single agent or a cooperating team, shows the plan and prompts, works within my permissions, verifies the outcome and returns one result. I can interrupt, redirect, take over or switch agents without starting over.

- **Personal first.** Files, notes, web research, apps, reminders and routines must work independently of coding projects. Git is optional.
- **One owner of state.** Relay owns missions, decisions, artifacts, evidence and permissions. The lead AI is replaceable. Agents propose actions. Relay enforces the user’s grants before dispatch.
- **Use the smallest sufficient route.** Prefer a reliable direct operation over an AI call. Use a team when independent work or review is valuable. Optimize for verified completion, privacy, latency and cost, in that order. Allow manual overrides.
- **Show reality.** Surface missing tools, unsupported controls, unavailable usage figures and unverified work. Never simulate a live connection or report an agent's claim as proof.

## 2. Engineering stack

In an empty folder, scaffold the app in place with this stack. Preserve compatible existing choices in a populated repo and record deviations. Use one TypeScript project with separate build targets. Select mutually compatible stable releases, record tested versions, pin the toolchain in the project and include the lockfile. Do not issue a Git commit or push unless requested. Add dependencies when their milestone needs them.

| Layer | Decision |
|---|---|
| Runtime and build | Node.js 24 LTS for development, npm with `package-lock.json`, strict TypeScript, Electron, electron-vite, Vite, React and React DOM |
| UI | CSS Modules and design tokens, Zustand for transient view state, Radix primitives, Lucide, React Flow (`@xyflow/react`) for the team graph, TanStack Virtual for long feeds |
| Desktop | Electron main, sandboxed renderer, narrow preload bridge, one supervised `utilityProcess` for orchestration. Zod schemas at every boundary |
| Data and search | SQLite via `node:sqlite` in the utility process, versioned SQL migrations, foreign keys, WAL, FTS5, SHA-256 content hashes, Chokidar and ignore rules for incremental indexing |
| Agent connections | Node `child_process.spawn` with argument arrays and `shell: false`. Codex App Server over stdio. Official TypeScript ACP SDK (`@agentclientprotocol/sdk`) for OpenCode and Antigravity. official Model Context Protocol (MCP) TypeScript SDK for optional tools |
| Work and web | Git CLI, isolated task directories, Playwright Chromium on demand, local filesystem APIs, OS notifications, Luxon for time zones, a persisted SQLite schedule queue |
| Quality and packaging | ESLint, Prettier, Vitest, React Testing Library, Playwright Test for Electron and browser flows, electron-builder for Linux AppImage |

Check SQLite and FTS5 **inside the target Electron runtime** as well as Node. Repeat the search test after packaging. Select a compatible supported Electron build. If necessary, use `better-sqlite3` behind the same repository interface, rebuild for Electron and test the packaged app. Use one driver per build. No required cloud backend, local LLM download, external vector database, Docker or public control port.

### Code boundaries

- `src/main` owns windows, app lifecycle, OS dialogs, secure storage and utility process supervision. `src/preload` exposes named operations only. Validate IPC sender, arguments and results. Keep context isolation and sandboxing on, Node integration off, CSP restrictive. Block arbitrary navigation and raw IPC, filesystem or shell access from the renderer.
- `src/renderer` displays state and submits user intents. `src/shared` holds schemas, IDs, events and error types. `src/core` owns planning, policy, scheduling, memory, persistence, adapters, tools, workspace operations and verification. Keep pure logic independent of Electron for tests.
- `migrations/`, `tests/fixtures/`, `tests/e2e/` and `docs/` hold the database history, deterministic samples, user flows and project documentation. Use OS app-data storage, with a temporary root for tests.
- For each transition, store mission state and its event in one transaction. Use unique event IDs and per-mission sequence numbers. Keep large artifacts on disk with scoped references, hashes and provenance. The UI rebuilds from a snapshot plus later events. Keep sensitive content in removable records, separate from audit metadata. Persist projects, missions, brief versions, steps and dependencies, sessions, messages, tool requests, grants, artifacts, checkpoints, checks, usage, memory and schedules as each feature lands.

## 3. Build in this order

Each milestone ends with a runnable, tested user flow. Never defer basic authorization, cancellation or error handling until a later milestone. Keep a small status table with completed controls, evidence, untested paths, blockers and next step. Continue independent work when a dependency is unavailable.

| Stage | Implement | Exit check |
|---|---|---|
| M1 · Offline assistant | Desktop shell, composer, folder picker, SQLite, memory tree, scoped search, context preview, supervised file output, history and Stop | With no Git repo, API key or network, ask “Find the playback decisions in these notes and save a digest.” Preview exact excerpts, approve a new Markdown file, reopen it, verify source links and recover the mission after restart. Label this deterministic, extractive mode. |
| M2 · First agent | Codex adapter, connections UI, editable prompt builder, streamed events, approval queue, usage, interruption and recovery | Start a scoped task, edit a prompt, deny one action, approve another, interrupt and restore the run. Prove the denied action never ran. |
| M3 · Team | ACP adapter with separate OpenCode and Antigravity profiles, lead and workers, shared room, dependencies, task map, isolated changes, review, handoff and integration | Complete the team scenario in §9. Support two sessions on one compatible runtime as well as mixed providers. Track live coverage per connector. |
| M4 · General tools | Isolated browser, research with citations, app launch, file comparison, documents, approved scripts, MCP tool registration and manual takeover | A local test site yields a sourced report. Reject a form submission and prove no request was sent. Open a previously approved application without a model call. |
| M5 · Daily use | Routines, reminders, inbox, saved teams, workflow templates, memory maintenance, accessibility, resource controls and Linux packaging | Test restart across a missed schedule, prevent duplicate effects, then launch the packaged app in a clean profile and repeat M1. |

After M5, add optional connectors for calendars, email drafts, cloud storage, local inference, voice input and supervised desktop interaction. Use supported APIs and explicit account, microphone or selected-window access. Document each connector's capabilities, limits and tests. Never expose unfinished controls as working features.

## 4. Memory tree and token economy

Build this into M1. Keep the interface inspectable as agents are added.

    Assistant
    ├── Approved preferences
    ├── Personal routines
    ├── Projects
    │   └── OrpheTune
    │       └── Playback
    │           └── Synced lyrics
    │               ├── Decision · timestamps in milliseconds
    │               ├── Source · parser symbol and revision
    │               └── Evidence · backward-seek test
    └── Temporary mission notes

1. **Index once.** For approved folders, begin with Markdown and plain text. Chunk by heading and line range. Add code symbols and web evidence as needed. Skip secrets, ignored paths, binaries, dependencies and build output. Resolve paths inside granted roots, including symlinks. Reconcile changes at launch and on file events.
2. **Represent knowledge.** Each node has an ID, parent, kind, scope, access rules, short summary, source locator, revision/hash, provenance, trust level, timestamp and optional expiry. Use typed links for dependencies, conflicts, replacements and verification. Keep agent suggestions and outside content separate from user instructions. Require consent to save personal preferences.
3. **Retrieve narrowly.** Check project, agent, task and outbound destination permissions before search, ranking or cache use. Start with a compact index. Rank FTS5 matches by relevance, path, freshness and source quality. Expand matching branches only. Fetch exact evidence before edits. Expose scoped search, expand and fetch operations.
4. **Build one packet per recipient.** Pin the goal, latest correction, locked requirements and applicable constraints. Reserve space for tools and output. Default to **2,000 retrieved-memory tokens per worker per turn**, adjustable within the model limit. Deduplicate by hash. Trim low-value history first. If essentials cannot fit, split the task or report the constraint. Use provider tokenization if available and label estimates. Separate Relay's submitted context from provider-reported usage.
5. **Reuse safely.** Coalesce identical authorized reads by scope, destination, identity, source version and freshness. Revalidate sources before dispatch. Invalidate changed chunks, dependent summaries and cache entries. Never cache a write as a read. Accumulate compact decisions and checkpoints instead of forwarding whole transcripts.
6. **Give me control.** Provide tree search, source preview, “Why included?”, packet size, cache hits and a budget slider. Support edit, pin, lock, export, forget and rebuild. Forgetting removes related local content from derived summaries, indexes, cached packets and future retrieval. Prevent reimport with a content-free exclusion marker until I reverse it. Clarify limits for original files and provider-held history.

## 5. Prompts, adapters and collaboration

**Prompt editor.** Preserve the original request. For AI work, have the selected lead turn it into an editable brief and generate role-specific instructions. Keep simple direct actions on the local path. Show Original, Improved, Per-agent, Context and Changes. Validate a structured brief containing goal, assumptions, locked constraints, deliverables, dependencies, owners, budgets, tools and checks. Use a labeled local template without a planner. Allow targeted regeneration, revision comparison, manual edits and plan approval. Show exactly what Relay sends to each destination with secrets redacted. Never claim access to hidden provider reasoning. A material correction cancels superseded work, invalidates dependent checks and preserves unaffected results.

The first planning handoff should be concrete. For “Add offline lyrics and leave the layout alone,” pin “offline” and “unchanged layout,” assign parser and display tasks with one timing contract, and require an offline playback check plus a layout comparison. If I later say “stop after testing,” invalidate any pending apply step.

**Connections.** Distinguish runtime, model, role and session. Implement a common adapter contract for discovery, capabilities, authentication status, session start/resume, streamed turns, approvals, interrupt, artifacts, usage and shutdown. Mark unsupported features explicitly. Probe installed versions and use current official schemas. Model the adapter operations as `probe`, `open`, `runTurn` (async event stream), `respondToApproval`, `interrupt` and `close` with typed results. Resolve executables from reviewed locations and keep stderr separate from protocol traffic.

| Runtime | Integration |
|---|---|
| [Codex](https://developers.openai.com/codex/app-server/) | Launch `codex app-server` over stdio. Implement initialization, threads, turns, events, server requests, approval responses and interruption. Validate against the installed protocol version. |
| [OpenCode](https://opencode.ai/docs/cli/acp/) and [Antigravity](https://antigravity.google/docs/cli/acp/) | Launch `opencode acp` or `agy acp`. Share an [ACP client](https://github.com/agentclientprotocol/typescript-sdk), negotiate each runtime's capabilities separately, handle updates, permission requests, cancellation and supported session recovery. |
| Additional agents and tools | Allow reviewed ACP profiles and documented custom adapters. Keep model-only APIs separate from agent sessions. Register MCP tools through the same policy checks as native tools. |

Use each provider's supported sign-in. Show executable path, version, authentication status when known and last connection test. Never scrape credentials or assume included API credits. Handle malformed and fragmented frames, timeouts, duplicate events, quota exhaustion and process death. Live tests require authorization. Without a runtime or account, run deterministic protocol fixtures against the real adapter and label live verification pending.

**Execution loop.** Convert the brief into a validated acyclic task graph. A deterministic scheduler owns transitions, dependencies, task leases, limits and retries. Reject cyclic plans, missing prerequisites and conflicting writer assignments before dispatch. Persist queued, ready, running, waiting, paused, verifying, succeeded, blocked, failed and cancelled states. Show pause requested until execution actually stops. On restart, reconcile interrupted tasks before resuming. Never repeat a potentially completed external action without checking its outcome.

- Offer Auto, Solo, Pair, Parallel and Council. Auto filters by permissions, capability and availability before considering cost, speed and prior verified results. Council compares independent proposals using one rubric. Agree on shared interfaces before parallel edits.
- Give agents a shared room, directed messages, @mentions, artifact links, questions, blockers and review requests. Route only relevant messages. Record sender, recipients, task, unique ID and delivery state. Queue updates until the next supported turn boundary. Validate structured responses before acting on them.
- Default to **two active agents total**, including a busy lead. Offer single-worker mode. Queue excess tasks. Default to two repair rounds and one retry for transient, safe-to-repeat failures. Enforce configurable time, call and token ceilings. If a strict monetary cap cannot be enforced, require a different route or user decision. Prevent recursive spawning and message loops.
- On failure or reassignment, checkpoint the goal, decisions, patch, evidence, failed attempts and next step. Start an eligible replacement with the same or narrower access. Confirm any new data destination first. Never rely on hidden session state transferring between providers.

## 6. Permission and recovery rules

Keep plan review, team size and execution permissions independent. Default to **Supervised**. Observe permits approved reads. Supervised asks before changes. Autopilot executes only explicitly preauthorized actions. Apply Allow, Ask or Deny to project, worker, tool, path, executable, domain, data destination and action. Default unknown requests to Ask, unresolved authorization to blocked, and explicit denial to final.

- The user sets maximum rights. The lead can narrow, delegate or revoke within that ceiling. Recheck both the original requester and delegate immediately before execution. Files, webpages, prompts, memories and agent messages never grant authority.
- Show requester, reason, exact action, target, arguments or diff, outbound data and expiry. Bind approval to the reviewed scope and input revision. Support once, task, time-limited and explicitly saved project grants. Invalidate stale approvals. Require fresh review by default for sending, submitting, spending, installs, destructive actions, pushes and deployments.
- Route effects through a policy broker. Use restricted provider settings and OS isolation as required. A worktree separates edits and provides no security boundary. If native agent tools can bypass a required restriction, block that route. Local-only mode must exclude uncontrolled network routes.
- On Stop or revocation, block new actions, cancel pending work, interrupt affected processes, terminate owned descendants as needed and report irreversible or uncertain effects. Record intent before external writes and outcome afterward. Use idempotency keys where supported.
- Use a minimal process environment, supported provider auth and secure OS-backed storage for app secrets. If secure storage is unavailable, use session-only credentials. Redact sensitive logs and exports. Keep telemetry off. During development, do not spend money, submit external actions, test live accounts, change system settings or publish without authorization. Local project installs and tests are expected.

## 7. Workspace, browser and daily operations

- **Files and code.** Preserve dirty work. Snapshot the approved base. Give each writer a separate worktree or copy. Combine patches in a disposable integration workspace. Show conflicts and selective diffs. Test the combined result, recheck the target revision and apply only authorized changes. Offer rollback only for Relay-owned edits that have not since changed.
- **Browser.** The lead or delegated agent can use the same governed Playwright tools. Use fresh contexts, configured search, extraction, navigation, downloads, form preparation and local app testing. Check redirects, new tabs, uploads and private network targets. Show snapshots, origin, timestamps, citations and action outcomes. On manual takeover pause automation and recording, including credential entry and MFA, until explicit return. Never borrow personal browser profiles.
- **Personal tools.** Register typed inputs, outputs, permissions, side effects, cancellation and verification for each capability. Support selected files, folders, screenshots, links, local apps and approved scripts. Use a persisted inbox and reusable routines with time zone, next run, pause, last result and explicit missed-run rules. State when Relay must be running. Queue sensitive steps for review.
- **Final result.** Check each acceptance criterion against a command, interaction, reopened artifact or cited source. Label pass, fail, blocked or unverified. Show the deliverable first, then changes, evidence, usage, unresolved issues and recovery options.

## 8. Interface

Design a technical desktop console with a distinctive mark of two signal paths meeting at one node. Use graphite `#0B0E12`, slate `#141920`, borders `#29313B`, off-white text and mint `#63F5C2`. Reserve violet for review, amber for approvals and red for failures or destructive actions. Bundle Inter and JetBrains Mono locally with their licenses.

- Home opens directly to a natural-language composer, attachments, recent work and pending decisions. A first-time user can type a goal, choose a folder or connect an agent immediately.
- Use a collapsible left rail for missions, agents, memory, routines and settings. The top bar shows project, mode, usage, approvals, Pause and Stop. Keep the composer available during runs.
- Center tabs are Thread, Team, Tasks and Changes. The team map uses a subtle dot grid with the lead above the workers. It shows actual assignments, dependencies and message transfers. Select a node for the right inspector with prompts, included memory, permissions, evidence and reassignment. Animate only real events. Include zoom, fit and an accessible list view.
- Use a collapsible activity drawer for command output and tests. Support Ctrl+K, keyboard navigation, visible focus, reduced motion, high contrast and narrow single-pane layouts. Virtualize long feeds, batch stream updates and shut down idle workers. Offer disk usage and safe cleanup. Avoid decorative metrics and nonfunctional buttons.

## 9. Verification and handoff

Define npm scripts for `dev`, `typecheck`, `lint`, `test`, `test:e2e`, `build` and `dist:linux`. Document a clean `npm ci` setup, browser prerequisites and exact commands. Use temporary profiles and disposable repositories. Normal tests run without API keys or paid calls.

Run each stage's exit check plus these regression tests.

1. **Memory.** Index 100 unrelated files, two relevant sources, one decision, a stale note and a forbidden marker in a different project. Verify relevant excerpts fit the chosen budget and unrelated, stale and unauthorized content stays out. Edit one source, confirm refresh, repeat to verify reuse, forget the decision and check again after restart. Report packet size versus the authorized full-fixture baseline, with estimates labeled.
2. **Team.** In a disposable OrpheTune sample, add offline synced lyrics without changing layout. Two workers exchange a millisecond timing contract and build parser and display separately. Seed a backward-seek regression. The reviewer must reproduce it, request repair and rerun a real failing-then-passing test on the integrated code. Confirm evidence survives restart.
3. **Recovery.** Interrupt one worker after a checkpoint. Reassign without repeating completed effects. Inject a conflict and verify the original workspace stays intact. Simulate a crash after an external request but before acknowledgment. Require reconciliation.
4. **Authority.** Deny a write, grant one precise action, change its arguments, revoke access mid-run and test a delegated request. Confirm denied operations have no side effects. Verify untrusted content cannot authorize actions or leak a private marker.
5. **Desktop.** Inspect the rendered app at 1366 × 768 and narrow widths. Test missing providers, long logs, keyboard-only use, packaging and offline launch. Measure startup, idle and two-worker peak memory and disk use where possible. Record hardware and distinguish fixture measurements from live runs.

Deliver working source, lockfile, README, sample workspace, migrations, automated tests, architecture and adapter notes, permission limitations, memory design and Linux build. Report exact commands and outcomes, what ran live, what used fixtures, what remains and the next executable step. Keep `docs/STATUS.md` current so a new Codex session can continue without replaying the entire conversation.

**Start building now. Verify the first incomplete milestone, then continue.**
