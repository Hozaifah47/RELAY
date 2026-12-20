# Phase 8 · Personal tools

Use **Tools** or the terminal. Every operation below runs without model inference or access to an agent's account. A native review starts with cancellation selected. Reviews expire after two minutes. The desktop tests stubbed the native responses and exercised real files, local child processes, SQLite and loopback HTTP.

## What the checks establish

| Operation | Scope and result |
| --- | --- |
| `/file` | The picker authorizes one regular file. UTF-8 TXT, CSV and Markdown allow 1 MiB. The preview ends at 8,000 characters. Links, multiple hard links, recognizable secrets, binary text and scoped ObjectGraph documents were rejected. The read does not index the folder. |
| Screenshot | A selected still PNG up to 2 MiB, 9 million pixels and 8,192 pixels per side can be previewed. Electron decoded a 1,024-pixel-wide sample. There is no screen capture permission or OCR. Images can contain private content. |
| Review script | Two fixed programs count lines and words or blank lines. The worker rereads the full file, matches its hash and checks the reviewed executable. It passes bytes to `/usr/bin/mawk` on standard input without a shell. An independent count verified three lines, four words and one blank line. Denial created no script run. Observe and tool blocks prevented execution. |
| Compare | Native consent names the two notes, hashes and local MCP registration. The in-process server exposes only `compare_lines` for that pair. It returns up to 100 changed lines from indexed text. Refusal left the history empty. The approved run showed the differences with source names and revisions. Changed inputs and an explicit block failed closed. No external MCP server can register here. |
| `/calculator` | A reviewed GNOME Calculator binary receives zero arguments. One-time or 24-hour permission is available. The user still initiates each launch. A restored grant started the disposable executable `/usr/bin/true`. Changed arguments and revocation blocked reuse. The desktop test refused the real Calculator launch. A PID proves process startup only. |
| `/read` | One approval permits one GET. The disposable site returned playback decisions, a link and a form. The report displayed its URL, fetch time, body SHA-256, extraction method and text. After rejection the server had seen only `GET /`. Following a reviewed link and stopping a stalled read completed the trace with `GET /reference` and `GET /wait`. The submission endpoint received zero requests. |
| Manual review | **Take over** pauses tool automation on the static snapshot. The user can select text and prepare a private draft. Returning control removes the draft. Neither credentials nor form entry are supported. No live website, personal browser session or sign-in screen is controlled. |
| History and Ember | The last ten scoped checks show tool, time, state and a digest prefix. Restart clears preview content. Tests checked that the draft, page text, private form value and URL stayed out of SQLite. Revoking the project removes scoped runs. Tool tests observed the fixed working and completion codes. Only [validated activity codes](../src/shared/companion.ts) go to the companion. Decisions stay in Relay. |

## Network boundaries

For public pages the reader requires a canonical HTTPS hostname and a simple path. Queries, fragments, credentials and nonstandard ports are unavailable. The local test exception allows explicit HTTP to 127.0.0.1 on ports 1024–65535. Only approve trusted test servers. A GET can still affect a poorly designed server. Stopping a request cannot undo a transmission.

The reader checks every returned IPv4 address before selecting one, rechecks permission before the request and pins the connection to the selected address with the original hostname for TLS. The request has an eight-second timeout and a 1 MiB limit. Redirects, attachments, non-text responses and invalid UTF-8 fail closed. Only direct same-origin links without target or download attributes are offered for another review. Scripts, subresources, form submission, uploads and new tabs do not run.

The HTML parser extracts readable text and the first form's method, destination and field counts. A fresh Playwright context checks escaped text offline when sandboxed Chromium is available. Otherwise the report identifies the static parser. Unit tests exercised Chromium in a disposable test process with its sandbox exception. The desktop captures show the static parser. No public website or authenticated service was contacted for these checks. Model gateway privacy settings govern model calls. Each page read has a separate review.

## Reproduction and evidence

Follow the [README](../README.md#verify) for Node, Electron and the browser cache. Run `npm run test:tools` for the [permission and document cases](../tests/unit/personal.test.ts) and [application and browser checks](../tests/unit/tools.test.ts). Run `npm run verify:foundation` for the [Tools walkthrough](../tests/e2e/personal.spec.ts), [MCP review](../tests/e2e/terminal.spec.ts) and [Yggdrasil checks](YGGDRASIL-REVIEW.md). See [status](STATUS.md) for the exact package and desktop runs.

## Scoped anti-slop review · PASS

The [terminal brief](../Relay-Codex-Kit/relay-briefs/Relay-UI.md) guided the Tools and Yggdrasil checks during development. Energy 2 reserves gold for decisions and clay for review. Rhythm 2 pairs compact controls with a larger readable result. Motion 1 keeps transitions immediate. Compare [1366 × 768](screenshots/tools-1366.png), [1024 × 700](screenshots/tools-1024.png) and [360 × 620](screenshots/tools-360.png).

| Rule | Evidence |
| --- | --- |
| R-02, R-15, R-16, R-28 | PASS. Choose file, Review page and Reject submission describe concrete actions. Size limits and network restrictions sit alongside the inputs. |
| R-03, R-32, R-39 | PASS. Tested the keyboard prompt and reduced motion. The result received focus. The heading stayed on one line, hashes wrapped and Stop stayed visible at all three sizes. The map also passed the 780-pixel check. |
| R-17, R-18, R-36, R-38 | PASS. The result identifies the reader, actual revision and timestamp. The form denial matches the server trace. Only confirmed memory receipts lit up Yggdrasil. |
| R-23, R-25, R-33, R-34, R-37, R-40 | PASS. The existing terminal palette, bundled fonts, icons and [contrast combinations](MEMORY-REVIEW.md) carry through the React components and CSS Modules. The reference image remains separate from the live canvas. |
| R-26, R-27, R-35 | PASS. The desktop checks exercised denial, takeover, return, clear, stalled cancellation, both counts, comparison, permission blocking, linked reads and the map switch. The Tools walkthrough reported no page errors. |
| C-1 to C-5 | PASS. The cited result takes focus. Verification, partial previews, unsupported operations and failed actions have distinct labels. The screenshots and traces use real test inputs. Unchanged shell styling and companion artwork are outside this review. |

## Optional connectors after the daily-use milestone

The [master specification](../Relay-Codex-Prompt.md) sequences these after M5. These are future checks. None of these connectors is enabled or verified in this build.

| Capability | Required grant and first acceptance check |
| --- | --- |
| Calendar | Select one account and calendar. Verify read-only event retrieval and revocation before separate write review. |
| Email draft | Select an account and review recipient and content. Verify a saved draft and zero sends. |
| Cloud storage | Select a provider folder. Verify a scoped read, denied sibling access and a separately reviewed upload. |
| Local inference | Select an installed runtime and model. Verify offline operation, resource limits and cancellation without downloads. |
| Voice | Require explicit microphone access and visible recording state. Verify stop, denial and no retained audio by default. |
| Selected window | Require the OS window picker and supervised action review. Verify access ends when the selected window closes or the user takes over. |
