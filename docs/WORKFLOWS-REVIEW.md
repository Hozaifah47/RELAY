# Routines and recovery

Verified 20 December 2026 in disposable profiles. Start with [the walkthrough](../README.md#routines). The [architecture notes](ARCHITECTURE.md#scheduled-work) describe the utility and Electron boundary. The [checkpoint](STATUS.md) records the build, commands and limitations.

## What a schedule can do

| Action | Automatic step | Owner decision |
| --- | --- | --- |
| Reminder | Deliver the name and due time to this workspace's inbox. | Mark it read. |
| Memory check | Count indexed notes, missing summaries, locks and stale or uncertain digests in SQLite. | Inspect sources separately. The check neither rereads files nor repairs them. |
| Team review | Queue a saved local fixture plan in the inbox. | Inspect its goal, tasks, route, worker count, target category and limits. Deny or prepare a paused checkpoint. From History open Team to run it. Project writes keep their separate reviews. |

Each schedule doubles as a template. Reuse opens a draft with a fresh start time. The native confirmation covers the selected workspace, action, schedule and notification preference. A team template copies configuration and an optional plan. It carries no sessions, approvals, previous results or provider login. Use **Settings** to revoke a named grant. Observe, an explicit block or a missing grant blocks the next occurrence and ends the schedule. Review also checks permission at handoff. Revoking folder access deletes scoped schedules and inbox records. Cancelling a schedule leaves earlier history intact. A team already prepared has its own controls.

## Timing and limits

- Relay Core must be running with the correct workspace selected. The window may be minimized. No system daemon starts. A closed app, inactive workspace, suspended host, busy worker or paused routine can delay execution. Resume and workspace selection apply the original missed-run policy.
- [Calendar rules](../src/core/recurrence.ts) use the saved IANA zone. Once, daily, weekdays and weekly use local wall time. Weekdays advance weekend starts to Monday. Spring gaps shift forward by the gap for that date. A repeated hour uses its first occurrence. A later day returns to the original wall time.
- At least 60 seconds late counts as missed. Skip records the latest missed occurrence without dispatch. Catch-up handles the latest once. Older dates fold into that decision. Only recorded occurrences spend the limit, including skips. No loop walks the entire downtime.
- At most 32 saved routines per workspace, eight due items per batch and 365 recorded runs per routine. A newer delivery replaces an older unread reminder for that routine. Outstanding reviews and unconfirmed effects survive. Later runs skip while they await inspection. History shows the latest 50 updates. Removing a routine with confirmation deletes its records.
- Local profiles contain names and saved plans. Avoid sensitive inputs. Only a fixed generic message can reach desktop notifications. A successful show event records OS acceptance. It cannot confirm that a person saw it. A definite failure uses Ember where supported. Uncertain delivery suppresses both replay and fallback.

## Recovery evidence

The [unit suite](../tests/unit/workflows.test.ts) uses injected clocks and real on-disk SQLite profiles. The [Electron suite](../tests/e2e/workflows.spec.ts) checks a seeded overdue profile in the app, revokes the named grant in Settings, then opens that database in Core with the clock advanced a day. The next run records blocked. No host clock was changed.

| Interruption or change | Observed behavior |
| --- | --- |
| Restart, clock rollback or repeated due time | One occurrence per routine and due instant. SQLite rejects a duplicate. No second alert. |
| Alert intent without a receipt | Reopen marks delivery uncertain. Check system notifications and acknowledge the uncertainty. The record keeps intent, uncertain and checked events. No resend. |
| Team preparation interrupted | A matching saved team and project recover the handoff. Without a checkpoint, inspect the recorded team ID and close it without retry. |
| Autopilot or previous approval | Each new team request waits. Preparing the tested Pair plan left it paused with zero worker calls. |
| Desktop alert enabled | A simulated Electron show event produced one fixed message. With alerts off, a real minimized X11 run produced the Ember completion event. The test replaced the OS display method and native dialog responses. |

The focused run processed 32 due schedules after 5,000 simulated days in 23 ms across four batches. Rebuilding the inbox took 3 ms. This single local sample used Node 24.24.0 and SQLite 3.54.1 on an Intel i5-1135G7 with 7,237,196 KiB visible memory. It excludes startup, renderer work and OS delivery. Reproduce with `npm run test:workflows`.

## Anti-slop review

The [terminal brief](../Relay-Codex-Kit/relay-briefs/Relay-UI.md) guided development. Energy 2 makes the pending decision prominent. Rhythm 2 separates the workspace notice, tabs and individual outcomes. Motion 1 keeps state changes immediate. See the actual [1366 × 768](screenshots/routines-1366.png), [1024 × 700](screenshots/routines-1024.png) and [360 × 620](screenshots/routines-360.png) inbox captures.

| Rule | Result and evidence |
| --- | --- |
| R-01 | PASS. Flat surfaces keep the inbox and dock distinct. |
| R-02 | PASS. Timing, denial and approval labels use direct language. |
| R-03 | PASS. All three widths fit. A regression assertion covers the corrected narrow heading. |
| R-04 | PASS. The back and add symbols accompany named actions. |
| R-05 | PASS. Routines stays inside the Tools workspace. |
| R-06 | PASS. Source Serif 4 identifies the page. JetBrains Mono aligns times with the terminal. |
| R-07 | PASS. The dark work area retains the shell background. |
| R-08 | PASS. The back arrow returns to Tools. |
| R-09 | PASS. Active tabs have a bottom rule and pressed state. |
| R-10 | PASS. Opaque rows keep details legible. |
| R-11 | PASS. Controls follow the existing square edges. |
| R-12 | PASS. Dividers separate runs without floating panels. |
| R-13 | PASS. No glowing status decoration. |
| R-14 | PASS. Each decision sits beside the relevant run. |
| R-15 | PASS. Prepare paused team describes the exact handoff. |
| R-16 | PASS. The workspace notice explains when Relay runs. |
| R-17 | PASS. The test records actual batch and snapshot times. |
| R-18 | PASS. Evidence comes from local tests without endorsements. |
| R-19 | PASS. Reduced motion was enabled in the walkthrough. No new animations run. |
| R-20 | PASS. Terminal controls and activity rows preserve the supplied direction. |
| R-21 | PASS. The existing charcoal workspace remains consistent. |
| R-22 | PASS. Screenshots use seeded fixture outcomes. |
| R-23 | PASS. No new artwork or brand changes. |
| R-24 | PASS. Tools, Approvals and /routines lead to the inbox. |
| R-25 | PASS. Existing [contrast pairs](MEMORY-REVIEW.md) carry through labels, text and actions. |
| R-26 | PASS. Native denial, save, pause, resume, reuse, mark read, prepare, cancel and removal changed the expected state. |
| R-27 | PASS. Empty, blocked, pending and unconfirmed outcomes have separate messages. |
| R-28 | PASS. Controls include the needed timing and alert guidance. |
| R-29 | PASS. Gold marks the primary decision and clay marks denial. |
| R-30 | PASS. The schedule uses RELAY's own terminal layout. |
| R-31 | PASS. Tabs distinguish outstanding decisions, future work and history. |
| R-32 | PASS. Enter opened /routines and the new name field received focus. |
| R-33 | PASS. React and CSS Modules were edited directly. |
| R-34 | PASS. The existing theme covers native fields and menus. |
| R-35 | PASS. Electron exercised actual schedule and checkpoint transitions. |
| R-36 | PASS. The benchmark states its hardware, inputs and exclusions. |
| R-37 | PASS. The supplied terminal reference informed the three settings above. |
| R-38 | PASS. Captures show only fixture inputs and actual outcomes. |
| R-39 | PASS. Visible labels, keyboard focus, native controls and reduced motion work in the tested paths. |
| R-40 | PASS. The shell reserves space for the dock and prompt throughout. |
| Liveliness | PASS. The selected inbox, highlighted decision, spacing and fixed command line establish the hierarchy. |
| C-1 | PASS. Only real inbox records generate counts. |
| C-2 | PASS. Click and keyboard checks include resulting application state. |
| C-3 | PASS. Workspace changes isolate templates and inbox data. |
| C-4 | PASS. Recovery and revocation tests cover stale or missing consent. |
| C-5 | PASS. The review distinguishes simulated OS responses and real local persistence. |
