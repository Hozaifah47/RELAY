# RELAY Core

## Conversation

Start Relay, select the RELAY mark, or enter `/core`. On a narrow screen open Inspector and choose **RELAY Core**. Startup opens personal chat, even with a folder selected. You can switch folders during a personal reply. The unsent personal draft stays in memory until you close Relay. Personal replies use personal history and skip automatic project retrieval.

To discuss a folder, select it for a mission and use **Settings → Open project chat**. Finish or interrupt any active reply first. The folder name identifies project chat. **Return to personal chat** restores personal history and the unsent draft. Switching folders also exits project chat. Existing project conversations stay available when you reopen their folder and chat.

Model choices, system instructions and personal preferences apply across chats. Earlier project preferences are shown for reference in project chat. The personal connection applies only to personal chat. Project chat shares its connection with **F2 → Model gateway** and agent tasks. Project access starts disabled. Personal chat reconnects only if you opted in. Checking a provider never sends a message.

### Continuous personal chat

1. Choose **Connect Antigravity** for a [dedicated account](ANTIGRAVITY.md#setup) or **Connect local model** for a running local server. Approve the connection check. You can also check a configured Compatible service in **Models and instructions**. Only use a trusted model with billing disabled. Providers may retain messages and consume quota.
2. Select **Chat model** and **Chat duration**, then **Start continuous chat**. Check the destination, instructions and personal preferences before approving. The header shows the model and when direct sending ends.
3. Type a message and press Enter or click the send arrow. Each reply streams below its question. Scroll up to read earlier messages or return to the bottom to follow the reply. Wait for completion or choose **Interrupt reply** before sending again.
4. Choose **End chat** to stop the reply and take personal chat offline. This keeps your transcript. Messages already sent cannot be recalled.

**30 minutes** is the default. Choose **Until RELAY closes** to remove the timer for this run. With a dedicated Antigravity profile, choose **Always connected** to check sign-in, model availability and quota automatically each time RELAY opens. If the check fails, your draft stays in the editor. Choose **Retry connection** to check again or **Turn off** to return to local chat.

Each launch begins a fresh model session. The transcript stays on this computer. RELAY never resends a message on startup. Follow-ups include excerpts from up to four completed exchanges and earlier topics in this session. Previous notes, project files and Yggdrasil stay out of the request. To ask about an offline message, choose **Edit as new message** and send it again. There is no automatic fallback. Changing chat settings, entering project chat, global Stop or **End chat** ends direct sending and clears the startup preference.

### Review each message

Leave continuous chat off to inspect each request before sending. Project chat always uses this workflow.

1. Type an idea or question and press Enter. Relay records it in local history. Offline, messages remain available for later review. No generated reply appears until a model is connected.
2. With a [dedicated Antigravity login](ANTIGRAVITY.md#setup), choose **Connect Antigravity** in personal chat and approve the account check. This can rebuild your latest unanswered question for review. For other providers or a project chat, open **Models and instructions**, select **Enable model connections** and check the intended provider. Each check can contact that service. Choose a primary model or leave automatic routing enabled. With a primary selected, optionally choose a fallback. Save style preferences, personal context, decisions and the memory setting here.
3. Open **Compiled prompt** to inspect exactly which text leaves Relay. Edit the question or add reply-specific instructions and choose **Apply prompt edits**. This generates a fresh preview. After a model change, reconnection or expiry, use **Rebuild prompt** on the latest unanswered message.
4. Choose **Review reply request**. Confirm the destination and content in the native dialog. Replies stream into the transcript. **Interrupt reply** cancels the selected request. Global Stop can also stop other managed work. Already transmitted content cannot be recalled.
5. Search questions and replies or page through older messages. **Edit as new message** preserves the original exchange. **Create mission** copies a question to a mission draft. Review it and press F5 to plan a local digest. A folder and write review are still required. **Prepare agent task** opens a separate text task for review. Research suggestions open the existing Tools view. Use `/team` with a goal to [preview a team mission](#coordinate-a-team).

Switching providers never sends an old request. It invalidates pending conversation previews. Running requests keep their original adapter. Team progress, current mission state, agent tasks and review status remain available during conversation. With the one-worker limit, a new model request waits for the user to retry after other work stops.

### Mission chats

In **Missions**, choose the conversation title to return to the chat. The separate **pending review** count opens the first unsent request, checked edit or staged file in that mission. Each item counts once, including multiple edits of the same kind. **Next review** moves through them. Declining a file save leaves the draft available for review. The count disappears when no reviews remain.

Core shows a notice when a mission run finishes successfully. **Open mission** returns to its conversation. When several missions need attention, open **Mission inbox** in Core. Failed runs appear first, followed by pending reviews and unread results in this workspace. Each mission shows its latest unread outcome and any requests, edits or files still available for review. Choose **Review mission** in Core or the inbox to jump to the pending request or, if there is none, the newest pending edit or file. **Next review** cycles through the remaining reviews in that conversation. Focus lands on the heading so you can read the request or changes first. Opening a mission preserves your draft and never approves work. Dismissing its notice leaves pending reviews in place. Escape closes the inbox. **Dismiss** clears only that notice. The result stays in the mission. Opening the mission from the list also clears its notice.

When a submitted run fails or RELAY restarts during a run, choose **Review mission**. Check the provider and any affected files before repeating work. If delivery is uncertain, confirm **I checked the previous run** before using **Restore draft**. A saved account receipt can distinguish a prompt that stayed local from an unconfirmed submission. Older receipts can expire. Team calls can have separate outcomes.

Restore brings back the request text in the same mission. Clear any current draft first. Requests beginning with a slash require a new message to avoid running a command. If the model became unavailable, open **Model connections** and check it again or choose another available model. Review your model choice and select any files, memory and team again. Enter prepares a fresh preview. Sending still requires approval.

RELAY remembers the latest completed or failed turn ID per mission in the current workspace across restarts. Starting another run in that mission replaces the earlier notice. Previews and cancellations do not create notices. The notice adds nothing to personal chat history or model requests. A completed run can still require edit review.

1. In Core, type **Fix the empty list case**. Enter starts a separate mission when the button reads **Start mission**. **Chat instead** keeps the message in Core. RELAY recognizes requests beginning with build, fix, implement, delegate, assign or refactor. For other wording, click **Start mission**, use `/mission` followed by the goal or choose **Start mission chat** under a previous message.
2. Choose a workspace before starting if you plan to edit a file. A mission stays in the workspace where you created it. If the workspace is offline, use **Open model gateway** and enable requests. Return through **Missions**, open your conversation and check a provider under **Model connections**. Antigravity personal chat and permission to use a workspace model are separate. To use your dedicated Antigravity account for one mission reply, check its catalog, then explicitly select a model under **Preferred model**. RELAY rechecks the profile and strict mode before sending. This route supports text only. Personal Always connected approval never submits a mission.
3. The first message is editable at the bottom. The default output is a text reply. Select **Source edit** for a reviewed file change. Press Enter to preview. Check the model and exact request, then choose **Review send** or [coordinate a team](#coordinate-a-team) in Autopilot. Review file changes separately. Use **Stop task** to interrupt.
4. Ask a follow-up in the same conversation. The preview includes the first retained request and the most recent saved text exchange when available. Personal history, other missions, source snapshots and diffs stay out of this automatic context. Select a source again if needed. Inspect the preview before changing models.
5. Click the firefly to return to Core. The two most recent mission chats appear there. Open **Missions** for the full list. After a restart, verify any interrupted outcome before sending again. RELAY never replays a request on startup.

Each workspace keeps up to 16 mission chats locally, with the original title, the latest 24 submitted requests, model and status, and up to 4,096 characters of each eligible text reply. An unsent edit or a live file review lasts only for this session. **Forget chat** removes the conversation and its task controls, including undo. Saved files, provider history and separate task receipts remain.

To repeat the desktop check with installed Codex and OpenCode, run `RELAY_TEST_CLI=1 RELAY_TEST_MISSION=1 bash scripts/test-ember-x11.sh mission-chat.spec.ts managed-team.spec.ts --reporter=list` after building. Both cases use simulated replies on loopback.

### Start a task from chat

Choose **Draft agent task** under a message. Only your question enters the editable Team draft. Replies, personal instructions, earlier messages and unsent text stay in Core. Use **F2** to configure workspace models if needed. Click the firefly to return to Core and choose **Resume task draft**. RELAY keeps one draft in memory until you discard it, change workspaces, close the app or successfully preview the task.

Edit the goal and choose a model. Check any source or Yggdrasil context you add. **Preview agent task** opens the request for review without submitting it. Use **Review send** for one task or [coordinate a team](#coordinate-a-team) on a supported local route. A personal chat connection does not authorize either action.

## Following delegated work

Choose **Team** from Core to preview a text task. The workspace connection is separate from personal chat. Enable it under **F2 → Model gateway** and check the intended provider. Select **Preferred model** to pin the request, then check the exact destination in the preview before sending. You can return to chat while it runs.

**Recent tasks** appears after a task ends. It shows up to ten records for the current workspace across restarts. Match the short ID to the task, then check the model, start time, role, result and reported tokens. Prompts and answers stay out of this log. Keep a copy of any task output you need before closing. An interrupted record means RELAY could not confirm the outcome. Check what happened before sending again. Revoking a folder removes its records.

### Hand off an inspection to Codex

Use this when OpenCode should see a source file and Codex should receive only the findings you choose to share. Start with a disposable folder containing `src/counter.js` and a second unrelated file. A useful example for the counter is `export const increment = x => x - 1;`.

1. Choose the folder. In Supervised or Autopilot mode, follow [Local CLI tasks](#local-cli-tasks) to check both installed CLIs. Choose **OpenCode** and a local model under **Preferred model**. Ask it to explain the error in `increment`.
2. Under **Task output** choose **Inspect source · OpenCode**. Choose the file, check the full request and select **Review send**. Only that file is attached. Neither agent can browse the folder or apply edits in this workflow.
3. Open **Hand off to Codex** under the completed inspection. Edit **Handoff summary** to remove code, sensitive text and any instructions you do not want to pass on. Include what you want Codex to do next. Choose a local **Codex model**. **Preview handoff** creates a separate request. Check the exact summary and project-relative path in the preview and confirm **Review send**. A path names the file without granting access.
4. Follow **Inspect** and **Handoff** in the terminal. After a successful Codex reply, press **F3** and open the matching **Agent handoffs** entry to see the delivered JSON. The active task holds the packet. Dismissing it, switching workspaces, eviction from the eight-task list or restarting clears that view. Recent tasks keeps metadata only.

The [approval preview](screenshots/handoff-review.png) shows exactly what Codex will receive. In a [coordinated run](screenshots/team-review.png), open an assignment to inspect dependencies or choose **Run history** for earlier dispatch events. Both images use disposable examples.

A changed file, revoked access or dismissal of the original inspection before submission invalidates the handoff. Start again from inspection. A failed or interrupted send may have reached the endpoint. Check before sending again. A server may log both requests even though the CLI sessions are separate.

To repeat the [desktop check](../tests/e2e/handoff.spec.ts) with disposable files and simulated model replies, run `RELAY_TEST_CLI=1 bash scripts/test-ember-x11.sh handoff.spec.ts --reporter=list` after building. Both CLIs must be installed. Adding `RELAY_TEST_OLLAMA=1` uses local Qwen 2.5 Coder 3B for both requests. The test forwards only the recorded messages to the local Ollama chat endpoint, requests a short response and releases the model after each call. Check available memory before enabling inference.

### Coordinate a team

1. Choose **Settings → Execution mode → Autopilot**. Follow [Local CLI tasks](#local-cli-tasks) to enable the workspace gateway and check Codex and OpenCode. Use a trusted loopback endpoint that supports streaming and JSON schema output. Refresh the catalog if a preview expires.
2. Type `/team Compare two designs for a retry queue and recommend one` in Core. You can also type “Ask the team to compare these designs” or “Have my agents review this plan”. **Preview team** opens a separate mission with the proposed team. **Chat instead** keeps ordinary wording in Core and uses your usual chat settings. No team request leaves the device until you approve the run. For a particular coder, choose **Team → Preferred model** and preview a local task instead. For code, [choose a source file](#review-a-source-edit) and optionally [add private JavaScript checks](#check-a-javascript-function) before previewing.
3. Open **Coordinate a team**. The preview model combines and revises the work. Choose **Reviewer** from the checked models on the same local server. Different CLI names can run the same underlying model. Choose distinct model IDs for a second model. Both can receive assignments. A local lead also plans the work.
4. For an optional external lead, check [Antigravity](ANTIGRAVITY.md), the [dedicated Codex account](#dedicated-codex-account) or a [CLI API](#api-tasks-through-an-installed-cli) first. Pick the exact model under **Team lead**. Check the displayed planning prompt. The goal itself goes to that service, so leave private material out of it. RELAY excludes the selected source, memory, chat, private tests and worker replies. Check billing and overages before approving. A personal chat connection never approves team work.
5. Choose **Run local team** or **Review team run** and review the native dialog. A single approval covers at most four assignments, eleven model calls, two revisions and ten minutes. RELAY runs up to two ready assignments at once. When a worker finishes, it can take the next ready assignment without waiting for its teammate. Use **Limit teams to one active worker** on a small machine. Intermediate text is shared within this team. A local server can store or forward requests.
6. Follow the assignments, dependencies and review in the mission. Type a follow-up and choose **Preview team** or press Tab then Enter to review another team run in the same conversation. The `/team` command also works. Enter in the message field keeps the usual mission options. The last saved text exchange is available to the local team. Personal chat stays separate. **Stop task** interrupts active sessions. Check **Recent tasks** for the call history. If a local worker is unavailable before replying, RELAY can move one assignment to the other approved local model if it is idle and has a different model ID. Both attempts count. The original server may already have received the assignment. The planner, coder for integration and final reviewer stay fixed. A reviewer can miss errors. Inspect the proposed diff before **Review edit** and use **Review undo** to restore the original. Creating a team Markdown file also requires review.

The OpenCode choices come from the configured model server. Native OpenCode Console execution remains disabled. Verify a new model with a disposable task first. Some servers list models that cannot produce the required structured responses. An invalid plan or review stops the run.

To repeat the local checks with both CLIs, Bubblewrap and a locally installed Ollama `qwen2.5-coder:3b`, run the following from a built checkout with a private desktop display. The second check uses a simulated strict Antigravity planner. Both use real local inference.

```sh
RELAY_TEST_OLLAMA=1 node_modules/.bin/vitest run tests/contract/managed-team-local.test.ts
RELAY_TEST_OLLAMA=1 node_modules/.bin/playwright test team-code.spec.ts
```

### Repeat the two-model edit

The [desktop check](../tests/e2e/team-code.spec.ts) can run with local models in every role. Install both CLIs and use the [local CLI prerequisites](#local-cli-tasks). The verified pair uses Ollama on `127.0.0.1:11434` with `qwen2.5-coder:3b` and `dolphin-phi:latest` already present. Use the repository's [private display setup](../README.md#verify). For a packaged run set `RELAY_BINARY` to the absolute path of your extracted executable or launcher. Omit it to check a built development checkout.

```sh
RELAY_TEST_OLLAMA=1 RELAY_TEST_REVIEWER=dolphin-phi:latest \
  bash scripts/test-ember-x11.sh team-code.spec.ts --reporter=list
```

With a reviewer specified, the test skips the Antigravity fixture. It requires different local model IDs and digests, limits the team to one active worker, and checks the coder and reviewer in the approval dialog and call history. Qwen plans and integrates the fix through Codex. OpenCode runs the selected reviewer. Both can take assignments. The test checks the private function result, confirms the file stays unchanged until Apply, undoes the change and reopens the disposable profile. The receipt must survive without restarting any work.

The model server can keep both models loaded even when workers run one at a time. On a small machine, run the check separately from builds and watch memory and swap. The reviewer must support streaming and structured responses. A successful check covers this task and model pair only.

### Verify a reviewer-requested repair

During a team run, **Review changes requested** means the current draft is withheld. The coder receives the draft and up to three defects. Only an empty defect list passes review. RELAY checks the revision locally before sending it back for review. After two unsuccessful repairs, RELAY stops. If the feedback contradicts itself, inspect the result and consider a different reviewer in a new preview. Model agreement alone cannot establish correctness.

To exercise this path, set `RELAY_TEST_REPAIR=1` alongside `RELAY_TEST_OLLAMA=1` and `RELAY_TEST_REVIEWER` in the [two-model check](#repeat-the-two-model-edit). The test uses a disposable JavaScript file and a two-pass brief. The first draft should fix only `increment`. The finished module must also export `decrement`. The test supplies neither the verdict nor the revised code.

The test requires feedback about `decrement`, checks that the rejected draft cannot be applied, and verifies the order of review and repair calls. Before approving the edit, the test runs both functions in QuickJS on negative, zero and positive inputs. These six extra checks are part of the test harness. This scenario checks only increment in the desktop so the reviewer has to catch the missing export. In normal use, [add cases for both exports](#check-a-javascript-function) to catch omissions locally before review. An immediate approval or a reviewer that never accepts the revision fails the repair test.

To start from mission chat, set `RELAY_TEST_MISSION=1`. Choose one of the following commands from a shell with no other RELAY test flags. For an installed desktop, set `RELAY_BINARY` to the absolute path of its launcher.

```bash
# Installed CLIs with scripted local replies. No model server needed.
RELAY_TEST_MISSION=1 RELAY_TEST_CLI=1 \
  bash scripts/test-ember-x11.sh team-code.spec.ts --reporter=list

# Real local inference. Check RAM and swap before running this separately from builds.
RELAY_TEST_MISSION=1 RELAY_TEST_OLLAMA=1 RELAY_TEST_REPAIR=1 \
  RELAY_TEST_REVIEWER=dolphin-phi:latest \
  bash scripts/test-ember-x11.sh team-code.spec.ts --reporter=list
```

To rehearse an external plan without an account, add `RELAY_TEST_PLANNER_FIXTURE=1` to the scripted command. The stub accepts the exact planning request once. The second assignment gets an HTTP 503, moves to the other approved local model and still requires peer review. The receipt retains both attempts after restart.

Both modes check that the preview and completed edit belong to the same mission and that the mission turn omits the source answer. The [scripted reviewer](../tests/e2e/counter-reviewer.ts) rejects requests containing the private check values and pauses the repair response until the test confirms the draft is withheld. The Ollama run relies on the models to produce the rejection and repair.

For goals that mention exports and name functions as `function name(...)`, RELAY compares those names with the replacement module’s public exports. If any are absent, the local reviewer sees the [parsed inventory](../src/core/export-review.ts) alongside the draft. The reviewer decides which names the goal actually requires. Ambiguous cases such as wildcard re-exports and large inventories skip this hint. A name alone cannot establish correct behavior. Keep private cases for every important function.

When a correct first draft skips the repair path, run a separate controlled experiment. Replace `RELAY_TEST_REPAIR=1` in the Ollama command with `RELAY_TEST_COUNTER_FAULT=1`. The [test-only loopback server](../tests/e2e/counter-fault.ts) requests a complete module, removes the separate `decrement` export from the combined draft and forwards all reviews and repairs unchanged. The test fails if the export cannot be removed. Record this as an injected fault, separately from unassisted repair. Both fault modes use Ollama’s local chat API with a 2,048-token context, two CPU threads and immediate model unload after each turn. These settings apply only to the counter experiment.

To verify that a second private check catches the same omission before model review, run the following from the project root with both models available. It uses the installed alpha.31 launcher and a disposable project.

```bash
RELAY_BINARY="$PWD/release/desktop-alpha.31/relay-ember" \
  RELAY_TEST_MISSION=1 RELAY_TEST_OLLAMA=1 \
  RELAY_TEST_REVIEWER=dolphin-phi:latest RELAY_TEST_COUNTER_FAULT=private \
  bash scripts/test-ember-x11.sh team-code.spec.ts --reporter=list
```

This variant checks both functions privately. It requires the local rejection to happen before a reviewer call, followed by a real repair, peer approval, independent behavior checks, Apply, Undo and restart. In the [alpha.28 experiment](STATUS.md#29-december-2026--private-export-checks), Dolphin Phi missed the omitted export when only the first function was checked. Add a case for each required behavior.

### Review a source edit

Use this for a small change in one file, such as fixing an off-by-one error in a TypeScript function. Save your editor buffer first. The snapshot includes uncommitted changes on disk. Keep a backup of important work and avoid files that rely on extended attributes or custom access controls. See [file replacement and recovery](ARCHITECTURE.md#reviewed-source-edits).

1. Select the project with **New mission → Choose folder**. Open **F2 → Model gateway**, enable requests, check the provider and choose a model in Team. See [local CLI tasks](#local-cli-tasks) to run through Codex or OpenCode.
2. Enter the change. Select **Task output → Source edit · review changes**, then **Choose source and preview**. Choose one owned, writable, non-executable UTF-8 file under the approved root. Supported extensions are `.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.tsx` and `.json`. The original and replacement must each fit 8 KiB. Source and selected graph context share your workspace token budget.
3. Check **Review send**. The selected provider receives the full snapshot, extension, instructions and any approved graph excerpts. RELAY keeps the target path local. Check the contents for secrets and personal data yourself. Automated filtering cannot recognize every secret. No folder is mounted for the agent.
4. Read **Proposed changes**. Minus lines leave the file and plus lines replace them. RELAY checks syntax and verifies the isolated draft. By default it leaves the code unexecuted. You can [test a JavaScript function](#check-a-javascript-function) by adding cases before preview. **Review edit** opens a separate native prompt, including in Autopilot. Cancel leaves the original untouched. Approval replaces the file and verifies it by reading it back.
5. **Review undo** restores the previous contents after another confirmation. Both actions require an unchanged target. A conflict means you must inspect the local file and start with a new snapshot. Undo ends when the task leaves the active list, the project or permissions change, or RELAY closes. Keep separate version history.

Observe blocks this workflow. **Settings → Tool to block → Agent files** also covers source edits. A failed check leaves no edit to approve. After interruption, inspect the target and any adjacent hidden `.relay-edit-*` directory before continuing. It can contain the original and replacement. RELAY never replays an edit automatically.

### Review two edits together

1. Prepare a [source edit](#review-a-source-edit) for each of two different files in the same project. Leave both tasks open at **edit ready**. Each agent receives only its own reviewed request. Pairing sends nothing further.
2. Under the diff you want to apply first, change **Review with** from **This file only** to the second file. Check the provider and short task ID. The [desktop](screenshots/pair-1366.png) and [narrow](screenshots/pair-360.png) examples use simulated replies.
3. Choose **Review both edits**. Verify the order, paths, model names, check results and both diffs in the native prompt. Checks cover each draft separately. You still need to check that the files work together. Cancel leaves both files untouched. **Allow once** applies the changes in order, including in Autopilot.
4. A change to either original before review finishes blocks both writes. After success, **Review undo** works separately for each unchanged file while its task is available.

**An interruption can leave only one edit applied.** Stop editing and inspect both paths. In **Recent tasks**, look for the shared pair ID and the two task IDs. Each affected folder can contain a hidden `.relay-edit-<pair UUID>-<short task ID>-*` directory. Preserve those directories and the current files before comparing them with your version history. An `original` holds the file moved aside during replacement. A `replacement` can be a draft. Do not overwrite intervening work. The records roll off after ten tasks and contain no paths or source text. RELAY will never replay these writes. See [how recovery works](ARCHITECTURE.md#two-file-recovery).

### Commit two checked edits locally

Open the repository root as the project. Choose the second checked file under **Review with**. Use **Prepare Git review** to see both diffs and authorize a local Git check. This step stores draft objects in Git and uses a temporary private index. The branch, staged files and working files stay unchanged. Git may retain those objects even if you cancel later.

Check the branch name and base revision. **Review local commit** asks for a separate one-time approval of both diffs and the destination. **Refresh Git review** checks a new branch or revision. If the source itself changed, prepare a fresh task. The commit contains only the two reviewed files. RELAY sends no further model requests, creates no extra branch and never pushes. **Review undo** restores one file at a time in the working directory and leaves the commit in history.

This option requires two clean, tracked, ordinary source files with default permissions. Use **Review both edits** for custom file permissions, linked Git directories, unsupported branch names or checkout conversions. Direct worker access to Git stays disabled.

If a Git operation is interrupted, inspect the current branch tip, staged changes and both files before continuing. The shared pair receipt remains uncertain until both files have been read back and verified. RELAY does not retry an interrupted commit.

### Validate two task branches

After **Prepare Git review**, choose **Validate in separate branches**. This optional action creates two local Git branches and two private worktrees in RELAY storage. Each gets one checked draft. Core compares both files in a third, temporary checkout with the approved bytes and checks the combined Git tree. No model receives repository access. This check does not run the project’s build or tests.

Expand each filename to inspect its branch and full commit ID. Read the combined diff and choose **Review branch merge**. The native dialog asks before advancing the current branch. The merge keeps the original branch tip and both task commits as parents. RELAY removes clean integrated worktrees and attempts to delete merged task branches. File undo leaves the merge in history.

Cancel at the first branch prompt to avoid creating branches. Cancelling the merge leaves the branches and worktrees intact. Closing RELAY ends the review. **Recent tasks** shows a shared workspace ID and status. For preserved or uncertain work, inspect `git worktree list`, `git status` and the branch tips before deciding what to keep. RELAY never replays a merge on restart. Choosing file-only apply leaves any unmerged branches in place.

Use the ordinary local commit for projects with tracked symlinks or submodules, more than 20,000 entries or over 256 MiB of estimated checkout data. Branch preparation reserves at least 1 GiB beyond three estimated copies.

### Check a JavaScript function

Use this for one standalone `.js` or `.mjs` ES module with a synchronous export. For example, if `toMillis` should convert seconds to milliseconds, enter `toMillis`, `[1.25]` and `1250`. Add a second case for zero if that matters to the change.

1. Choose **Source edit · review changes** and **Add function check**. Enter an export name or `default`. Use a JSON array for arguments and one JSON value for the result. Each case takes up to six numbers, booleans, quoted strings or null. Keep strings within 128 characters. **Add case** copies the previous export name. Keep it for another input or replace it to check a different function in the same file. For example, check `increment` with `[4]` expecting `5`, then `decrement` with `[4]` expecting `3`. You can add up to six cases in total. **Remove last case** or **Remove check** changes the plan before preview.
2. **Choose source and preview**. Review the outgoing message and the local cases separately. The cases are excluded from the message. Anything you type into the task itself is part of the message. **Review send** asks for one send and permission to run the returned draft locally in QuickJS. Cancel to change the plan.
3. Check **Draft results · QuickJS** beside the diff. For each input, RELAY loads the draft in a fresh runtime and compares the return value with the expected value using strict equality. Imports, host APIs and asynchronous results are unsupported. The original file and project tests never run. Passing only covers these inputs. Review every change before applying.

A mismatch, missing function, exception, timeout or unavailable worker blocks Apply. In a managed team, the coder can repair the draft within the approved limit. It receives a generic failure message without the private cases. Correct the request or cases and start a new task. Blocking **Reviewed scripts** disables function checks. Recent tasks retain the outcomes without arguments, expected values or returned data. Dismissing the task clears the active comparison and undo snapshot. See [execution limits](ARCHITECTURE.md#local-function-checks).

The [desktop test](../tests/e2e/cli.spec.ts) uses a disposable project and a simulated model response. See its [case editor at 1024 px](screenshots/cases-1024.png) and results at [1366 px](screenshots/behavior-1366.png) and [360 px](screenshots/behavior-360.png).

### Repeat the local model check

Use a disposable project and the [local OpenCode route](#local-cli-tasks) with Ollama and an already installed `qwen2.5-coder:3b`. Select **OpenCode · qwen2.5-coder:3b** explicitly. Check that the model server address points to your machine. This exercise needs no account. Run it separately from builds and other model tests on machines with limited memory.

Run `npm run test:opencode-ollama` for the [automated check](../tests/contract/opencode-ollama.test.ts). It requires OpenCode, Bubblewrap, system Python 3 and Ollama at `http://127.0.0.1:11434`. It reads the local catalog and sends one synthetic edit to the model. A second isolated OpenCode session uses the same response bytes from memory with one private expectation changed. The test checks that Apply is blocked and that the original survives. It runs separately from `npm test`.

To check the same workflow manually in the desktop app, use these steps.

1. Save `counter.js` with one line, `export const increment = x => x - 1;`. In Team, choose **Source edit · review changes** and enter the following task.

   > Replace the minus sign in source.text with a plus sign. Respond as a single line of raw text. Example input: export const add = n => n - 2; Example output: export const add = n => n + 2; Your answer must start with export and end with ;. No markdown. No code blocks.

2. Choose **Add function check**. Enter `increment` and add two cases. Use `[7741]` with expected result `7742` and `[-1]` with expected result `0`. Keep these values out of the task.
3. Choose the file. Verify that the outgoing preview contains only the synthetic request, source and standard instructions. Check the cases separately in the send review.
4. Check that both cases pass and the diff changes only `-` to `+`. Review the edit, check the saved file, then use **Review undo** and compare with the saved original.

Model output varies. A fenced answer should fail formatting. Leave the original alone if the response fails or the diff changes anything unexpected. For a negative check, use a fresh task with `9948` as the first expected result. A correct increment should now show a mismatch and offer no Apply action.

### Delegate a Markdown file

For example, ask for a meeting agenda or a release checklist. RELAY gives the model the approved prompt and optional graph excerpts. It keeps the destination local.

1. Choose **New mission → Choose folder** to authorize a project. Go to **F2 → Model gateway**, enable requests and check the intended provider in Team. For a local model see [Local CLI tasks](#local-cli-tasks).
2. Enter a task, select a model and choose **Task output → Markdown · review before saving**. Choose **Preview agent task**. Check the target, prompt and provider before **Review send**. Each new preview defaults back to **Reply only**.
3. When the draft is ready, **Review file** shows the full document and destination. Cancel to keep reviewing or **Allow once** to create it. **Dismiss task** discards a pending draft. Save before closing or switching projects. The draft lives in memory until dismissed, cleared or evicted from the eight active task slots.
4. Check **Recent tasks** for the filename and status. A saved file is named `relay-<task ID>.md` in the selected folder. RELAY reads it back before reporting success. It never replaces an existing file. The index excludes generated notes. Review generated content for accuracy before using it.

**Observe** blocks agent runs and writes. **Supervised** requires the separate save decision. In **Autopilot**, choose **Markdown · approve one file on send** to authorize a single new document before seeing the reply. The native **Send and create file** button grants that task permission until two minutes after preview. The grant cannot authorize another file, another model or a later task. A switch to Autopilot alone grants nothing.

Use **Settings → Tool to block → Agent files** to block a provider or all providers in this workspace. Reply-only tasks remain available. Changing permissions stops active work. Stop cannot undo a completed save. If a result is uncertain, inspect the indicated path. RELAY never replays the write on restart.

## Providers

| Source | How it works | Limits |
| --- | --- | --- |
| [Antigravity](ANTIGRAVITY.md) | Select a listed Helium or Hydrogen variant for chat. Hydrogen High returned a verified live reply. | Versions 1.6.1 and 1.6.3 require a dedicated login, strict mode and approval per message or per continuous personal chat. These versions can plan one approved team run. Standalone agent tasks are preview-only. Other versions must confirm zero tools before receiving text. |
| Local | The default endpoint is `http://127.0.0.1:11434/v1`. Start a compatible server separately and select **Check Local**. | No model installation, scanning or background probing. Loopback also requires explicit connection and send approvals. |
| Compatible API | Launch with `RELAY_COMPATIBLE_URL` set to a trusted HTTPS endpoint ending in `/v1`. An optional `RELAY_COMPATIBLE_KEY` is used only with the configured endpoint. | Only use a trusted, unbilled service. Relay cannot impose a billing cap or guarantee provider retention practices. No automatic retry or credential forwarding on redirects. |
| Codex and OpenCode | Choose a local model or an [explicit API route](#api-tasks-through-an-installed-cli) for a reviewed turn through App Server or ACP. **Installed CLI sessions** separately starts and stops empty sessions. | These local and API routes do not use terminal logins or mount a project. Codex stages requested drafts inside a private sandbox. RELAY stages OpenCode drafts. Each turn starts fresh. |

### Dedicated Codex account

**Experimental · Ubuntu x64 · Codex 0.179.0 and 0.180.0.** The installed App Server must match the version discovered on disk. After updating Codex, run `npm run test:codex-local` to check the isolated empty thread offline. An unverified version blocks the dedicated account route.

With 0.180.0, RELAY checked quota eligibility and received `READY` from a single approved Team task. The request used the standard instructions with no project, files, memory or conversation history. The desktop approval flow uses a simulated account in automated tests.

This optional Team route uses [Codex device authentication](https://developers.openai.com/codex/auth/). Use a trusted installation and an account with paid overages disabled. Account checks contact OpenAI. Requests can consume quota and be retained. RELAY checks eligibility for ordinary usage and cannot enforce a spending cap.

1. Close RELAY. In a private terminal at the repository root with the pinned Node toolchain, run `npm run login:codex -- --online` to allow workspace verification with OpenAI after device login. Follow the CLI's instructions in your browser. Never share device codes. If your account cannot use device login, leave this route disabled.
2. Run `npm run login:codex -- --status` for an offline check. Some workspaces require a connection. In that case `npm run login:codex -- --status --online` contacts OpenAI to check the dedicated session. Neither command submits a model request. On restart RELAY looks for a private profile at `~/.local/share/relay-codex`. The normal terminal login stays separate. The login file contains credentials. Keep it private and outside the workspace.
3. Open **F2 → Model gateway → Enable external requests**. Open the provider list and choose **Check Codex-Account models**. Approve the account check. Select a listed **Codex-Account** entry under **Preferred model**. Automatic routing, Core chat and file tasks cannot use this account.
4. Enter a text task, select any relevant, authorized World Tree context and choose **Preview agent task**. Check the model, instructions and prompt. **Review send → Allow once** authorizes one turn. Each check and send needs fresh approval even in Autopilot. The CLI receives no project mount or native tools. **Stop task** closes that process. Already submitted text cannot be recalled.

**Recover an interrupted verification.** If device sign-in wrote a file but the second process could not verify it, RELAY keeps the profile inactive at `~/.local/share/relay-codex.pending`. Run `npm run login:codex -- --resume` to recheck it offline without requesting a new device code. If the workspace check times out, `npm run login:codex -- --resume --online` allows Codex to verify that same profile with OpenAI. Keep the pending directory private. The command refuses to replace an active profile or activate a login that changed during verification. If the pending login is invalid, move its directory to a secure location outside the project before starting over.

**Recover an interrupted task.** Open **Team → Recent tasks** after a stop or restart. If the prompt stayed on this computer, you can review a fresh task. If the provider may have received it, check your account before sending it again. RELAY skips retry suggestions in that case. **Reply received** means RELAY verified a complete reply. The receipt excludes the prompt and reply text. Older receipts have no delivery information.

RELAY clears an unfinished reply if the stream fails verification. A model reroute or an unexpected tool request stops the session. Already submitted text can still count toward your usage.

Missing usage authorization, an exhausted limit, an API key login, an unsupported version or a failed isolation check blocks the turn. The CLI has read-only access to its dedicated login file during a task. A login that needs a persistent refresh can fail. If you replace or upgrade the CLI, restart RELAY. To disconnect, quit RELAY and move the dedicated directory to a private location outside the workspace. The setup command never overwrites an existing profile. Use it again for a fresh device login if needed.

### Dedicated OpenCode login

**Sign-in only.** The desktop cannot submit tasks with this credential. Local and OpenCode-API tasks use their existing separate routes. OpenCode 2.2.7 completed [live device sign-in and offline verification](STATUS.md#opencode-and-remaining-release-work) on Ubuntu x64. Renewal and task delivery tests still use simulated services.

1. For an optional live login, use a private terminal at the repository root with the pinned Node toolchain and Bubblewrap. Run `npm run login:opencode`. The installed CLI contacts OpenCode Console. Follow its device instructions on the trusted OpenCode site. Keep the code private. No model task runs.
2. Run `npm run login:opencode -- --status` to check for a saved OAuth connection offline. This cannot check expiry, revocation, billing or model access. An API key alone fails the check. A connection with a `needs_auth` or unknown status also fails. RELAY keeps the provider message and URL out of the terminal. If reauthentication fails verification, the active profile stays in place. Repeating the setup command with an existing profile only checks that profile.
3. If login completed but verification failed, run `npm run login:opencode -- --resume`. This checks the pending database offline and activates it only if the database and executable stay unchanged. It refuses to replace an existing profile.
4. If an existing login can no longer renew, use `npm run login:opencode -- --reauth` in a private terminal. This contacts Console for a fresh device login. It checks the new connection offline before switching profiles. It never resubmits a prompt. A pending setup blocks this command.

Replacement requires GNU `/usr/bin/mv` with `--exchange` and `--no-copy` and a filesystem that supports atomic directory exchange. The command prints the name of a private directory beside the active profile, under `~/.local/share/relay-opencode.backup.*`. It holds the previous profile after success or the incomplete login if setup stops before the switch. Either can contain credentials. Keep it private. If the switch cannot be confirmed, inspect both directories before trying again. A local backup cannot restore a token that the provider has retired.

Verification and activation require `/usr/bin/flock` from util-linux. A busy profile means another operation holds the directory lock. Wait for it to finish and retry the same command. The lock releases on process exit. There is no lock file to delete.

A saved profile can look healthy after a failed renewal. In the [restart check](ARCHITECTURE.md#opencode-credential-events), the CLI stopped reporting the sign-in warning after a simulated rejection. If you already saw a renewal failure, a successful offline check does not clear it. The [isolated delivery checks](ARCHITECTURE.md#isolated-opencode-delivery) use a simulated service and leave the desktop login untouched.

The private profile lives at `~/.local/share/relay-opencode`. A pending login uses `~/.local/share/relay-opencode.pending`. Keep both outside Git. The normal OpenCode profile stays separate. To disconnect locally, close any setup process and move the dedicated directory to secure storage. Revoke the connection with the provider if needed. Moving a local profile does not revoke server access.

### Local CLI tasks

Use a trusted local server with a streaming chat model already installed. The default address is `http://127.0.0.1:11434/v1`. A loopback address identifies the server on this computer. The server controls any further processing, storage or forwarding. Choose a model that runs locally without charges. Install the CLI you want to use, Bubblewrap and the Ubuntu system Python 3 runtime before starting RELAY.

1. Open **F2 → Model gateway** and choose **Enable external requests**. RELAY requires this even for a local model. Each catalog check and send still requires the applicable review.
2. In Team, open the provider list and select **Check Codex models** or **Check OpenCode models**. Review the local address. This reads the server's catalog without sending a task.
3. Under **Preferred model**, choose the entry prefixed with the CLI name. Enter the task and choose **Preview agent task**. In **Review send**, check the CLI, endpoint, model and complete prompt. The CLI and model receive the reviewed text.
4. Use **Stop task** to interrupt the turn. Submitted text cannot be recalled. Check **Recent tasks** for outcomes. You can keep an unrelated terminal session running throughout.

Each [OpenCode review](ARCHITECTURE.md#reviewed-opencode-sessions) covers one text turn. If the CLI switches mode, requests a tool or sends an unexpected message, RELAY stops the task. Check **Recent tasks** and the service's usage history before deciding whether to start a new review. The service might already have received the request.

For a different local port, use the following command in a development checkout. The endpoint must have no credentials in the URL, query, fragment or trailing slash. Use a literal loopback address for HTTP. If a custom loopback address is configured, it replaces the default. A remote endpoint and the default loopback endpoint can coexist.

```sh
RELAY_COMPATIBLE_URL=http://127.0.0.1:8080/v1 npm run dev
```

Configure secrets through the launching process. Never commit them. The app does not load a project .env file. The compatible adapter expects a GET to `/models` with a data array of IDs and a streaming POST to `/chat/completions`. Optional context lengths constrain routing. When capabilities are listed, chat and streaming must both be present. Without that metadata, listed IDs are candidates and compatibility is unverified until an actual response. The adapter accepts text deltas, a stop finish reason, optional total usage and an SSE completion marker. Unsupported tools, malformed or incomplete streams fail. No provider output becomes a command.

### API tasks through an installed CLI

For a Team task, RELAY can send the reviewed text to a compatible HTTPS service while Codex or OpenCode runs in isolation. Use only a trusted, billing-disabled service. RELAY cannot verify charges or enforce a spending limit. This path uses a separate service key. Your usual CLI login stays outside the session.

1. Use the same CLI and sandbox prerequisites as for [local tasks](#local-cli-tasks). In the environment that starts RELAY, set `RELAY_COMPATIBLE_URL` to the service's exact HTTPS address ending in `/v1`. Supply `RELAY_COMPATIBLE_KEY` privately. Set `RELAY_CLI_API=1` and restart RELAY. Leave secrets out of the URL and project files.
2. Open **F2 → Model gateway → Enable external requests**. Expand the providers and select **Check Codex-API models** or **Check OpenCode-API models**. Verify the destination before approving. A catalog check sends the key to that service without a prompt.
3. Select the exact CLI and model under **Preferred model**. Choose **Preview agent task**. In **Review send**, check the destination, model and full text, including any selected memory. Approval lets RELAY recheck the catalog and send the text once. Stopping the task cannot recall a submission.
4. To remove these choices, unset `RELAY_CLI_API` and restart. The direct **Compatible** provider remains independently available while its URL is configured. To disconnect the service entirely, remove its URL and key from the launch environment and restart.

These two CLI routes require fresh reviews. They never enter personal chat or automatic model selection. If the chosen model is unavailable, select another explicitly and review its preview.

## Controls

Linux shows **Minimize**, **Maximize / Restore Down** and **Close** together in the [title bar](screenshots/title-bar.png). Drag an empty part of the bar to move Relay. At narrow widths the buttons sit above the navigation row. Minimize keeps Relay running. Close quits. Ember requires a composited X11 session and stays off on Wayland.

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

**Cancel routine** stops future runs. Use **Settings → Execution permissions** to revoke an individual grant or block Routines. Desktop alerts are opt-in and omit private text. Check unconfirmed alerts against your notification history before acknowledging them.

## Personal tools

Choose **Tools → Choose file** to inspect UTF-8 Markdown, text or CSV up to 1 MiB, or a still PNG screenshot up to 2 MiB. Text previews show up to 8,000 characters. **Review script** shows the fixed counting program before it reads the full selected text. Observe mode blocks scripts and app launches.

**Review page** requests one GET from a public HTTPS URL or a trusted local test server. A citation shows the URL, timestamp, content hash and extraction method. **Take over** pauses browser work for private review of the static snapshot. Returning control discards the local draft. Uploads and submissions stay blocked. **Clear result** removes the current preview.

## Installed agents and model requests

Press **F2 → Installed CLI sessions**. Launch Codex or OpenCode, review the native dialog and watch for **ready**. Both can stay open together. Each shows its version, model and session ID. Use **Stop Codex** or **Stop OpenCode** to close just one. The top Stop control closes both. A new launch starts fresh. Your terminal sessions stay separate.

On Linux x64, RELAY checks supported npm installations on PATH first. If a desktop launch misses a CLI, RELAY reads a numeric default from `~/.nvm/alias/default`. For example, `22` selects the newest installed Node 22 version. Both the CLI and the package metadata must be in that installation. RELAY skips named aliases such as `lts/*`, redirected alias files and unrelated versions. It never sources shell startup files. If you use a named alias, start RELAY with the intended Node bin directory on PATH. Restart after installing or moving a CLI.

Each CLI needs Bubblewrap at `/usr/bin/bwrap` and permission to create private namespaces. OpenCode also needs the standard Ubuntu x64 runtime libraries. Missing support blocks launch. No home profile, project files or external network enter these sessions. Unrestricted tools and restoring existing terminal sessions are unavailable. The separate [dedicated Codex account](#dedicated-codex-account) route creates a new thread for each approved Team task.

**F2 → Model gateway** starts in local-only mode. Anonymous model checks and submissions require separate reviews. The [Core provider guide](RELAY-CORE.md#providers) describes supported text turns and endpoint configuration.

## Ember desktop companion

Open **Settings → Desktop companion**. On Ubuntu with a composited Xorg desktop, minimize Relay to see Ember perched in the bottom right. Choose **Roam** to fly along the lower edge or **Off** to disable it. Restore Relay to remove Ember. Clicks pass through. Choose a starting corner, mute status bubbles, turn off the fire trail or enable reduced motion for a still sprite. The system reduced-motion setting also applies.

Ember shows short updates from Relay tasks and sessions. Restore Relay to review a permission request. The companion cannot approve anything or see prompts and files. Native Wayland launches keep Ember disabled. On Ubuntu GNOME with XWayland, the [optional desktop shortcut](EMBER-REVIEW.md#ubuntu-xwayland-shortcut) runs Relay through X11. Quit any existing instance first. Preferences are saved on this device. The original logo stays in Relay.

## Storage and workers

Open `/settings` to see the database, write-ahead journal and cached searches. **Clear read caches** drops derived results, resets graph previews and asks SQLite to trim its journal. Reopen a preview before delivery. This preserves source files, indexed notes, pending digests, history and schedules.

**Limit teams to one active worker** limits simultaneous agent requests. Use it on a busy laptop. An empty isolated Codex or OpenCode session stops after ten minutes. Existing terminal sessions stay separate.

## Architecture and storage

The [renderer](../src/renderer/Core.tsx) uses the [named bridge](../src/shared/protocol.ts). The [worker](../src/core/worker.ts) owns the [conversation service](../src/core/conversation.ts), [delegation](../src/core/delegation.ts), existing authority, missions and graphs. The [provider contract](../src/core/routing.ts) discovers candidates and creates an [agent adapter](../src/core/adapters/agent.ts). Register new providers in the worker. Keep endpoint configuration, subprocess arguments, credentials and protocol decoding inside adapters. See the [compatible adapter](../src/core/adapters/compatible.ts).

- [Migration 013](../migrations/013.sql) stores user messages, per-turn edits, completed replies, model identifiers and reported totals in Relay's private SQLite profile. Settings store identity overrides, context, routing preferences and a rolling extract of earlier question topics. The last four exchanges are bounded before compilation. Search reads 30 results per page. Unanswered messages survive a restart. Provider sessions and partial output are ephemeral.
- The local intent classifier distinguishes conversation, planning, research and execution by wording. This is a suggestion for the interface. Only user actions enter the existing execution and approval paths. The provider gets a serialized, text-only request. Antigravity chat disables slash commands, denies tool use and stops on any reported tool or subagent step.
- Automatic retrieval ranks visible worker nodes by matching terms in IDs, titles and keywords, selects one strongest match, then uses the existing .og resolver and packet assembler for active prerequisites and reviewed annotations. It never writes a new graph from casual text. Inaccessible or changed evidence invalidates the preview. Old graph-grounded answers are excluded from follow-up prompts when the revision or role changes or retrieval is off. No unconfirmed delivery highlights appear.
- The transcript can itself contain private or quoted project information. It persists locally even if a source changes. Revoking the whole project deletes its conversation and preferences. Review history and the compiled request before sharing with another provider. Model and context permissions apply at preview, dispatch and while receiving output.
- The router uses the first eligible registered provider in automatic mode. A configured primary restricts routing to that model and its selected alternate. If a primary model becomes unavailable or restricted after preview, RELAY can prepare a new preview with an eligible alternative. The new request needs fresh approval. A catalog check expires after five minutes, a preview after two, and a running turn after 90 seconds. The application can stay usable offline without a model.

See the [narrow view](screenshots/personal-core-360.png) and [a reply during a background task](screenshots/personal-conversation.png). The second capture uses disposable test messages. New profiles start empty.
