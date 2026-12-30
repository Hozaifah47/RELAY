import { personalReasoning } from "../shared/reasoning";
import { MissionInbox } from "./MissionInbox";
import { missionInbox } from "./missionItems";
import { stateOf } from "./MissionChat";
import { CliPanel } from "./CliPanel";
import { canSend, catalogRestriction, manualCli } from "../shared/delegation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import type { Controls } from "./Permissions";
import {
  fallbackChain,
  type CoreSettings,
  type ChatDuration,
} from "../shared/conversation";
import type { View } from "./terminal";
import s from "./style.module.css";

export function Core({
  data,
  run,
  navigate,
  compose,
  draftTask,
  startMission,
  openMission,
  hasDraft,
}: Controls & {
  navigate: (v: View) => void;
  compose: (text: string, mission: boolean) => void;
  draftTask: (text: string) => void;
  hasDraft: boolean;
  openMission: (id: string, reviewId?: string) => void;
  startMission: (text: string) => void;
}) {
  const chat = data.conversation,
    api = window.relay,
    project = data.project;
  const [inboxOpen, showInbox] = useState(false);
  const [query, search] = useState(chat?.search ?? "");
  const [checking, check] = useState("");
  const [selection, select] = useState("");
  const [duration, setDuration] = useState<ChatDuration>("timed");
  const transcript = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const latest = chat?.turns[0];
  const reply = data.delegation?.tasks.findLast(
    (t) => latest && t.turn === latest.id,
  );
  const session = chat?.session;
  useEffect(() => {
    if (session?.expires == null) return;
    const timer = setTimeout(
      () => void run(api.snapshot({})),
      Math.max(1, session.expires - Date.now() + 20),
    );
    return () => clearTimeout(timer);
  }, [session?.expires]);
  useLayoutEffect(() => {
    const panel = transcript.current?.closest("main");
    if (!panel || chat?.search || chat?.offset) return;
    follow.current = true;
    if (latest) panel.scrollTop = panel.scrollHeight;
    const scroll = () => {
      follow.current =
        panel.scrollHeight - panel.scrollTop - panel.clientHeight < 64;
    };
    panel.addEventListener("scroll", scroll);
    const observer = new ResizeObserver(() => {
      if (follow.current && session) panel.scrollTop = panel.scrollHeight;
    });
    observer.observe(panel);
    return () => {
      panel.removeEventListener("scroll", scroll);
      observer.disconnect();
    };
  }, [latest?.id, chat?.search, chat?.offset, session?.id]);
  useLayoutEffect(() => {
    const panel = transcript.current?.closest("main");
    if (panel && follow.current && !chat?.search && !chat?.offset)
      panel.scrollTop = panel.scrollHeight;
  }, [reply?.output, reply?.status]);
  if (!chat) return null;
  const { settings, turns, linked } = chat;
  const providers =
    data.delegation?.catalogs.filter((c) => !manualCli(c) && !c.backend) ?? [];
  const tasks = data.delegation?.tasks ?? [];
  const ready = data.delegation?.readyTurns ?? [];
  const items = missionInbox(data.delegation?.missions ?? [], ready, tasks);
  const [first] = items;
  const dismiss = (id: string, turn: string) =>
    run(api.agentReadMission({ project, id, turn }));
  const options = providers.flatMap((c) => (canSend(c, true) ? c.models : []));
  const workspaceOffline = data.gateway?.localOnly !== false;
  const local = linked ? workspaceOffline : !chat.personalEnabled;
  const available = local || linked ? [] : personalReasoning.models(providers);
  const modelKey = (m: { provider: string; id: string }) =>
    JSON.stringify([m.provider, m.id]);
  const selected =
    available.find((m) => modelKey(m) === selection) ??
    personalReasoning.select(available, settings.primary);
  const direct = providers.find((c) => c.provider === "Local");
  const disconnect = () =>
    run(api.modelPrivacy({ project, personal: true, localOnly: true }));
  const canRemember = selected?.provider === "Antigravity";
  const selectedDuration =
    duration === "always" && !canRemember ? "timed" : duration;
  const save = (next: Partial<CoreSettings>) =>
    run(
      api.chatSettings({ project: linked, settings: { ...settings, ...next } }),
    );
  const agy = providers.find((c) => c.provider === "Antigravity");
  const busy = !!checking || tasks.some((t) => t.status === "running");
  async function checkProvider(provider: string, connect = false) {
    check(provider);
    try {
      if (
        connect &&
        local &&
        !(await run(
          api.modelPrivacy({ project, personal: true, localOnly: false }),
        ))
      )
        return;
      const request = api.agentCatalog({
        project,
        provider,
        personal: linked ? undefined : true,
      });
      if (!(await run(request))) {
        if (connect && local)
          await run(
            api.modelPrivacy({ project, personal: true, localOnly: true }),
          );
        return;
      }
      if (!connect || provider === "Local") return;
      const snapshot = await request;
      const catalog = snapshot.delegation?.catalogs.find(
        (c) => c.provider === provider,
      );
      const chat = snapshot.conversation;
      const last = chat?.turns[0];
      if (
        canSend(catalog, true) &&
        last &&
        !last.answer &&
        !chat?.search &&
        !chat?.offset &&
        !chat?.linked
      )
        await run(api.chatRetry({ project: null, id: last.id }));
    } finally {
      check("");
    }
  }
  function saveFallbacks(chain: NonNullable<CoreSettings["fallbacks"]>) {
    void save({
      fallback: chain[0],
      fallbacks: chain.length > 1 ? chain : undefined,
    });
  }
  function selector(field: "primary" | "fallback") {
    const chain = fallbackChain(settings);
    const chosen = field === "primary" ? settings.primary : chain[0];
    const value = options.findIndex(
      (m) => m.provider === chosen?.provider && m.id === chosen.id,
    );
    return (
      <label>
        {field === "primary" ? "Primary model" : "Fallback model"}
        <select
          value={chosen && value < 0 ? "missing" : String(value)}
          onChange={(e) => {
            const m = options[Number(e.target.value)];
            const ref = m ? { provider: m.provider, id: m.id } : undefined;
            if (field === "primary") {
              const nextChain = ref
                ? chain.filter(
                    (f) => f.provider !== ref.provider || f.id !== ref.id,
                  )
                : [];
              void save({
                primary: ref,
                fallback: nextChain[0],
                fallbacks: nextChain.length > 1 ? nextChain : undefined,
              });
            } else {
              const rest = chain.slice(1);
              saveFallbacks(ref ? [ref, ...rest] : rest);
            }
          }}
        >
          <option value="-1">
            {field === "primary" ? "Automatic" : "None"}
          </option>
          {chosen && value < 0 && (
            <option value="missing" disabled>
              {chosen.id} · unavailable
            </option>
          )}
          {options.map((m, i) => (
            <option key={i} value={i}>
              {m.provider} · {m.label}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const chain = fallbackChain(settings);
  const backupOptions = options.filter(
    (m) =>
      !(
        settings.primary?.provider === m.provider &&
        settings.primary.id === m.id
      ) && !chain.some((f) => f.provider === m.provider && f.id === m.id),
  );
  return (
    <div className={s.dialogue} ref={transcript}>
      <div className={s.chatBar} data-active={!!session}>
        <div className={s.row}>
          <h1 className={s.fill}>RELAY Core</h1>
          <small>
            {session
              ? "Continuous chat"
              : chat.remembered
                ? "Always connected"
                : local
                  ? "Local only"
                  : (settings.primary?.id ??
                    (options.length
                      ? "Automatic routing"
                      : "No model connected"))}
          </small>
        </div>
        <div className={s.missionNotice} aria-live="polite">
          {first && (
            <>
              <strong className={s.fill}>
                {first.failed
                  ? "Mission needs attention"
                  : first.reviews.length
                    ? "Review pending"
                    : "Mission run finished"}
              </strong>
              {items.length > 1 ? (
                <button aria-haspopup="dialog" onClick={() => showInbox(true)}>
                  Mission inbox · {items.length}
                </button>
              ) : (
                <>
                  <button onClick={() => openMission(first.id, first.reviewId)}>
                    {first.failed || first.reviews.length
                      ? "Review mission"
                      : "Open mission"}
                  </button>
                  {first.turn && (
                    <button
                      aria-label="Dismiss mission notice"
                      onClick={() => dismiss(first.id, first.turn!)}
                    >
                      Dismiss
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </div>
        {inboxOpen && (
          <MissionInbox
            items={items}
            open={openMission}
            dismiss={dismiss}
            close={() => showInbox(false)}
          />
        )}
        {session ? (
          <div className={s.row}>
            <div className={s.fill}>
              <strong>
                {session.model.provider} · {session.model.id}
              </strong>
              <small>
                {session.expires === null
                  ? session.duration === "always"
                    ? "Always connected · End chat turns off reconnect"
                    : "Until RELAY closes"
                  : "Direct send until " +
                    new Date(session.expires).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
              </small>
            </div>
            <button className={s.clearReads} onClick={disconnect}>
              End chat
            </button>
          </div>
        ) : chat.remembered ? (
          <div className={s.row}>
            <strong className={s.fill} role="status">
              {chat.reconnecting
                ? "Connecting to Antigravity…"
                : "Antigravity offline"}
            </strong>
            {!chat.reconnecting && (
              <button
                className={s.primary}
                disabled={busy}
                onClick={() => run(api.chatReconnect({}))}
              >
                Retry connection
              </button>
            )}
            <button className={s.clearReads} onClick={disconnect}>
              Turn off
            </button>
          </div>
        ) : selected ? (
          <div className={s.row}>
            <label className={s.chatModel}>
              Chat model
              <select
                value={modelKey(selected)}
                onChange={(e) => {
                  select(e.target.value);
                  setDuration("timed");
                }}
              >
                {available.map((m) => (
                  <option key={modelKey(m)} value={modelKey(m)}>
                    {m.provider} · {m.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={s.chatModel}>
              Chat duration
              <select
                value={selectedDuration}
                onChange={(e) => setDuration(e.target.value as ChatDuration)}
              >
                <option value="timed">30 minutes</option>
                <option value="until-close">Until RELAY closes</option>
                {canRemember && (
                  <option value="always">Always connected</option>
                )}
              </select>
            </label>
            <button
              className={s.primary}
              disabled={busy}
              onClick={async () => {
                const { provider, id } = selected;
                if (
                  await run(
                    api.chatStart({
                      duration: selectedDuration,
                      model: { provider, id },
                      endpoint: providers.find((c) => c.provider === provider)
                        ?.endpoint,
                      settings,
                    }),
                  )
                )
                  document.getElementById("relay-prompt")?.focus();
              }}
            >
              Start continuous chat
            </button>
          </div>
        ) : null}
        {!linked &&
          !chat.remembered &&
          agy &&
          agy.status !== "absent" &&
          (local || !options.length) && (
            <div className={s.row}>
              <button
                className={s.primary}
                disabled={busy}
                onClick={() => checkProvider(agy.provider, true)}
              >
                {checking === agy.provider
                  ? "Checking Antigravity…"
                  : "Connect Antigravity"}
              </button>
              <small>
                {!local && agy.status !== "unchecked"
                  ? agy.status === "ready"
                    ? catalogRestriction(agy, true)
                    : "Antigravity · " + agy.status
                  : "Choose a model, then start continuous chat."}
              </small>
            </div>
          )}
        {!session && !chat.remembered && !selected && !linked && direct && (
          <div className={s.row}>
            <button
              className={s.clearReads}
              disabled={busy}
              onClick={() => checkProvider("Local", true)}
            >
              {checking === "Local"
                ? "Checking local models…"
                : "Connect local model"}
            </button>
            <small className={s.fill}>
              {!local && direct.status !== "unchecked"
                ? "No local model available. Check your server and try again."
                : "Use a model running on this device."}
            </small>
          </div>
        )}
      </div>
      {!local && agy?.strictChat && canSend(agy, true) && (
        <small>
          Antigravity · strict chat · {agy.models.length} models · tool requests
          denied
        </small>
      )}
      {linked && (
        <div className={s.row}>
          <strong>Project chat · {data.root.split("/").at(-1)}</strong>
          <button
            onClick={() =>
              run(api.chatProject({ project: linked, linked: false }))
            }
          >
            Return to personal chat
          </button>
        </div>
      )}
      {data.delegation?.missions?.slice(0, 2).map((chat) => (
        <button
          key={chat.id}
          className={s.missionLink}
          onClick={() => openMission(chat.id)}
        >
          <small>Mission · {stateOf(chat, tasks)}</small>
          <span>{chat.goal}</span>
        </button>
      ))}
      {hasDraft && (
        <button className={s.line} onClick={() => navigate("Team")}>
          Resume task draft
        </button>
      )}
      {data.team && (
        <button className={s.line} onClick={() => navigate("Team")}>
          Team · {data.team.status} ·{" "}
          {data.team.steps.filter((t) => t.status === "succeeded").length}/
          {data.team.steps.length} completed
        </button>
      )}
      {data.current && (
        <button className={s.line} onClick={() => navigate("Thread")}>
          Mission · {data.current.state} · {data.current.payload?.goal}
        </button>
      )}
      {data.agent && (
        <button className={s.line} onClick={() => navigate("Agents")}>
          Agent · {data.agent.status} · {data.agent.brief.goal}
        </button>
      )}
      {tasks
        .filter((t) => !t.turn && !t.missionId)
        .map((t) => (
          <button
            className={s.line}
            key={t.id}
            onClick={() => navigate("Agents")}
          >
            {t.model.id} · {t.status}
          </button>
        ))}
      <details>
        <summary>Models and instructions</summary>
        <p>
          Your instructions and model choices apply across chats. A model
          receives the prompt you approve or the messages you send in continuous
          chat.
          {session && " Changing settings ends continuous chat."}
          {linked
            ? " This connection also controls model access for project tasks."
            : " Personal chat can stay connected across projects. Task connections are separate."}
        </p>
        <button
          disabled={!!chat.remembered && !session}
          onClick={() =>
            run(
              api.modelPrivacy({
                project,
                localOnly: !local,
                personal: linked ? undefined : true,
              }),
            )
          }
        >
          {local ? "Enable model connections" : "Return to local only"}
        </button>
        {!local &&
          providers.map((c) => (
            <div className={s.providerHeader} key={c.provider}>
              <button
                disabled={busy || c.status === "absent"}
                onClick={() => checkProvider(c.provider)}
              >
                {checking === c.provider ? "Checking…" : "Check " + c.provider}
              </button>
              <small>
                {c.status === "ready" && !canSend(c, true)
                  ? "Catalog only · " + catalogRestriction(c, true)
                  : c.status}{" "}
                {c.cli && "Local models · "}
                {c.endpoint}
              </small>
            </div>
          ))}
        <div className={s.row}>
          {selector("primary")}
          {settings.primary && selector("fallback")}
        </div>
        {settings.primary && (chain.length > 0 || backupOptions.length > 0) && (
          <details open={chain.length > 1}>
            <summary>Fallback order ({chain.length}/4)</summary>
            {chain.map((ref, idx) => (
              <div
                className={s.row}
                key={JSON.stringify([ref.provider, ref.id])}
              >
                <small className={s.fill}>
                  {idx + 1}. {ref.provider} · {ref.id}
                </small>
                <button
                  type="button"
                  disabled={idx === 0}
                  aria-label={"Move " + ref.provider + " " + ref.id + " up"}
                  onClick={() => {
                    const next = [...chain];
                    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                    saveFallbacks(next);
                  }}
                >
                  Up
                </button>
                <button
                  type="button"
                  disabled={idx === chain.length - 1}
                  aria-label={"Move " + ref.provider + " " + ref.id + " down"}
                  onClick={() => {
                    const next = [...chain];
                    [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                    saveFallbacks(next);
                  }}
                >
                  Down
                </button>
                <button
                  type="button"
                  aria-label={
                    "Remove " + ref.provider + " " + ref.id + " fallback"
                  }
                  onClick={() =>
                    saveFallbacks(chain.filter((_, i) => i !== idx))
                  }
                >
                  Remove
                </button>
              </div>
            ))}
            {chain.length < 4 && backupOptions.length > 0 && (
              <label>
                Add backup fallback
                <select
                  value="-1"
                  onChange={(e) => {
                    const m = backupOptions[Number(e.target.value)];
                    if (m)
                      saveFallbacks([
                        ...chain,
                        { provider: m.provider, id: m.id },
                      ]);
                  }}
                >
                  <option value="-1">Select model…</option>
                  {backupOptions.map((m, i) => (
                    <option key={JSON.stringify([m.provider, m.id])} value={i}>
                      {m.provider} · {m.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </details>
        )}
        <CliPanel data={data} run={run} />
        {chat.previousSettings && (
          <details>
            <summary>Previous project settings · reference only</summary>
            <pre>{JSON.stringify(chat.previousSettings, null, 2)}</pre>
          </details>
        )}
        <form
          key={JSON.stringify([
            settings.context,
            settings.instructions,
            settings.memory,
          ])}
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            void save({
              instructions: String(form.get("instructions")),
              context: String(form.get("context")).trim(),
              memory: form.has("memory"),
            });
          }}
        >
          <label>
            System instructions
            <textarea
              rows={3}
              required
              maxLength={1600}
              name="instructions"
              defaultValue={settings.instructions}
            />
          </label>
          <label>
            Personal preferences
            <textarea
              rows={2}
              name="context"
              maxLength={1600}
              defaultValue={settings.context}
            />
          </label>
          <label>
            <input
              type="checkbox"
              name="memory"
              defaultChecked={settings.memory}
            />{" "}
            Retrieve Yggdrasil context in project chats
          </label>
          <button type="submit">Save instructions</button>
        </form>
      </details>
      {!turns.length && !chat.search && (
        <section className={s.start}>
          <h2>What’s on your mind?</h2>
          <p>
            {!chat.remembered && (!options.length || local)
              ? "Connect a model for replies. You can write offline and keep messages on this device."
              : "Type a message at the prompt below. Press Enter to send it."}
          </p>
          <div className={s.startActions}>
            <button onClick={() => navigate("Team")}>
              Delegate a task <kbd>/team</kbd>
            </button>
            <button onClick={() => navigate("Memory")}>
              Explore memory <kbd>F3</kbd>
            </button>
          </div>
        </section>
      )}
      {(turns.length > 0 || !!chat.search) && (
        <form
          className={s.row}
          onSubmit={(e) => {
            e.preventDefault();
            void run(api.chatSearch({ project: linked, query }));
          }}
        >
          <input
            aria-label="Search conversation"
            placeholder="Search conversation"
            className={s.fill}
            value={query}
            onChange={(e) => search(e.target.value)}
            maxLength={160}
          />
          <button>Search</button>
          {chat.search && (
            <button
              type="button"
              onClick={() => {
                search("");
                void run(api.chatSearch({ project: linked, query: "" }));
              }}
            >
              Clear search
            </button>
          )}
        </form>
      )}
      {(chat.offset > 0 || chat.more) && (
        <div className={s.row}>
          {chat.offset > 0 && (
            <button
              onClick={() =>
                run(
                  api.chatSearch({
                    project: linked,
                    query: chat.search,
                    offset: chat.offset - 30,
                  }),
                )
              }
            >
              Newer messages
            </button>
          )}
          {chat.more && (
            <button
              onClick={() =>
                run(
                  api.chatSearch({
                    project: linked,
                    query: chat.search,
                    offset: chat.offset + 30,
                  }),
                )
              }
            >
              Older messages
            </button>
          )}
        </div>
      )}
      {chat.search && !turns.length && <p>No matching messages.</p>}
      {chat.summary && (
        <details>
          <summary>Earlier topics</summary>
          <p>{chat.summary}</p>
        </details>
      )}
      {chat.notice &&
        (!available.length || !chat.notice.startsWith("Saved locally")) && (
          <p role="status">{chat.notice}</p>
        )}
      <div role="log" aria-label="Conversation">
        {turns.toReversed().map((t, i) => {
          const task = tasks.findLast((a) => a.turn === t.id);
          const running = task?.status === "running";
          const answer = t.answer ?? task?.output;
          return (
            <article key={t.id}>
              <div className={s.speaker}>
                <b>You</b>
                <small>{new Date(t.stamp).toLocaleString()}</small>
              </div>
              <p className={s.question}>{t.question}</p>
              {task && task.status !== "completed" && (
                <p role="status">
                  {session && running
                    ? answer
                      ? "Replying…"
                      : "Waiting for a reply…"
                    : task.model.id + " · " + task.log.join(" ")}
                </p>
              )}
              {task?.wire && (
                <details>
                  <summary>
                    Compiled prompt · {task.estimate} estimated tokens
                  </summary>
                  <pre>{task.wire}</pre>
                  <form
                    key={task.id}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const form = new FormData(e.currentTarget);
                      void run(
                        api.chatRetry({
                          project: linked,
                          id: t.id,
                          edit: {
                            question: String(form.get("question")),
                            direction: String(form.get("direction")).trim(),
                          },
                        }),
                      );
                    }}
                  >
                    <label>
                      Question
                      <textarea
                        required
                        name="question"
                        maxLength={1600}
                        defaultValue={t.question}
                      />
                    </label>
                    <label>
                      Instructions for this reply
                      <textarea
                        name="direction"
                        maxLength={1600}
                        defaultValue={t.direction}
                      />
                    </label>
                    <button>Apply prompt edits</button>
                  </form>
                </details>
              )}
              {answer && (
                <>
                  <div className={s.speaker}>
                    <strong>RELAY</strong>
                    <small>
                      {t.model ??
                        (task && task.model.provider + " · " + task.model.id)}
                      {!running &&
                        (t.tokens ?? task?.tokens) != null &&
                        " · " + (t.tokens ?? task?.tokens) + " tokens"}
                    </small>
                  </div>
                  <p className={s.response}>{answer}</p>
                </>
              )}
              <div className={s.row}>
                {task?.wire &&
                  !providers.some(
                    (c) =>
                      c.provider === task.model.provider && canSend(c, true),
                  ) && (
                    <p>
                      Sending is unavailable. Check model connections or choose
                      another provider.
                    </p>
                  )}
                {task?.wire && (
                  <button
                    className={s.primary}
                    disabled={
                      !providers.some(
                        (c) =>
                          c.provider === task.model.provider &&
                          canSend(c, true),
                      )
                    }
                    onClick={() =>
                      run(
                        api.agentDispatch({
                          project,
                          id: task.id,
                          digest: task.digest,
                        }),
                      )
                    }
                  >
                    Review reply request
                  </button>
                )}
                {running && (
                  <button
                    onClick={() =>
                      run(api.agentDismiss({ project, id: task.id }))
                    }
                  >
                    Interrupt reply
                  </button>
                )}
                {!running &&
                  !answer &&
                  !chat.search &&
                  !chat.offset &&
                  !session &&
                  i === turns.length - 1 && (
                    <button
                      disabled={local}
                      onClick={() =>
                        run(api.chatRetry({ project: linked, id: t.id }))
                      }
                    >
                      Rebuild prompt
                    </button>
                  )}
                {(!session || !running) && (
                  <div className={s.row}>
                    <button onClick={() => compose(t.question, false)}>
                      Edit as new message
                    </button>
                    {!hasDraft && (
                      <button onClick={() => draftTask(t.question)}>
                        Draft agent task
                      </button>
                    )}
                    <button onClick={() => startMission(t.question)}>
                      Start mission chat
                    </button>
                    <button onClick={() => compose(t.question, true)}>
                      {t.intent === "execution"
                        ? "Prepare digest"
                        : "Create mission"}
                    </button>
                  </div>
                )}
                {t.intent === "execution" && (
                  <button
                    disabled={
                      workspaceOffline || !providers.some((c) => canSend(c))
                    }
                    onClick={async () => {
                      if (
                        await run(
                          api.agentPreview({
                            project,
                            goal: t.question,
                            role: "auto",
                            preferred: settings.primary,
                          }),
                        )
                      )
                        navigate("Agents");
                    }}
                  >
                    Prepare agent task
                  </button>
                )}
                {t.intent === "research" && (
                  <button onClick={() => navigate("Tools")}>
                    Review research tools
                  </button>
                )}
                {task?.suggestion && (
                  <button
                    disabled={task.saved}
                    onClick={() =>
                      run(api.agentRemember({ project, id: task.id }))
                    }
                  >
                    {task.saved ? "Note saved" : "Review memory note"}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
