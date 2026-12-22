# Relay architecture

## RELAY Core

[Core](RELAY-CORE.md) is the landing view. Its worker-owned conversation service stores workspace history and preferences in SQLite and compiles bounded history with authorized ObjectGraph packets. The renderer can propose a digest, delegate text or open tools. Only reviewed operations can start work. An adapter supplies text and reported usage. Its output has no execution authority. Switching models invalidates outstanding previews and leaves active tasks with their original providers.

Production and ordinary development use the same restricted bridge. The acceptance build in a separate output directory enables the protocol exercises discussed below. Fixture sessions, team rehearsals, echo requests and team routines in earlier reviews describe automated tests. The installed Team view uses reviewed provider requests. No profile is seeded from the test tree.

The conversation service uses the local history by default. A project attachment is valid only for the selected folder. A switch drops project jobs and attachment, but keeps an active personal reply. Search, summaries, edits and completed replies use the conversation key. The global settings record holds instructions, preferences and model choices. Existing project settings stay readable until revocation. Automatic graph retrieval needs an explicit project chat.

Desktop review and worker dispatch both use the [connection check](../src/shared/delegation.ts). Personal access covers an explicitly requested personal catalog and identified personal reply turns. Agent tasks and project chat require the workspace gateway. The worker rechecks the selected chat before editing or compiling a message. Personal replies also respect blocks in the local scope while another workspace is active.

## Desktop boundary

Electron main owns the window, native dialogs and one supervised utility process. Built pages load at `relay://app/index.html` in an in-memory session. A [custom protocol](https://www.electronjs.org/docs/latest/api/protocol) serves the entry page and named build assets. Response headers restrict scripts and block renderer connections. The development server is restricted to its exact loopback origin. Packaged builds ignore the development URL.

The [sandboxed renderer](https://www.electronjs.org/docs/latest/tutorial/sandbox) runs with context isolation and no Node integration. Main denies popups, page-initiated navigation, webviews, downloads and browser permission requests. The preload exposes one method per declared operation. Zod checks arguments and returned snapshots. Main validates the sending window, top frame, entry URL and navigation generation again after native dialogs. A selection from a previous document cannot grant a new page access.

The supervisor matches replies to random request IDs. It limits outstanding requests to 32 with one additional slot for cancellation or revocation. The standard timeout is 120 seconds. Stop, revoke, team stop and agent interrupt have a five-second limit. If the utility exits, stalls or replies with a malformed envelope, waiting callers receive errors. A new request may start a replacement only after the old process exits. The supervisor never replays a request.

## Runtime and storage limits

The desktop disables spellcheck for fresh sessions. A local dictionary URL outside the allowed asset paths prevents a fallback Chromium download. The [standalone check](../scripts/check-offline.mjs) inspects Chromium events and samples sockets before Playwright opens its test connections.

The Team panel loads on demand. While work runs, a visible window asks for a validated runtime batch every 400 ms, or every two seconds with only CLI sessions active. Hidden windows stop polling. Each batch carries the project, agent, CLI, team, gateway and permission state. Sources and mission history stay out of these replies. The renderer discards replies for other projects.

Scans read revision metadata and reuse prepared chunk statements. [Read caches](../src/core/memory/cache.ts) evict least recently used entries. Note results have limits of 32 entries and 2 MiB of encoded values. Four graph views can each retain eight packets up to 512 KiB combined per view. These budgets exclude JavaScript object overhead. Eviction never grants delivery. A cache reset clears derived previews and asks SQLite to checkpoint its WAL and release unused memory. A busy journal can remain until another checkpoint.

The single-worker preference constrains team scheduling, including saved plans. It leaves existing grants, dependencies and already running children alone.

## Scheduled work

The [workflow queue](../src/core/workflows.ts) lives in the utility process. The [worker](../src/core/worker.ts) serializes its timer with workspace, permission and inbox commands. No renderer polling is required. While schedules are active the timer checks the clock at least every 30 seconds when the worker is available. It disarms with no active work. [Luxon](../licenses/Luxon.txt) resolves civil dates independently of the host time zone.

[Migration 011](../migrations/011.sql) commits the next run, remaining budget, unique occurrence and transition evidence together. Main grants the exact saved template after a native review. A project grant is bound to the template revision and routine ID. The queue checks it again before dispatch. Team plans wait for individual decisions and use the existing reviewed team process. Revoking a folder purges its templates, occurrences and event rows.

Only the worker can ask main for a desktop alert. A UUID and review flag select a fixed message. The returned receipt goes directly to the same worker. The [validated preload](../src/preload/index.ts) exposes workspace updates and user actions. It cannot forge notification receipts.

## Minimized desktop companion

Main attaches the [Ember controller](../Ember-Terminal-v3/ember-companion/index.cjs) once to the main window after readiness. It starts disabled until the utility returns the stored settings, defaulting to Perch. A Linux X11 session with DISPLAY and no Wayland display is required. The controller owns one unfocused, click-through transparent window along the lower work area while minimized. Restore, Off and teardown destroy that window. Closing Relay detaches listeners and exits.

The utility sends one validated [activity code](../src/shared/companion.ts) on real transitions. Main also signals native approval dialogs. Ember maps these codes to fixed text. Its local sandboxed page has a receive-only preload separate from Relay's IPC bridge. The main UI pauses status polling when hidden. Neither prompts nor tool arguments enter the overlay. See [verification and limits](EMBER-REVIEW.md).

## Storage

The utility serializes work, observes changes through Chokidar and owns `relay.sqlite` in Electron's OS user-data directory. The database and journals must be regular files owned by the current user. Relay rejects symlinks and files with multiple hard links. New databases use mode 0600. Startup checks the Relay application ID or legacy schema, rejects newer versions and requires consecutive SQL filenames. Pending migrations run in one transaction with foreign key and FTS5 checks before commit. SQLite uses WAL, full synchronization and secure deletion. Interrupted write and tool intents become uncertain on startup.

Mission transitions and sequenced events commit together. A snapshot includes the current event history. The renderer uses Zustand for view navigation, Radix for destructive confirmations and a virtual list for long history and note lists.

## Memory

Each granted directory has a canonical path and device/inode identity. The Linux reader walks open directory descriptors, skips symlinks, hard links, hidden files, common outputs, ignored paths, binary notes and recognizable secrets. Secret detection is heuristic. Only grant folders appropriate for local storage. Limits are 1 MiB per file, 64 MiB and 10,000 notes per folder. Content is stored locally in plaintext. There is no telemetry.

Each source carries project scope, relative location, revision, time, summary and pin/lock controls. The tree derives directories from source paths. Source bodies are untrusted. The FTS index stores heading and line chunks. A scan checks hashes, rewrites changed rows and invalidates the local packet cache. Reconciliation currently reads the eligible folder on each search and before effects. Large trees will cost more I/O. Ranking prioritizes pins, FTS weights and freshness. Archive directories, stale filenames and stale status markers are filtered heuristically. The token estimate uses four UTF-8 bytes per token. Only excerpt bodies count toward this local retrieval limit.

Forget removes the selected path's index, dependent mission content and cache entries. A scoped path hash prevents automatic reimport until restored. A copy at another path can still be indexed. Local deletion cannot remove originals, independent exports, external provider records, OS backups or guarantee forensic erasure. User-edited summaries are local annotations. Lock protects annotations from refresh and editing.

### ObjectGraph

The same scan separates graph sources before note indexing. A native folder pick grants local graph indexing. A separate native dialog permits temporary reviewer access for a specific document revision. Migration 006 stores role variants and their typed edges, ordered evidence, receipts and exclusion markers. A watcher change sends only the invalidated project ID through the supervised preload subscription. The Memory view discards stale text and requests a fresh snapshot.

The [ObjectGraph contract](OBJECTGRAPH.md) describes the two host operations, fixed local recipient, full-frame tokenizer, opt-in disclosure settings, change handling and unsupported features. Relay Core sends a single serialized packet to a local reader over a MessageChannel. The reader has no document handles, database connection or tool interface. It shares the utility process and is trusted application code. This transport does not isolate arbitrary executables.

## Authority and recovery

Digest approvals are single-use, expire after 15 minutes and bind a project, mission, sequence and content hash. Only an automatically named new digest can be created. The broker checks source hashes, records intent and uses exclusive creation with mode 0600. It syncs and reopens the file and rechecks source revisions before recording verification. Line fragments in links depend on viewer support. A crash after intent is uncertain. Reconcile checks the existing file without writing. Stop cannot undo a completed disk operation. There is no protection against a hostile local account with access to the profile.

Migration 007 adds permissions, saved brief revisions and fixture file evidence. Authority checks both principals against the active workspace and a fingerprint of the tool, action, target, executable, domain, destination and revision. A block wins over a grant. One-use and task grants expire at restart. Reviewed sends and exports use fresh authorization. The host checks permission at the point of dispatch. Observe mode blocks effects. Supervised is the default. A provider response cannot approve its own request. See the [original coverage](https://github.com/Hozaifah47/RELAY/blob/a06f0379d886a1969269f922e5aca30f48102d47/docs/CODEX-REVIEW.md).

## Terminal workspace

The [interface brief](../Relay-Codex-Kit/relay-briefs/Relay-UI.md) governs the masthead, workspace and dock. The terminal parser maps a finite set of commands to named intents. Ordinary text goes to the extractive planner. An @codex message updates a volatile Zustand draft. It cannot start a provider or grant a tool permission. The diff and the writer share a pure Markdown formatter. The core still validates the reviewed hash and source revisions before writing.

Validated layout settings use the active project ID in SQLite. They contain only the view, dock height and tab, history filter, text zoom and budget. Revoking a project clears its settings. Unsaved prompt drafts stay in memory and reset on a project switch. Saved or submitted revisions belong to their workspace. The shell polls while a local exercise is active and merges team, session and permission state so the current review stays open. Activity merges timestamped records and virtualizes long lists. Earlier records can lack timestamps.

Opening an exercise process in Memory shows its current delivery status. A local reader row opens its most recent matching confirmed turn. The [Yggdrasil and List](OBJECTGRAPH.md) share a receipt check over the document, revision, role, reader and visible IDs. Coral requires a final confirmation and matching packet acknowledgment. The renderer gets authorized metadata separately from ranked search rows. Source requests return to the utility for a fresh check. The two canvas layers separate geometry from marks. List releases both layers.

## Team orchestration

[TeamRunner](../src/core/team.ts) lives in the same utility as the permission broker. The [scheduler](../src/core/orchestration.ts) validates the DAG and assigns one lease per attempt. A batch admits at most two tasks including the lead. The current team and a uniquely identified, sequenced checkpoint share one SQLite transaction using migration 004. Revoking a project removes its team and checkpoint records. The latest 50 teams for the current workspace are available in the terminal. Earlier unscoped records stay under local. Legacy paused exercises can resume after a layout check and remain test-only.

[Workspace operations](../src/core/team-workspace.ts) snapshot expected absence for new outputs and copy the fixed layout for OrpheTune. Task directories isolate proposals. Agents have no native write grant. Each integration candidate is verified separately from its destination. Desktop approval uses the main process's own snapshot, rechecks the sender after the native dialog and passes a single-use envelope to the utility. The utility checks policy, review identity, expiry and destination again.

## Installed CLI sessions

[Discovery](../src/main/discovery.ts) checks supported PATH locations before a numeric nvm default. The desktop fallback reads only the default alias, version directory names and candidate package metadata. Installation validation is shared with the PATH lookup. Discovery cannot start a session, alter PATH or grant model access. [Tests](../tests/unit/desktop-discovery.test.ts) cover version ordering, rejected aliases and unsafe executables.

Codex App Server and OpenCode ACP support independent empty sessions, [local text tasks](RELAY-CORE.md#local-cli-tasks) and [opt-in API tasks](RELAY-CORE.md#api-tasks-through-an-installed-cli). They have no host network, account or project mount. Existing terminal sessions stay independent. [Antigravity](ANTIGRAVITY.md) has separate profile and preflight checks.

For Core, the provider can advertise a strict chat capability on its catalog. Only a worker-owned conversation turn can request that mode. The worker rechecks the catalog after native review and rejects a changed mode. Regular agent tasks use the original task policy. On Antigravity 1.6.1 that means no prompt reaches a delegated task. Chat starts with per-process tool denials and checks the CLI's effective strict mode, model, agent and tool metadata before releasing one user frame. RELAY rechecks the grant and closes stdin with that frame. Only user input, reply and checkpoint steps are accepted. An unexpected step aborts the process. The installed CLI must enforce its own policy before any action. Stream validation alone cannot prevent execution.

For each text task the [CLI adapter](../src/core/adapters/cli-provider.ts) opens a fresh CLI in a new sandbox. The [Python helper](../src/core/adapters/cli-bridge.py) listens once on private loopback inside that sandbox and accepts one bounded request for the selected protocol. A pipe connects the helper to the [worker bridge](../src/core/adapters/cli-bridge.ts). The CLI receives no host model credentials. A model server is never started by RELAY.

The worker checks the reviewed text against the CLI request. It builds the server request from the original approved text and model ID, discarding CLI headers, tool descriptions and extra instructions. The worker rechecks access before the CLI turn and again before contacting the approved server. Codex must report an ephemeral read-only thread with network disabled. OpenCode must report the pinned mode and model. Model-initiated native tool actions and unsupported approvals terminate the task. Only text and usage can stream back. Completion requires a matching final answer from the CLI. Trust in the installed binaries and the selected server is required.

The [worker](../src/core/worker.ts) adds Codex-API and OpenCode-API only with explicit launch configuration, a compatible HTTPS service and a key. [Delegation](../src/core/delegation.ts) requires the selected provider and model, applies the service and runtime restrictions, and rejects personal use. The [compatible adapter](../src/core/adapters/compatible.ts) keeps the key private, rejects redirects, filters model identifiers containing the key and checks streamed text across fragment boundaries for an exact key echo. A malicious service could encode or retain data. Only use a trusted service.

This integration leaves [Codex authentication](https://developers.openai.com/codex/auth/) and the host's [OpenCode ACP](https://opencode.ai/docs/acp/) configuration outside the sandbox. Native account access still requires separate verification of permissions and isolation.

[CLI sessions](../src/core/cli.ts) use one in-memory slot per installation. Main selects the executable and mediates launch consent. The utility checks the workspace, model preference and tool policy. [Bubblewrap arguments](../src/core/adapters/isolation.ts) provide fresh process, filesystem and network namespaces, temporary storage and only the executable and required libraries. Private loopback lets OpenCode start its own local server. Child groups are stopped on request, permission change or project switch. Parent death terminates the sandbox. Startup has a 15-second deadline. The existing Landlock and seccomp Codex metadata probe remains separate.

[Gateway](../src/core/gateway.ts) accepts a single validated message. Main reviews the trusted serialized request and destination. The utility checks the workspace, authoritative model, eligibility, fresh catalog, turn, digest, expiry and broker immediately before sending. Only the adapter knows the deployment URLs. There is no raw URL, credential, host command or tool in the renderer request. The renderer polls for progress. Intermediate text stays private until a final frame passes validation.

[Migration 008](../migrations/008.sql) stores model identifiers, estimates, reported usage if available, timestamps, stages, digests and outcomes. The last ten workspace receipts appear in Agents. Prompt and response bodies remain in memory. A restart marks incomplete receipts interrupted and never resubmits. Revocation deletes that project's history. Model events have no ObjectGraph receipt IDs and cannot trigger Yggdrasil highlights.

[Delegated text tasks](../src/core/delegation.ts) share the model_receipts table. A tagged entry records the approved dispatch before the adapter opens. The worker keeps up to ten entries per workspace, protecting active calls from eviction. Finishing updates the existing row only. Startup marks unfinished tasks interrupted without replaying them. Revoking the workspace removes its entries. The record contains model and task identifiers, role, timing, reported tokens and outcome. It excludes endpoints, graph data, prompts and replies. Core replies already have their own history and create no duplicate task entry.

### Agent file permissions

[Delegation](../src/core/delegation.ts) supports an optional [single-file output](RELAY-CORE.md#delegate-a-markdown-file) on workspace tasks. RELAY generates a destination from the task UUID. It never parses the reply as a path, command or grant. The model gets Markdown instructions without the local path. File jobs skip memory note parsing.

- [Codex](../src/core/adapters/codex.ts) uses App Server `fs/writeFile` and `fs/readFile` on the fixed sandbox path `/tmp/work/draft.md` after the reviewed turn completes. The worker compares bytes. The host project is never mounted. A failed native check blocks publication. Other providers use a private disposable directory and the same verified output routines. Neither route enables model-chosen CLI tool calls.
- The [file handler](../src/core/agent-file.ts) accepts up to 16 KiB of UTF-8 after sensitivity and control checks. The [main process](../src/main/index.ts) renders the authoritative task, target and consent dialog. A separate save binds the approval to the actual content digest. An explicit Autopilot send grants the owner and selected delegate one creation scoped to the reviewed prompt, model, task, folder identity and destination. The existing permission store revokes unused grants on stop and startup.
- Before creating the file RELAY marks the task's file status uncertain and records an intent through the [broker](../src/core/policy.ts). [Output verification](../src/core/outputs.ts) checks the approved directory identity, creates exclusively with mode 0600, flushes and verifies the file by reopening it without following links. Task history stores the generated name and state. Tool history stores the revision hash and outcome. No prompt, draft or absolute path enters either receipt. An interruption requires inspection and never triggers resubmission.

### Reviewed source edits

The [source handler](../src/core/source-edit.ts) reuses Team's provider, context and agent file policies. The renderer can ask to pick one source. Only main supplies a path in a short-lived [review envelope](../src/shared/protocol.ts). The worker validates an owned, non-executable UTF-8 file inside the active project. It opens directories relative to pinned descriptors, rejects links, hidden paths, ignored entries and sensitive matches, and records the parent and file identity, timestamps, permissions and content hash. No source tree scan is needed. The snapshot shares the retrieval budget with any selected graph packet. Only the extension and source text enter the prompt from the picker.

Each job holds its own copy in memory. The adapter receives a reviewed text request. Nothing interprets the response as a command. RELAY parses JSON locally or loads the existing Babel parser on demand for JS and TS syntax. It verifies the same bytes through the isolated staging route. Neither the parser nor staging executes the reply. The [review](../src/main/index.ts) shows a contiguous line diff. A fresh one-use decision binds the project, agent, model, task, exact source revision, target and change. Autopilot has no implicit edit grant. A failed dispatch never transfers a snapshot to another provider.

Before apply or undo, RELAY rechecks the current snapshot and the checked receipt. It records uncertainty before touching the target. Inside an adjacent private `.relay-edit-*` directory it flushes the new bytes, moves the original aside, verifies the captured file and links the replacement exclusively. Read-back and directory synchronization precede success. A conflicting writer cannot be overwritten by the link. This sequence has a brief gap while the old name is absent. On interruption, inspect both locations and preserve any recovery files before continuing. The workflow preserves ordinary mode and group, but does not copy extended attributes or guarantee ACL preservation. Avoid targets that require this metadata.

Task receipts retain state and the checked digest, without source text or filenames. [Undo](RELAY-CORE.md#review-a-source-edit) requires the original in-memory job and the same verified revision. A restart cannot repeat a change. [Unit tests](../tests/unit/delegation.test.ts) cover stale and competing edits, denial and interrupted receipts. The [desktop test](../tests/e2e/cli.spec.ts) uses installed CLI binaries, disposable workspaces and simulated replies.

### Two-file recovery

For [paired review](RELAY-CORE.md#review-two-edits-together), the renderer supplies two task IDs and review digests. Main reconstructs both diffs from the worker snapshot for one expiring decision. The worker requires distinct checked sources in the active project and validates the two proposals separately. Pairing gives neither agent access to the other task. Observe blocks writes. Both Supervised and Autopilot require fresh approval.

The [broker](../src/core/policy.ts) reserves one intent and marks both matching receipts uncertain in a single SQLite transaction. A missing record cancels the reservation. The worker rechecks permissions and both revisions before writing, between files and before recording success. Each replacement keeps its original under a pinned directory handle until the inner operation commits both applied receipts and the verified intent together. Directory names include the common intent UUID and short task ID. Undo still requires a separate decision per file.

Filesystem operations are sequential. A crash or conflict can leave either target absent during replacement, one file changed, or both changed without confirmation. RELAY preserves recovery files on uncertainty and never runs a compensating write across the pair. Startup marks unfinished intents uncertain. A crash after the database commit can leave an extra backup. The existing ten-record history limit applies. No path, code or test inputs enter the shared record.

### Local function checks

[Team](../src/renderer/SourceChecks.tsx) accepts a bounded [case list](../src/shared/source-check.ts) only for edits of JavaScript modules. Main shows it separately from the wire text. The dispatch digest covers both. The adapter gets only the wire text. There is no command, path, module loader or test program in the case schema. Model replies cannot select cases. Existing syntax-only edits never start the worker.

After isolated staging, [delegation](../src/core/delegation.ts) checks the draft bytes, input digest, source revision, execution mode and both principals' model, context, file and script permissions. The initial approval must still be within its two-minute window. A single script grant binds the task, reviewed inputs, source revision and staged digest. The [controller](../src/core/source-check.ts) launches a disposable thread with an empty environment, a two-second deadline and a termination path on cancellation. The [worker](../src/core/behavior.ts) interprets the draft exclusively inside the bundled QuickJS WebAssembly module. It provides no host callbacks to guest code. Each case uses its own runtime with an 8 MiB QuickJS allocation limit, 256 KiB stack limit and a 100 ms interrupt deadline. These limits exclude the host thread and WebAssembly overhead. The thread is a cancellation boundary. Isolation depends on WebAssembly, QuickJS and the absence of host APIs.

Only fixed outcome labels cross back. RELAY never serializes guest exceptions or arbitrary objects. It rechecks the draft, source and permissions before accepting results. Failed cases retain a transient diff without an apply digest. A passing review binds cases and outcomes to the file change. Apply and undo also require matching evidence in the stored receipt. A restart cannot resume a check or apply. [Worker tests](../tests/unit/source-check.test.ts) exercise isolation and limits. [Delegation tests](../tests/unit/delegation.test.ts) cover interruption, revocation, conflicts, receipt loss and privacy.

## Personal tools

The terminal and Tools screen use the same [typed commands](../src/shared/tools.ts). Main gets the workspace from the utility and owns the picker, review deadline, executable digest and user decision. New reviews, cancellation and scope changes invalidate earlier dialogs. The renderer cannot supply an approval envelope. [PersonalTools](../src/core/personal.ts) checks the approved workspace, policy, expiry and current inputs. The [broker](../src/core/policy.ts) records intent and a project reference together before acting. Interrupted requests become uncertain on restart. [Migration 009](../migrations/009.sql) ties new checks to workspaces. Project revocation clears the scoped tool history.

The [reader](../src/core/research.ts) pins a checked address for a single request. Chromium receives escaped text in an offline context when available. The static parser still works without Chromium. The selected file, snapshot and comparison live in utility memory. A manual draft exists only in the renderer. The companion receives fixed activity codes. Tools do not issue memory delivery receipts. [Migration 010](../migrations/010.sql) upgrades Yggdrasil view preferences independently of tool history.
