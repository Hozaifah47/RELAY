# Relay

Relay is a local-first desktop assistant for Ubuntu. It can find relevant passages in an approved folder, preview a digest and save a new Markdown file after review. The agent and team exercises use local fixtures. See the [ten-phase roadmap](docs/ROADMAP.md) and [verification record](docs/STATUS.md).

## Run

Use Ubuntu x64 with a graphical session, Electron's GTK/NSS libraries and working Chromium sandbox support. The tested toolchain is Node 24.24.0, npm 10.9.9 and Electron 45.8.1. With nvm installed, run these commands from the project root.

```sh
nvm install
nvm use
npm --version
npm ci
npm run check:runtime
npm run dev
```

If nvm supplies another npm version, `npm install --global npm@10.9.9` selects the tested version inside that nvm installation. The first install and runtime check need access to npm and Electron downloads. The runtime check upgrades and reopens a temporary database under Node and Electron. Offline mode requires no account, API key or `.env` file. If Ubuntu blocks startup with a sandbox helper error, use a host with permitted unprivileged user namespaces or an administrator-provisioned compatible Chromium sandbox. Relay does not change host policy.

Copy `sample/` to a writable folder, choose it in Relay, select the playback example, then press Enter. Inspect excerpts and choose **Approve once**. Use **Reopen digest** to check the file. Relaunch and open **Missions** to recover it. Ctrl+K focuses a new mission. Select **Memory** to search, inspect and manage sources. **Settings** manages approved folders. Local extraction selects matching passages and proposes a new Markdown file. Arbitrary goals are outside this mode.

## Verify

Run the Foundation checks after installing dependencies. They include the runtime check, TypeScript, lint, formatting, focused unit tests, a production build and desktop tests. The desktop tests use Electron's own Chromium, disposable profiles, a stubbed folder picker and real files. They need a working display.

```sh
npm run verify:foundation
```

The full unit suite also tests a local web reader. Install Playwright's matching headless Chromium once in the ignored project cache. The browser download needs network access. The local test site runs on loopback.

```sh
npm run browser:install
npm test
npm run test:og
```

The test harness accepts `RELAY_TEST_UNSANDBOXED=1` solely for disposable runs with trusted fixtures on restricted hosts. This reduces test isolation. Keep the default for normal use and never use the exception with private data.

## Local exercises

**Team** runs the OrpheTune fixture with one or two active sessions. Inspect **Tasks** for the deliberate failure and repaired test, **Room** for timing and review messages, and **Changes** for the isolated source files.

**Agents** offers a local Codex protocol exercise. Edit the goal, approve the fixture, deny the draft, approve the result, interrupt and restore. The sample produces fixed requests and fixture usage regardless of prompt. The displayed folder contains actual files created by your approvals. See [adapter notes](docs/ADAPTERS.md).

## Linux packaging

The first package build downloads additional build tools. Run the desktop tests against the unpacked binary to exercise its bundled code and migrations.

```sh
npm run dist:linux
RELAY_BINARY="$PWD/release/linux-unpacked/relay" npm run test:e2e
```

Builds stay in `release/`. The package script disables publishing. See [architecture and limits](docs/ARCHITECTURE.md).
