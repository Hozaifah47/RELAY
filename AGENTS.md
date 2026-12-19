# Resuming RELAY

Start with [the latest checkpoint](docs/STATUS.md) and [the ten-phase roadmap](docs/ROADMAP.md). These files carry progress between sessions. Use their newest entries to identify the current phase. At the first handoff, commit `aa5152e` completed the offline checks for Phases 1–4. Phase 5, multi-agent orchestration, was paused with a working team fixture. Preserve the existing implementation.

## Working agreement

- Announce each step before taking it. Work autonomously within one authorized phase. A request to preserve or review progress does not start another phase. When the user says “continue” at a phase boundary, work on the first incomplete phase only.
- Before implementing, read [the master specification](Relay-Codex-Prompt.md) in full and inspect [the kit](Relay-Codex-Kit/relay-briefs/). The [ObjectGraph brief](Relay-Codex-Kit/relay-briefs/Relay-ObjectGraph.md) extends memory requirements. The [UI brief](Relay-Codex-Kit/relay-briefs/Relay-UI.md) and [reference image](Relay-Codex-Kit/relay-briefs/Relay-Atlas.png) supersede the earlier visual direction. Only show Atlas highlights for real retrieval and confirmed context delivery.
- Apply the anti-slop skill during interface development and testing when available. The user chose the during-development mode. Preserve the warm terminal style and keyboard workflow. See the [Phase 4 review](docs/CODEX-REVIEW.md) for the latest coverage and limitations.
- Distinguish local fixtures from authenticated integrations. Keep provider-native execution blocked where isolation cannot enforce permissions. Live accounts, spending, external submissions and host changes require separate authorization.

## Verification and Git

1. Inspect the working tree, branches and remotes. Check upstream changes before editing. The expected origin is `https://github.com/Hozaifah47/RELAY.git`. Preserve user work and unrelated remotes.
2. Keep main stable. Use focused feature or fix branches, Conventional Commits and automatic pushes for tested checkpoints. Use pull requests for milestone integration when available. Respect branch protections. Never force-push, rewrite shared history or destructively reset. If authentication is unavailable, continue locally and report pending synchronization.
3. Follow the [README](README.md) for the pinned Node toolchain and test prerequisites. Run phase acceptance tests, relevant benchmarks, `npm test` and `npm run verify:foundation` before integration. Fix regressions. Keep credentials, personal profiles, databases, dependencies, caches and build output out of Git.
4. Maintain the README, changelog, ignore rules, environment example, roadmap and status record. Use Semantic Versioning and tag verified stable releases only.
5. Stop after each phase. Report scope, checks, limitations, current branch, latest commit, push status and outstanding changes. Remind the user to decrease effort for routine work and recommend the next phase's GPT-6.3 Astra effort from the roadmap. Wait for the user's instruction to start it.
