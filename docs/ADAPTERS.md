# Provider coverage

## Reasoning providers

Personal chat and workspace tasks can use the same provider choices. Their connection switches and repeat account-check approvals are independent. A provider catalog may be visible across scopes. Seeing a model does not grant permission to send. Project chat uses the workspace gateway. Only a reviewed personal reply can keep streaming when you switch folders.

[RELAY Core](RELAY-CORE.md#providers) and agent tasks share the [provider registry contract](../src/core/routing.ts) and [agent interface](../src/core/adapters/agent.ts). [Antigravity](ANTIGRAVITY.md) and [compatible streaming servers](../src/core/adapters/compatible.ts) expose discovered text models. Discovery, authorization, dispatch and cancellation are distinct. A different destination requires a new review. Protocol exercises described below run only in automated tests.

## Installed CLI sessions

The session manager stops its own empty isolated CLI session ten minutes after readiness. It leaves terminals opened elsewhere alone. Starting again creates a new disposable profile. A team worker exits when its local job finishes. The saved one-worker setting also applies when a team resumes.

F2 opens [managed sessions](../src/core/cli.ts) after a separate native approval per launch. The main process resolves npm installations under reviewed PATH roots. The utility starts the installed binary in [Bubblewrap](../src/core/adapters/isolation.ts). Codex uses App Server with an ephemeral read-only thread. OpenCode uses ACP initialize and session/new. The protocol version, identity, installation version and returned session identifiers must match expectations. No turn-capable fixture handle is assigned. No prompt, project or personal profile is supplied. An incompatible CLI or missing isolation blocks startup.

See [the session and gateway review](GATEWAY-REVIEW.md) for exact versions, limits and evidence. The [model-only adapter](../src/core/adapters/model.ts) has no session, native tools or path to the CLI.

## Codex

Inspected `codex-cli 0.179.0` via `codex app-server generate-json-schema` and the [App Server reference](https://developers.openai.com/codex/app-server/). The client uses newline-delimited JSON with initialize, initialized, thread start/resume, turn start/interrupt, text and token notifications, tool calls and completion. Only consumed fields are validated. Native file and command approval requests are declined. Unrecognized server methods are rejected. Stderr is drained separately. The client discards duplicate request IDs, caps pending frames and enforces timeouts. Message fragments are checked together before a completed item reaches the session log.

Discovery checks npm installations under reviewed Linux x64 locations. A user-initiated metadata probe starts the resolved binary through `setpriv`, with a Landlock filesystem policy and an `enosys` seccomp filter. It uses an empty temporary home, disables analytics, checks the handshake version, calls `account/read` with token refresh disabled and pages through `model/list`. It fails closed when the restrictions cannot load. Only status, test time, filtered catalog and preference are saved. The account on the host is unknown. No credential input, inherited user tokens, login flow or authenticated model call is enabled. The disposable runtime profile lasts for the probe and is removed on cleanup.

Only the bundled deterministic child can open turns. It receives the visible local brief and no memory. The broker accepts two filenames in a dedicated profile directory. Decisions bind the session, model, proposal, brief, directory identity and expiry. It records intent, writes exclusively, reads back, then acknowledges. Tests check denial by enumerating actual files after recovery. Recovery and usage are fixture-specific. Revoking a folder clears its session records, versions and grants. Existing output files remain in the local profile.

## OpenCode and Antigravity

The [isolated text adapter](ANTIGRAVITY.md#setup) verified sign-in and model metadata. Antigravity 1.6.1 advertised tools during a live check and is limited to previews. Other versions must report zero tools before RELAY sends input. The ACP checks below use separate empty profiles.

The [official TypeScript ACP SDK](https://github.com/agentclientprotocol/typescript-sdk) 2.15.0 negotiates independent v1 sessions over stdio. Team missions use both local fixture profiles. The separate [OpenCode](https://opencode.ai/docs/cli/acp/) session control verifies installed startup only. Authenticated OpenCode and Antigravity turns remain unverified. The client advertises no filesystem or terminal capabilities, rejects permission requests, sends cancellation and checks for load support.

The [installed Antigravity test](../tests/contract/antigravity-local.test.ts) uses Bubblewrap, an empty home, disabled telemetry and no external network. Version 1.6.1 identifies itself as `Antigravity ACP Server` and negotiates ACP v1. It advertises load support. An empty `session/new` returned [authentication required](https://antigravity.google/docs/ide/extensions/acp/) (`-32000`). The separate [host sign-in check](https://antigravity.google/docs/install/?tab=cli) uses `agy login --status`. Host sign-in does not confer access inside isolation. No credentials, project files or task prompts enter the test. The [Antigravity text adapter](ANTIGRAVITY.md) uses its own headless protocol. The persistent session launcher accepts Codex and OpenCode.

Each fixture must identify its requested runtime on initialization. The OpenCode fixture advertises session loading and accepts the test load request. The Antigravity fixture omits that capability and the client refuses loading. This difference tests capability negotiation only. Actual runtime capabilities, credentials and session persistence are unknown. Relay itself always opens fresh sessions on handoff. Replacement is limited to the same local transport, task, output path and zero native tools. There is no command to select an executable, expand rights or send to a new external destination.

OrpheTune proposals select reviewed source templates. The reviewer checks integrated bytes and runs only the matching built-in code. Review expects a failing backward seek and verification requires the repaired code to pass. The layout comparison checks HTML bytes. Text proposals must reproduce the specified lines and dependency hashes. Neither files nor messages can invoke a tool. See the [Phase 5 acceptance record](TEAM-REVIEW.md).
