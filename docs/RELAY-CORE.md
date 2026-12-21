# RELAY Core

## Conversation

Start Relay, select the RELAY mark, or enter `/core`. On a narrow screen open Inspector and choose **RELAY Core**. Startup opens personal chat, even with a folder selected. You can switch folders during a personal reply. The unsent personal draft stays in memory until you close Relay. Personal replies use personal history and skip automatic project retrieval.

To discuss a folder, select it for a mission and use **Settings → Open project chat**. Finish or interrupt any active reply first. The folder name identifies project chat. **Return to personal chat** restores personal history and the unsent draft. Switching folders also exits project chat. Existing project conversations stay available when you reopen their folder and chat.

Model choices, system instructions and personal preferences apply across chats. Earlier project preferences are shown for reference in project chat. Check the compiled text before sharing. The personal connection applies only to personal chat. Project chat shares its connection with **F2 → Model gateway** and agent tasks. Both connections start disabled on restart. Provider checks and sends still require separate approval.

1. Type an idea or question and press Enter. Relay records it in local history. Offline, messages remain available for later review. No generated reply appears until a model is connected.
2. Open **Models and instructions**. Select **Enable model connections** and explicitly check the intended provider. Each check can contact that service. Choose a primary model or leave automatic routing enabled. With a primary selected, optionally choose a fallback. Save style preferences, personal context, decisions and the memory setting here.
3. Open **Compiled prompt** to inspect exactly which text leaves Relay. Edit the question or add reply-specific instructions and choose **Apply prompt edits**. This generates a fresh preview. After a model change, reconnection or expiry, use **Rebuild prompt** on the latest unanswered message.
4. Choose **Review reply request**. Confirm the destination and content in the native dialog. Replies stream into the transcript. **Interrupt reply** cancels the selected request. Global Stop can also stop other managed work. Already transmitted content cannot be recalled.
5. Search questions and replies or page through older messages. **Edit as new message** preserves the original exchange. **Create mission** copies a question to a mission draft. Review it and press F5 to plan a local digest. A folder and write review are still required. **Prepare agent task** opens a separate text task for review. Research suggestions open the existing Tools view. Explicit commands such as `/read` and `/team` keep their existing behavior.

Switching providers never sends an old request. It invalidates pending conversation previews. Running requests keep their original adapter. Team progress, current mission state, agent tasks and review status remain available during conversation. With the one-worker limit, a new model request waits for the user to retry after other work stops.

## Providers

| Source | How it works | Limits |
| --- | --- | --- |
| [Antigravity](ANTIGRAVITY.md) | Preview Helium or Hydrogen variants from the current CLI listing. | Version 1.6.1 reported enabled tools. Sending is blocked even with a dedicated profile. Other versions must confirm zero tools before receiving text. |
| Local | The default endpoint is `http://127.0.0.1:11434/v1`. Start a compatible server separately and select **Check Local**. | No model installation, scanning or background probing. Loopback also requires explicit connection and send approvals. |
| Compatible API | Launch with `RELAY_COMPATIBLE_URL` set to a trusted HTTPS endpoint ending in `/v1`. An optional `RELAY_COMPATIBLE_KEY` is used only with the configured endpoint. | Only use a trusted, unbilled service. Relay cannot impose a billing cap or guarantee provider retention practices. No automatic retry or credential forwarding on redirects. |
| Codex and OpenCode | **Installed CLI sessions** uses the existing isolated App Server and ACP paths. | Empty sessions only. No native actions or conversational prompts until an authenticated transport can enforce the same policy. Local team fixtures do not supply chat replies. |

For a different local port, use the following command in a development checkout. The endpoint must have no credentials in the URL, query, fragment or trailing slash. Use a literal loopback address for HTTP. If a custom loopback address is configured, it replaces the default. A remote endpoint and the default loopback endpoint can coexist.

```sh
RELAY_COMPATIBLE_URL=http://127.0.0.1:8080/v1 npm run dev
```

Configure secrets through the launching process. Never commit them. The app does not load a project .env file. The compatible adapter expects a GET to `/models` with a data array of IDs and a streaming POST to `/chat/completions`. Optional context lengths constrain routing. When capabilities are listed, chat and streaming must both be present. Without that metadata, listed IDs are candidates and compatibility is unverified until an actual response. The adapter accepts text deltas, a stop finish reason, optional total usage and an SSE completion marker. Unsupported tools, malformed or incomplete streams fail. No provider output becomes a command.

## Architecture and storage

The [renderer](../src/renderer/Core.tsx) uses the [named bridge](../src/shared/protocol.ts). The [worker](../src/core/worker.ts) owns the [conversation service](../src/core/conversation.ts), [delegation](../src/core/delegation.ts), existing authority, missions and graphs. The [provider contract](../src/core/routing.ts) discovers candidates and creates an [agent adapter](../src/core/adapters/agent.ts). Register new providers in the worker. Keep endpoint configuration, subprocess arguments, credentials and protocol decoding inside adapters. See the [compatible adapter](../src/core/adapters/compatible.ts).

- [Migration 013](../migrations/013.sql) stores user messages, per-turn edits, completed replies, model identifiers and reported totals in Relay's private SQLite profile. Settings store identity overrides, context, routing preferences and a rolling extract of earlier question topics. The last four exchanges are bounded before compilation. Search reads 30 results per page. Unanswered messages survive a restart. Provider sessions and partial output are ephemeral.
- The local intent classifier distinguishes conversation, planning, research and execution by wording. This is a suggestion for the interface. Only user actions enter the existing execution and approval paths. The provider gets a serialized, text-only request. Native tools and slash expansion are disabled for Antigravity.
- Automatic retrieval ranks visible worker nodes by matching terms in IDs, titles and keywords, selects one strongest match, then uses the existing .og resolver and packet assembler for active prerequisites and reviewed annotations. It never writes a new graph from casual text. Inaccessible or changed evidence invalidates the preview. Old graph-grounded answers are excluded from follow-up prompts when the revision or role changes or retrieval is off. No unconfirmed delivery highlights appear.
- The transcript can itself contain private or quoted project information. It persists locally even if a source changes. Revoking the whole project deletes its conversation and preferences. Review history and the compiled request before sharing with another provider. Model and context permissions apply at preview, dispatch and while receiving output.
- The router uses the first eligible registered provider in automatic mode. A configured primary restricts routing to that model and its selected alternate. If a primary model becomes unavailable or restricted after preview, RELAY can prepare a new preview with an eligible alternative. The new request needs fresh approval. A catalog check expires after five minutes, a preview after two, and a running turn after 90 seconds. The application can stay usable offline without a model.

## Changed areas

- Desktop navigation, terminal shortcuts, the Core transcript, Agents, Team, permissions, routines and gateway controls share the existing renderer and visual styles.
- Main, preload and the shared protocol restrict the desktop bridge. The worker, store and migration own history, deletion and task state. Codex, ACP and Antigravity import the shared agent contract. Routing and delegation handle model selection and approval checks.
- The build configuration and package manifests separate acceptance from production. The [package check](../scripts/check-package.mjs) rejects test resources and known demo text. The [blank-profile test](../tests/e2e/clean.spec.ts) checks two starts, disabled operations and empty views. Example documents moved under tests and existing test paths and schema checks were updated.

## Verification

The alpha.5 review used [personal home](screenshots/personal-home.png), [360-pixel home](screenshots/personal-core-360.png) and [a test reply alongside a task](screenshots/personal-conversation.png). Fresh profiles opened without a folder prompt or seeded work. The terminal test revoked folder access, checked the cleared source list and returned to the picker through New mission. The provider test checked that a five-minute workspace approval cannot authorize a personal catalog check. No test sent a live model prompt.

The anti-slop review kept the existing terminal palette, native controls, headings and keyboard navigation. The composer remained visible on the narrow screen and the transcript scrolled within the main panel. The inspector identified personal chat. The project name and return action appeared only after an explicit switch. The new captures use synthetic inputs. Earlier captures below show alpha.4.

Run `npm test` and `npm run verify:foundation`. The [conversation tests](../tests/unit/conversation.test.ts) cover intent, history, scoped retrieval, permission revocation, unavailable providers and replacement previews. The [desktop check](../tests/e2e/core.spec.ts) uses a disposable loopback SSE server for model switching, prompt editing, continuity, search, team progress and restart. It exercises the production HTTP adapter without a live account. [Home](screenshots/core-home.png), [narrow screen](screenshots/core-360.png) and [conversation](screenshots/core-conversation.png) show a disposable workspace. Responses and tasks pictured in the latter are test fixtures.
