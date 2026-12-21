# Relay

Relay is a local-first desktop assistant for Ubuntu. It can find relevant passages in an approved folder, preview a digest and save a new Markdown file after review. It can also launch isolated Codex and OpenCode sessions. Antigravity supports reviewed text tasks. Team exercises use local fixtures. See the [ten-phase roadmap](docs/ROADMAP.md) and [verification record](docs/STATUS.md).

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

Copy `sample/` to a writable folder, choose it in Relay, select the playback example, then press Enter. Inspect the excerpts. Open **Diff** for the proposed file and **Approvals** to return to review. Choose **Approve once**, then **Reopen digest**. Relaunch and open **Missions** to recover it. Local extraction selects matching passages and proposes a new Markdown file. Arbitrary goals are outside this mode.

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
| `/routines` | Schedule reminders, check memory, reuse a team or open the review inbox. |
| `/memory`, `/why`, `/diff`, `/reviews` | Inspect sources, local retrieval reasons, proposed files or pending decisions. |
| `@codex` followed by a goal | Prepare an editable prompt for the local Codex exercise. Review and start it separately. |
| `/stop` or Stop | Stop managed CLI sessions, interrupt the current fixture, cancel work or stop a pending digest. This cannot undo a completed write. |
| Drag the dock divider or focus it and press Up or Down | Resize the activity area. Below 1000 pixels, use dock tabs and the inspector button. |

**Tools** also offers reviewed counts for text files and an in-process MCP comparison of two indexed notes. **Settings** manages approved folders, execution mode and workspace permissions. Memory shows authorized notes and ObjectGraph files.

## Routines

Open **Tools → Routines → New routine**. Choose a name, action, local date and time, time zone and repeat rule. For a quick test, choose **Reminder**, select **Start on save**, then **Review schedule**. Allow the schedule in the native dialog. Open **Inbox** and mark the reminder read. **History** keeps the latest 50 outcomes visible. **Reuse** copies a template into a new draft for separate approval.

**Keep Relay running with the workspace selected.** Minimized works. Quit stops the scheduler. Each workspace has its own routines. Use **Settings → Switch to local workspace** to return to personal reminders after opening a folder. A run late by a minute or more follows your choice of skipping it or catching up once. Pause keeps the original next date. Resume applies the same missed-run rule.

**Memory check** counts cached note metadata and digests needing inspection. **Team review** saves a local fixture setup, including a current team’s tasks and budgets if you choose **Copy current team**. Review each request in the inbox. **Prepare paused team** creates a checkpoint. Open it from **History → Open team** to inspect and run it separately. No routine starts provider sessions or applies files.

**Cancel routine** stops future runs and cancels pending team reviews. Use **Settings → Execution permissions** to revoke an individual grant or block Routines. Desktop alerts are opt-in and omit private text. Check unconfirmed alerts against your notification history before acknowledging them. See [limits, timing and recovery](docs/WORKFLOWS-REVIEW.md).

## Personal tools

Choose **Tools → Choose file** to inspect UTF-8 Markdown, text or CSV up to 1 MiB, or a still PNG screenshot up to 2 MiB. Text previews show up to 8,000 characters. **Review script** shows the fixed counting program before it reads the full selected text. Observe mode blocks scripts and app launches.

**Review page** requests one GET from a public HTTPS URL or a trusted local test server. A citation shows the URL, timestamp, content hash and extraction method. **Take over** pauses browser work for private review of the static snapshot. Returning control discards the local draft. Uploads and submissions stay blocked. **Clear result** removes the current preview. See the [tool checks and limits](docs/TOOLS-REVIEW.md).

## Installed agents and model requests

Press **F2 → Installed CLI sessions**. Launch Codex or OpenCode, review the native dialog and watch for **ready**. Both can stay open together. Each shows its version, model and session ID. Use **Stop Codex** or **Stop OpenCode** to close just one. The top Stop control closes both. A new launch starts fresh. Your terminal sessions stay separate.

For Linux x64, start Relay with the supported npm installations on PATH. Each CLI needs Bubblewrap at `/usr/bin/bwrap` and permission to create private namespaces. OpenCode also needs the standard Ubuntu x64 runtime libraries. Missing support blocks launch. No home profile, project files or external network enter these sessions. Signed-in tasks, native tools and restoring existing terminal sessions are unavailable. The local exercise and `@codex` still use a fixture.

**F2 → Model gateway** starts in local-only mode. Enter a short message, preview the exact request and approve the local echo once. This tests the request path without inference. Anonymous model checks and submissions require separate reviews. Read the [provider limits, privacy notes and verification record](docs/GATEWAY-REVIEW.md) first. No credential or paid fallback is supported.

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

For the companion desktop test, build with `npm run build` then run `bash scripts/test-ember-x11.sh`. The script needs Xvfb, Fluxbox, xcompmgr, xauth, mcookie, xdpyinfo, wmctrl, xdotool and ImageMagick's import. It starts its own private display. To check a package after `npm run dist:linux`, run `RELAY_BINARY="$PWD/release/linux-unpacked/relay" bash scripts/test-ember-x11.sh`.

Optional checks require additional resources. Run `npm run test:cli-local` with both supported CLIs present. Set `RELAY_TEST_CLI=1` for the corresponding desktop scenario during foundation verification. It copies the executables into a disposable profile under `.cache`. Run `npm run test:catalog` only for an authorized public metadata check. It performs anonymous GETs with no message or generation.

## Local exercises

**Team** runs local ACP fixtures without accounts or network access. Open `/team`, choose the profiles and run OrpheTune. **Tasks** shows the failing backward seek, repair, passing playback test and layout check. **Room** shows who received the millisecond contract. **Changes** shows the proposed files. The failed display version cannot be applied.

For a custom graph, choose **Text files** and enter a goal. Each line supplies a task name, comma-separated prerequisites and literal file contents. For example, try these two lines.

```text
Timing | | Use milliseconds for playback.
Report | Timing | Test seeking back to the first cue.
```

Choose **Review team plan**. The fixture copies your text and adds prerequisite hashes. Use **Room** or type `@Report Check the first cue` to queue a message for that task. The fixture acknowledges messages on its next turn. **Run remaining tasks** starts the plan. Pause keeps the checkpoint for reassignment. Stop cancels unfinished work. Correcting a task preserves unrelated results. **Stop after testing** disables apply for that mission.

The default destination is a disposable copy. To create new text files in an approved folder, select that destination before reviewing the plan. In **Changes**, select a file, read the diff and choose **Apply file**. Confirm the exact path and contents in the native dialog. Each file needs its own approval. **Roll back file** removes only an unchanged Relay creation. **Previous teams** reopens earlier runs. See the [team guide, benchmark and recovery notes](docs/TEAM-REVIEW.md).

**Agents** offers a local Codex protocol exercise. Press F2, expand **Codex App Server**, test the fixture and select a fixture model. Edit the goal, instructions or checks. Save a revision, compare the wording and inspect the exact solo prompt. Approve the fixture, deny the draft, approve the result, interrupt and restore. The sample produces fixed requests and fixture usage regardless of prompt. The displayed folder contains actual files created by your approvals. **Correct brief** saves a replacement after stopping the old turn. Approve a separate run to use the correction.

The optional installation test queries an empty profile under Linux filesystem and network restrictions. Run `npm run test:codex-local` only with a supported local installation. The reported account status belongs to the disposable profile. Installed model choices are preferences. Authenticated turns and native provider tools remain blocked. See [adapter notes](docs/ADAPTERS.md).

**Settings → Execution mode** defaults to Supervised. Observe permits approved reads and probes. Autopilot can reuse exact fixture grants when you start a matching run. A grant covers one filename and identical content in a new fixture directory. The brief, model and workspace must match. You can block a tool or revoke a grant in Settings. Changing permissions stops active runs. Digest writes and context delivery always need fresh review. See [permission and recovery checks](docs/CODEX-REVIEW.md).

Run `npm run test:antigravity-local` with `~/.local/bin/agy` and Bubblewrap to verify the installed ACP handshake and expected authentication refusal in an empty profile. For reviewed Antigravity turns, follow the [dedicated account setup](docs/ANTIGRAVITY.md). The optional desktop CLI checks also require a C compiler at `cc`.

## Storage and workers

Open `/settings` to see the database, write-ahead journal and cached searches. **Clear read caches** drops derived results, resets graph previews and asks SQLite to trim its journal. Reopen a preview before delivery. This preserves source files, indexed notes, pending digests, history and schedules.

**Limit teams to one active worker** applies across workspaces when starting or resuming a team. Use it on a busy laptop. An empty isolated Codex or OpenCode session stops after ten minutes. Existing terminal sessions stay separate.

## Linux packaging

See the [clean main verification report](docs/FINAL-VERIFICATION.md) for the tested alpha.2 checksum and remaining native desktop checks.

The first build downloads packaging tools. Relay checks the AppImage launcher, desktop entry, icon, migrations and notices and prints its SHA-256. Mounting this image requires FUSE and `libfuse.so.2`. The production launcher keeps Chromium's sandbox requirements. For a standalone check use a fresh extraction directory, the private X11 tools above and `ss` from iproute2.

```sh
npm run dist:linux
root="$PWD"
work=$(mktemp -d)
(cd "$work" && "$root/release/Relay-0.1.0-alpha.3.AppImage" --appimage-extract)
RELAY_BINARY="$work/squashfs-root/AppRun" RELAY_TEST_STANDALONE=1 \
  bash scripts/test-ember-x11.sh desktop.spec.ts foundation.spec.ts resources.spec.ts companion.spec.ts
```

Builds stay in `release/`. The package script disables publishing. The extraction in `$work` can be discarded after testing. See [architecture and limits](docs/ARCHITECTURE.md) and the [Phase 10 review](docs/RELEASE-REVIEW.md).
