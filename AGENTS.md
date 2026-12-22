# Resuming RELAY

Start with [the latest checkpoint](docs/STATUS.md) and [the ten-phase roadmap](docs/ROADMAP.md). Use the newest entries to identify where to resume, even in a fresh account without chat history. Preserve the existing implementation.

## Working agreement

- Announce each step before taking it. Work autonomously within one authorized phase. A request to preserve or review progress does not start another phase. When the user says “continue” at a phase boundary, work on the first incomplete phase only.
- Before implementing, read [the master specification](Relay-Codex-Prompt.md) in full and inspect [the kit](Relay-Codex-Kit/relay-briefs/). The [ObjectGraph brief](Relay-Codex-Kit/relay-briefs/Relay-ObjectGraph.md) extends memory requirements. The [UI brief](Relay-Codex-Kit/relay-briefs/Relay-UI.md) and [reference image](Relay-Codex-Kit/relay-briefs/Relay-Yggdrasil.png) supersede the earlier visual direction. Only show Yggdrasil highlights for real retrieval and confirmed context delivery.
- Prioritize launching and managing new installed Codex and OpenCode sessions from RELAY. Keep existing terminal sessions separate. Prioritize orchestrating useful agent work in isolated workspaces with Observe, Supervised and explicitly scoped Autopilot permissions. Follow the [agent file boundary](docs/ARCHITECTURE.md#agent-file-permissions) when adding tools. See the [session and gateway boundaries](docs/ARCHITECTURE.md#installed-cli-sessions).
- Keep Ember V3 separate from RELAY branding. Before changing the minimized desktop companion, read its [instructions](Ember-Terminal-v3/ember-companion/CODEX.md), [runtime guide](Ember-Terminal-v3/ember-companion/README.md) and [integration checks](docs/EMBER-REVIEW.md). Only real lifecycle events may drive fixed status messages.
- Apply the anti-slop skill during interface development and testing when available. The user chose the during-development mode. Preserve the warm terminal style and keyboard workflow. See the [authority and recovery guide](docs/ARCHITECTURE.md#authority-and-recovery) for the original permission coverage and limitations.
- Keep new profiles empty in development and production. Isolate simulated agents and sample inputs in automated tests. Check the packaged app for demo content and preserve existing user profiles.
- Distinguish local fixtures from authenticated integrations. The owner authorized their own accounts for RELAY integration tests through supported sign-in flows. Keep provider-native execution blocked where isolation cannot enforce permissions. Spending, external submissions and host changes require separate authorization. Keep personal details and credentials out of the repository.

## Verification and Git

1. Inspect the working tree, branches and remotes. Check upstream changes before editing. The expected origin is `https://github.com/Hozaifah47/RELAY.git`. Preserve user work and unrelated remotes.
2. Keep main stable. Use focused feature or fix branches, Conventional Commits and automatic pushes for tested checkpoints. Use pull requests for milestone integration when available. Respect branch protections. Never force-push, rewrite shared history or destructively reset. If authentication is unavailable, continue locally and report pending synchronization.
3. Follow the [README](README.md) for the pinned Node toolchain and test prerequisites. Run phase acceptance tests, relevant benchmarks, `npm test` and `npm run verify:foundation` before integration. Fix regressions. Keep credentials, personal profiles, databases, dependencies, caches and build output out of Git.
4. Maintain the README, changelog, ignore rules, environment example, roadmap and status record. Use Semantic Versioning and tag verified stable releases only.
5. For final project verification, check every local and remote branch for work missing from main. Integrate all tested project changes into main, preserve branch history and verify that main contains the checkpoints. Repeat acceptance and packaging from a clean checkout of that exact main commit. Record the result separately. If code changes again, repeat final verification on the new main revision.

## Handoff after every phase

1. Update the roadmap checklists and prepend a checkpoint to `docs/STATUS.md`. Record the tested code commit, completed work, verification commands and results, limitations, unresolved issues and the next step. Preserve earlier records. Keep these instructions current when the user changes the workflow.
2. Check that the handoff links, specifications and referenced evidence are tracked. Commit and push the handoff with the phase. Fetch again and verify that the remote branch contains the checkpoint and handoff files. If integration or synchronization is pending, identify the branch and commit to resume from and explain what remains local.
3. Stop and report the current branch, latest commit, push status, outstanding changes, results and limitations. Include a short prompt the user can paste into a fresh account to resume from the repository. Remind them to lower effort for routine review and recommend the next phase's GPT-6.3 Astra effort from the roadmap. Wait for explicit instruction before starting it.
