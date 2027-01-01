# RELAY

**One assistant for the work you carry from day to day.** Open RELAY and pick up the conversation. No project folder required. Your history, instructions and decisions live on this computer. You can change the model without starting over.

> “Where did we leave off?” is a question. “Turn this into a plan” can stay a conversation. You decide when to give an agent a job.

![RELAY Core on a new profile](docs/screenshots/personal-home.png)

Open **Settings → Device and idle work** to pause new team calls, reserve memory or make scheduled memory checks wait for inactivity. The default profile runs locally and leaves sharing off. See [device admission and recovery](docs/INFRASTRUCTURE.md) and the [optional private gateway](docs/CLIPROXY.md).

## Review a request before delegating

In Core, type a goal and choose **Refine**, or type `/refine` followed by the request. Edit the proposed text, regenerate it, restore the original or cancel. Refinement works offline. **Save draft** keeps both texts in Missions. **Review in Missions** opens the draft to choose a checked model. On the first request you can select a worker document and node IDs from Yggdrasil. Review the packet and choose **Approve & run**. The desktop still asks before sending. A suggested memory note needs a separate review.

Use `/monitor` to open Missions. Try “Block browsing in this project”, “Use Observe mode” or “Revoke all permissions”. Review the exact effect before applying it. Broader requests to grant rights open Settings. Nothing in a chat reply grants permission.

Use `npm run check:t3` for a [read-only CLI report](docs/ORCHESTRATOR.md#t3-boundary). In **Settings → T3 Code**, run diagnostics for the installed CLI and its cached usage windows. RELAY leaves T3 Connect untouched and rejects remote endpoints. Local MCP sign-in is optional and read-only. T3 0.1.18 cannot guarantee the tool restrictions needed for a RELAY task. Use the checked direct adapters for execution. See [backend boundaries](docs/ARCHITECTURE.md#t3-code-and-assistant-routing).

For host integrations, [reviewed Git changes](docs/ORCHESTRATOR.md#workspace-and-memory-boundaries) bind approval to the validated commits and combined tree. Team can commit two checked drafts to the current local branch. For separate task histories, [validate both drafts in isolated branches](docs/RELAY-CORE.md#validate-two-task-branches) and review the combined diff before merging locally.

## From a thought to a task

1. **Talk.** In [RELAY Core](docs/RELAY-CORE.md#continuous-personal-chat), choose **Connect Antigravity** or **Connect local model**. Pick a model and approve **Start continuous chat**. Press Enter to send and watch the reply stream in. Choose **30 minutes**, **Until RELAY closes** or, for Antigravity, **Always connected**. That last option checks the account at startup and begins a fresh model session. **End chat** turns it off. You can also stay offline or review each message individually.
2. **Bring in context.** Attach a folder only for project work. Choose **Settings → Open project chat** to use that history and relevant [Yggdrasil](docs/OBJECTGRAPH.md) branches. Return to personal chat at any time after a reply.
3. **Delegate.** Type `/mission` followed by a task or select **Start mission** to open a [mission chat](docs/RELAY-CORE.md#mission-chats). Preview the request, approve a worker or team and ask follow-ups there. Choose [Draft agent task](docs/RELAY-CORE.md#start-a-task-from-chat) to edit a single message in Team, or **Create mission** to prepare a digest from approved notes. Review the diff before writing. Follow work in **Agents** while you chat. In **Missions**, select a title to open the chat or its pending review count to jump to the work awaiting approval. Use **Mission inbox** when several missions need attention. **Review mission** takes you to the pending request, edit or file. When a mission run finishes, select **Open mission** in Core to read the result. Choose **Review mission** after a failure to check the outcome and restore a draft. Minimize to let [Ember](docs/EMBER-REVIEW.md) signal when you’re needed.
4. **Come back tomorrow.** Search the conversation, check **Team → Recent tasks**, reopen a mission or review a reminder in **Tools → Routines**. Schedules run while RELAY is open with their workspace selected.

**Alpha.45** · [Coordinate a team](docs/RELAY-CORE.md#coordinate-a-team). Choose **Autopilot**, check local models in **F2**, then type “Ask the team to compare these designs” or `/team` followed by a goal. RELAY opens a private mission for review. Type a follow-up in that mission and choose **Preview team**. For an edit, preview a source file in Team and open **Coordinate a team**. Approve one run to plan, assign work, combine drafts and review changes. Choose a checked Antigravity, Codex account or CLI API model for one optional external plan. Keep profiles with team receipts on alpha.23 or later.

Use the [assignment queue](docs/ORCHESTRATOR.md) to run automatically or hold after planning, pause dispatch, change the worker limit and reassign waiting work. Each local call opens a fresh, isolated CLI session. Team receipts include a World Tree view. The [recovery guide](docs/ORCHESTRATOR.md#recovering-a-lost-receipt) explains how uncertain account reservations are checked. Live T3 dispatch remains disabled pending enforceable isolation and an authenticated test.

Use **Add case** to [check several JavaScript exports](docs/RELAY-CORE.md#check-a-javascript-function) in one edit. Every case must pass before Apply.

The [Linux desktop verification record](docs/STATUS.md#29-december-2026--private-export-checks) includes the AppImage checksum and the two-model repair results.

[Hand off an inspection to Codex](docs/RELAY-CORE.md#hand-off-an-inspection-to-codex) from **Delegate a task** in Core. Choose **OpenCode** and **Inspect source**, then review a summary and one relative path for a new Codex session. Press **F3** after Codex replies to inspect the delivered JSON in **Agent handoffs**.

Installed Codex and OpenCode can run [local tasks](docs/RELAY-CORE.md#local-cli-tasks). Team also offers [optional API tasks](docs/RELAY-CORE.md#api-tasks-through-an-installed-cli) with a separately configured service key. Each turn starts in isolation. In a selected project, [review a source edit](docs/RELAY-CORE.md#review-a-source-edit) or [delegate a Markdown file](docs/RELAY-CORE.md#delegate-a-markdown-file). Source edits require a syntax check and a separate decision before applying, even in Autopilot.

[Reviewed OpenCode sessions](docs/ARCHITECTURE.md#reviewed-opencode-sessions) allow one text turn. A permission request, unexpected update, malformed message or change of settings stops the task. Run `node_modules/.bin/vitest run tests/unit/opencode-review.test.ts` to test the protocol with a disposable peer. Check installed OpenCode separately with `node_modules/.bin/vitest run tests/contract/cli-local.test.ts -t 'opencode|OpenCode'` using the pinned Node toolchain and local CLI prerequisites below.

To check installed OpenCode without a prompt, run `npm run test:opencode-preflight`. It requires OpenCode and Bubblewrap on Linux x64. The [startup check](docs/ARCHITECTURE.md#opencode-startup-check) uses an empty home and needs no account, model server or Codex installation.

For optional [OpenCode Console device sign-in](docs/RELAY-CORE.md#dedicated-opencode-login), run `npm run login:opencode` in a private terminal. This contacts OpenCode and creates a separate login. Use `npm run login:opencode -- --status` for an offline check of the saved credential. The check rejects connections flagged for sign-in. A pass cannot establish that Console will renew the credential. To exercise setup without an account, run `node_modules/.bin/vitest run tests/contract/opencode-login.test.ts`. The desktop cannot send tasks through this login. Status and activation require `/usr/bin/flock` from util-linux. If the profile is busy, retry after the active operation finishes. If renewal fails and you need to sign in again, use `npm run login:opencode -- --reauth`. It contacts Console for a new device login and preserves the previous private profile. No prompt is retried.

Run `node_modules/.bin/vitest run tests/contract/opencode-renewal.test.ts --reporter=verbose` for the [concurrent renewal checks](docs/ARCHITECTURE.md#concurrent-opencode-renewal). They use installed OpenCode 2.2.7, disposable profiles and separate private networks for renewal and task execution.

Run `node_modules/.bin/vitest run tests/contract/opencode-events.test.ts --reporter=verbose` to compare [credential events](docs/ARCHITECTURE.md#opencode-credential-events) with the simulated Console. These checks open empty sessions with no prompt or model listener. They also compare offline status in the original disposable profile and a database copy after the issuer shuts down.

Run `node_modules/.bin/vitest run tests/contract/opencode-route.test.ts --reporter=verbose` for [isolated delivery after renewal](docs/ARCHITECTURE.md#isolated-opencode-delivery). The same prerequisites apply. The test starts a temporary loopback model outside the CLI sandbox. It checks a synthetic login, a lost renewal response across restart, rejected credentials, redirects and credential echoes. No external requests are sent.

For the [OpenCode v2 permission and retry checks](docs/ARCHITECTURE.md#opencode-v2-session-permissions), run `node_modules/.bin/vitest run tests/contract/opencode-session.test.ts --reporter=verbose --silent=false`. The offline tests use installed OpenCode 2.2.7, system Python 3 and a simulated model. Separate sessions use a disposable key and a [simulated device login](docs/ARCHITECTURE.md#opencode-oauth-delivery). They count deliveries after HTTP 503. The OAuth tests also cover changed approvals, redirects and successful or refused credential renewal. Add `-t 'restart|interrupted'` to run just the [four recovery cases](docs/ARCHITECTURE.md#opencode-credential-recovery). These tests terminate disposable CLI processes inside Bubblewrap and never open a real profile.

Run `node_modules/.bin/vitest run tests/contract/opencode-team.test.ts --reporter=verbose` to exercise [Team approval and Stop](docs/ARCHITECTURE.md#reviewed-opencode-account-turns) with the simulated login. Only the tests register the account provider. Signed-in OpenCode tasks remain disabled in the desktop.

With two checked files in Team, choose a second task under **Review with** to [review both edits](docs/RELAY-CORE.md#review-two-edits-together). For a tracked pair in a Git project, **Prepare Git review** checks the destination and **Review local commit** asks before creating a commit. RELAY never pushes this commit. RELAY checks both originals before writing. An interruption can leave a partial change. Inspect both files before continuing.

For a standalone JavaScript module, choose **Add function check**. Enter the export, arguments and expected results. [Local checks](docs/RELAY-CORE.md#check-a-javascript-function) run on the returned draft. A failed case blocks the edit. Cases stay on this computer.

[Codex account tasks](docs/RELAY-CORE.md#dedicated-codex-account) are an experimental, opt-in Team feature for one reviewed text reply. RELAY supports Codex 0.179.0 and 0.180.0. A live 0.180.0 check verified the dedicated login, quota eligibility and a single text reply without project context or tools. Run `npm run test:codex-local` for an offline runtime and empty-thread check with no prompt. If offline verification times out, `npm run login:codex -- --resume --online` allows OpenAI to verify the pending workspace session without a new device code. OpenCode account tasks, project mounts and unrestricted commands remain blocked. [Antigravity 1.6.1, 1.6.3 and 1.6.6](docs/ANTIGRAVITY.md) supports reviewed Core chat with a dedicated account. These versions can also plan one explicitly approved team run. Standalone Antigravity agent tasks remain preview-only. Check the [roadmap](docs/ROADMAP.md) and [tested build](docs/STATUS.md) before relying on an integration.

If a Codex account task stops, open **Team → Recent tasks**. If the [delivery record](docs/ARCHITECTURE.md#account-task-delivery) says the provider may have received the prompt, check the account before sending it again. Keep using alpha.22 or later with profiles that contain these new receipts.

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

If your desktop launcher cannot see the CLIs you installed with npm, check **F2 → Installed CLI sessions**. RELAY also looks in the [numeric nvm default](docs/RELAY-CORE.md#installed-agents-and-model-requests) when the desktop omits that folder from PATH.

## Controls

Press **Ctrl+K** for commands. **F2** opens Agents, **F3** Memory, **F4** Diff and **F5** Run. Use `/core` to return to chat, `/reviews` to check approvals and `/stop` to cancel managed work. Stop leaves completed writes in place. See the [operator guide](docs/RELAY-CORE.md#controls) for shortcuts, scopes and routine behavior.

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

For the companion desktop checks, build with `npm run build` and run `bash scripts/test-ember-x11.sh`. The script starts a private display with Xvfb, Fluxbox and xcompmgr. It needs xauth, mcookie, xdpyinfo, wmctrl, xdotool and ImageMagick's import. The resize test also uses xrandr. It checks that the server belongs to the private test display before changing its resolution.

For a [two-monitor Xorg test](docs/EMBER-REVIEW.md#private-xorg-on-the-laptop), run `npm run test:ember:xorg` after building. It uses the same window manager, compositor and client tools, plus Bubblewrap, Xorg with its dummy driver and xsettingsd. All display changes stay on a temporary server.

For the optional [attended physical monitor check](docs/EMBER-REVIEW.md#physical-monitors), use `npm run test:ember:physical` in a composited Xorg login with two extended displays at 100%. The test moves a disposable RELAY window. You unplug the secondary display and change the scale when prompted. It leaves desktop settings under your control.

Use `RELAY_TEST_SUSTAINED=1` for 30 seconds per motion setting and two Chromium private-footprint samples per setting. The normal build exercises a real local digest review. After `npm run verify:foundation`, `RELAY_TEST_ACCEPTANCE=1 bash scripts/test-ember-x11.sh` exercises simulated agent transitions in the separate acceptance build. See [Ember measurement details](docs/EMBER-REVIEW.md#sandboxed-measurements).

Optional checks require additional resources. Run `npm run test:cli-local` with Codex, OpenCode, Bubblewrap and Ubuntu's system Python 3. The tests run both installed CLIs with synthetic requests and simulated local and authenticated API responses. The dedicated Codex tests need a C compiler with static libc and util-linux `script`. A disposable App Server double covers sign-in and account turns. Set `RELAY_TEST_CLI=1` for the corresponding desktop scenarios during foundation verification. The suite checks refusal with a generated test key and copies the executables into a disposable profile under `.cache`. Run `npm run test:catalog` only for an authorized public metadata check. It performs anonymous GETs with no message or generation.

To test a reviewed edit through OpenCode alone, run `npm run build` followed by `npm run test:opencode-desktop` on a Linux desktop with OpenCode, Bubblewrap and system Python 3. Set `RELAY_BINARY` to an absolute executable path to test a package instead. The [desktop test](tests/e2e/opencode.spec.ts) copies OpenCode into a disposable profile under the project's `.cache/` and removes it on exit. Use a writable, disk-backed checkout on memory-constrained machines. The tested OpenCode 2.2.7 executable alone uses 247 MiB.

A loopback server returns the same JavaScript twice. The test compares both requests with their previews, changes a private QuickJS expectation, verifies that a mismatch blocks Apply and restores the original file after a passing edit. It needs no Codex installation, account or model download.

To check an edit with a real local model, run `npm run test:opencode-ollama` separately from builds. It requires installed OpenCode, Bubblewrap, system Python 3 and a local Ollama server with `qwen2.5-coder:3b` already installed. The [test and manual steps](docs/RELAY-CORE.md#repeat-the-local-model-check) use a disposable project. No Codex installation or account is needed. The [alpha.18 results](docs/STATUS.md#23-december-2026--alpha18-local-inference) include memory use, edit recovery and a separate two-turn conversation with local Qwen.

For a [two-model team](docs/RELAY-CORE.md#repeat-the-two-model-edit), check Codex and OpenCode in F2. Choose **Codex · qwen2.5-coder:3b** as the preferred coder. Preview a source edit in Autopilot and select **OpenCode / dolphin-phi:latest** as reviewer. These two local Ollama models completed an edit, review, Apply and Undo in the packaged desktop. You can select other compatible models from your server. Verify each new pair with a disposable file.

To check [automatic repairs](docs/RELAY-CORE.md#verify-a-reviewer-requested-repair), set `RELAY_TEST_REPAIR=1` with the two-model check. The reviewer must request a change and accept a corrected draft. RELAY stops after two revisions. The test independently checks the two exported functions before approving the edit.

To check [mission edit repair](docs/RELAY-CORE.md#verify-a-reviewer-requested-repair) with installed CLIs and scripted local responses, run `RELAY_TEST_MISSION=1 RELAY_TEST_CLI=1 bash scripts/test-ember-x11.sh team-code.spec.ts`. This uses a disposable project. The linked guide also covers the two-model Ollama check.

## Permissions and test isolation

**Settings → Execution mode** starts in Supervised. Observe blocks effects. Block a tool or revoke a grant in Settings. Provider changes do not grant permissions. Digest writes and model requests require fresh review.

Normal development and packaged builds omit demonstration workflows, simulated providers and sample notes. The automated suite keeps protocol doubles and disposable inputs in tests. `npm run test:e2e` builds a separate acceptance target under `.cache/acceptance` for historical workflow checks. Run `npm run build` and then `npm run test:production` to verify the normal target with disposable profiles. Packaging checks for leaked test resources and demo content.

Use `npm run test:antigravity-local` for simulated login, empty-profile ACP, authentication refusal, agent discovery and revocation during startup. This needs `cc` and `/usr/bin/script` from util-linux. Optional desktop CLI checks also need `cc`. With account authorization, `npm run test:antigravity-catalog` checks metadata and [`npm run test:antigravity-preflight`](docs/ANTIGRAVITY.md#startup-check) also inspects the dedicated CLI's startup event without sending a prompt.

## Linux packaging

The first build downloads packaging tools. Relay checks the AppImage launcher, desktop entry, icon, migrations and notices and prints its SHA-256. Mounting this image requires FUSE and `libfuse.so.2`. The production launcher keeps Chromium's sandbox requirements. For a standalone check use a fresh extraction directory, the private X11 tools above and `ss` from iproute2.

```sh
npm run dist:linux
root="$PWD"
work=$(mktemp -d)
(cd "$work" && "$root/release/Relay-0.1.0-alpha.38.AppImage" --appimage-extract)
RELAY_BINARY="$work/squashfs-root/AppRun" RELAY_TEST_STANDALONE=1 \
  bash scripts/test-ember-x11.sh clean.spec.ts core.spec.ts provider.spec.ts companion.spec.ts ember-display.spec.ts objectgraph.spec.ts
```

To test the mounted image on a compatible Linux desktop, run the following command as a regular user. The test checks the running executable's read-only FUSE mount, renderer sandbox flags, SQLite, FTS5, network activity and shutdown. It rejects the extracted app and the unsandboxed test option.

```sh
RELAY_BINARY="$PWD/release/Relay-0.1.0-alpha.38.AppImage" \
  RELAY_TEST_STANDALONE=1 RELAY_TEST_MOUNTED=1 \
  bash scripts/test-ember-x11.sh clean.spec.ts companion.spec.ts
```

Builds stay in `release/`. The package script disables publishing. The extraction in `$work` can be discarded after testing. See [architecture and limits](docs/ARCHITECTURE.md).

### Reproduce a Linux AppImage

The [alpha.18 clean main check](docs/STATUS.md#23-december-2026--alpha18-clean-main-verification) records the tested revision, build timestamp, checksum and mounted guest results. To reproduce the older alpha.18 image from its corresponding checkout, use `SOURCE_DATE_EPOCH=1798014096 npm run dist:linux:repro`. This fixes the timestamp at commit `2ec48a3` even when a later commit changes only tests or documentation.

On Linux x64, run `npm run dist:linux:repro` to build twice in separate directories. The [build check](scripts/reproduce-appimage.mjs) compares both filenames and SHA-256 digests, including the embedded block map. On success it prints a fresh `release/repro-*` directory containing the AppImage and its checksum. In that directory run `sha256sum --check *.AppImage.sha256`. Keep previous builds for comparison.

This optional check needs `/usr/bin/mksquashfs` with `-mkfs-time` and `-all-time` support (tested with squashfs-tools 4.7.5). It uses electron-builder's pinned FUSE runtime and the latest Git commit time. To compare separate checkouts, use the same source, lockfile, tool versions, file permissions and timestamp. Set the timestamp explicitly when building from a source archive.

```sh
export SOURCE_DATE_EPOCH="$(git log -1 --format=%ct)"
npm run dist:linux:repro
```

For a cached Electron archive, append `-- -c.electronDist=/absolute/path/to/electron.zip` after verifying the archive against Electron's checksums. Both Linux commands reject packaged update configuration inferred from the checkout's remote. The regular `dist:linux` command still uses the bundled compressor and can produce different hashes at different times.
