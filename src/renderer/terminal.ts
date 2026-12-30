import { exercises } from "../shared/build";
import type { Task } from "../shared/delegation";
import type { Layout, Snapshot } from "../shared/protocol";
import { webPage } from "../shared/tools";
export type View = Layout["view"];
export const defaults: Layout = {
  view: "Core",
  dock: 188,
  tab: "agents",
  filter: "All",
  zoom: 100,
  budget: 2000,
};
export const routes = {
  "/missions": "Missions",
  "/agents": "Agents",
  "/memory": "Memory",
  "/yggdrasil": "Memory",
  "/tools": "Tools",
  "/routines": "Routines",
  "/settings": "Settings",
  "/activity": "Activity",
  "/diff": "Diff",
  "/why": "Why",
  "/team": "Team",
  "/reviews": "Approvals",
  "/help": "Help",
  "/core": "Core",
  "/new": "New mission",
} as const;
export const commands = [
  ...Object.keys(routes),
  "/attach",
  "/stop",
  ...(exercises ? ["@codex "] : []),
  "/refine ",
  "/monitor",
  "/file",
  "/read ",
  "/calculator",
];
export type Intent =
  | { kind: "tool"; action: "file" | "calculator" }
  | { kind: "tool"; action: "read"; url: string }
  | { kind: "view"; view: View }
  | { kind: "stop" | "attach" }
  | { kind: "plan" | "draft" | "team" | "error"; text: string };
const teamCommand = /^\/team\s+([\s\S]+)$/i;
// Only direct requests in Core opt into a team preview. Preserve questions,
// quoted examples and ordinary mentions of a team as conversation.
export function teamRequest(raw: string) {
  const text = raw.trim();
  const command = teamCommand.exec(text);
  if (command) return command[1];
  if (text.endsWith("?")) return;
  return /^(?:please\s+)?(?:ask\s+(?:the|my|your)\s+(?:team|agents)\s+to|have\s+(?:the|my|your)\s+(?:team|agents)(?:\s+to)?)\s+([\s\S]+)$/i.exec(
    text,
  )?.[1];
}

export function parse(raw: string): Intent {
  const text = raw.trim();
  const team = teamCommand.exec(text);
  if (team) return { kind: "team", text: team[1] };
  if (/^(?:\/calculator|(?:open|launch) (?:gnome )?calculator)$/i.test(text))
    return { kind: "tool", action: "calculator" };
  if (/^\/file$/i.test(text)) return { kind: "tool", action: "file" };
  if (/^(?:\/read(?:\s|$)|read https?:\/\/)/i.test(text)) {
    const parsed = webPage.safeParse(text.replace(/^\/?read\s*/i, ""));
    return parsed.success
      ? { kind: "tool", action: "read", url: parsed.data }
      : {
          kind: "error",
          text: "Use /read with a public HTTPS address or local test URL. Include a path and omit queries.",
        };
  }
  if (!text)
    return { kind: "error", text: "Enter a goal or choose a command." };
  if (text.startsWith("/")) {
    const key = text.toLowerCase();
    if (key === "/stop") return { kind: "stop" };
    if (key === "/attach") return { kind: "attach" };
    if (Object.hasOwn(routes, key))
      return { kind: "view", view: routes[key as keyof typeof routes] };
    return {
      kind: "error",
      text: "Unknown command. Use /help for available commands.",
    };
  }
  if (text.startsWith("@") && !exercises)
    return { kind: "error", text: "Open Agents to prepare a reviewed task." };
  if (text.startsWith("@")) {
    const msg = /^@codex\s+([\s\S]+)/i.exec(text)?.[1];
    return msg && msg.length <= 2000
      ? { kind: "draft", text: msg }
      : {
          kind: "error",
          text: "Use @codex followed by a goal of up to 2,000 characters. Use Agents for installed sessions.",
        };
  }
  return { kind: "plan", text };
}
function taskLabel(t: Task) {
  return (
    (t.inspection ? "Inspect · " : t.handoff ? "Handoff · " : "") + t.model.id
  );
}
export function processes(data: Snapshot) {
  const a = data.agent,
    t = data.team;
  const solo =
    !!a &&
    ["starting", "running", "waiting", "interrupting"].includes(a.status);
  const group = !!t && ["running", "stopping"].includes(t.status);
  const rows = [
    ...(data.delegation?.tasks ?? []).flatMap((t) => {
      const calls = t.coordination?.calls.filter((c) => c.status === "running");
      if (calls?.length)
        return calls.map((c) => ({
          name: c.model.provider,
          task: c.stage + " · " + c.model.id,
          state: c.status,
          tokens: c.tokens,
          started: c.started,
          end: c.finished,
          active: true,
        }));
      return [
        {
          name: t.coordination ? "Team" : t.model.provider,
          task: taskLabel(t),
          state: t.status,
          tokens: t.tokens,
          started: t.created,
          end: t.finished,
          active: t.status === "running",
        },
      ];
    }),
    ...(data.graphs ?? []).flatMap((d) =>
      d.lastDelivery
        ? [
            {
              name: "Local " + d.role,
              task: d.path,
              state: "confirmed",
              started: undefined,
              end: d.lastDelivery.stamp,
              tokens: undefined,
              active: false,
              reader: { documentId: d.documentId, turn: d.lastDelivery.turn },
            },
          ]
        : [],
    ),
    ...(data.cli ?? [])
      .filter((c) => c.run)
      .map((c) => ({
        name: c.name === "codex" ? "Codex CLI" : "OpenCode CLI",
        task: c.model ?? "Isolated session",
        state: c.status,
        tokens: undefined,
        started: c.started,
        end: c.end,
        active: c.status === "starting" || c.status === "ready",
      })),
    ...(data.gateway?.current
      ? [
          {
            name: "Model",
            task: data.gateway.current.model.id,
            state: data.gateway.current.status,
            tokens: data.gateway.current.usage.output,
            started: data.gateway.current.started,
            end: data.gateway.current.finished,
            active: data.gateway.current.status === "running",
          },
        ]
      : []),
    ...(a
      ? [
          {
            name: "Codex",
            task: a.brief.goal,
            state: a.status,
            tokens: a.usage,
            started: a.started,
            end: a.updated,
            active: solo,
          },
        ]
      : []),
    ...(t?.steps ?? []).map((s) => ({
      name: s.owner,
      task: s.id,
      state: s.status,
      tokens: undefined,
      started: s.started,
      end: s.finished,
      active: group && ["running", "verifying", "waiting"].includes(s.status),
    })),
  ];
  return { rows, solo, group, count: rows.filter((r) => r.active).length };
}
export function events(data: Snapshot) {
  const list = [
    ...(data.delegation?.tasks ?? []).flatMap((t) => [
      {
        who: t.coordination ? "Team" : t.model.provider,
        time: t.finished ?? t.created,
        text: taskLabel(t) + " · " + (t.failure ?? t.status),
      },
      ...(t.coordination?.calls ?? []).map((c) => ({
        who: c.model.provider,
        time: c.finished ?? c.started,
        text: [c.stage, c.model.id, c.status].join(" · "),
      })),
    ]),
    ...(data.workflows?.history ?? []).map((o) => ({
      who: "Routines",
      time: o.stamp,
      text:
        (data.workflows?.routines.find((r) => r.id === o.routine)?.template
          .title ?? "Routine") +
        " · " +
        o.result,
    })),
    ...(data.cli ?? [])
      .filter((c) => c.started)
      .map((c) => ({
        who: c.name === "codex" ? "Codex CLI" : "OpenCode CLI",
        time: c.end ?? c.started!,
        text: "Isolated session · " + c.status,
      })),
    ...(data.gateway?.history ?? []).map((r) => ({
      who: "Model",
      time: r.finished ?? r.events.at(-1)?.stamp ?? 0,
      text:
        r.model.id +
        " · " +
        r.status +
        (r.failure && r.failure !== r.status ? " · " + r.failure : ""),
    })),
    ...(data.graph?.turns ?? [])
      .slice()
      .reverse()
      .flatMap((turn) =>
        turn.events.map((e) => ({
          who: turn.role,
          time: e.stamp,
          text:
            "Turn " +
            turn.turn.slice(0, 6) +
            " · " +
            (e.stage === "sent, unconfirmed" &&
            turn.acknowledgment === turn.digest
              ? "sent"
              : e.stage),
        })),
      ),
    ...(data.toolHistory ?? []).map((e) => ({
      who: "Tools",
      time: e.stamp,
      text: e.tool + " · " + e.state,
    })),
    ...(data.current?.events ?? []).map((e) => ({
      who: "Relay",
      time: e.stamp,
      text: e.kind,
    })),
    ...(data.team?.messages ?? []).map((e) => ({
      who: e.from,
      time: e.stamp,
      text: e.text,
    })),
  ];
  data.agent?.log.forEach((text, i) =>
    list.push({ who: "Codex", time: data.agent?.logTimes?.[i] ?? 0, text }),
  );
  return list.reverse().sort((a, b) => b.time - a.time);
}
