# Antigravity CLI

## Setup

Ubuntu x64 needs the official executable at `~/.local/bin/agy`, `/usr/local/bin/agy` or `/usr/bin/agy`. Use a regular file owned by you or root without group or world write permission. Restart Relay after installation.

For conversation use **RELAY Core → Models and instructions → Enable model connections → Check Antigravity**. For a separate task open **F2 → Model gateway → Enable external requests**, then **Antigravity → Check models and quota**. Review the account check. Relay runs `--version`, `login --status`, `models` and `usage --json` from a temporary directory. Without a dedicated profile this uses the installed account for metadata only. You can preview a route. Sending remains disabled.

To enable reviewed tasks, create a separate, empty CLI home for Relay. Only use an account with billing disabled. Follow [Google's login flow](https://antigravity.google/docs/install/?tab=cli) yourself. For the per-user installation, run this once outside your project.

```sh
profile="$HOME/.local/share/relay-agy"
install -d -m 700 "$profile"
(cd "$profile" && env -i HOME="$profile" PATH=/usr/bin:/bin LANG=C.UTF-8 "$HOME/.local/bin/agy" login --no-browser)
```

Do not copy tokens or add plugins, tools or hooks. Check models again. The CLI must recognize its login inside Bubblewrap. If it fails, leave sending disabled. Sign-in inside this dedicated home still needs live verification.

Choose a role or model and enter a task. Optionally choose an authorized worker graph and enter node IDs from F3. **Preview agent task** shows the serialized request. **Review send** requires a fresh native approval within two minutes. **Stop task** cancels that process. Global Stop cancels all managed work. Cancellation cannot recall submitted text. Local only clears provider tasks. Use workspace permissions to block or unblock the provider.

## Verified surface

The signed-in metadata check on 21 December 2026 listed these IDs on agy 1.6.1. Only current listings become candidates. Routing uses role, task complexity, capabilities, capacity, recent latency, available cost estimates and remaining quota.

| Preference | IDs observed |
| --- | --- |
| Reasoning and coding | `gemini-helium-low`, `gemini-helium-medium`, `gemini-helium-high`, `gemini-helium-xhigh` |
| Summaries and lighter work | `gemini-4-hydrogen-low`, `gemini-4-hydrogen-medium`, `gemini-4-hydrogen-high`, `gemini-4-hydrogen-xhigh` |

The account reported weekly and five-hour Gemini buckets. The smaller remaining fraction governs eligibility. Quota data expires after five minutes. Each send rechecks it. Unavailable quota blocks execution with a dedicated profile. Context size and pricing were unavailable. Relay reserves 1,024 of 12,288 estimated tokens for output. No billing cap can be guaranteed. Avoid sensitive text. Google and its CLI may retain requests.

The [headless protocol](https://antigravity.google/docs/cli/headless/) uses one stdin user event, stream-json input and output, a 90-second limit and a fresh embedded server. [Custom agent configuration](https://antigravity.google/docs/subagents/?app=cli) requests zero tools and MCP servers. Relay checks the reported model, agent, empty tool list and request-review mode, rejects tool actions and never sets the permission bypass flag. A mismatch stops processing. The CLI has network access, a writable dedicated home with its config directory masked and a disposable working directory. It receives no project mount. This boundary trusts the installed CLI. Autopilot can reuse an explicitly approved account check for five minutes in the same workspace. Each external send and memory write needs review.

[ACP](https://antigravity.google/docs/ide/extensions/acp/) negotiated v1 and advertised load support. Session creation in an empty home required authentication. The CLI offers conversation resume, but Relay deliberately starts fresh turns. No takeover of existing terminal sessions. One or two concurrent tasks follow the worker limit. Status, bounded output, provider errors and reported total tokens appear in the task log. An unavailable route can produce a fresh preview. No task is replayed automatically. Public gateway fallback copies only a failed text goal after user action.

## Implementation and tests

- `src/core/adapters/{antigravity,isolation,codex}.ts` implement the process boundary and normalized stream. `src/core/{routing,delegation,worker}.ts` select and manage adapters. `src/shared/{delegation,protocol,permissions}.ts` and `src/main/index.ts` validate commands and approvals.
- `migrations/012.sql` stores a reviewed local note for a node in the current graph revision. The worker reassembles the authorized dependency closure and compares the digest before saving. Conflicting writes fail. Source .og files stay unchanged. There is no delivery checkmark without a reader acknowledgment.
- `src/renderer/{Agents,ProviderTasks,ModelPanel,index}.tsx`, `terminal.ts` and `style.module.css` provide controls and status. The package manifests add the opt-in metadata check and version change.
- `npm run test:antigravity-catalog` contacts the signed-in account for metadata only. `npm run test:antigravity-local` checks the installed CLI with empty profiles. See `tests/contract/{agy-catalog,antigravity-local}.test.ts`.
- `tests/unit/delegation.test.ts` checks graph, routing, permissions and lifecycle. `tests/e2e/{provider,gateway}.spec.ts` use disposable profiles. With `RELAY_TEST_CLI=1`, a C compiler builds `tests/fixtures/agy.c` to test successful dispatch and streaming cancellation under Bubblewrap. The fixture never ships. No authenticated model response has been verified.
