# Phase 6 verification · 19 December 2026

## New CLI sessions

Open **F2 → Installed CLI sessions**. Launch either installed agent and approve its native dialog once. The status advances from starting to ready only after the CLI returns a session ID. The displayed model is the CLI's selection. It says nothing about account access, price or model availability. A Codex preference saved after a successful installation probe applies on the next launch.

| Installation | Local protocol evidence | Boundary |
| --- | --- | --- |
| `@openai/codex` 0.179.0 | App Server handshake and ephemeral thread/start with a read-only sandbox. Reported gpt-6.3-astra here. | No turn/start, credentials or resume. |
| `@opencode/cli` 2.2.7 | ACP v1 initialize and session/new. Reported opencode/big-pickle here. | No session/prompt, host terminal, account or server connection outside the namespace. |

The [installation contract](../tests/contract/cli-local.test.ts) opened both together, stopped one, relaunched it with a new ID, rejected a stale stop and closed both. Stopping during startup also passed. The [desktop check](../tests/e2e/cli.spec.ts) used copies of those executables, a temporary home and stubbed consent. It verified denial, both launches, individual stop and global stop. The [unit checks](../tests/unit/cli.test.ts) cover unsupported launches, missing isolation, policy denial and blocked turns.

Each launch needs a supported npm installation resolvable through PATH under a reviewed system, local or nvm bin directory. On this Ubuntu x64 host Bubblewrap could start OpenCode's internal server on private loopback. A socket-blocked startup alone failed. No project mount, personal CLI profile or host network is available. If startup is blocked, check the supported package layout, runtime version, Bubblewrap and namespace availability. Relay never retries outside isolation. Launching from a desktop shortcut can supply a different PATH from your terminal.

Stop discards the session. A workspace switch or policy change also closes managed processes. An existing terminal session cannot be attached or restored. The Team and solo exercises continue to run bundled children. Authenticated task dispatch, streaming live agent work, native tools and changes to project files through these CLIs remain unavailable. Any future live connection needs separate authorization and enforceable controls over destination, credentials, spend and tools.

## Model-only gateway

The local echo returns the reviewed text and acknowledges its turn and digest. No model runs. To check a public model, enable anonymous requests for this workspace session, select the destination and approve the metadata read. Sending requires a separate review of the exact JSON. Each request contains one message with fixed parameters, no history, tools or files. Switching the model requires a new preview. Stop ends local processing. An external operator can retain and finish a request already received.

The [public metadata contract](../tests/contract/catalog.test.ts) checked both deployments with anonymous GET requests only. Both were running at the pinned revisions with the reviewed model and endpoint parameter names. No prompt went to either operator. The [Spaces API](https://huggingface.co/docs/hub/spaces-api-endpoints) supports the Gradio call and event stream used here.

| Destination and source | Reviewed request | Availability and limits |
| --- | --- | --- |
| [Hugging Face Projects chat](https://huggingface.co/spaces/huggingface-projects/llama-2-7b-chat/blob/09d512a8525706dc849295a2fb26ef9a1a6e0ee3/app.py) | meta-llama/Llama-2-7b-chat-hf, /generate, 1,600 UTF-8 input bytes in Relay, 256 new tokens requested | [ZeroGPU](https://huggingface.co/docs/hub/main/spaces-zerogpu) lists two GPU minutes per day for anonymous users. Remaining time and requests per minute are unknown. |
| [abidlabs translation](https://huggingface.co/spaces/abidlabs/en2fr/blob/f614f86f2ae3caa060919932757aff4242fd9b22/app.py) | Helsinki-NLP/opus-mt-en-fr, /predict, 400 UTF-8 input bytes in Relay | CPU Space. No published remaining quota, output cap or request rate verified. |

Both reviewed paths use anonymous requests with credentials omitted and redirects blocked. Neither relies on account credits or a payment method. There is no paid route or automatic failover. Public deployments can change or sleep. The gateway refuses an unexpected deployment, private or gated service, stale catalog, zero quota, unknown price or unsupported spending cap. An operator could change a deployment between check and submission. Keep personal or confidential data out. See the host's [terms](https://huggingface.co/terms-of-service) and [privacy policy](https://huggingface.co/privacy). Third-party Spaces can have their own logging practices. Relay cannot guarantee deletion.

The [gateway tests](../tests/unit/gateway.test.ts) cover credential scope with synthetic values, policy, cancellation, quota, HTTP 429 and retry hints, changed endpoints, redaction, expiry, stream fragmentation, reassignment and interrupted recovery. Catalog reads may retry once after temporary failure. A submission is never retried. Discovery and send each have a 45-second deadline. Catalogs expire after five minutes and previews after two. Request estimates round serialized UTF-8 bytes divided by four up to a whole token. Missing provider counts remain unavailable. Progress counts validated frames. Final text is shown only after checking the full result. Neither public contract supplies Relay's digest acknowledgment. No model receipt changes Yggdrasil.

## Scoped anti-slop review · PASS

The [terminal brief](../Relay-Codex-Kit/relay-briefs/Relay-UI.md) guided implementation with energy 2, rhythm 2 and motion 1. The [gateway walkthrough](../tests/e2e/gateway.spec.ts) covers local-only mode, denied metadata, sensitive text, denial of a previewed send, cancellation, completed echo and receipt history. No external submission was approved.

| Check | Evidence |
| --- | --- |
| CLI controls | [1366](screenshots/cli-1366.png), [1024](screenshots/cli-1024.png), [360](screenshots/cli-360.png). Version, status, model and independent controls stay together. The dock and activity list show the running sessions. |
| Gateway | [1366](screenshots/gateway-1366.png), [1024](screenshots/gateway-1024.png), [360](screenshots/gateway-360.png). The receipt separates estimated tokens, unavailable counts and confirmation. |
| Keyboard and responsive layout | F2 and Enter reach the controls. The narrow view scrolls vertically. Closed sections no longer cause horizontal overflow. The existing permission walkthrough also passed at 780 pixels. |
| Appearance and state | Existing warm palette, visible focus, monospace labels and square controls. No added motion, branding or external assets. Tested with reduced motion for gateway review. Native dialogs were stubbed. |

The alpha remains unreleased. The desktop suite used the disposable Chromium sandbox exception. Normal sandbox startup, distribution packaging and live inference were outside this check.
