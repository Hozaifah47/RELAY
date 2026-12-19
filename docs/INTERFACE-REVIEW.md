# Phase 2 interface review

The [UI brief](../Relay-Codex-Kit/relay-briefs/Relay-UI.md) and [reference](../Relay-Codex-Kit/relay-briefs/Relay-Yggdrasil.png) set the direction. The terminal uses the reference's masthead, split workspace, ruled dock and prompt. Missions replaces the reference's Yggdrasil canvas with history and processes for this phase. Review captures at [1366 × 768](screenshots/missions-1366.png), [1024 × 700](screenshots/missions-1024.png) and [360 × 620](screenshots/missions-360.png).

## Anti-slop checks

The user selected During mode after the first shell implementation. These checks cover the subsequent review and refinements. The recorded scope is the Phase 2 terminal with local fixtures.

### Required checks

| Rule | Result and evidence |
| --- | --- |
| R-02 | Brief exception. An em dash denotes an unknown time or token count as explicitly requested. |
| R-03 | Pass. Five tested widths from 360 to 1366 px. No horizontal overflow in the page, main, header, nav or footer. The drawer and dock tabs replace the split below 1000 px. |
| R-17 | Pass. Counts use fixture states, elapsed time uses recorded timestamps and usage comes from the session. Estimates are labeled. |
| R-18 | Pass. No testimonials or invented identities. |
| R-23 | Pass. The brief specifies the pixel firefly, wordmark and four destinations. |
| R-24 | Pass. Each navigation destination opened in Electron. |
| R-25 | Pass. Cream, sand, clay and gold on the base, canvas and hover surfaces measured between 5.39 and 15.43 to one using relative luminance. Dark text on gold measured 11.51 to one. |
| R-26 | Pass. The controls below invoke typed operations or change a visible selection. Scheduling is labeled unavailable. |
| R-27 | Pass. The app shows opening, empty history and no-session states. Unknown commands and native denial produced dismissible alerts. |
| R-28 | Pass. Help lists terminal commands and shortcuts. No FAQ. |
| R-32 | Pass. Keyboard tests cover focus return, selection, resize, navigation, review and dismissal. |
| R-33 | Pass for refinements. Changes live in TypeScript and CSS Modules. No runtime or build-time source rewriting. |
| R-34 | Pass. One charcoal theme. The more-contrast media setting changes secondary text to cream. |
| R-35 | Pass for the recorded flows below. The production build ran in Electron. Terminal navigation recorded no console or page errors. Native approval and live providers were outside the fixture run. |
| R-36 | Pass. Performance samples and the sandbox exception are in [STATUS](STATUS.md). |
| R-37 | Pass. The supplied visual direction governs typography, layout and unknown-value markers. |
| R-38 | Pass. The local protocol exercise identifies its fixture data. No graph delivery is inferred. |
| R-39 | Pass. The document defines language and landmarks. Native buttons, named icon controls, labeled inputs, visible focus and keyboard resizing support the flows below. Reduced motion was tested. |
| R-40 | Pass. The firefly has explicit dimensions. Fonts are bundled locally. The page loads a local module and has no remote media. |

### Visual choices

| Rule | Result and reason |
| --- | --- |
| R-01 | Pass. Solid backgrounds keep review text legible. |
| R-04 | Pass. Existing Lucide folder, pause, stop and settings symbols keep controls recognizable at narrow widths. |
| R-06 | Pass. Source Serif 4 identifies the page. JetBrains Mono aligns times, commands and columns. Uppercase labels separate small sections. |
| R-07 | Pass. The team graph alone uses a spatial grid for node placement. |
| R-08 | Pass. Chevrons identify rows that open details. The prompt arrow submits input. |
| R-09 | Pass. The count reports current work. No promotional badges. |
| R-10 | Pass. Opaque panes keep text clear during scrolling. |
| R-12 | Pass. Thin borders separate panes without floating shadows. |
| R-13 | Pass. Glow is reserved for confirmed Yggdrasil paths in Phase 7. |
| R-14 | Pass. Lists and columns preserve reading order across tasks and events. |
| R-19 | Pass. Immediate selection and focus changes work without animation. |
| R-22 | Pass. The pixel firefly provides the requested brand mark. |

### Character and hierarchy

- Pass. Energy 2, rhythm 2 and motion 1 describe a warm, keyboard-first desktop terminal. The design read preceded the During-mode refinements.
- Pass. A large heading anchors each view. Smaller labels keep the task, inspector and activity regions distinct.
- Pass. The two-column workspace gives tasks the most room. A compact tool row and variable-height history keep short lists from displacing processes.
- Pass. Fired clay marks the prompt and active destination. Warm gold identifies selected values and decisions. Ruled fields and the prompt repeat across views.

### Craft and consistency

| Rule | Result and evidence |
| --- | --- |
| C-1 | Pass. Palette, layout, type and control purposes are recorded above. |
| C-2 | Pass. The exercised controls performed the actions below. |
| C-3 | Pass. The workspace contains project operations, task evidence and permission controls. |
| C-4 | Pass. The suite covered narrow screens, keyboard use, reload and revocation. |
| C-5 | Pass. Timings and usage distinguish measurements, fixtures and missing values. |
| R-05 | Pass. The terminal accepts working commands and natural-language goals. |
| R-11 | Pass. Square corners align pane borders. |
| R-15 | Pass. Approve once, Reopen digest and Revoke access describe the resulting operation. |
| R-16 | Pass. Local capabilities and limitations use direct language. |
| R-20 | Pass. The firefly, serif titles and ruled command dock distinguish the shell. |
| R-21 | Pass. The reference calls for a fixed matte charcoal terminal. |
| R-29 | Pass. Neutral text and surfaces carry the layout. Clay and gold distinguish navigation and decisions. |
| R-30 | Pass. The implementation follows the supplied RELAY image using live components. |
| R-31 | Pass. The visual choices table records the reasons. |

## Interaction record

The [desktop test](../tests/e2e/desktop.spec.ts) and [terminal tests](../tests/e2e/terminal.spec.ts) exercise these paths.

| Controls | Observed result |
| --- | --- |
| Ctrl+K, Down, Enter, Commands, Escape | Opened Agents, retained the typed goal and dismissed the list. |
| F1, F2, F3, F4, F5 | Opened help, connections, memory, changes and a reviewed preview. |
| @codex, improved goal, Memory, Agents, Reset goal, prompt details | Prepared an editable draft, retained edits across navigation and restored the original wording. |
| Team, Run team fixture, Tasks, Team map, Room, Changes | Displayed the failed check, repair, successful verification, messages and proposed files. |
| Diff file selector, dock process, Return | Selected a proposed file, opened Memory without a delivery claim and returned to Diff. |
| Approve and run fixture, Deny file, Approve file, Interrupt, Restore | Only the approved result existed after restart. |
| Attach, Enter, Why, Pause, Resume, Stop, Deny | Indexed sample notes, displayed selection reasons and prevented denied or stopped writes. |
| Diff, Approvals, mission row, Approve once, Reopen digest | The reviewed text matched the saved file and both source links survived restart. |
| Search, source row, summary, Save, Pin, Unpin, Lock, Unlock, Forget, Escape, Preview export | Inspected excerpts, changed metadata, cancelled forgetting and denied the export. |
| Tools, both selectors, Compare, launch permission, Dismiss | Displayed line differences. Mocked native denial blocked Calculator. |
| Budget slider, zoom, All, Open, Verified, divider, reload | Restored the chosen budget, zoom, filter and dock height. |
| Inspector, Escape, Close inspector, dock tabs | Switched narrow views and restored focus to the opener. |
| Settings, Rebuild, Revoke, Cancel, confirm | Returned to indexed Memory, cancelled once and then removed project access. |
| Activity, scroll | Read newest and oldest fixture events without mounting the entire log. |
