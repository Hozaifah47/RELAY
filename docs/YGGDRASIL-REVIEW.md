# Yggdrasil

The Phase 8 rename retains the **Memory** workspace, F3 and `/memory`. Migration 010 carries forward the map selection and zoom without changing List mode or the reader filter. The screenshots below were recaptured with the new name. The supplied reference retains its original lettering.

Verified locally on 20 December 2026. Compare the [1366 × 768 capture](screenshots/yggdrasil-1366.png) and [1024 × 700 capture](screenshots/yggdrasil-1024.png) with the [reference](../Relay-Codex-Kit/relay-briefs/Relay-Yggdrasil.png). Both retain the warm terminal masthead, serif title, dark canvas, inspector, dock and keyboard strip. The smaller view keeps a 300 px inspector with scrolling. The supplied playback document has four authorized worker nodes, three confirmed in this turn. The narrow layout moves the inspector into a drawer. See also the [Ember verification](EMBER-REVIEW.md).

## Behavior and measurements

F3 shows a project map for folders with ObjectGraph documents. Plain notes retain their existing browser. The [layout](../src/renderer/yggdrasil-layout.ts) visits authorized parents and dependencies, including disconnected cycles. Each ID occupies one slot or belongs to one expandable group. Layout uses document order, stable ID seeds and available size. The [canvas](../src/renderer/Yggdrasil.tsx) keeps a separate selection layer, no continuous animation and a 3.5 million pixel budget per layer. Groups have counts and no receipt glow. List removes the canvases. The inspector pages 64 entries at a time. Text bodies enter the inspector through checked source or preview requests.

On Ubuntu 26.04.1, Intel i5-1135G7 and 7,237,200 KiB visible memory, Electron 45.8.1 ran with GPU acceleration disabled in disposable profiles. One foundation run measured the following actions. Timings include Playwright and two animation frames for Yggdrasil. They do not predict sustained frame rates.

| Check | Observed |
| --- | --- |
| Open 1,000 duplicate titles after indexing | 156 ms |
| Resize between 1024 and 1366 | 69, 68, 91, 62 ms |
| Filter and focus n-999 | 92 ms |
| Open 2,001 activity entries | 37 ms with 14 rows mounted |
| ObjectGraph benchmark, 1,204 nodes | 3/3 required, 296 tokens compared with 54,692 whole, 10/11 cache hits, 8.88 ms warm median |
| Tiny document | 107 tokens whole compared with 125 selective |

## Interaction checks

- [Yggdrasil tests](../tests/e2e/yggdrasil.spec.ts) opened the project map, switched List and Yggdrasil, opened a file, moved focus by arrow and Enter, added and removed a preview selection, opened source and returned. Preview showed dashed marks. Send produced three confirmations. A newer unconfirmed receipt in the disposable database produced zero coral IDs. Selecting the reader twice returned to the confirmed turn. The unrelated Codex exercise showed no delivery. Return left the reader view.
- Turn and Direct filters changed membership. Zoom in, Fit and Zoom out changed scale. List removed both canvas elements. Expanding a cluster and going Back restored the overview. Next and Previous paged distinct ranges. Search isolated n-999 among duplicate titles. The geometry test checked label rectangles while resizing.
- [ObjectGraph tests](../tests/e2e/objectgraph.spec.ts) exercised keyword submission, selection, depth, detail, token breakdown, dependency links, source range, clearing, saving and removing preferences, grant denial, approval and revocation, forgetting, restoration and live source changes. At 360 px the inspector opened, closed, dismissed from the shade and reopened for source inspection. The same test checks 780, 1024 and 1366 px and collects console errors.
- [Ember tests](../tests/e2e/companion.spec.ts) opened Settings, switched Off, Perch and Roam, changed corner, toggled updates, trail and motion, and verified stored values on restart. Off disabled dependent fields at 360 px. The overlay accepts no clicks. The private desktop run verified the receiving window underneath.

## Anti-slop review

Design read from the [UI brief](../Relay-Codex-Kit/relay-briefs/Relay-UI.md) and the supplied companion. ENERGY 2, RHYTHM 2, MOTION 1. The tree is the focal point in Memory. The mode selector leads the settings section. Panel gutters separate work from evidence. Coral marks delivery. Repeated bracket controls and terminal rows keep the visual identity. The only continuous motion is the optional supplied desktop animation.

| Rule | Result and evidence |
| --- | --- |
| R-01 | PASS. Radial light locates branch tips and receipt marks. |
| R-02 | PASS. New labels use words and short separators. |
| R-03 | PASS. Desktop and narrow viewport checks found no horizontal page overflow. |
| R-04 | PASS. File, folder, search and panel symbols identify the matching actions. |
| R-05 | PASS. The reader, inspector and dock follow the existing workspace. |
| R-06 | PASS. JetBrains Mono aligns IDs. Source Serif 4 separates headings. |
| R-07 | PASS. A plain dark canvas keeps the line work legible. |
| R-08 | PASS. Arrows express links, stage order and return actions. |
| R-09 | PASS. Selection appears in brackets and checkmarks. |
| R-10 | PASS. Solid panes keep data readable. Desktop transparency is functional. |
| R-11 | PASS. Square controls match the terminal. |
| R-12 | PASS. Thin rules divide panes without floating shadows. |
| R-13 | PASS. Glow stays on the drawing surface. |
| R-14 | PASS. Actions follow their associated node or preference. |
| R-15 | PASS. View source, Preview and Send name the actual operation. |
| R-16 | PASS. Labels describe memory and desktop behavior directly. |
| R-17 | PASS. Measurements above come from local test runs. |
| R-18 | PASS. No endorsements appear. |
| R-19 | PASS. Yggdrasil redraws on demand. Ember can be still or Off. |
| R-20 | PASS. The supplied tree direction and terminal identity remain visible together. |
| R-21 | PASS. The brief specifies the charcoal workspace. |
| R-22 | PASS. All interactive tips have authorized IDs. Ember uses the provided pixels. |
| R-23 | PASS. Logo and navigation remain intact. |
| R-24 | PASS. F3, file selection, breadcrumb and Return reach existing views. |
| R-25 | PASS. Sand and clay on the base measure 7.83 and 7.03 to 1. Labels have dark backing. |
| R-26 | PASS. The interaction checks above verified resulting state, including disabled controls. |
| R-27 | PASS. Empty, working, unavailable, stale and denied states have explicit feedback. |
| R-28 | PASS. Help text explains local controls. No FAQ was added. |
| R-29 | PASS. Ink, cream, sand, clay and gold follow the supplied palette and state meanings. |
| R-30 | PASS. Composition follows Relay's own reference. |
| R-31 | PASS. Each pane serves navigation, context inspection or command entry. |
| R-32 | PASS. Native buttons, visible focus, F3, arrow movement, Enter, Space and Escape support keyboard use. |
| R-33 | PASS. Components and CSS were edited directly in source. |
| R-34 | PASS. The existing single theme covers all new controls. |
| R-35 | PASS. The production build, recorded control paths above and packaged overlay ran in Electron. |
| R-36 | PASS. Test conditions and limits accompany the measurements. |
| R-37 | PASS. The supplied reference and recorded dials guide the layout. |
| R-38 | PASS. Screenshots show actual local fixture results. |
| R-39 | PASS. Named controls, focus styles, disabled states, motion settings and keyboard actions are present. |
| R-40 | PASS. The viewport reserves canvas space. The sprite loads locally. |
| Liveliness | PASS. Focal points, spacing, accent, identity and motion follow the design read above. |
| C-1 | PASS. Receipt semantics determine emphasis. |
| C-2 | PASS. Click and keyboard paths are recorded above. |
| C-3 | PASS. The map, controls and inspector operate on the active folder. |
| C-4 | PASS. Drawer, disabled states, duplicate titles, cycles and role changes have coverage. |
| C-5 | PASS. Fixture checks and live integration limits are distinguished. |
