# Phase 4 · Codex and permissions

The offline exit check passed on Ubuntu 26.04.1 x64 with an i5-1135G7 and 3,311,184 KiB of visible RAM. The [verification record](STATUS.md) gives the commands and the host sandbox limitation. Live account verification remains pending.

## What ran

| Surface | Result | Evidence |
| --- | --- | --- |
| Installed runtime | Pass for metadata | [Local contract test](../tests/contract/codex-local.test.ts) started Codex 0.179.0 over stdio, checked its version, observed a signed-out temporary profile and read 12 visible models. Opening a native turn was refused. |
| Fixture | Pass | [Adapter tests](../tests/unit/codex.test.ts) exercise pagination, model selection, protocol fragmentation, duplicate requests, malformed responses, process death, interruption and split sensitive text. |
| Approval and restart | Pass | [Desktop recovery](../tests/e2e/desktop.spec.ts) denied draft.md, approved result.md, enumerated the directory, interrupted, reopened Relay and restored the checkpoint. Only result.md existed before and after recovery. |
| Authority | Pass | [Policy tests](../tests/unit/permissions.test.ts) change worker, delegate, project, domain, executable, destination, path, action, revision, proposal text and expiry. The broker requires both principals and honors a delegate block. |
| Correction and revocation | Pass | [Desktop walkthrough](../tests/e2e/permissions.spec.ts) tested a compact fixture, compared and restored wording, stopped a superseded turn, approved draft.md for an hour and revoked the grant while result.md was pending. Only draft.md existed. |
| Uncertain effects | Pass | The tests substituted a symlink, rejected mismatched contents, verified matching bytes without a second write and closed a separate collision as unverified. The original file remained intact. |
| Live model, sign-in, paid usage and native tools | Blocked | The runtime probe has no host account or network access. The local fixture uses fixed proposals and synthetic usage. Its model choice tests routing only. |

## Reviewing access

**Settings** selects the global execution mode. Each project has separate grants and blocks. Before a folder is selected, the local workspace has its own scope. A tool block removes grants for that tool. Unblocking requires another authorization to perform a restricted action. Changing mode, blocking or revoking stops active exercises. Stop cannot undo completed effects.

| Scope | What survives |
| --- | --- |
| Once | One exact action. A pending file review expires in two minutes. |
| Task | Matching requests until the current task ends. Per-session duplicate protection still prevents a second write to the same name. |
| One hour or workspace | Autopilot may reuse an identical reviewed fixture request in a fresh directory until expiry or revocation. Changing the model, brief, file or content requires another decision. |
| Calculator | A native user decision covers one launch or up to a day for the exact executable and arguments. Migration 007 removes previous unscoped grants. |
| Digest or context delivery | Fresh review even in Autopilot. The graph receipt still requires a matching acknowledgment before confirming a node. |

Saved versions and local history contain plaintext. The editor offers the latest 20 versions for the current workspace. Prompt and message checks recognize common credential patterns and are heuristic. Never enter credentials into a brief. Relay accepts no application secrets for this connection. The probe uses a disposable home and retains no credential material. The [adapter notes](ADAPTERS.md) describe isolation and supported paths.

Use **Verify existing file** after an uncertain write. Relay opens the original directory without following a final symlink and checks the file against recorded evidence. Use **Close as unverified** to leave a missing or modified output unresolved and allow a fresh exercise. Neither operation rewrites the file.

## Scoped anti-slop review · PASS

The [terminal brief](../Relay-Codex-Kit/relay-briefs/Relay-UI.md) guided this desktop workflow during implementation. Energy 2 keeps color for approvals, errors and navigation. Rhythm 2 groups the prompt, checks and history under short disclosures. Motion 1 keeps state changes immediate. See the [desktop](screenshots/brief-1366.png), [compact](screenshots/brief-1024.png) and [narrow](screenshots/brief-360.png) captures.

| Checks | Evidence |
| --- | --- |
| R-02, R-17, R-18, R-28, R-38 | The fixture, installed probe and planned token budget have separate labels. File review names the requester, destination, proposed contents, expiry and permission lifetime. |
| R-03, R-24, R-32, R-39 | With reduced motion, F2 opened Agents, Enter opened connections and Space regenerated checks without replacing instructions. Stop stayed visible at widths 1366, 1024, 780 and 360. The tested shell and editor regions had no horizontal overflow. Textareas wrap and resize. |
| R-23, R-25, R-33, R-34, R-37, R-40 | React and CSS Modules use the existing terminal type, focus outlines, palette and bundled fonts. The controls inherit the [reviewed contrast combinations](MEMORY-REVIEW.md). No new network assets were added. |
| R-26, R-27, R-35 | The desktop test exercised absent installation, empty permissions, valid selection, disabled secret submission, saved versions, correction, revoke, block, unblock, all three modes and recovery from an existing file. No page or console errors were recorded. |
| R-36 | In the final walkthrough the app became ready in 1,046 ms. The first pending approval appeared in 852 ms including Playwright scrolling, the child launch and polling. This is a single fixture measurement. |

The installation was unavailable in the screenshots because the test harness intentionally limits PATH. Installed metadata was tested separately. Multi-agent scheduling and interactive Yggdrasil work remain outside this phase.
