# Relay

[RELAY Core](docs/RELAY-CORE.md) opens a local conversation on Ubuntu. Ask questions, plan work, review relevant Yggdrasil context or turn a message into a mission. A new profile starts empty, with connections off. Existing profiles keep their data. See the [roadmap](docs/ROADMAP.md) and [verification record](docs/STATUS.md).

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

## First conversation

Press Enter to save a message locally. For replies, open **Models and instructions → Enable model connections** and check [Antigravity](docs/ANTIGRAVITY.md), a local server or a [compatible endpoint](docs/RELAY-CORE.md#providers). Choose a primary model and optional fallback. Inspect **Compiled prompt** and choose **Review reply request** to approve the destination and text. No reply is generated offline without a model.

Antigravity 1.6.1 supports catalog previews only. It reported available tools during a text-only test, so RELAY blocks sending through that version. Choose another provider for replies. For isolated account setup, run `npm run login:antigravity` from the checkout in a private terminal with a billing-disabled account. Check the dedicated session with `npm run login:antigravity -- --status`.

Personal chat follows you across projects. Its history, draft and model connection are separate from project work. Instructions, model choices and the personal preferences you enter are shared across chats. Inspect the prompt before sharing those preferences with a provider.

Choose **New mission → Choose folder** to attach notes. **Settings → Open project chat** switches to that project's history and permits retrieval from its approved Yggdrasil documents. **Return to personal chat** leaves the folder attached for missions. Project chat and agent tasks share the connection under **F2 → Model gateway**. Enabling personal chat leaves that gateway unchanged. Both connections start offline after relaunch.

To prepare a digest, choose **Create mission** on a question or press F5 with a goal. Inspect the passages and **Diff**, then review the new file in **Approvals**. Reopen saved work in **Missions**.

## Terminal controls

Linux shows **Minimize**, **Maximize / Restore Down** and **Close** together in the [title bar](docs/screenshots/title-bar.png). Drag an empty part of the bar to move Relay. At narrow widths the buttons sit above the navigation row. Minimize keeps Relay running. Close quits. Ember requires a composited X11 session and stays off on Wayland.

| Input | Action |
| --- | --- |
| Ctrl+K, arrows, Enter, Escape | Open commands, move, select or dismiss. |
| F1 through F5 | Help, Agents, Memory, Diff and Run. Run previews a goal before any write. |
| `/attach` or folder button | Open a native picker to authorize local indexing. |
| `/file` | Pick a single document or PNG for local review without indexing its folder. |
| `/read https://example.org/` | Review the exact destination before a single page read. |
| `/calculator` or `Open calculator` | Review a GNOME Calculator launch or use an existing grant. |
| `/routines` | Schedule reminders, check memory or open the review inbox. |
| `/memory`, `/why`, `/diff`, `/reviews` | Inspect sources, local retrieval reasons, proposed files or pending decisions. |
| `/core` or RELAY mark | Return to the conversation while tasks continue. |
| `/team` | Review separate agent tasks and follow their progress. |
| `/stop` or Stop | Cancel managed work and close managed CLI sessions. Completed writes remain. |
| Drag the dock divider or focus it and press Up or Down | Resize the activity area. Below 1000 pixels, use dock tabs and the inspector button. |

**Tools** also offers reviewed counts for text files and an in-process MCP comparison of two indexed notes. **Settings** manages approved folders, execution mode and workspace permissions. Memory shows authorized notes and ObjectGraph files.

## Routines

Open **Tools → Routines → New routine**. Choose a name, action, local date and time, time zone and repeat rule. For a quick test, choose **Reminder**, select **Start on save**, then **Review schedule**. Allow the schedule in the native dialog. Open **Inbox** and mark the reminder read. **History** keeps the latest 50 outcomes visible. **Reuse** copies a template into a new draft for separate approval.

**Keep Relay running with the workspace selected.** Minimized works. Quit stops the scheduler. Each workspace has its own routines. Use **Settings → Switch to local workspace** to return to personal reminders after opening a folder. A run late by a minute or more follows your choice of skipping it or catching up once. Pause keeps the original next date. Resume applies the same missed-run rule.

**Memory check** counts cached note metadata and digests needing inspection. No routine starts provider sessions or applies files.

**Cancel routine** stops future runs. Use **Settings → Execution permissions** to revoke an individual grant or block Routines. Desktop alerts are opt-in and omit private text. Check unconfirmed alerts against your notification history before acknowledging them. See [limits, timing and recovery](docs/WORKFLOWS-REVIEW.md).

## Personal tools

Choose **Tools → Choose file** to inspect UTF-8 Markdown, text or CSV up to 1 MiB, or a still PNG screenshot up to 2 MiB. Text previews show up to 8,000 characters. **Review script** shows the fixed counting program before it reads the full selected text. Observe mode blocks scripts and app launches.

**Review page** requests one GET from a public HTTPS URL or a trusted local test server. A citation shows the URL, timestamp, content hash and extraction method. **Take over** pauses browser work for private review of the static snapshot. Returning control discards the local draft. Uploads and submissions stay blocked. **Clear result** removes the current preview. See the [tool checks and limits](docs/TOOLS-REVIEW.md).

## Installed agents and model requests

Press **F2 → Installed CLI sessions**. Launch Codex or OpenCode, review the native dialog and watch for **ready**. Both can stay open together. Each shows its version, model and session ID. Use **Stop Codex** or **Stop OpenCode** to close just one. The top Stop control closes both. A new launch starts fresh. Your terminal sessions stay separate.

For Linux x64, start Relay with the supported npm installations on PATH. Each CLI needs Bubblewrap at `/usr/bin/bwrap` and permission to create private namespaces. OpenCode also needs the standard Ubuntu x64 runtime libraries. Missing support blocks launch. No home profile, project files or external network enter these sessions. Signed-in tasks, native tools and restoring existing terminal sessions are unavailable.

**F2 → Model gateway** starts in local-only mode. Anonymous model checks and submissions require separate reviews. Read the [gateway limits](docs/GATEWAY-REVIEW.md). The [Core provider guide](docs/RELAY-CORE.md#providers) describes supported text turns and endpoint configuration.

## ObjectGraph

Copy [playback.og](Relay-Codex-Kit/relay-briefs/playback.og) to a test folder and choose the folder in Relay. Folders approved before Phase 3 retain note-only access until selected again. Press F3, open the document, select **seek-behavior** and preview at depth 3. Check the prerequisites and warning, then send to the local worker. Checkmarks identify nodes acknowledged by the local reader for the selected turn. The source button rechecks access and opens the permitted text with its line range.

Reviewer access requires a separate native approval. A role switch clears the previous turns. The graph reader runs locally without a model or provider. See [supported syntax, privacy limits and benchmarks](docs/OBJECTGRAPH.md).

In **Memory**, open an ObjectGraph file from **Yggdrasil** or the file list. Use the arrow keys and Enter on map labels. Expand groups, search by ID, zoom or choose **Fit**. A ring marks focus. Dashes show a preview, dots show an unconfirmed send and coral tips mark acknowledged nodes. Select a reader in the dock to return to its last confirmed turn. **List** removes both canvases and keeps the source and context controls. Mode, zoom and filter are saved per folder. See the [Yggdrasil checks and screenshots](docs/YGGDRASIL-REVIEW.md).

## Ember desktop companion

Open **Settings → Desktop companion**. On Ubuntu with a composited Xorg desktop, minimize Relay to see Ember perched in the bottom right. Choose **Roam** to fly along the lower edge or **Off** to disable it. Restore Relay to remove Ember. Clicks pass through. Choose a starting corner, mute status bubbles, turn off the fire trail or enable reduced motion for a still sprite. The system reduced-motion setting also applies.

Ember shows short updates from Relay tasks and sessions. Restore Relay to review a permission request. The companion cannot approve anything or see prompts and files. Native Wayland launches keep Ember disabled. On Ubuntu GNOME with XWayland, the [optional desktop shortcut](docs/EMBER-REVIEW.md#ubuntu-xwayland-shortcut) runs Relay through X11. Quit any existing instance first. Preferences are saved on this device. The original logo stays in Relay.

## Verify

Run the Foundation checks after installing dependencies. They include the runtime check, TypeScript, lint, formatting, focused unit tests, a production build and desktop tests. The desktop tests use Electron's own Chromium, disposable profiles, a stubbed folder picker and real files. They need a working display.

```sh
npm run verify:foundation
```

The full unit suite also tests a local web reader. Install Playwright's matching headless Chromium once in the ignored project cache. The browser download needs network access. The local test site runs on loopback.

```sh
npm run browser:install
npm test
npm run test:tools
npm run test:workflows
npm run test:team
npm run test:gateway
npm run bench:team
npm run test:og
npm run bench:og
npm run test:ember
```

The test harness accepts `RELAY_TEST_UNSANDBOXED=1` solely for disposable runs with trusted fixtures on restricted hosts. This reduces test isolation. Keep the default for normal use and never use the exception with private data.

For the companion desktop checks, build with `npm run build` and run `bash scripts/test-ember-x11.sh`. The script starts a private display with Xvfb, Fluxbox and xcompmgr. It needs xauth, mcookie, xdpyinfo, wmctrl, xdotool and ImageMagick's import. The resize test also uses xrandr. It checks that the server belongs to the private test display before changing its resolution.

Use `RELAY_TEST_SUSTAINED=1` for 30 seconds per motion setting and two Chromium private-footprint samples per setting. The normal build exercises a real local digest review. After `npm run verify:foundation`, `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh` exercises simulated agent transitions in the separate acceptance build. See [Ember measurement details](docs/EMBER-REVIEW.md#sandboxed-measurements).

Optional checks require additional resources. Run `npm run test:cli-local` with both supported CLIs present. Set `RELAY_TEST_CLI=1` for the corresponding desktop scenario during foundation verification. It copies the executables into a disposable profile under `.cache`. Run `npm run test:catalog` only for an authorized public metadata check. It performs anonymous GETs with no message or generation.

## Permissions and test isolation

**Settings → Execution mode** starts in Supervised. Observe blocks effects. Block a tool or revoke a grant in Settings. Provider changes do not grant permissions. Digest writes and model requests require fresh review.

Normal development and packaged builds omit demonstration workflows, simulated providers and sample notes. The automated suite keeps protocol doubles and disposable inputs in tests. `npm run test:e2e` builds a separate acceptance target under `.cache/acceptance` for historical workflow checks. Run `npm run build` and then `npm run test:production` to verify the normal target with disposable profiles. Packaging checks for leaked test resources and demo content.

Use `npm run test:antigravity-local` for a simulated terminal login, empty-profile ACP handshake and authentication refusal. The login test requires `cc` and `/usr/bin/script` from util-linux. Optional desktop CLI checks also need `cc`. Only run `npm run test:antigravity-catalog` for an authorized signed-in metadata check. See [adapter coverage](docs/ADAPTERS.md).

## Storage and workers

Open `/settings` to see the database, write-ahead journal and cached searches. **Clear read caches** drops derived results, resets graph previews and asks SQLite to trim its journal. Reopen a preview before delivery. This preserves source files, indexed notes, pending digests, history and schedules.

**Limit teams to one active worker** limits simultaneous agent requests. Use it on a busy laptop. An empty isolated Codex or OpenCode session stops after ten minutes. Existing terminal sessions stay separate.

## Linux packaging

See the [latest Phase 10 results](docs/HOST-VERIFICATION.md) for the clean main checksum, sandboxed measurements, isolated sign-in and remaining checks. The [earlier alpha.5 report](docs/ALPHA5-VERIFICATION.md) covers the local launcher. The [alpha.4 report](docs/CORE-VERIFICATION.md) covers the installed desktop shortcut. The [alpha.2 report](docs/FINAL-VERIFICATION.md) records earlier measurements.

The first build downloads packaging tools. Relay checks the AppImage launcher, desktop entry, icon, migrations and notices and prints its SHA-256. Mounting this image requires FUSE and `libfuse.so.2`. The production launcher keeps Chromium's sandbox requirements. For a standalone check use a fresh extraction directory, the private X11 tools above and `ss` from iproute2.

```sh
npm run dist:linux
root="$PWD"
work=$(mktemp -d)
(cd "$work" && "$root/release/Relay-0.1.0-alpha.6.AppImage" --appimage-extract)
RELAY_BINARY="$work/squashfs-root/AppRun" RELAY_TEST_STANDALONE=1 \
  bash scripts/test-ember-x11.sh clean.spec.ts core.spec.ts provider.spec.ts companion.spec.ts ember-display.spec.ts objectgraph.spec.ts
```

To test the mounted image on a compatible Linux desktop, run the following command as a regular user. The test checks the running executable's read-only FUSE mount, renderer sandbox flags, SQLite, FTS5, network activity and shutdown. It rejects the extracted app and the unsandboxed test option.

```sh
RELAY_BINARY="$PWD/release/Relay-0.1.0-alpha.6.AppImage" \
  RELAY_TEST_STANDALONE=1 RELAY_TEST_MOUNTED=1 \
  bash scripts/test-ember-x11.sh clean.spec.ts companion.spec.ts
```

Builds stay in `release/`. The package script disables publishing. The extraction in `$work` can be discarded after testing. See [architecture and limits](docs/ARCHITECTURE.md) and the [Phase 10 review](docs/RELEASE-REVIEW.md).
