# Relay architecture

## RELAY Core

[Core](RELAY-CORE.md) is the landing view. Its worker-owned conversation service stores workspace history and preferences in SQLite and compiles bounded history with authorized ObjectGraph packets. The renderer can propose a digest, delegate text or open tools. Only reviewed operations can start work. An adapter supplies text and reported usage. Its output has no execution authority. Switching models invalidates outstanding previews and leaves active tasks with their original providers.

Production and ordinary development use the same restricted bridge. The acceptance build in a separate output directory enables the protocol exercises discussed below. Fixture sessions, team rehearsals, echo requests and team routines in earlier reviews describe automated tests. The installed Team view uses reviewed provider requests. No profile is seeded from the test tree.

The conversation service uses the local history by default. A project attachment is valid only for the selected folder. A switch drops project jobs and attachment, but keeps an active personal reply. Search, summaries, edits and completed replies use the conversation key. The global settings record holds instructions, preferences and model choices. Existing project settings stay readable until revocation. Automatic graph retrieval needs an explicit project chat.

Desktop review and worker dispatch both use the [connection check](../src/shared/delegation.ts). Personal access covers an explicitly requested personal catalog and identified personal reply turns. Agent tasks and project chat require the workspace gateway. The worker rechecks the selected chat before editing or compiling a message. Personal replies also respect blocks in the local scope while another workspace is active.

For [continuous personal chat](RELAY-CORE.md#continuous-personal-chat), main checks the destination and settings against the worker snapshot and requests native approval. The worker creates a random session ID with a 30-minute deadline by default. Until-close sessions omit the deadline. Always connected saves a local Antigravity preference bound to the dedicated profile directory identity, CLI version, model and digest of chat settings. A directory identity cannot detect an account change inside the same directory. End chat before changing accounts. On the first snapshot, an asynchronous metadata check verifies policy, profile, version, strict mode, quota and model before creating a fresh session. Stop, disconnect and settings changes cancel pending checks and clear the preference. A failed check permits a manual retry without dispatch. Only a matching personal post can dispatch directly. The worker pins one eligible model, rechecks its catalog and policy for every message and excludes files, graph context and automatic fallback. Only the current session's completed exchanges contribute to follow-up history. The ID and turn list live in worker memory. The transcript persists independently. Disconnect cancels active personal work. Expiry blocks new sends.

## T3 Code and assistant routing

[Reasoning selection](../src/shared/reasoning.ts) uses the current conversational catalog. A saved choice remains explicit when unavailable. Execution catalogs stay separate from chat. The application keeps the original conversation service, Authority, model gateway, mission scheduler and installed CLI adapters.

[T3CodeBackend](../src/core/adapters/t3-backend.ts) implements [AgentExecutionBackend](../src/core/adapters/execution.ts). Settings runs version and help checks, service status, MCP URL discovery and cached quota reads on demand. The CLI has a fixed path and restricted environment. Never start another server, pair a device or use a remote URL. The UI receives a bounded projection of account windows. A cached window cannot prove sign-in or model eligibility.

The [OAuth transport](../src/core/adapters/t3-mcp.ts) loads the MCP SDK on demand. The desktop reviews a loopback connection separately from prompt approval. The utility holds registration, PKCE and tokens in memory. Stop, workspace changes and workspace disconnect dispose of the session. Endpoint or version changes invalidate old catalogs. The current production transport requests read access only. A documented supervised mode can still allow provider tools. It cannot satisfy the text-only contract. Live launch, follow-ups, approval responses and worktree mutations stay unavailable.

Contract fixtures exercise a transport that can enforce text-only execution. They submit a single approved scratch request, bind the stored task ID to the client request ID, and check the thread, run, provider and model before accepting a response. A waiting state tells the user to check T3. Interrupt targets that run only. Loss of acknowledgment stays unconfirmed. RELAY never resubmits on reconnect. A reply proves delivery only. Code checks and file approvals remain separate.

[Local prompt review](../src/renderer/PromptReview.tsx) generates an editable template and a three-node ObjectGraph plan. The mission stores original and reviewed text in the active workspace. The graph displayed during editing stays local. On the first turn, explicit node selections use the existing worker graph packet and dispatch revalidation. Follow-ups use mission history. Suggested annotations remain untrusted and need a separate decision.

The permission parser accepts direct user text only. Confirmed blocks use the existing Authority. Withdrawing grants keeps denies, switches to Observe and takes both model routes offline. Indexed folders, external provider accounts and historical records remain in place. Broad requests to expand access go to Settings.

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

### Managed team runs

The [coordinator](../src/core/managed-team.ts) implements the existing agent interface under a single [delegation](../src/core/delegation.ts) job. The native review binds the parent preview and model choices. Only Autopilot can authorize the generated calls. Each uses a fresh adapter and a one-use permission tied to the task, exact request, model and endpoint. RELAY checks permissions, the catalog and the source snapshot again. Neither model output nor chat authorization can add recipients or tools.

An optional external planner receives the displayed goal and fixed instructions once. Strict Antigravity binds the checked profile directory and version. Codex account planning uses the existing pre-submission record. Subsequent work stays on the approved loopback service. Model IDs are selected from the checked catalogs. Local structured requests constrain plans, source replacements and reviews. The worker validates all three. A single surrounding Markdown code block is unwrapped before checking the file. Mixed prose or multiple blocks fail. The scheduler rejects malformed dependencies and gives each assignment only its prerequisites, alongside the brief and approved context.

Managed teams use continuous scheduling. Each free slot can take a ready assignment as soon as its prerequisites finish. RELAY prefers a role match and can use the idle approved model if the preferred one is busy. With one worker the role match stays in effect. The exercise runner keeps its original batch scheduling.

Only a local work call that reports unavailability before any response text can move once per team to a different idle model ID. The local server may have received the original request. The replacement uses the same assignment and prerequisite results, fresh policy and catalog checks and a new call in the original budget. The receipt keeps the failed call. A denial, credential or quota failure, partial answer, planning call, integration, repair or review cannot trigger this switch.

A run reserves its worker slots and has ten minutes, eleven calls and a 48,000-token estimate including a 1,024-token output allowance per call. This estimate cannot enforce provider billing. A failed function check shares only a generic failure with the coder. Up to two corrected drafts can be checked again. Acceptance requires local checks and an explicit `{"defects":[]}` from the reviewer. Each review can report up to three nonempty defects of at most 500 characters each. RELAY forwards all of them to the coder for repair. A separate approval flag, unexpected fields or invalid JSON stop the run. Source reviews present the original file as background and put the proposed replacement last. Reviewers are asked to name missing exports and quote faulty expressions from the replacement. RELAY validates the response shape. The reviewer can still be wrong. Earlier worker drafts are omitted so the reviewer can focus on the proposed file. Text reviews retain the contributions as evidence. The ordinary staging path checks the final edit again. File writes still require review. Running receipts checkpoint call metadata before dispatch, without assignments, text, feedback or file contents. Restart marks unfinished runs interrupted.

## Installed CLI sessions

[Discovery](../src/main/discovery.ts) checks supported PATH locations before a numeric nvm default. The desktop fallback reads only the default alias, version directory names and candidate package metadata. Installation validation is shared with the PATH lookup. Discovery cannot start a session, alter PATH or grant model access. [Tests](../tests/unit/desktop-discovery.test.ts) cover version ordering, rejected aliases and unsafe executables.

Codex App Server and OpenCode ACP support independent empty sessions, [local text tasks](RELAY-CORE.md#local-cli-tasks) and [opt-in API tasks](RELAY-CORE.md#api-tasks-through-an-installed-cli). They have no host network, account or project mount. Existing terminal sessions stay independent. [Antigravity](ANTIGRAVITY.md) has separate profile and preflight checks.

For Core, the provider can advertise a strict chat capability on its catalog. A worker-owned conversation turn or one reviewed team planning request can use that mode. The worker rechecks the catalog after native review and rejects a changed mode. Regular agent tasks use the original task policy. On Antigravity 1.6.1 and 1.6.3 that means no prompt reaches a standalone agent task. Chat starts with per-process tool denials and checks the CLI's effective strict mode, model, agent and tool metadata before releasing one user frame. RELAY rechecks the grant and closes stdin with that frame. Only user input, reply and checkpoint steps are accepted. An unexpected step aborts the process. The installed CLI must enforce its own policy before any action. Stream validation alone cannot prevent execution.

For each loopback or API text task the [CLI adapter](../src/core/adapters/cli-provider.ts) opens a fresh CLI in a new sandbox. The [Python helper](../src/core/adapters/cli-bridge.py) listens once on private loopback inside that sandbox and accepts one bounded request for the selected protocol. A pipe connects the helper to the [worker bridge](../src/core/adapters/cli-bridge.ts). The CLI receives no host model credentials. A model server is never started by RELAY.

The worker checks the reviewed text against the CLI request. It builds the server request from the original approved text and model ID, discarding CLI headers, tool descriptions and extra instructions. The worker rechecks access before the CLI turn and again before contacting the approved server. Codex must report an ephemeral read-only thread with network disabled. OpenCode must report the pinned mode and model. Model-initiated native tool actions and unsupported approvals terminate the task. Only text and usage can stream back. Completion requires a matching final answer from the CLI. Trust in the installed binaries and the selected server is required.

The [worker](../src/core/worker.ts) adds Codex-API and OpenCode-API only with explicit launch configuration, a compatible HTTPS service and a key. [Delegation](../src/core/delegation.ts) requires the selected provider and model, applies the service and runtime restrictions, and rejects personal use. The [compatible adapter](../src/core/adapters/compatible.ts) keeps the key private, rejects redirects, filters model identifiers containing the key and checks streamed text across fragment boundaries for an exact key echo. A malicious service could encode or retain data. Only use a trusted service.

### Reviewed handoff

OpenCode uses the existing ACP client. Codex uses the isolated App Server. The [ACP registry](https://github.com/agentclientprotocol/registry/blob/main/.protocol-matrix/latest.md) checks initialization. This does not establish that the client can enforce project isolation, approved text or disabled tools. The [Codex ACP adapter](https://github.com/agentclientprotocol/codex-acp) wraps App Server. Any future transport change needs equivalent checks before it handles approved text. Antigravity retains its independent strict policy.

[Delegation](../src/core/delegation.ts) binds an inspection to a native source selection, an approved project and a checked OpenCode loopback model. It uses the same source validation and permission checks as edits, without staging a change. A handoff references a completed inspection by ID. RELAY derives the path from the snapshot and builds a new request containing exactly `summary` and `paths`. The operator can edit the summary, including removing any quoted source. The worker rejects caller-supplied paths, project changes, source drift, additional context, automatic fallback, team coordination and account destinations. Each request needs its own native approval.

The Agent handoffs section in F3 Memory shows the approved packet only for a completed Codex task in the active project. It does not claim a graph retrieval or mark Yggdrasil nodes. A completed reply confirms the CLI turn, not that a model understood or retained the summary. The two tasks leave metadata receipts without text or source paths. The [desktop check](../tests/e2e/handoff.spec.ts) compares the second model request with the preview and the displayed handoff.

### Reviewed OpenCode sessions

For local and API tasks the [ACP client](../src/core/adapters/acp.ts) requires exactly one `relay` mode and one `relay/reviewed` model selection. A separate current mode, if present, must agree. These are internal bridge settings. The worker sends the reviewed model ID to the chosen endpoint. Each bridge accepts one turn.

The [reviewed stream](../src/core/adapters/reviewed-stream.ts) validates newline-delimited JSON before the SDK can discard a malformed message and continue. Each line is limited to 1 MiB. UTF-8 characters can span reads. The client accepts one outstanding request and checks each response ID. It rejects invalid UTF-8, JSON batches, duplicate settings and unknown options. OpenCode 2.2.7 also reports an `effort` option in reviewed sessions. Only a single `default` selection is accepted when present.

The only permitted notifications are a command list and text chunks for the active session. The client ignores the command list. Text must arrive during the prompt request. A permission request, tool call, configuration change, unexpected session ID or unsupported update closes the bridge. A later answer cannot complete the failed turn. Text already submitted to a service cannot be recalled.

The [protocol tests](../tests/unit/opencode-review.test.ts) use a [disposable peer](../tests/fixtures/opencode-review.cjs) that follows an invalid event with plausible text. The [installed CLI tests](../tests/contract/cli-local.test.ts) check that a separate empty session refuses direct turns and resume, then exercise the reviewed bridge with simulated replies. The bridge never mounts terminal profiles.

### OpenCode startup check

Run `npm run test:opencode-preflight` after updating OpenCode. The [contract](../tests/contract/cli-local-opencode-preflight.test.ts) observes the installed adapter in a fresh Bubblewrap session. A test wrapper around the SDK transport permits only `initialize` with empty client capabilities and `session/new` with an isolated working directory and no MCP servers. Two in-memory cases check that the wrapper blocks a third request and that the settings check rejects duplicates, omissions and unexpected permission metadata.

With an empty home, OpenCode 2.2.7 reported model and mode on `session/new`. Its `initialize` extensions described child session updates and steering. A pass confirms the expected startup structure. It does not establish which tools the agent can use. The test leaves authentication method details and individual model choices opaque. If the structure changes, review the new fields before updating the test. Closing a session after a tool event cannot undo an action the CLI has already taken. Signed-in OpenCode stays blocked.

### OpenCode v2 session permissions

The [v2 contract](../tests/contract/opencode-session.test.ts) runs `opencode serve` inside the same private Bubblewrap boundary as the local bridge. A [Python fixture](../tests/fixtures/opencode-session.py) starts the CLI with a disposable home and a tool-capable simulated model. Only the sandbox sees the server, model and test file. The desktop still uses ACP.

OpenCode 2.2.7 accepts explicit `permissions` on `POST /api/session`. The test waits for agent registration and verifies the agent, model, location and rules on creation and readback. Before each prompt it submits seven permission evaluations, including an unknown action. The session permission GET endpoint lists pending requests. An empty list alone proves nothing about tool access.

| Session | Simulated provider response | Observed result |
| --- | --- | --- |
| Default build agent | Read the test file | The next request included the random marker. |
| Build agent with wildcard denial | Same read despite an empty tool list | The read was unavailable. A second model request carried the tool error without the marker. |
| One-step agent with wildcard denial | Same read | One model request. The step limit prevented the read. OpenCode still reported a successful session. |
| Same one-step agent | HTTP 503, then text | Two requests contained the same user message. |

Check the tool records and request count independently of the session outcome. A limit of one agent step still permits a transport retry. The fixture measures the OpenAI-compatible loopback provider. A signed-in provider can have different behavior. Keep native accounts disabled until RELAY can enforce one outbound submission, validate the exact reviewed content and verify tool isolation on that route. The existing reviewed bridge already accepts only one request.

### OpenCode provider retries

The [installed CLI contract](../tests/contract/cli-local.test.ts) exercises the desktop's OpenCode-API route through Team with a simulated HTTPS service. Two concurrent dispatches of the same review produce one model request. After HTTP 503 the task fails, its output stays empty and another dispatch of that review fails. Refreshing the catalog and preparing a new preview send no model request. A new approval permits one more. The test compares both request bodies with the corresponding reviewed text.

The [v2 fixture](../tests/fixtures/opencode-session.py) checks the installed OpenCode 2.2.7 catalog in a disposable home. Both `opencode` and `opencode-go` report `key` and `env` sign-in methods. The `opencode` integration also registers device OAuth. The first nonempty catalog can omit it, so the test waits for the method without starting a login. It then connects a random synthetic key through `/api/integration/opencode/connect/key` and verifies the provider's loopback destination before submitting synthetic text.

The CLI adds a system message and an assistant message. A private test server checks the synthetic authorization header, model, empty tool list and exact user message. It builds a new request from the reviewed fields and strips all CLI headers. A separate simulated model counts deliveries.

| Built-in provider case | CLI attempts | Model requests | Observation |
| --- | ---: | ---: | --- |
| HTTP 503, control | 2 | 2 | The retry returned text. |
| HTTP 503, review consumed before forwarding | 2 | 1 | The test server rejected the retry. The session failed. |
| Text changed after review | 1 | 0 | The session failed before forwarding. |
| Model requested a file read | 1 | 1 | The read failed. OpenCode marked the session successful with no text reply. |
| Plain text reply | 1 | 1 | The expected text arrived. |

The synthetic key stays at the test server. Its simulated upstream accepts no credentials in this test. The [device OAuth test](#opencode-oauth-delivery) checks a separate login and requires its disposable bearer token at the test server and simulated model.

### Isolated OpenCode device login

The [setup command](../scripts/login-opencode.mjs) pins OpenCode 2.2.7 and the OpenCode Console device method. Only a first interactive login shares the network. The CLI runs standalone with an empty home and working directory, a private staging directory for its data and temporary logs. It may fetch organization configuration, instructions and skills as part of login. No terminal profile, host API key, project or desktop session is mounted.

The [shared setup helper](../scripts/login-cli.mjs) stages a successful login for verification by a second CLI process. Bubblewrap copies the private database from a read-only file descriptor into a fresh memory-backed filesystem. This lets SQLite write temporary state without changing the original. The offline process runs `auth list --format json --standalone`. RELAY accepts one saved OAuth connection for `opencode`. It suppresses account labels and identifiers. It rejects symlinks, shared files, group or public access, databases over 64 MiB, SQLite sidecars and changes to the file or executable during verification.

The [installed CLI test](../tests/contract/opencode-login.test.ts) substitutes a [private device service](../tests/fixtures/opencode-device.py) for login only. The [fixture launcher](../tests/fixtures/opencode-login.mjs) removes network sharing before substituting the loopback address. Production has no server override. Offline status establishes the local connection type only. The desktop never mounts the database. See [operator instructions](RELAY-CORE.md#dedicated-opencode-login).

### OpenCode OAuth delivery

The [session test](../tests/contract/opencode-session.test.ts) launches the installed OpenCode 2.2.7 CLI in a fresh Bubblewrap network. The [fixture](../tests/fixtures/opencode-session.py) signs in against the [simulated Console](../tests/fixtures/opencode-device.py), copies only `opencode.db` into a second temporary home and removes the login home. When the new server requests organization configuration, the Console returns HTTP 403. The CLI can still start a session and present the synthetic device token to a configured loopback provider.

Before sending text, the test checks the provider, loopback URL, session model, one-step agent and permission denials. A single-threaded test server checks the bearer token, session ID, model, empty tool list and reviewed user message. It compares the approved destination with a fixed host, port and path. It consumes the approval before opening the connection and sends only the reviewed body and necessary headers. The simulated model checks the token and rejects CLI tracing and session headers.

The OAuth model has no listening port. After the checks pass, the test server creates a private socket pair for that request. Neither endpoint is passed to OpenCode. The test probes the model port before and after running the CLI. The key control accepts both connections. The OAuth run requires both to fail with connection refused.

| OAuth case | CLI attempts | Model requests | Result |
| --- | ---: | ---: | --- |
| HTTP 503 without the one-use check | 2 | 2 | Retry succeeded. |
| HTTP 503 with the one-use check | 2 | 1 | The second attempt was refused. |
| Different approved destination, session, model or text | 1 each | 0 | Each mismatch failed before delivery. |
| Approval revoked while the request waited | 1 | 0 | The test paused after receipt, revoked approval and resumed the check. |
| HTTP 307 to a second listener | 1 | 1 | The approved destination received the request. The redirect target received nothing. |
| File read requested | 1 | 1 | The tool did not run. The CLI still reported success without a text reply. |
| Text only | 1 | 1 | The expected reply arrived. |

Revocation here cancels a pending local approval. It cannot recall an already delivered request or revoke the provider's OAuth grant. The test server and simulated model run in the same Python process with no external network. It does not prove that a live process must use a RELAY-controlled route, that a provider will accept the credential or that token refresh is safe. Native tasks stay disabled. Any future account adapter must enforce the route independently of the CLI, keep credentials private and reject tool events even when the CLI reports success.

### Account task delivery

[Team](../src/core/delegation.ts) writes `not-sent` to the running account receipt before opening the CLI. After the last permission check, the adapter calls `recheck("submit")` before Codex `turn/start` or before releasing the reviewed OpenCode request body in the offline contract. A conditional SQLite update must move exactly one running receipt in that project to `unconfirmed`. A failed write or duplicate authorization stops the turn. OpenCode checks expiry again after the write.

Only a complete, validated reply becomes `replied`. A crash between the write and the actual send can leave a conservative warning. RELAY cannot infer delivery or charges from a disconnect. An unresolved submission suppresses both fallback preparation and the retry shortcut. Startup marks a running task interrupted and preserves its delivery field. The [recovery tests](../tests/unit/delegation.test.ts) reopen receipts captured on each side of the decision. They check that receipts contain neither prompt text nor credential evidence.

Alpha.22 accepts legacy receipts. Older builds validate a strict schema and can reject the new field. Keep a profile on alpha.22 or later once it records a new account task.

### Reviewed OpenCode account turns

The [OpenCode API](https://opencode.ai/docs/build/api) and [CLI provider guide](https://opencode.ai/docs/cli/providers/) reviewed on 26 December do not document a non-secret way to match a renewed credential to the one presented for a task. Keep the account transport confined to tests until that evidence is available.

The [account adapter](../src/core/adapters/opencode-account.ts) handles one fresh session and one turn. Only the [Team contract](../tests/contract/opencode-team.test.ts) registers a provider for it. The desktop has no account transport and does not load a saved OpenCode login.

The test uses [Team dispatch](../src/core/delegation.ts) and its normal review, permission checks and SQLite history. The test provider requires explicit selection. A stale digest cannot start the CLI. Two concurrent dispatches of one review initiate one renewal. Each case checks the final receipt and refuses replay.

Every transport must supply renewal evidence. The [shared test transport](../tests/fixtures/opencode-account.ts) renews a synthetic login in one isolated network and opens the task from a copy of the database in another. The adapter checks that the simulated issuer observed the new credential and the task presented the same credential. The adapter checks expiry again before the prompt and before delivery. A transport without a renewal operation cannot start a session.

Inside [Bubblewrap](../tests/fixtures/opencode-sandbox.ts), the simulated provider waits before opening its private model connection. It sends the session ID, destination, model and user message over a pipe. The adapter checks those fields against the opened session and reviewed task, rechecks Team permissions and consumes the approval before allowing delivery. The credential stays inside the sandbox.

| Case | Model deliveries | Team outcome |
| --- | ---: | --- |
| Renewal response lost after rotation | 0 | Credential failure before a task opens |
| Approved text | 1 | Completed with the expected reply |
| Stop before delivery | 0 | Cancelled |
| Block OpenCode while the request waits | 0 | Failed permission check |
| Stop after receipt by the model | 1 | Cancelled with no reply retained |
| HTTP 503 and CLI retry | 1 | Interrupted, with no automatic resubmission by RELAY |
| CLI reports success with a denied file read | 1 | Failed permission check |

The adapter checks the result before exposing text. It requires the same session, a successful outcome, zero tool events and one nonempty reply. [Unit tests](../tests/unit/opencode-account.test.ts) cover mismatches, repeated authorization, late completion and invalid or sensitive replies.

The [renewal tests](../tests/contract/opencode-session.test.ts) expire a one-second synthetic credential before starting a new CLI process. The simulated Console checks the refresh token. When it issues a new access token, the model requires that token for the single request. When the Console refuses renewal, no model request reaches even the test server. The test database is disposable.

### OpenCode credential recovery

The [restart tests](../tests/contract/opencode-session.test.ts) use OpenCode 2.2.7 and synthetic credentials. Opening an empty session triggers renewal. The [fixture](../tests/fixtures/opencode-session.py) waits until the CLI presents the new access token for organization configuration, then kills the server before answering. After the access token expires, the simulated Console accepts only the replacement refresh token. No model listener exists during the first session.

| Restart condition | Observation | Model deliveries |
| --- | --- | ---: |
| Reopen the whole disposable data directory | The CLI renews with the replacement. | 1 |
| Run standalone status, then copy only the recovered database into a fresh data directory | Status leaves no SQLite sidecars. The new server renews with the replacement. | 1 |
| Restore the pre-rotation database | The Console rejects the retired credential. | 0 |
| Kill the CLI before the renewal reply arrives | The restarted server answers session queries but the configured agent stays unavailable for 80 polls. The fixture withholds text. | 0 |

Even `auth list --format json --standalone` attempted renewal when it could reach the simulated Console. The fixture checks the credential and closes that connection without issuing a token. Production status stays isolated from the network and works on a private copy. Its success cannot establish that a provider will accept the saved credential.

These cases do not establish live provider behavior, durable updates to the dedicated profile, or safe recovery during concurrent use. Never replace a login with a session database. It can also contain conversation data. Keep native account tasks disabled until a supported transport isolates the login from task content and enforces the reviewed destination and request.

### OpenCode credential events

The [event contract](../tests/contract/opencode-events.test.ts) compares the installed OpenCode 2.2.7 server with a [simulated issuer](../tests/fixtures/opencode-events.py) in a private network. The fixture subscribes to `/api/event` before renewal. It waits for the issuer response or disconnect and for agent registration. It uses the IDs of empty sessions to mark the observation windows on the same stream. No prompt is sent.

| Simulated result | CLI presented the replacement | Connection had a status field | `credential.updated` events during renewal |
| --- | --- | --- | ---: |
| Issued | Yes | No | 0 |
| HTTP 403 | No | No | 0 |
| Response dropped | No | No | 0 |
| `invalid_grant` | No | Yes | 0 |

Changing the disposable credential label emitted one update for that credential in every case. The event identified the integration and credential. It carried no proof of renewal. Neither a quiet stream nor a label update authorizes a model request. Keep the [independent renewal checks](#reviewed-opencode-account-turns) in place.

**Offline restart on 2.2.7.** Four additional cases stop the server and simulated issuer before making any label change. The fixture runs `auth list --format json --standalone` on a private database copy and then the original disposable profile. Both list the same saved OAuth connection without a status field in all four cases. Even the warning seen during `invalid_grant` disappears. The fixture returns only observations such as whether the field was present. The [account adapter](../src/core/adapters/opencode-account.ts) rejects these reports before opening a task. The [setup helper](../scripts/login-opencode.mjs) reports renewal as unverified.

### Concurrent OpenCode renewal

The [profile lock](../src/core/adapters/opencode-profile.ts) lets one cooperating RELAY process at a time verify or activate a given OpenCode directory. Setup passes a private directory descriptor to `/usr/bin/flock` and keeps it open through verification and any pending directory rename. A second process reports a busy profile before opening the database. The lock is advisory. Independent CLI launches that ignore it can still change the profile. Existing file and executable revision checks still apply. No network access was added to status or recovery.

The [offline contract](../tests/contract/opencode-renewal.test.ts) uses the same lock and installed CLI. The [simulated Console](../tests/fixtures/opencode-renewal.py) holds the first renewal open until the second process finishes. With independent copies of one expired login, both processes present the same refresh token. The Console refuses the second attempt, yet that status command exits successfully. With the original directory locked, the contender exits busy and only one renewal arrives.

After renewal the first sandbox exits. A new Bubblewrap namespace copies only the database from a read-only descriptor. The task sandbox starts with empty session history, denies organization settings and cannot renew. A valid copy delivers once to the simulated model. An expired copy delivers nothing. Both checks compare the original database inode, change time and size after the task. No session database is copied back.

[Lock tests](../tests/unit/opencode-profile.test.ts) cover cancellation, abrupt owner death, independent profiles, symlinks and unsafe permissions. The [setup contract](../tests/contract/opencode-login.test.ts) checks contention and retry for both status and pending activation. A live account transport still needs an independently enforced network route and proof that renewal succeeded before a task starts. The desktop has no such route.

### Isolated OpenCode delivery

The [route contract](../tests/contract/opencode-route.test.ts) runs the installed CLI in two successive Bubblewrap namespaces under one profile lock. The simulated Console and model are separate. Neither CLI process shares the host network.

1. The [renewal fixture](../tests/fixtures/opencode-renewal.py) issues a fresh random synthetic credential. It reports the expiry and fingerprints of both the issued token and the token the CLI presented on its next configuration request. The Console denies that configuration request. A refused renewal or a dropped response produces no proof of presentation even when standalone status exits zero.
2. The [adapter](../src/core/adapters/opencode-account.ts) checks the evidence before opening the task. Only the opaque database is copied into the task namespace. A [private Console listener](../tests/fixtures/opencode-session.py) observes the credential on the fresh session and denies configuration. A mismatched fingerprint stops the session before the prompt. The adapter checks expiry against wall and elapsed time before releasing text and again at the delivery decision.
3. A temporary model listens on a random host loopback port. Direct connections to that port from the task namespace must fail before and after a successful turn. The CLI talks to a private listener that checks its bearer token. The listener sends a request description over a pipe. RELAY checks the reviewed session, destination, model and text, then constructs a one-message body from the review. The test transport posts it to the fixed host endpoint with redirects disabled and returns the response over the pipe. The request body excludes credentials, history and tool definitions.

The unauthenticated model receives only the reviewed body. In the authenticated cases, the test supplies the simulated issuer with a random, single-run credential over stdin. The test transport checks its fingerprint against the issuer report and adds a bearer header for the fixed loopback destination. The model checks that header. The transport rejects a 401, a redirect or an exact credential echo before returning any response to the CLI. Each case reaches the original endpoint once. A failed delivery cannot be assumed to have kept the prompt private.

The simulated issuer also retires the refresh token before dropping a renewal response. A fresh CLI reopens the same profile and the issuer rejects the retired token. Both status commands return success. An issuance fingerprint without proof of presentation cannot start a task. This case, refusal, a pre-rotation disconnect and a mismatched task fingerprint all deliver zero prompts and zero model requests. The closed turn refuses a second open or send. [Unit tests](../tests/unit/opencode-account.test.ts) cover cancellation, expiry, clock rollback and a transport retry after a denied authorization.

The test harness controls the synthetic issuer, credential and model. These results establish neither live account authentication nor restoration of a lost replacement token. Live use needs a supported way to verify renewal and recover or require a new sign-in without replaying a prompt. The desktop does not register this transport.

### Fresh OpenCode sign-in

The [CLI](https://opencode.ai/docs/cli/commands/) supports listing connections as JSON. The [OpenCode API](https://opencode.ai/docs/build/api) defines an optional connection status for credentials requiring authentication. RELAY accepts a single saved Console OAuth connection with no status field. An explicit warning or an unknown status blocks verification. The [status parser tests](../tests/unit/opencode-login.test.mjs) cover these cases. A missing warning gives no evidence that renewal succeeded. RELAY avoids credential export and the credential list API because both expose secret values.

The [setup helper](../scripts/login-opencode.mjs) supports [explicit replacement](RELAY-CORE.md#dedicated-opencode-login). Only an interactive device login can start it. The helper locks the current directory, creates and locks a private sibling, and mounts only that sibling for device login. It checks the new database through a separate offline CLI process. Before exchanging directories, it rechecks both directory identities, both database revisions, the binary and the absence of a pending login. The locks coordinate cooperating RELAY processes. They cannot prevent arbitrary changes by other programs running as the same user.

One filesystem exchange switches both names. The helper checks both identities again and retains the old directory. It never falls back to a copy or two renames. The [login contract](../tests/contract/opencode-login.test.ts) exercises this path after a simulated issuer retires the original token and drops the reply. The login command has no model request or conversation to replay.

### Isolated Codex account tasks

The [dedicated account provider](../src/core/adapters/codex-account.ts) registers only when a private, separately created login directory and an installation exist. [Setup](RELAY-CORE.md#dedicated-codex-account) delegates device authentication to Codex. A second process checks status before setup promotes the directory. The check is offline by default. An explicit `--online` enables the CLI's network access for workspace verification. Both checks call `account/read` without a thread or prompt. Device login itself requires a connection. Codex keeps an unverified login in a separate private pending directory. Explicit recovery rechecks the executable and login revisions around verification and refuses to replace an existing profile. Neither the worker nor the renderer reads tokens. Bubblewrap mounts only the CLI login file read-only inside an otherwise disposable home for catalog and turn requests. No host project, usual Codex configuration or inherited environment credentials enter the sandbox. The CLI process has network access to communicate with OpenAI. The thread itself must report a read-only sandbox without network access. The boundary relies on a trusted installed binary, a private login and trusted local users with write access to the installation.

The [App Server adapter](../src/core/adapters/codex.ts) uses [experimental negotiation](https://developers.openai.com/codex/app-server/) with the contract generated locally by `codex app-server generate-ts --experimental --out <temporary-directory>`. The [version check](../src/shared/connections.ts) permits 0.179.0 and 0.180.0. Both the login check and account adapter require the App Server to report the discovered version. Both verified schemas require explicit instructions for isolated dynamic tools. The [offline contract](../tests/contract/codex-local.test.ts) exercises the installed thread handshake with an empty home. The worker passes no dynamic tools or environments. It checks the returned isolation flag, requested model, OpenAI provider, empty workspace roots, instruction sources and turn history, temporary directory, ephemeral status, user review and sandbox before sending. Unknown or unconfirmed modes block submission. Incoming server requests terminate the process. An unexpected tool event, model reroute, malformed item, wrong turn ID, duplicate completion or disagreement between streamed and completed text fails the turn. The preview can show in-progress deltas. On failure RELAY clears that output. A partial answer or commentary alone cannot complete a task. No tool approval is issued.

Each discovery checks ChatGPT authentication, ordinary usage eligibility and reported limit windows. RELAY rechecks them during dispatch and again in the sending process. The provider pins the executable and login file by filesystem metadata for the worker lifetime. The permission checks cover the Codex runtime, provider and selected context. Manual selection excludes this route from chat, file output and automatic fallback. See the [offline account tests](../tests/contract/cli-local-account.test.ts) and [desktop review](../tests/e2e/cli.spec.ts).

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

[Team](../src/renderer/SourceChecks.tsx) accepts a bounded [case list](../src/shared/source-check.ts) only for edits of JavaScript modules. Each of up to six cases can name its own export. A case without a name uses the original top-level export for compatibility. Main shows the resolved names and cases separately from the wire text. The dispatch digest covers both. The adapter gets only the wire text. There is no command, path, module loader or test program in the case schema. Model replies cannot select cases. Existing syntax-only edits never start the worker.

After isolated staging, [delegation](../src/core/delegation.ts) checks the draft bytes, input digest, source revision, execution mode and both principals' model, context, file and script permissions. The initial approval must still be within its two-minute window. A single script grant binds the task, reviewed inputs, source revision and staged digest. The [controller](../src/core/source-check.ts) launches a disposable thread with an empty environment, a two-second deadline and a termination path on cancellation. The [worker](../src/core/behavior.ts) interprets the draft exclusively inside the bundled QuickJS WebAssembly module. It provides no host callbacks to guest code. Each case uses its own runtime with an 8 MiB QuickJS allocation limit, 256 KiB stack limit and a 100 ms interrupt deadline. These limits exclude the host thread and WebAssembly overhead. The thread is a cancellation boundary. Isolation depends on WebAssembly, QuickJS and the absence of host APIs.

Only fixed outcome labels cross back. RELAY never serializes guest exceptions or arbitrary objects. It rechecks the draft, source and permissions before accepting results. Failed cases retain a transient diff without an apply digest. A passing review binds cases and outcomes to the file change. Apply and undo also require matching evidence in the stored receipt. A restart cannot resume a check or apply. [Worker tests](../tests/unit/source-check.test.ts) exercise isolation and limits. [Delegation tests](../tests/unit/delegation.test.ts) cover interruption, revocation, conflicts, receipt loss and privacy.

## Personal tools

The terminal and Tools screen use the same [typed commands](../src/shared/tools.ts). Main gets the workspace from the utility and owns the picker, review deadline, executable digest and user decision. New reviews, cancellation and scope changes invalidate earlier dialogs. The renderer cannot supply an approval envelope. [PersonalTools](../src/core/personal.ts) checks the approved workspace, policy, expiry and current inputs. The [broker](../src/core/policy.ts) records intent and a project reference together before acting. Interrupted requests become uncertain on restart. [Migration 009](../migrations/009.sql) ties new checks to workspaces. Project revocation clears the scoped tool history.

The [reader](../src/core/research.ts) pins a checked address for a single request. Chromium receives escaped text in an offline context when available. The static parser still works without Chromium. The selected file, snapshot and comparison live in utility memory. A manual draft exists only in the renderer. The companion receives fixed activity codes. Tools do not issue memory delivery receipts. [Migration 010](../migrations/010.sql) upgrades Yggdrasil view preferences independently of tool history.
