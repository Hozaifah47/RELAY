import type { Layout, Snapshot } from "../shared/protocol";
export type View = Layout["view"];
export const defaults: Layout = {
  view: "Missions",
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
  "/tools": "Tools",
  "/settings": "Settings",
  "/activity": "Activity",
  "/diff": "Diff",
  "/why": "Why",
  "/team": "Team",
  "/reviews": "Approvals",
  "/help": "Help",
  "/new": "New mission",
} as const;
export const commands = [...Object.keys(routes), "/attach", "/stop", "@codex "];
export type Intent =
  | { kind: "view"; view: View }
  | { kind: "stop" | "attach" }
  | { kind: "plan" | "draft" | "error"; text: string };
export function parse(raw: string): Intent {
  const text = raw.trim();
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
  if (text.startsWith("@")) {
    const msg = /^@codex\s+([\s\S]+)/i.exec(text)?.[1];
    return msg && msg.length <= 2000
      ? { kind: "draft", text: msg }
      : {
          kind: "error",
          text: "Use @codex followed by a goal of up to 2,000 characters. Only the local fixture is available.",
        };
  }
  return { kind: "plan", text };
}
export function processes(data: Snapshot) {
  const a = data.agent,
    t = data.team;
  const solo =
    !!a &&
    ["starting", "running", "waiting", "interrupting"].includes(a.status);
  const group = !!t && ["running", "stopping"].includes(t.status);
  const rows = [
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
