# Provider coverage

## Codex

Inspected `codex-cli 0.178.0` via `codex app-server generate-json-schema --out /tmp/relay-schemas` and the [App Server reference](https://developers.openai.com/codex/app-server/). The client uses newline-delimited JSON with initialize, initialized, thread start/resume, turn start/interrupt, text and token notifications, tool calls and completion. Only consumed fields are validated. Native file and command approval requests are declined. Unrecognized server methods are rejected. Stderr is drained separately. The client discards duplicate request IDs, caps pending frames and enforces timeouts.

In the application the executable is fixed to the bundled local protocol fixture. The client also has the app-server launch transport for future isolated connections. Detection reads npm package metadata, never credentials. No live provider access, native write access or authenticated model calls are enabled. A read-only provider sandbox alone would not guarantee the selected data boundary.

The exercise runs a small deterministic child over real stdio. It receives the visible local brief and no memory. The tool broker accepts two filenames in a dedicated profile directory. Decisions are bound to the session, proposal, brief and expiry. It records intent, writes exclusively, reads back, then acknowledges. Tests check denial by enumerating actual files after recovery. Recovery is fixture-specific. Usage is supplied by the fixture. Exercise history and files persist in the local profile independently of note folders.
