# RELAY engineering handoff

Start with [Status](STATUS.md), [roadmap](ROADMAP.md) and [decisions](DECISIONS.md). The [architecture](ARCHITECTURE.md) describes the permission boundary.

## 30 December audit

Base `7a4df1e` on `feat/t3-execution` matched origin/main. The checkout already had an unfinished T3 adapter, settings and reasoning selector. Preserve these changes. The only unrelated branch beyond main is the paused storage prototype. Keep it separate.

- Alpha.37 passed the installed clean-profile desktop check. Baseline Node 24.24.0 unit checks passed 458/459 under umask 077. The mode-preservation test creates a 0640 fixture and passed alone with umask 022. Type checking failed on a duplicate Memory comparison in the secondary navigation.
- The original ten phases already supply a SQLite history, scoped ObjectGraph retrieval, Yggdrasil, managed local teams, direct adapters, reviews, tools, routines, recovery, Ember and packaging. The exercise team and live managed teams have different owners and permissions. Keep exercise code out of production. Use the existing MCP SDK and mission receipts. No second database, new dependencies or T3 server needed.
- Installed T3 0.1.18 reports a running service and a Connect endpoint. CLI thread start offers stdin, JSON and worktrees but no per-launch permission mode. The existing backend guessed provider, launch and read shapes and lacked run correlation. Never infer a local transport, user login or tool isolation from the development harness.
- The owner requested continued work across feasible phases. Two concurrent development agents maximum. Keep app defaults offline and the unsupported OpenCode cloud route disabled. Stay within the storage rules in AGENTS.md.

## 30 December alpha.38 checkpoint

- Branch `feat/t3-execution` now passes the full unit suite (38 files, 492 passed), `t3-mcp` contract test (1/1), `bench:team` (2/2), `bench:og` (2/2), `check:runtime`, `typecheck`, `lint`, `format:check`, `foundation`/`offline` (24/24), acceptance E2E (34 passed, 0 failed, 16 conditional skips) and reproducible Linux packaging (`b6f6fe4e392d974ad27fa492fcda101207bac941cf95964caf30009862ba732c`).
- Fixed the `.brief` CSS collision (renamed dialog styles to `.reviewDialog`) and replaced ES2024 `Promise.withResolvers` in `tests/unit/t3-backend.test.ts` with an ES2023 `Promise`.
- Installed `release/desktop-alpha.38/relay-ember` alongside `alpha.37`, verified offline startup plus 17 production Playwright checks, backed up the Desktop shortcut to `.RELAY.desktop.alpha37-20261230T181224.bak` and updated `RELAY.desktop` (`metadata::trusted: true`).
- Live RELAY-to-T3 prompt dispatch remains read-only/blocked until enforceable native text-only tool isolation is available. Older `release/` artifacts (11 GiB total) remain untouched pending explicit cleanup confirmation.
