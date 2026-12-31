# RELAY infrastructure checklist

The laptop is the coordinator, worker and client. Core owns consent, project history, scheduling and verification. No new daemon is required.

1. [x] Audit the installed service, provider catalogs, local adapters, authority, SQLite settings, World Tree context packets and resource governor. Preserve the reviewed file boundary.
2. [x] Persist the local device and device policies. Separate registration from trusted pairing and fresh capability evidence.
3. [ ] Admit work by policy, project, capacity and priority. Fence attempts and reconcile uncertain outcomes. Exercise local and simulated remote workers.
4. [x] Add opt-in idle operation for approved local work, native presence signals and Settings controls.
5. [x] Verify an optional private inference gateway with disposable loopback requests.
6. [x] Validate the desktop, run benchmarks and record the exact build and limitations.
7. [ ] Require an authenticated, tool-isolated transport and explicit trust before enabling live remote dispatch. Exercise interruption, reconnect and two simultaneous authenticated accounts. No credentials or project paths cross the device boundary by default.

## Audit

The installed T3 0.1.18 CLI reports thread start, send, show, configure and settle, workflow start, show, resume, cancel and signal, environment listing and linking, cached limits, token totals, cost estimates and an MCP URL. The environment list was empty. Diagnostics check the listing capability from help. **Check linked environments** requires workspace model access, an explicit native approval and policy checks because listing can contact linked machines. The result records only a count, with no device registration or trust change. Agent tools and the desktop's external MCP grant differ. No local transport currently enforces the required text-only execution boundary. Keep T3 Connect unchanged and leave provider-native coding disabled until it can be enforced.

Reference material includes [T3 Code](https://github.com/pingdotgg/t3code), [CLI](https://t3.codes/docs/cli), [delegation](https://t3.codes/docs/subagents), [workflows](https://t3.codes/docs/workflows), [remote access](https://t3.codes/docs/remote-access), [usage](https://t3.codes/docs/usage), [CLIProxyAPI](https://github.com/router-for-me/CLIProxyAPI), [gateway documentation](https://help.router-for.me/) and [Tailscale](https://tailscale.com/kb/). Treat provider usage data separately from inference routing. Network connectivity grants no execution permissions.

## Local operation

A fresh profile has one coordinator, worker and client. Settings → Device and idle work controls the computer name, admission state, reserved RAM and idle checks. The one-worker switch remains authoritative. Team scheduling permits at most two calls. The reserve defaults to 1024 MB, or 256 MB on hosts reporting less than 4 GiB. The second worker still requires the existing governor's headroom. Linux uses MemAvailable for admission and reads optional swap, battery and CPU temperature counters. Missing required readings prevent admission. A capacity failure stops the managed call before model preparation. A paused graph can be resumed after capacity returns.

Existing scheduled memory checks run normally by default. Opting in adds a 10-minute inactivity threshold and requires AC power by default. Overnight checks use 22:00 through 06:00 local time. The main process samples Electron's native inactivity and power APIs on demand. A missing reply postpones work. Core checks again within 30 seconds while a routine is due. The check reads an existing local index in a bounded transaction. It does not launch a model, scan new files or grant permissions. Reminders and review requests keep their own due times. Missed-run policy still applies.

## Host contracts and recovery

The device registry stores policy and active leases in RELAY's own SQLite settings. Telemetry and presence stay in memory. A remote registration starts disabled and untrusted. A future trusted host must verify pairing, assign roles and projects, negotiate capabilities and deliver authenticated heartbeats. Even a trusted worker requires explicit sharing, an allowed category, recent idle evidence, the right project and a host dispatch decision. The desktop provides no remote transport. Never pass a renderer boolean as pairing proof.

The graph scheduler can use the registry through its host callbacks. It checks demands before dispatch, serializes builds, suites and inference per worker, and increases waiting priority each minute. Remote workspace writes and high-impact actions remain blocked. Workers can restrict task preferences further. Eco limits concurrency, manual requires pins and overnight checks local hours on the coordinator. Measure clock and time zone differences before remote deployment.

Each attempt has a unique ID, a stable logical key, an authorization generation and an expiry. A stale completion cannot release a newer reservation. Draining stops new work while allowing results from existing calls. Revoking a worker fences its results. A restart forgets heartbeats and retains unresolved leases. Expiry alone does not release capacity. The host must verify a terminal outcome before calling finish with the exact lease. On Linux, Core reclaims only the coordinator slot of a local managed call after verifying the owning process is gone in the same PID namespace. This does not release T3 account reservations, acknowledge upstream work or replay a prompt. Other uncertain leases need independent verification. Avoid resubmitting uncertain external work.

The optional [gateway](CLIPROXY.md) uses the existing reviewed text flow. Tool calls, gateway-side identity guarantees, automatic provider failover and live remote dispatch remain outside this checkpoint. Verified account IDs must come from trusted host evidence. A profile name alone gives no evidence of an independent quota.

## Remote attempt recovery

The graph scheduler reserves the device and the logical task before calling a host executor. For a remote assignment, the host passes the device ID, attempt ID and authorization epoch from the execution session to its authenticated transport. The executor must supply transport metadata separately from the model's text. A successful reply requires a matching terminal receipt and a valid result before the graph can use it. Never parse a receipt from the model response.

A lost response, rejected call or malformed receipt leaves the reservation in RELAY's database. Another graph using this registry cannot consume the same profile or known verified alias until the host reconciles the attempt. The reservation stores provider-scoped digests of the profile and verified account identifiers. These digests are for equality checks and are not authentication credentials. Independently named profiles without verified identity evidence may still share capacity.

After reconnecting, the trusted host may call `DeviceRegistry.reconcileRemote` with the attempt ID and an authenticated status lookup. The lookup receives the original device and attempt IDs. A receipt must match both IDs and the original epoch and report completed, failed or cancelled. A missing, ambiguous or nonterminal answer keeps the reservation. A matching terminal answer releases only that attempt. The graph stays blocked until the original result is checked or the operator authorizes a new assignment. Reconciliation never launches work and never marks a missing result successful.

The desktop has no authenticated remote worker transport yet. These contracts are for host integration and deterministic tests.
