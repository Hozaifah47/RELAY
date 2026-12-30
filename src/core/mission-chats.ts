import { failures } from "../shared/gateway";
import { randomUUID } from "node:crypto";
import {
  missionChats,
  type MissionChat,
  type Task,
} from "../shared/delegation";
import { containsSecret } from "../shared/privacy";
import type { Relay } from "./relay";
import type { Store } from "./store";

const noticeKey = (project: string, id: string) =>
  "mission-ready:" + project + ":" + id;

// Called inside the same startup transaction as receipt reconciliation.
export function interruptMissionChats(store: Store) {
  for (const { key, value } of store.rows(
    `SELECT key, value FROM settings WHERE key GLOB 'mission-chats:*' AND instr(value, '"running"') > 0`,
  )) {
    const project = String(key).slice("mission-chats:".length);
    let chats: MissionChat[];
    try {
      chats = missionChats.parse(JSON.parse(String(value)));
    } catch {
      // Preserve unreadable workspaces for inspection without blocking startup.
      continue;
    }
    let changed = false;
    for (const chat of chats) {
      for (const turn of chat.turns) {
        if (turn.status !== "running") continue;
        turn.status = "failed";
        turn.failure = "interrupted";
        delete turn.answer;
        changed = true;
        if (turn === chat.turns.at(-1))
          store.run(
            "INSERT OR REPLACE INTO settings VALUES(?,?)",
            noticeKey(project, chat.id),
            turn.id,
          );
      }
    }
    if (changed)
      store.run(
        "UPDATE settings SET value=? WHERE key=?",
        JSON.stringify(chats),
        String(key),
      );
  }
}

export class MissionChats {
  constructor(private core: Relay) {}

  private key(project: string) {
    return "mission-chats:" + project;
  }

  list(project = this.core.authority.project): MissionChat[] {
    const raw = this.core.rows(
      "SELECT value FROM settings WHERE key=?",
      this.key(project),
    )[0]?.value;
    return raw ? missionChats.parse(JSON.parse(String(raw))) : [];
  }

  private save(project: string, chats: MissionChat[]) {
    this.core.run(
      "INSERT OR REPLACE INTO settings VALUES(?,?)",
      this.key(project),
      JSON.stringify(missionChats.parse(chats)),
    );
  }

  readyTurns(chats: MissionChat[]) {
    if (!chats.length) return [];
    const project = this.core.authority.project;
    const rows = this.core.rows(
      "SELECT key,value FROM settings WHERE key GLOB ?",
      noticeKey(project, "*"),
    );
    const pending = new Map(rows.map((row) => [row.key, row.value]));
    return chats.flatMap((chat) => {
      const turn = chat.turns.at(-1);
      return (turn?.status === "completed" || turn?.status === "failed") &&
        pending.get(noticeKey(project, chat.id)) === turn.id
        ? [turn.id]
        : [];
    });
  }

  read(id: string, turn: string) {
    this.core.run(
      "DELETE FROM settings WHERE key=? AND value=?",
      noticeKey(this.core.authority.project, id),
      turn,
    );
  }

  create(goal: string, original?: string) {
    const project = this.core.authority.project;
    const chats = this.list(project);
    if (chats.length >= 16)
      throw Error("Forget a mission chat to make room for another.");
    if (containsSecret([goal, original]))
      throw Error("Remove sensitive information before starting a mission.");
    const chat = { id: randomUUID(), goal, original, turns: [] };
    this.save(project, [chat, ...chats]);
    return chat;
  }

  forget(id: string) {
    const project = this.core.authority.project;
    this.core.transaction(() => {
      this.core.run("DELETE FROM settings WHERE key=?", noticeKey(project, id));
      this.save(
        project,
        this.list(project).filter((chat) => chat.id !== id),
      );
    });
  }

  context(id: string, project: string) {
    const chat = this.list(project).find((chat) => chat.id === id);
    if (!chat || project !== this.core.authority.project)
      throw Error("Open this mission in its original workspace.");
    const last = chat.turns.findLast((turn) => turn.answer);
    if (!last) return undefined;
    return {
      originalGoal: chat.turns[0].goal,
      previousRequest: last.goal,
      previousAnswer: last.answer,
    };
  }

  record(task: Task, goal: string) {
    const chats = this.list(task.project);
    const chat = chats.find((chat) => chat.id === task.missionId);
    if (!chat || task.status === "preview") throw Error("Mission unavailable.");
    const turn = {
      id: task.id,
      goal,
      status: task.status,
      provider: task.model.provider,
      model: task.model.id,
      answer:
        task.status === "completed" &&
        !task.file &&
        !task.edit &&
        !task.inspection &&
        !containsSecret(task.output)
          ? task.output.slice(0, 4096)
          : undefined,
      clipped: task.output.length > 4096,
      failure: failures.optional().parse(task.failure),
    };
    chat.turns = [...chat.turns.filter((t) => t.id !== task.id), turn].slice(
      -24,
    );
    const key = noticeKey(task.project, chat.id);
    if (turn.status === "completed" || turn.status === "failed") {
      this.core.run(
        "INSERT OR REPLACE INTO settings VALUES(?,?)",
        key,
        turn.id,
      );
    } else {
      this.core.run("DELETE FROM settings WHERE key=?", key);
    }
    this.save(task.project, [chat, ...chats.filter((c) => c !== chat)]);
  }
}
