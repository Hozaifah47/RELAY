# Codex task 1 • Relay terminal and Yggdrasil

Implement this design in the current RELAY app. Inspect repository instructions, the master brief, docs/STATUS.md, existing routes and Git status first. Preserve working features and unrelated edits. This direction supersedes the old brief's mint palette, left navigation rail and chat-style composer. Keep its stack, safety controls, permissions and functional requirements. Use Relay-Yggdrasil.png as the visual target when available. Build working components, never a screenshot background.

## The experience

Make Relay feel like a warm, keyboard-driven terminal with a living map of its memory. The two views are connected. I select an agent, see the specific context delivered to it, inspect a source, and return to my task without losing my place.

- **Missions** opens a compact terminal workspace. Lead with a real command entry, recent missions and an agent process table. Show task, state, elapsed time and measured usage, using an em dash for unknowns. A selectable diff, task graph, review inbox and event log occupy the remaining space. Keep the existing controls for plans, per-agent prompts, approvals, attachments, pause, stop and reassignment.
- **Memory** opens Yggdrasil shown in the reference. Selecting an agent from Missions opens its last delivered context. Selecting a turn changes the highlighted nodes. With no context yet, show the authorized project tree and an honest empty state.
- **Agents** manages connections, roles and capabilities. **Tools** exposes routines, permissions and settings. Preserve routes that already exist. Remember view, zoom, filters and pane sizes per project.

## Visual system

Use matte charcoal #191816, canvas #131311, cream #F2E9D8, muted sand #B9AA99, fired clay #E88B66 and warm gold #F3C47B. Use the warmth of a terminal coding assistant with an original RELAY identity. Design a tiny coral pixel firefly and a block-letter wordmark. Bundle JetBrains Mono for controls and data and Source Serif 4 for page headings with licenses. Use 14–16px body type, 12–13px metadata and an adaptive 32–46px heading. Favor square corners, thin continuous borders, inline legends, precise columns and visible focus. Reserve glow for the tree. Avoid chat bubbles, floating cards, glass effects and decorative telemetry.

## Desktop layout

At 1366 × 768 use CSS Grid. Start with a 48px masthead, a flexible main workspace and a resizable bottom dock around 180px tall. Include the shortcut strip in the dock. Keep Stop accessible at all widths.

1. Masthead: brand, Missions, Agents, Memory, Tools, true active count, Pause, Stop and Settings.
2. Memory workspace: about 72% Yggdrasil and 28% inspector, with a 300px inspector minimum. Include project breadcrumb, Yggdrasil/List switch, search, fit and zoom. The inspector shows the synchronized terminal tree, selected node and source lines, reason for inclusion, freshness, direct versus required context, and used/available tokens.
3. Dock: aligned agent list and live activity side by side above a genuine relay > prompt. Accept natural language, @agent messages, attachments and commands such as /memory, /why, /diff and /stop. All actions pass through existing authorization. Never execute arbitrary prompt text as shell input.
4. Keyboard: Ctrl+K opens commands. F1–F5 map to Help, Agents, Memory, Diff and Run when available. Run goes through normal review. Support arrows, Enter and Escape. Avoid shortcut conflicts and provide clickable equivalents. Below 1000px use a slide-out inspector and tabbed dock.

## Build the tree

Use React, strict TypeScript, CSS Modules and existing state/IPC boundaries. Use Canvas 2D for flowing filaments and a DOM overlay for accessible labels. Keep React Flow for the separate team graph. Position nodes deterministically from stable IDs. Layout branches using hierarchy, drawing non-tree relationships on selection. Avoid overlap using label collision checks and clustering. Render a delicate tapered trunk, curved ivory fibers and luminous tips. The source of every selectable point is a real authorized node.

Distinguish focus from delivery. Focus uses a ring. Only confirmed delivered nodes glow coral. Reveal connecting paths without implying ancestor text was sent. Show previewed context with dashed lines. Keep tree, text list and inspector synchronized by ID. Clicking View source opens the correct file revision and range or reports staleness. Never infer access from selection.

Cache geometry, redraw only changed layers, pause hidden views and honor reduced motion. Provide a low-memory list mode with identical actions. Use a labeled fixture only in tests or demo mode.

## Finish

Test keyboard navigation, selection across views, empty and revoked states, duplicate labels, 1,000 nodes, long logs, resize and source navigation. Capture the rendered app at 1366 × 768 and 1024 × 700. Compare to the reference, fix clipping and report measured performance on available hardware. Run project checks, update docs/STATUS.md and report actual changes, screenshots, tests and remaining gaps. Start implementing now.
