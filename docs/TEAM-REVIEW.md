# Phase 5 · Local team orchestration

Verified on 19 December 2026 at `b447831`. These exercises now run in the [isolated acceptance build](../README.md#permissions-and-test-isolation). See [adapter coverage](ADAPTERS.md) and the [handoff](STATUS.md).

## What runs

| Route | Local behavior |
| --- | --- |
| Auto | Filter the permitted fixture profiles. Use Solo for one slot or a serial dependency chain, Parallel for independent tasks with two slots. Direct digest requests keep their local path. |
| Solo | One active task and one worker profile. Verification still runs locally. |
| Pair | Serialize work and add a separate ACP review of the artifact manifest before Relay verifies the content. |
| Parallel | Run ready tasks in bounded batches, including independent sessions on one profile. |
| Council | Two fresh sessions independently propose plain or titled output. The lead compares heading overhead under the same content requirement. The deterministic plain winner preserves the required text. OrpheTune source remains fixed to the approved templates. |

The default budget is two active tasks including the lead, 32 ACP calls, 16,000 reserved tokens, 60 active seconds, one retry per transient local task failure and two repair rounds per mission. Each attempt consumes a call and reserves o200k_base counts for the serialized prompt and expected fixture response before dispatch. These figures exclude ACP framing. The fixture reports no provider usage or price. There is no spending route. An interrupted attempt retains its reservation.

Text plans contain up to 12 named tasks. Each worker sees the shared goal, its own lines, prerequisite hashes, directed messages and any scoped handoff. A worker cannot add tasks, choose a path, change a destination or invoke a tool. Messages carry a unique ID, task, sender, recipient, kind and state. Questions and blockers are messages. The fixture acknowledges IDs and gives no advice. A repeated pending message is rejected and the room accepts at most 32 owner messages per mission. Links from owners must reference completed prerequisites. There are no autonomous replies.

## Evidence

| Check | Result |
| --- | --- |
| [OrpheTune](../tests/unit/team.test.ts) | Same-profile and mixed-profile runs reopened distinct Parser and Display sessions' evidence. Display acknowledged the millisecond contract. The integrated playback test failed on a backward seek to 1,020 ms, then passed after repair. Original and integration HTML matched the fixture. A conflicting staged file survived. |
| [Scheduler and recovery](../tests/unit/team-orchestration.test.ts) | Verified graph rejection, lease limits, stale completion, bounded repair, transport retry, call and token ceilings, exhausted time, invalid proposals, directed delivery, denied replacement, interruption, cancellation, legacy restore and reassignment. A corrected branch kept the independent task's session. |
| [File review](../tests/e2e/team.spec.ts) | The desktop walkthrough denied creation and found the folder empty. It approved Summary.txt, reopened the file, restarted, rolled it back and found the folder empty again. Stop after testing disabled apply. A second walkthrough paused a twelve-task queue twice and cancelled it from the keyboard. Native picker and confirmation responses were stubbed. Files and SQLite were real. |
| OpenCode | Local SDK initialization, named profile, independent sessions, advertised load support and a fixture load request. No installed or authenticated ACP process was exercised. |
| Antigravity | Local SDK initialization, named profile, mixed sessions and refusal of unsupported load. No installed or authenticated ACP process was exercised. |
| Other destinations | Blocked. Both fixtures use the same bundled child, without native tools or imported memory. Live negotiation, destination consent and OS isolation for provider-native operations remain unverified. |

## Recovery and file scope

Pause stops outstanding work and preserves successful tasks. Resume uses new sessions with the same task outputs, prior attempts and available dependency evidence. Stop cancels remaining work. Restart drops outstanding leases and marks sent messages without acknowledgments unconfirmed. Correct a paused or completed text task before applying any file. This invalidates its descendants and review token. Staged revisions stay in the profile. The previous teams menu lists up to 50 recent runs per workspace.

The supported change is creation of a new top-level file. Relay snapshots absent target names and the target directory identity. It tests the combined staged files and rechecks them before apply. OrpheTune writes only inside the disposable sample. For text missions an approved project folder is optional. Existing files, arbitrary code patches and worktree merges are outside this path. Apply is selective and each file is independent. Review expires after two minutes. Refresh it before requesting a new decision.

A rollback requires the recorded device, inode, times and content. Relay moves the entry into a private temporary directory and rechecks its identity and bytes before removal. If a write or rollback is interrupted, inspect the named target and any hidden `.relay-rollback-*` directory there. Preserve conflicting files. Relay marks uncertain effects and blocks automated retries. Reconcile manually before starting another plan. Revocation clears the project's SQLite team records. Existing created files and isolated disk copies remain. Local history and copies are plaintext. Keep secrets out of plans.

## Measurements

Ubuntu 26.04.1 x64, i5-1135G7, 3,311,184 KiB visible RAM, Node 24.24.0. One [benchmark](../tests/bench/team.test.ts) sample per configuration with a warm tokenizer, full OrpheTune checks and SQLite checkpoints. A 5 ms Linux sampler counted ACP children and summed their resident memory. It can miss short peaks and double count shared pages. It excludes Electron, the parent and playback test processes.

| Fixture profiles | Wall time | Simultaneous children | Peak sampled RSS | Calls | Reserved tokens | Repairs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| OpenCode twice | 194 ms | 2 | 95,432 KiB | 4 | 664 | 1 |
| OpenCode and Antigravity | 167 ms | 2 | 97,292 KiB | 4 | 668 | 1 |

Each run used 1,240 bytes of workspace files and 907,456 bytes in the temporary profile including SQLite and its open journals. Counts vary with generated IDs. These samples do not establish comparative runtime performance.

## Scoped anti-slop review · PASS

The [terminal brief](../Relay-Codex-Kit/relay-briefs/Relay-UI.md) guided the changes during development. Energy 2, rhythm 2, motion 1. The goal is the heading. State and usage share compact rows so the selected file and decision fit together on desktop. The [1366](screenshots/team-1366.png), [1024](screenshots/team-1024.png) and [360](screenshots/team-360.png) captures show the same review. The narrow view scrolls vertically.

| Checks | Evidence |
| --- | --- |
| R-02, R-15 through R-18, R-28, R-36, R-38, C-5 | Plain action labels, explicit fixture notice and reserved-token label. Evidence comes from acknowledged IDs, measured budgets and actual file checks. |
| R-03, R-24, R-32, R-39, C-4 | Reduced-motion walkthrough at all three widths checked horizontal overflow and visible Stop. Enter and Space operated plan review and queue controls. Native labels and visible focus remain. |
| R-23, R-25, R-33, R-34, R-37, R-40 | Existing React controls, warm palette and [reviewed contrast](MEMORY-REVIEW.md). No added asset, theme, network script or animation. |
| R-26, R-27, R-35, C-2 | The [desktop scenarios](../tests/e2e/team.spec.ts) exercised invalid limits, empty Room, queued and delivered messages, a correction, profile changes, review expiry refresh, denial, rollback and history. The production build passed. |
| R-05, R-06, R-07, R-11, R-20, R-21, R-29 through R-31, C-1, C-3 | Source Serif identifies the goal. JetBrains Mono aligns task names and hashes. Gold draws attention to review. The existing map grid locates related tasks. The terminal keeps its square controls, dark surface and persistent dock. |

Yggdrasil, branding and other shell views were outside this edit.
