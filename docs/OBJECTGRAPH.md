# ObjectGraph in Relay

The target is [ObjectGraph revision 2, 9 December 2026](https://arxiv.org/html/2604.27820v2). Sections 2 and 3 and Appendix A were checked against the [revision 2 paper mirror](https://borowiecki.dev/pdf/2604.27820#page=5). Relay implements the single-document subset below. The [project brief](../Relay-Codex-Kit/relay-briefs/Relay-ObjectGraph.md) specifies the wrapper and its security requirements. Full conformance remains unverified.

## Try the offline path

1. Put a copy of [playback.og](../Relay-Codex-Kit/relay-briefs/playback.og) in a test folder. Choose the folder in Relay, press F3 and open the file. A folder approved before Phase 3 keeps its original note-only permission until selected again through the native picker.
2. Select `seek-behavior`, choose **Dense**, keep depth 3 and preview. Expect `timing-contract`, `audio-clock` and `seek-behavior` in that order, once each. Check the backward-seek warning. **View source** opens the permitted text and active links with the revision and original line range. The seek node begins on line 15.
3. Send to the local worker. Only the three acknowledged nodes receive checkmarks. Preview a separate turn for `theme` and switch between the turns. The activity log and token breakdown show the evidence for each operation.
4. Request reviewer access. The native prompt identifies the document and project. After approval, open `review-note`. Revoke access and reopen the worker index. The reviewer content and prior turn history must be absent.
5. Forget a node from its source view and rebuild in Settings. Restore its exclusion from the same document. The file on disk remains unchanged.

## Compatibility matrix

| Feature | Support and limits |
| --- | --- |
| Files | Read-only .og input, case insensitive. Unfenced node declarations in Markdown and text also use graph isolation. Plain notes keep the FTS5 flow. The folder reader excludes links, ignored paths, binaries, likely secrets and common build outputs. Limits are 1 MiB per file, 64 MiB and 10,000 eligible files per folder. |
| Structure | Explicit nodes, implicit H1 and H2 sections, unique slugs, preamble, implicit full text, code fences including list openers, raw bodies, escapes, trailing comments and end tags. Reserved directives accept up to three leading spaces. Malformed node declarations fail closed. The parser preserves the original input, positions, order and unknown attributes. No serializer or source rewriting. |
| Attributes | Bare, quoted and boolean values. ID, role and type names use letters, numbers and underscores with dots, colons and hyphens allowed after the first character. Maximum 191 characters. Scopes use comma or pipe separators. Duplicate IDs require disjoint roles. Confidence must lie in [0, 1]. |
| Blocks | The 17 content kinds from the paper's Table 1, including code. Dense keywords use pipes and are checked against 32 offline tokens at import. Dense falls back to summary or title. Warning and policy text survives either disclosure level. Routing and tests never enter returned bodies. Assertions and change records are inert text. |
| Index and diagnostics | Five-column file index rows are checked against the nodes. Relay regenerates routing rows locally. Bad structure yields a line, column and remediation with the previous view removed. Up to 16 diagnostics are displayed. A document may contain 5,000 nodes, 20,000 directed edges and 30,000 blocks. |
| Links | Forward, reverse and bidirectional declarations retain their declaring variant. Only active `requires` edges expand. Quoted `query contains TEXT` conditions match case insensitively. Related, contradictory, replacement, verification and other typed links are navigable in the inspector. Packet links stay inside the selected closure. |
| Visibility | A missing role sees only `all` in the resolver. The desktop supplies worker or a temporarily approved reviewer. Unsupported access predicates such as `when`, role aliases and block-level scopes disable the node. Unsupported edge conditions disable the edge. Unknown attributes never grant authority. Authors must keep private prose out of public blocks. |
| Disabled | External targets, tool calls from files, executable assertions, custom block schemas, automatic trust in author policies and cross-file resolution. No graph export, provider connection, parent-directory access or agent-controlled role selection. |
| Outside this subset | Conversion, executable assertion decision rules, lifecycle automation, session stubs, semantic search and hinted or compact index formats. |

## Host and data boundaries

Migration 006 stores project-scoped documents with internal SHA-256 hashes, opaque revision handles, ordered variants, blocks, normalized edges, receipts and content-free exclusions in Relay's existing database. The plain-note chunk index, MCP comparison and digest writer cannot read graph rows. Upgrading reclassifies cached mixed notes before opening history. Local settings save depth and detail only on a **Save preferences** action. Removing preferences or revoking the folder clears them.

The desktop validates requests at the preload, main and utility boundaries. The active project, approved document, current revision, role, local destination, evidence-check task and runtime come from the host. Only the trusted desktop can request the native grant. No agent has access to the desktop bridge. Document scope cannot protect a file from someone who already has access to the disk.

[Yggdrasil](YGGDRASIL-REVIEW.md) receives a separate projection of up to 5,000 authorized IDs with titles, types, line ranges, visible parents and active relationships. This projection excludes body text. The ranked keyword rows retain their 128-row cap. The canvas and List use the same turn and membership checks. A focus ring or a line connecting two nodes gives no evidence of delivery.

- `search_index({ documentId, query? })` returns authorized IDs, types, routing keywords and a revision. The normal order is file order. Over 128 visible rows, the first 32 distinct query terms score substring matches in the ID (6), title or keywords (3), and permitted body (1). File order breaks ties and orders the final 128. An empty query returns the first 128. Workspace FTS5 scores are separate.
- `resolve_context({ documentId, revision, ids, query?, depth?, level?, dependencyLevel? })` accepts 1–256 IDs, a query up to 500 characters and depth 0–64, default 3. The default is full text with dependencies at the same level. Multi-source breadth-first search establishes distances. Stable depth-first postorder emits each member once. A cycle is flagged. Hidden and unknown IDs both contribute only to a missing count.
- The desktop receives a preview. The only enabled recipient is a fixed local reader using a MessageChannel inside Relay Core. It receives a serialized frame, parses the evidence and replies with the ordered IDs, agent, turn and hash of the received bytes. This is a local transport check. It provides no evidence of model reasoning, usage or provider delivery. External runtimes remain disconnected.
- Dispatch consumes a single pending turn after a fresh folder scan and budget, revision, role and digest checks. Missing evidence and budget conflicts block submission. The receiver must return matching evidence and the scope must still hold after submission. Missing or mismatched acknowledgments leave **sent, unconfirmed**. An interrupted dispatch without submission evidence stays interrupted. No automatic resend.
- The last 50 turns per revision store IDs, direct or prerequisite reasons, mission, agent, task, destination, stages, times, measurements and hashes. They omit query text and document prose. Source navigation checks the current authorization again. The watcher signals the renderer to discard stale views. A role change, source update, rebuild, exclusion or removal invalidates the affected receipts and cached previews. Reviewer access also expires on project switch and restart.
- The cache holds up to four views and eight assemblies per view. Reuse requires matching identity, scope, task, session, selection, revision and budget. A cache hit still sends all selected evidence. Forgetting removes all variants of a document-local ID and incident edges. A hash scoped to the project, path and ID prevents reimport until restoration. Copies, renamed files, independent exports and backups are outside this guarantee. The local database is plaintext.

## Token accounting and measurement

Relay counts the serialized frame with the bundled `o200k_base` tokenizer. The separate estimate is UTF-8 bytes divided by four, rounded up. The retrieved-memory budget defaults to 2,000 and ranges from 100 to 8,000. It includes direct routing rows, tool framing and evidence. Instructions are counted separately. The local test envelope reserves 1,024 output tokens within 12,288 total. These limits describe this offline path. No provider quota or billing is inferred.

The desktop index stays local. Selective delivery sends routing rows only for direct selections. A whole representation is eligible when the closure covers every visible node at full disclosure and is no larger than selective delivery. A conflict preserves the preview and requires a revised selection or budget. Nothing silently removes required evidence.

Run `npm run test:og` and `npm run bench:og` offline after installing dependencies. Run `npm run test:e2e` for the built desktop. [The benchmark](../tests/bench/objectgraph.test.ts) creates temporary databases and generated fixtures, opens the index, previews 11 times, dispatches the last turn and checks the actual received bytes. The whole comparator uses all authorized nodes and the same header. Raw source counts are included separately.

### Recorded run on 19 December 2026

| Measurement | Tiny, 1 node | Large, 1,204 nodes |
| --- | ---: | ---: |
| Source tokens | 14 | 37,803 |
| Authorized whole frame, exact / estimated | 103 / 101 | 54,694 / 63,957 |
| Delivered frame | Whole | Selective |
| Delivered tokens, exact / estimated | 103 / 101 | 298 / 308 |
| Instructions / index / framing / evidence | 67 / 0 / 2 / 34 | 67 / 24 / 5 / 202 |
| Required facts found | 1 of 1 | 3 of 3 |
| Assembly cache hits | 10 of 11 | 10 of 11 |
| Import / search, ms | 12.04 / 4.55 | 34.64 / 16.36 |
| First preview / median of ten repeats, ms | 10.81 / 2.24 | 15.54 / 4.91 |
| Dispatch through acknowledgment and recheck, ms | 4.93 | 5.15 |

The tiny selective alternative required 121 tokens. Even the smaller whole frame had 89 more tokens than the raw tiny source. The large fixture is synthetic and favorable to narrow retrieval. Recall measures three literal facts and ordering, without a model quality evaluation. Timings are single-host observations on Ubuntu 26.04.1, Node 24.24.0, with the tokenizer loaded before timing. Fresh turn UUIDs can change token counts slightly. Reconciliation still reads the eligible folder, including on cached requests.
