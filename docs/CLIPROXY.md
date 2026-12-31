# Optional private CLIProxyAPI gateway

RELAY can use one CLIProxyAPI server in its **Compatible** model slot. Leave the launch variables unset to keep the default local model configuration. RELAY never starts Docker, configures accounts or calls the management API.

## Trust and setup

A loopback listener can forward prompts and context to a paid or remote provider. Review the proxy operator, upstream destination, model aliases, logging, retry rules and cost before sending. Use a dedicated inference client key. Keep upstream credentials in the proxy and never give RELAY a management key.

For an independently approved Docker setup, the [Compose example](../deploy/cliproxy/compose.example.yaml) follows the [upstream container layout](https://github.com/router-for-me/CLIProxyAPI/blob/main/docker-compose.yml). It publishes only IPv4 loopback port 8317. Other processes on the host and containers sharing the network could still reach the service. Keep the network private. Do not publish callback ports, enable host networking or mount your home directory.

1. Choose a reviewed v8 image and supply its digest including the `sha256:` prefix as `CLIPROXY_DIGEST`. Set `CLIPROXY_CONFIG` to an absolute path to an owner-only file outside the checkout. Use the [configuration template](https://github.com/router-for-me/CLIProxyAPI/blob/main/config.example.yaml) matching that image.
2. Set `server.host` to the empty string inside the container and `server.port` to 8317. For a standalone host process bind directly to `127.0.0.1`. Set `management.allow-remote` to false, leave `management.secret-key` empty and set `management.disable-control-panel` to true. Do not supply management environment overrides.
3. Replace all example keys in `access.api-keys` with a fresh random client key. Configure only the intended upstream and models. Disable request logging and unnecessary retries. The example mounts the config read-only and provides no persistent account storage. It assumes a provider configured through the file.
4. Inspect the resolved settings with `docker compose -f deploy/cliproxy/compose.example.yaml config`. Starting the service is a separate host action. After approval, use the same command with `up -d` in place of `config` and `down` to stop and remove the service.

## Connect from RELAY

Set `RELAY_COMPATIBLE_URL=cliproxy+http://127.0.0.1:8317/v1` and inject the client key into `RELAY_COMPATIBLE_KEY` privately at launch. Avoid shell history, shared environment files and desktop shortcut arguments. Restart without both variables to disconnect.

Keep the `cliproxy+` prefix. A plain loopback URL selects the existing **Local** adapter and can expose the service to local worker routes. The prefix selects **Compatible** and disables CLI bridging even with `RELAY_CLI_API=1`. The separate local server retains port 11434. Use canonical HTTP or HTTPS, literal `127.0.0.1` or `[::1]`, an explicit non-default port other than 11434 and exactly `/v1`. Credentials in URLs, queries, fragments and redirects are rejected.

Enable the intended personal or project model access, check **Compatible**, select a listed model and review the proposed text before dispatch. Discovery uses `GET /v1/models`. RELAY rechecks the model and sends one streaming `POST /v1/chat/completions` for a reviewed turn. It accepts text and requests total token usage. Tool calls, incomplete streams and unexpected finish reasons fail. Stop aborts the client request. The proxy may already have forwarded it, and RELAY cannot guarantee upstream cancellation, identity, billing or retention.

A reported token total belongs to that inference response. Missing usage stays unknown. T3 account usage, quotas, thread execution and result collection are separate. A successful gateway reply provides no evidence of authenticated T3 orchestration.

## Verification

Run `node_modules/.bin/vitest run tests/unit/cliproxy.test.ts --maxWorkers=1` with the pinned Node toolchain. The tests use disposable fixtures. Docker, live credentials, upstream inference and packaged desktop operation require separate verification.
