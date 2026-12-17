# Relay

Local-first desktop assistant for Ubuntu. Follow [development status](docs/STATUS.md).

## Run

Use Ubuntu x64 with a graphical session, Electron's GTK/NSS libraries, and working Chromium sandbox support. Install Node 24.24.0 with nvm and run the following in this directory.

```sh
nvm install
nvm use
npm ci
npm run dev
```

The first install and build need access to the npm registry and Electron release downloads. No accounts or keys are required. If Ubuntu blocks startup with a sandbox helper error, use a host with permitted unprivileged user namespaces or an administrator-provisioned compatible Chromium sandbox. Relay does not change host policy.

Copy `sample/` to a writable folder, choose it in Relay, select the playback example, then press Enter. Inspect excerpts and choose **Approve once**. Use **Reopen digest** to check the file. Relaunch and open **Missions** to recover it. Ctrl+K focuses a new mission. Select **Memory** to search, inspect and manage sources. **Settings** manages approved folders. Local extraction selects matching passages and proposes a new Markdown file. Arbitrary goals are outside this mode.

## Verify

**Team** runs the OrpheTune fixture with one or two active sessions. Inspect **Tasks** for the deliberate failure and repaired test, **Room** for timing and review messages, and **Changes** for the isolated source files.

**Agents** offers a local Codex protocol exercise. Edit the goal, approve the fixture, deny the draft, approve the result, interrupt and restore. The sample produces fixed requests and fixture usage regardless of prompt. The displayed folder contains actual files created by your approvals. See [adapter notes](docs/ADAPTERS.md).

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
npm run dist:linux
RELAY_BINARY="$PWD/release/linux-unpacked/relay" npm run test:e2e
```

Playwright drives Electron's own Chromium on your display with disposable profiles and notes. No separate browser download is needed for this flow. The test harness supports `RELAY_TEST_UNSANDBOXED=1` solely for disposable test runs with trusted fixtures on restricted test hosts. This reduces isolation. Do not use it with real data. Builds stay in `release/`. See [architecture and limits](docs/ARCHITECTURE.md).
