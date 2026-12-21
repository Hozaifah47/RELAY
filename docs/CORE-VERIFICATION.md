# RELAY Core · Clean main verification

On 21 December 2026, `main` and `origin/main` matched at `f351c17c0f5f9ece3d8bfcf2bc0fbd220b204137`. This includes Core code `d281b9d` and the Antigravity checkpoint `d400408`. All 21 other local branch tips and their remote counterparts were ancestors. This report follows the tested tree in a documentation-only update.

## Linux candidate

| Property | Result |
| --- | --- |
| File | `Relay-0.1.0-alpha.4.AppImage` |
| Bytes | 130,782,793 |
| SHA-256 | `265219b4090081a0858983aa6729a952779c81571500e812dc76f6e3ab47e766` |
| Toolchain | Node 24.24.0, npm 10.9.9, Electron 45.8.1, SQLite 3.54.1 |

The package was built locally with publishing disabled. The checksum identifies this copy. The archive check verifies launcher, branding, migrations and notices and rejects test resources and known sample prompts. All seven Ember runtime files, including the sprite, matched the supplied files byte for byte.

## Procedure

A new independent clone started clean at the detached main revision. Ran `npm ci --no-audit --no-fund`, `npm run browser:install`, then the checks below. The checkout stayed clean. The exception for the development Electron sandbox was confined to disposable acceptance profiles.

| Check | Evidence |
| --- | --- |
| `npm test`, `test:workflows`, `test:ember` | 189 unit cases, 14 workflow cases, 10 supplied Ember tests and three integration tests passed. Focused suites overlap. |
| `test:cli-local`, `test:antigravity-local` | Codex and OpenCode opened and stopped isolated sessions. Antigravity negotiated ACP v1 and denied access in an empty profile. The headless path blocked unsigned use. |
| `bench:team`, `bench:og` | Two test workers completed in 213 and 211 ms. Both graph sizes passed. At 1,204 nodes, recall was 3/3 with 304 tokens versus 54,700 whole. Warm median 7.67 ms, 10/11 cache hits. |
| `RELAY_TEST_CLI=1 RELAY_TEST_UNSANDBOXED=1 npm run verify:foundation` | Node and Electron SQLite checks, types, lint, formatting, 24 focused tests, build and 25 desktop cases passed. Three cases for production or private X11 ran separately. |
| `RELAY_TEST_UNSANDBOXED=1 RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh companion.spec.ts` | Three private X11 cases passed, including click-through, window controls and real task status transitions on the acceptance target. |
| `npm run dist:linux` and extracted runtime | The standalone check passed at 125% scale, including SQLite and FTS5. No Chromium web requests or owned TCP or UDP sockets appeared in ten samples. Short-lived connections can escape sampling. Ten packaged tests passed. |

For the packaged check, set `RELAY_BINARY` to the absolute extracted AppRun path. The extraction used a symlink to the existing system Chromium sandbox helper as in the [launcher review](EMBER-REVIEW.md#ubuntu-xwayland-shortcut). The AppImage and system helper were unchanged. Run on a private display with the tools listed in the [README](../README.md#verify).

```sh
RELAY_TEST_CLI=1 RELAY_TEST_STANDALONE=1 \
  bash scripts/test-ember-x11.sh clean.spec.ts core.spec.ts provider.spec.ts \
    companion.spec.ts objectgraph.spec.ts cli.spec.ts personal.spec.ts \
    --grep-invert 'X11 desktop passes'
```

The X11 compositor logged transient window and region warnings. No test failed in the clean run. The 1,000-node view opened in 225 ms with a 16.7 ms median focus frame interval. Short Ember samples measured 0.50% renderer CPU in Roam and 0.08% with reduced motion. Each sample lasted 1.5 seconds.

## Desktop handoff and limits

The desktop launcher uses the verified extraction and retains the existing XWayland selection logic. Four cases passed through the wrapper using disposable profiles. The shortcut now points to alpha.4. No existing profile was opened or cleared by installation. Existing history may remain visible. New profiles were checked twice for empty conversations, missions, sources, tasks, routines and catalogs. The production bridge rejects the exercise operations.

Model switching and streaming used a local test server. Antigravity task execution and cancellation used a disposable CLI. The signed-in metadata result is documented [separately](ANTIGRAVITY.md). Live generation with a dedicated profile and native CLI tool execution remain unverified. See [provider limits](RELAY-CORE.md#providers). Native multi-monitor Ubuntu Xorg, sustained laptop measurements and a default sandboxed mounted launch remain [Phase 10](ROADMAP.md#10-optimization-testing-and-distribution) checks. No stable tag.
