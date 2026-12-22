# Antigravity CLI

## Setup

**Antigravity 1.6.1 is limited to catalog previews.** A live test returned a nonempty tool list. The task panel, personal chat, approval dialog and worker block sending through this version. Changing accounts will not remove this restriction. Use an eligible alternative for replies.

Ubuntu x64 needs the official executable at `~/.local/bin/agy`, `/usr/local/bin/agy` or `/usr/bin/agy`. Use a regular file owned by you or root without group or world write permission. Restart Relay after installation.

For conversation use **RELAY Core → Models and instructions → Enable model connections → Check Antigravity**. For a separate task open **F2 → Model gateway → Enable external requests**, then **Antigravity → Check models and quota**. Review the account check. Relay runs `--version`, `login --status`, `models` and `usage --json` from a temporary directory. Without a dedicated profile this uses the installed account for metadata only. You can preview a route. Sending remains disabled.

For reviewed tasks, use a separate account with billing disabled. Install Bubblewrap and follow the [repository setup](../README.md). From the repository root in a private, interactive terminal, run the first command and complete [Google's login flow](https://antigravity.google/docs/install/?tab=cli). Use the second command to check a saved session later.

```sh
npm run login:antigravity
npm run login:antigravity -- --status
```

In GNOME Terminal, Ctrl+Shift+C copies the link. Ctrl+C cancels sign-in. Paste the one-time code only in that terminal. Never copy tokens, install hooks or add plugins to the profile.

The [setup command](../scripts/login-antigravity.mjs) runs the official CLI inside the adapter's Bubblewrap sandbox. It activates the new private directory at `~/.local/share/relay-agy` only after a second isolated process recognizes the session. Existing profiles get a status check only. A failed check may indicate missing sandbox support or an expired login. Close RELAY and make a private backup outside the project before moving an old profile aside for a fresh sign-in. Leave sending disabled until the status and model checks succeed. Neither command submits a prompt.

Choose a role or model and enter a task. Optionally choose an authorized worker graph and enter node IDs from F3. **Preview agent task** shows the serialized request. **Review send** requires a fresh native approval within two minutes. **Stop task** cancels that process. Global Stop cancels all managed work. Cancellation cannot recall submitted text. Local only clears provider tasks. Use workspace permissions to block or unblock the provider.

## Startup check

With permission to use a dedicated, unbilled account, run `npm run test:antigravity-preflight` from the repository. This [opt-in test](../tests/contract/agy-preflight.test.ts) checks the catalog, selects a listed lightweight model when available and starts the same isolated headless CLI as the adapter. It holds stdin open, stops at initialization and checks that zero prompt bytes were written. The CLI can contact Google during startup. No model reply is requested.

On 1.6.1 the expected result is `tools-enabled`. A passing test confirms the block. Other versions must report an empty tool list, the requested model, the RELAY agent and request-review mode. The check never grants permission to send a task. A live generation needs separate authorization.

During diagnosis, `agy agents` did not list the workspace definition in a disposable directory. RELAY now mounts its definition read-only at `~/.gemini/config/agents/relay.md` inside the sandbox. An in-memory mount hides the profile's original configuration. The [offline test](../tests/contract/antigravity-local.test.ts) verifies discovery at the new location. Both paths still reported 60 tools on signed-in startup with 1.6.1. No project trust or host configuration change is required.

## Verified surface

On 21 December 2026 the isolated session survived restart and agy 1.6.1 returned eight models and two quota windows. The first approved text-only attempt stopped at a generic policy check. A separately authorized diagnostic on main `3a4312f` stopped with `tools-enabled`. Both used the earlier implementation, which wrote the prompt before inspecting the initialization event. No reply was verified. The tool list alone does not establish that any tool executed or that quota was consumed. Neither request was automatically retried.

Starting with alpha.6, eligible CLIs must send a valid initialization event before receiving any prompt bytes. RELAY waits up to ten seconds. Missing or nonempty tools, an unexpected identity or an unapproved permission mode block the prompt. A CLI that waits for input before announcing its tools cannot be used for this route. Alpha.11 rechecks the task grant before launch and immediately before writing the prompt. Test compatibility with an empty profile and local fixtures first. Any further live submission requires fresh approval.

Only current listings become candidates. Routing uses role, task complexity, capabilities, capacity, recent latency, available cost estimates and remaining quota.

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
- `npm run test:antigravity-catalog` contacts the signed-in account for metadata only. `npm run test:antigravity-local` checks the installed CLI with empty profiles and uses a [simulated CLI](../tests/fixtures/agy-login.c) for failed setup, successful setup and session reuse in a temporary terminal. See `tests/contract/{agy-catalog,antigravity-local}.test.ts`.
- For a future authorized test, the adapter exposes a fixed `check` value on stream policy errors. Record only that code, never the raw event or login details. This diagnostic was added after the first attempt. It cannot identify the earlier failure.
- `tests/unit/delegation.test.ts` checks graph, routing, permissions and lifecycle. `tests/e2e/{provider,gateway}.spec.ts` use disposable profiles. With `RELAY_TEST_CLI=1`, a C compiler builds `tests/fixtures/agy.c` to test successful dispatch and streaming cancellation under Bubblewrap. The fixture never ships. No authenticated model response has been verified.
