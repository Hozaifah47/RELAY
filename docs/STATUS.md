# Relay development

| Stage | Controls | Evidence | Pending |
| --- | --- | --- | --- |
| M1 | Offline extraction, scoped index, review, denial, pause, Stop, exclusive write, reopen and history | Four Vitest tests and Playwright passed on source build and unpacked Linux app | Normal OS sandbox launch blocked on this host. Native picker interaction, full keyboard sweep and long feed profiling pending |
| M2 | Local template, Codex stdio client, streamed fixture, approvals, usage and restart | Prompt edit, denied draft absent, approved result reopened, interruption and recovery passed in Electron | Live route blocked, auth unknown. Planner revisions, real provider isolation and model selection pending |
| M3 | OrpheTune fixture, ACP sessions, team map, room, task limits, repair and handoff | 11 total unit tests, Electron task map and evidence. Same and mixed profile fixtures passed. Conflict, restart and reassignment tested | Live ACP profiles, general task routing, patch application, full collaboration and resource profiling pending |
| M4 | Local static browser reader, application grant broker and in-process MCP comparison | 14 unit tests plus Electron workflow passed. The local server saw a single GET and no POST. A saved grant started a test program | Expose tool controls in the new dock. Manual takeover, scripts and wider review still pending |
| ObjectGraph | Revision 2 parser and scoped resolver | `npm run test:og` passed 19 cases, including playback order, dense warning, disjoint variants, fences, stale rows and cycles | Integrate the SQLite index, permission bindings, delivery receipts and offline benchmark |
| UI and M5 | Reference and kit inspected | AppImage packaging smoke test only | Warm terminal and Memory Atlas supersede the original shell. Daily operations and release verification follow |

## Evidence

Node 24.24.0, npm 10.9.9, Electron 45.8.1, Ubuntu 24.04.5 x64, i5-1135G7 and 7,580 MiB RAM. The README lists commands. Used the test-only sandbox override, a temporary profile, a stubbed native picker and real local filesystem operations. The desktop test inspected 1366 × 768 and 390 × 720, denied and stopped two writes, checked both links, restarted, reopened and searched. The fixture measured 20 estimated retrieved tokens against 749 in the authorized corpus. FTS5 worked under Node, the Electron utility and the unpacked package.

An initial instrumented development build took 1,760 ms to display the composer and 495 ms on restart. After the write, Chromium reported working sets of 158632, 131704, 75428, 144868 and 113596 KiB for browser, GPU, network utility, renderer and core. These may count shared pages more than once. These are fixture samples, not idle or live agent benchmarks.

The local Chromium helper lacks setuid permissions and Ubuntu restricts user namespaces. No host changes were made. The GitHub connector returned 404, but Git fetch and push are available. No release tag until stable verification.

The implementation extensions live in `Relay-Codex-Kit/relay-briefs/`. Build the memory engine before the Atlas. Keep the original offline and protocol tests green.
