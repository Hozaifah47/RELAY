# Provider coverage

## Codex

Inspected `codex-cli 0.179.0` via `codex app-server generate-json-schema` and the [App Server reference](https://developers.openai.com/codex/app-server/). The client uses newline-delimited JSON with initialize, initialized, thread start/resume, turn start/interrupt, text and token notifications, tool calls and completion. Only consumed fields are validated. Native file and command approval requests are declined. Unrecognized server methods are rejected. Stderr is drained separately. The client discards duplicate request IDs, caps pending frames and enforces timeouts. Message fragments are checked together before a completed item reaches the session log.

Discovery checks npm installations under reviewed Linux x64 locations. A user-initiated metadata probe starts the resolved binary through `setpriv`, with a Landlock filesystem policy and an `enosys` seccomp filter. It uses an empty temporary home, disables analytics, checks the handshake version, calls `account/read` with token refresh disabled and pages through `model/list`. It fails closed when the restrictions cannot load. Only status, test time, filtered catalog and preference are saved. The account on the host is unknown. No credential input, inherited user tokens, login flow or authenticated model call is enabled. The disposable runtime profile lasts for the probe and is removed on cleanup.

Only the bundled deterministic child can open turns. It receives the visible local brief and no memory. The broker accepts two filenames in a dedicated profile directory. Decisions bind the session, model, proposal, brief, directory identity and expiry. It records intent, writes exclusively, reads back, then acknowledges. Tests check denial by enumerating actual files after recovery. Recovery and usage are fixture-specific. Revoking a folder clears its session records, versions and grants. Existing output files remain in the local profile.

## OpenCode and Antigravity

The [official TypeScript ACP SDK](https://github.com/agentclientprotocol/typescript-sdk) 2.15.0 negotiates independent v1 sessions over stdio. Both profiles run the local fixture. No installed provider is launched. Live [OpenCode](https://opencode.ai/docs/cli/acp/) and [Antigravity](https://antigravity.google/docs/cli/acp/) remain unverified. The client advertises no filesystem or terminal capabilities, rejects permission requests, sends cancellation, and checks for load support.

The exercise uses a fixed dependency graph in disposable directories. ACP responses select from three reviewed source templates. No arbitrary model code is executed. The reviewer runs Node against the exact integrated source after matching it to those templates. Review expects a failing backward seek and verification requires the repaired code to pass. The layout comparison checks HTML bytes. Resume uses Relay's saved steps and new sessions. Original files and existing conflicting edits are preserved.
