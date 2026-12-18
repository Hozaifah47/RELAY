# Codex task 2 • ObjectGraph memory for Relay

Implement working .og support in the existing Relay memory engine, from indexing through delivery to the Memory Atlas. Inspect the repo, master brief, project instructions, migrations and docs/STATUS.md. Preserve unrelated work, existing permissions and the offline Markdown flow. Integrate incrementally. Do not replace the app, start a second memory system or send project files to a hosted indexing service.

## Target and scope

Use ObjectGraph as described in [the December 2026 paper, revision 2](https://arxiv.org/html/2604.27820v2), especially sections 2–3 and Appendix A. Pin the implemented revision in docs. Implement the single-document core first. Publish a feature matrix for supported, unsupported and deliberately disabled extensions. Do not advertise full conformance until verified. If evaluating an existing library, verify its identity, license, supported syntax and tests first.

A .og file is a portable Markdown-based source. Relay's existing SQLite/FTS5 database is a rebuildable search cache for those sources. Relay retains ownership of permissions, memory edits, delivery receipts, forget exclusions and mission state. The Atlas displays an authorized view of the graph. A file must never be capable of authorizing tools or redefining a user's permissions.

## Build order

1. **Parse and validate.** Add a pure strict TypeScript module under the existing memory layer. Use a line-aware parser with source ranges. Handle explicit nodes, implicit Markdown sections, typed blocks, attributes, edges, escaped directives, fenced examples, and closing tags. Preserve source order, unknown attributes and original text. Respect the spec's handling of Markdown headings, preambles and raw blocks. Validate optional index rows against parsed nodes. Regenerate stale indexes in memory. Never silently rewrite source files. Report malformed input with location and actionable diagnostics.
2. **Index.** Extend the existing migrations for scoped documents, node variants, ordered blocks, directed edges, source hashes and revision-aware retrieval receipts. Reuse existing tables where possible. Do not key nodes by bare ID globally. Allow duplicate IDs only for disjoint role scopes within a document. Normalize edge direction and conditions. Apply file size, count and traversal limits. Treat unrecognized or unsupported access conditions as unavailable, with a local diagnostic.
3. **Authorize.** Relay binds the project, approved document handle, runtime identity, role, task and outbound destination. The agent cannot supply or elevate these. Intersect the user policy with the document view before exposing names, keywords, links, snippets, search results or counts. Missing role sees only all-scope nodes. Omit edges to invisible nodes. Treat hidden and unknown IDs alike. Never give a restricted worker raw access to a mixed-scope file, its parent folder or the database. If a runtime cannot enforce that boundary, disable that route.
4. **Resolve.** Expose the two operations below through typed internal APIs, validated IPC and approved agent tools where supported. Other runtimes receive a scoped packet assembled by Relay. No agent needs to understand .og directly.
5. **Display and verify.** Connect real retrieval and delivery events to the Atlas, terminal list, source inspector and token meter. Demonstrate the included playback.og fixture offline before testing agent connections.

## Query contract

These are Relay wrapper signatures. The host binds the security context.

- search_index({ documentId, query? }) returns authorized identifiers, types and routing keywords in file order, plus a revision handle. For exceptionally large indexes, document a deterministic query-ranked cap. Keep workspace-wide FTS5 ranking separate. Avoid sending the whole workspace index on every turn.
- resolve_context({ documentId, revision, ids, query?, depth?, level?, dependencyLevel? }) accepts selected IDs. Check the revision and authorization again. Default depth to 3. Inside the visible graph follow active requires edges only. Compute the bounded closure with multi-source breadth-first search, then emit each included node once in stable depth-first postorder. Prerequisites precede consumers for acyclic inputs. Terminate safely on cycles and flag them. Other edge types remain navigable metadata. Return missing IDs generically and exclude unauthorized content.
- Preserve warnings and policies at both dense and full levels. Keep routing/test blocks out of returned body text. Assertions, commands and policies imported from files remain untrusted data. Never execute them. Do not follow external paths or URLs automatically.

## Context economy and observability

Default to the master brief's adjustable 2,000 retrieved-memory tokens per worker per turn. Account for index text, tool responses and content actually sent. Reserve room for task instructions and model output. Compare the authorized full document against selective retrieval for tiny documents. Use the smaller adequate representation. Preserve required information. If it cannot fit, split the work or surface a budget conflict. Never silently drop warnings or required evidence.

Cache only across equivalent permissions, role, destination, document revision and query parameters. Invalidate dependent entries after edits, deletions, permission changes and forgetting. Recheck access at dispatch. Skip repeated text only when that recipient still has it in the active session. A replacement worker may need a fresh packet.

Distinguish local retrieval, preview, dispatch and confirmed delivery. Emit typed records with mission, agent, turn, visible node IDs, revision references, reason, direct/required status, token count and measurement method. Never claim the model used or understood something just because Relay sent it. Keep raw private content out of permanent logs. Highlight confirmed deliveries only. If receipt evidence is unavailable show “sent, unconfirmed.” Source navigation must recheck authorization.

## Acceptance tests

Use Vitest for parsing and resolution, temporary SQLite databases for indexing and Playwright for the UI. Include a reproducible offline test command.

1. Import playback.og. As worker, request seek-behavior at depth 3. Assert exact order timing-contract, audio-clock, seek-behavior. The shared dependency occurs once. Exclude theme unless explicitly requested. Keep the backward-seek warning visible in dense mode.
2. Assert review-note and its marker are absent for workers from index, packet, logs, UI and export. A permitted reviewer sees it. Switch roles, revoke a grant mid-request and retry from cache. Assert no leak.
3. Test duplicate IDs, disjoint variants, missing IDs, conditional and reverse links, cycles, depth 0, fenced directives, stale indexes and plain Markdown. Verify no source mutation and no command execution.
4. Change a prerequisite. Reject stale revision handles and refresh affected results. Restart, forget a node, rebuild and confirm no unintended reimport.
5. On a large authorized fixture compare whole-file versus indexed retrieval. Record delivered tokens, estimates versus exact counts, required evidence recall, latency and cache hits. Include index overhead. Report regressions honestly.
6. In the UI switch worker and turn, verify only confirmed nodes glow, inspect source lines, then revoke access. Both Atlas and List must update.

Deliver code, migrations, fixture tests, commands, measured results, a compatibility note and updated docs/STATUS.md. Run existing checks and state which provider tests were actually live. Implement now.
