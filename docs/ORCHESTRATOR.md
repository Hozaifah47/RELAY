# Managed assignments in RELAY

## Run from Core

1. Check the installed Codex and OpenCode local models in **Team** (F2). Enable Autopilot for the reviewed scope. Leave **One worker** enabled on a busy machine.
2. Type `/team` and the goal in Core. Review the mission, context, team lead and reviewer. Ordinary chat stays separate. For a source edit, preview the file and checks in Team first.
3. Choose **Automatic** to dispatch ready work, or **Manual** to hold after planning. **Balanced** is the default. Fastest and Highest quality change ranking. Minimum resources uses one worker. Maximum safe parallelism still respects the reviewed pair, the machine's headroom and the global limit.
4. Select **Run local team** and review the native prompt. Denying it sends nothing. The approval covers one bounded run. **Pause queue** lets active calls finish. While paused, change the worker for a waiting assignment. **Resume queue** releases ready work. The time limit continues. **Stop task** cancels the run. Review a new preview before retrying an interrupted mission.
5. Follow the assignment list and the review in the mission. Inspect the result before Apply. Open **Team → Recent tasks** for the call record and its World Tree representation.

## What runs

The desktop uses [managed teams](../src/core/managed-team.ts) and the existing [scheduler](../src/core/orchestration.ts). The [queue](../src/core/orchestrator/managed-queue.ts) ranks only the approved workers. Each call gets its own request ID and fresh CLI session. The sandbox exposes the approved model endpoint and text protocol. Workers do not mount or edit the project. RELAY combines their replies, checks the draft and handles the reviewed write. A work assignment receives its brief and declared prerequisite results. An independent branch can finish while another remains busy.

The assignment plan must pass dependency checks. A failed worker can be replaced once before any reply by an idle, eligible local peer, unless pinned. The queue never substitutes another T3 account. A failed review supplies specific feedback for a bounded repair. The native confirmation, checks, file grants, Apply and Undo keep their existing authority. Neither a worker message nor the decomposition heuristics grant permission.

The [registry](../src/core/orchestrator/registry.ts) distinguishes provider, account, agent, model and session. It tracks availability, capacity, history and usage limits where reported. Live assignments use the reviewed pair and a maximum of two workers. The [general scheduler](../src/core/orchestrator/scheduler.ts) additionally supports prioritized graphs, resource estimates, cooldowns, backoff, targeted messages and host checkpoints. A timed-out executor retains its reservation until it exits.

## T3 boundary

Run `npm run check:t3` for a local CLI report. It checks command help, installation status and the endpoint class without starting OAuth, probing linked machines, reading provider usage or sending prompts. The JSON omits addresses and account names. A successful command means the CLI responded. Dispatch remains unverified until a trusted connection is evaluated.

After a connection, Settings → T3 Code lists missing safeguards. The [transport check](../src/core/adapters/t3-readiness.ts) requires host-enforced text-only isolation, supervised scratch launches with explicit model selection, scoped message reads, interruption scoped to the run and lookup by client request ID. Missing arguments and unsupported mandatory arguments block new launches. Core rechecks at dispatch. A read-capable isolated connection may still reconcile a known thread and run when the launch tool is unavailable. Provider authentication, capacity and project permissions are separate checks.

The installed T3 CLI 0.1.18 offers thread start, send, show and settle, provider/model selection and worktree options. It cannot enforce this desktop's text-only tool boundary or provide the required run-specific interrupt through that CLI path. The orchestrator's own permissions do not transfer to a desktop application. The desktop's local MCP transport has read scope. T3 Connect, T3 databases, existing sessions and credentials are untouched.

The [backend](../src/core/adapters/t3-backend.ts) requires a trusted transport enforcing text-only execution, discovery, launch with a request ID and model selection, scoped reads and interruption by both thread and run ID. A server schema or approval mode alone is insufficient. The current live desktop transport does not qualify. No environment switch bypasses this check.

With an eligible transport, RELAY opens a scratch thread per call with the initial message, checks the returned account and model, observes waiting states and collects the matching run's complete answer. It interrupts only owned runs. RELAY reserves the account in its own SQLite profile before launch. A lost response keeps the reservation in place across restarts. Normal completion ends the run and releases the lease. RELAY does not delete thread history. An explicit reconnect to the same origin checks the saved thread, run, account and model. Only a matching terminal status frees that account. The [controlled transport tests](../tests/unit/t3-backend.test.ts) exercise this lifecycle. Live authenticated concurrency remains unverified.

### Recovering a lost receipt

An explicit reconnect through a trusted text-only transport can use T3’s `t3_thread_list` filter for `clientRequestId`. The installed CLI lacks this filter. The desktop’s read-only MCP connection remains unchanged. Recovery sends only the saved request ID to the lookup. It never repeats the prompt, resumes a turn or sends an interrupt.

A lookup miss can mean the launch is still in flight. RELAY keeps the account unavailable if the result is missing, ambiguous, moved, paginated or inconsistent with the reviewed model and account. A thread can have later turns. RELAY accepts a recovered ID only when a separate thread read identifies a single first run with ordinal 1 matching the candidate. Running work stays reserved for the next explicit check. A matching terminal result frees the account without marking the original assignment successful.

If an interrupt response was lost, reconnect can check the known run in the same process. A late response cannot release a replacement reservation. SQLite checks the original receipt, including a fresh reservation ID on new runs. No extra grant or account setup enables this on an unsupported transport.

## Workspace and memory boundaries

[runWorkspaceGraph](../src/core/orchestrator/workspace-run.ts) is a host API for trusted, sandboxed executors. The host supplies a reviewed commit, paths, permission checks, cancellation, durable checkpoints and a validator. Each writer gets an independent branch and directory. The manager inspects Git changes and rejects out-of-scope paths. Integration checks the combined committed contents in a separate temporary checkout and returns conflicts or a focused repair. Completion waits for validation. A passed report leaves the owner's checkout untouched. Preserve task branches containing unique work. Cleanup requires evidence of integration and a clean owned checkout. Worktrees alone cannot restrict host access. The desktop does not expose arbitrary Git execution to workers.

The [branch review API](../src/core/orchestrator/branch-apply.ts) is available to trusted host code. Keep the manager, worktree records, reports, previews and original rollback receipt in the host. A renderer or worker must never supply the authorization decision or construct a receipt. For [two checked drafts](RELAY-CORE.md#commit-two-checked-edits-locally), Team uses a private Git index and the same locked checkout transition. The desktop never accepts arbitrary branch records or a caller-supplied Git target.

1. Use `createSandboxedMultiFileExecutor` with a text-only producer. The host snapshots approved paths before requesting edits. `stageAndCommitEdits` checks paths, links, ignore rules, size and sensitive content, then commits inside the owned worktree. The host needs exclusive write access during this operation. Validators should direct caches and build outputs outside the combined checkout. Unexpected files cause validation to fail and the checkout is retained for inspection.
2. A passing integration records the base commit, combined tree and each task ID, branch and commit. `previewValidatedBranches` recomputes that snapshot. A new commit requires fresh validation even if its tree is identical. Older reports remain readable but cannot authorize a preview. File and directory conflicts generate a repair task.
3. Review the owner branch, files and full diff. A truncated preview requires inspecting the remaining changes separately. `applyValidatedBranches` requires explicit authorization and the matching review digest. It rebuilds the tree, checks the owner branch and refuses overlapping edits, ignored files, hidden index entries and detached HEAD. It creates one commit with the owner and task heads as parents. An empty diff leaves HEAD unchanged.
4. Keep the original result for `rollbackAppliedBranches` in the same process. Rollback checks the repository, owner branch, applied tip, exact first parent and affected files. Copied receipts cannot undo changes. After a restart, inspect Git history and the checkout before any recovery.

Apply and rollback use a prepared Git ref transaction and a two-tree checkout to preserve unrelated staged and unstaged edits. The transaction locks the branch before updating files. Filesystem writes and Git ref updates cannot be committed atomically together. Keep other writers out during the transition. On interruption inspect HEAD, staged changes and working files before continuing. Never replay an uncertain operation automatically.

The existing SQLite mission receipts retain call metadata and dependency IDs. [World Tree export](../src/shared/orchestration-graph.ts) projects agent, task and dependency nodes from those receipts without copying source text or replies into another store. Selected memory still follows normal context review. The separate [graph checkpoint API](../src/core/orchestrator/bridge.ts) pauses interrupted work on load. Verify the result of an interrupted action before retrying.

## Reproduce the checks

Use the pinned runtime and prerequisites in the [README](../README.md). Run `npm test`, `npm run verify:foundation`, `npm run bench:team`, `npm run bench:og` and `node_modules/.bin/vitest run tests/contract/t3-mcp.test.ts`. The Git tests use disposable repositories.

Set `RELAY_TEST_CLI=1` for the [managed desktop test](../tests/e2e/managed-team.spec.ts). Add `RELAY_TEST_MANUAL_QUEUE=1` to exercise queue controls with two workers. On a constrained host, `RELAY_TEST_SERIAL_QUEUE=1` selects manual mode and checks that calls run one at a time. Only the two-worker test verifies overlap. It uses real installed CLIs with simulated loopback replies, checks distinct session IDs, verifies dependency ordering and reopens the mission. The separate `npm run test:opencode-ollama` check uses local inference. Live T3 acceptance requires two approved and authenticated instances, overlapping owned runs, collected outputs, a verified dependent result, cancellation and restart reconciliation.
