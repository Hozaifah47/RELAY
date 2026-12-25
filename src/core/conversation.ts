import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  settings,
  conversation,
  type CoreSettings,
  type ChatSession,
  type ChatDuration,
} from "../shared/conversation";
import { preference, type Task, type TaskDraft } from "../shared/delegation";
import { prompt } from "../shared/gateway";
import { hash, terms } from "./files";
import { row } from "./memory/model";
import type { Relay } from "./relay";

export function intent(text: string) {
  if (
    /^(?:please\s+)?(?:delegate|assign|run|execute|create|implement|fix|build|write|save|start a mission)\b/i.test(
      text,
    )
  )
    return "execution";
  if (
    /\b(research|look up|search|find sources|investigate|verify)\b/i.test(text)
  )
    return "research";
  if (/\b(plan|planning|roadmap|strategy|break down|milestones)\b/i.test(text))
    return "planning";
  return "conversation";
}
const reconnectKey = "chat:always";
const savedChat = z.strictObject({
  model: preference.extend({ provider: z.literal("Antigravity") }),
  version: z.string(),
  profile: z.string().min(1),
  settings: z.string().length(64),
});
type SavedChat = z.infer<typeof savedChat>;

export class ConversationService {
  search = "";
  offset = 0;
  notice?: string;
  personalEnabled = false;
  private active?: ChatSession;
  private sessionTurns: string[] = [];
  get session() {
    if (
      this.active &&
      ((this.active.expires !== null && this.active.expires <= Date.now()) ||
        !this.personalEnabled ||
        this.linked)
    )
      this.endSession();
    return this.active;
  }
  private saved?: SavedChat;
  checking?: AbortController;
  get remembered() {
    return this.saved;
  }
  startSession(
    model: ChatSession["model"],
    duration: ChatDuration = "timed",
    binding?: { profile: string; version: string },
  ) {
    if (this.session || this.linked || !this.personalEnabled || this.checking)
      throw Error("Check your personal connection first.");
    if (duration === "always") {
      const grant = savedChat.parse({
        model,
        ...binding,
        settings: hash(JSON.stringify(this.profile)),
      });
      this.core.run(
        "INSERT OR REPLACE INTO settings VALUES(?,?)",
        reconnectKey,
        JSON.stringify(grant),
      );
      this.saved = grant;
    } else this.forget();
    this.active = {
      model,
      id: randomUUID(),
      duration,
      expires: duration === "timed" ? Date.now() + 30 * 60 * 1000 : null,
    };
    this.sessionTurns = [];
    this.notice = undefined;
    this.search = "";
    this.offset = 0;
  }
  private forget() {
    if (this.saved)
      this.core.run("DELETE FROM settings WHERE key=?", reconnectKey);
    this.saved = undefined;
  }
  endSession(keepPreference = false) {
    if (this.saved) this.personalEnabled = false;
    this.checking?.abort();
    this.checking = undefined;
    this.active = undefined;
    this.sessionTurns = [];
    if (!keepPreference) this.forget();
  }
  private attachment: string | null = null;
  constructor(private core: Relay) {
    const row = core.rows(
      "SELECT value FROM settings WHERE key=?",
      reconnectKey,
    )[0];
    if (!row) return;
    try {
      this.saved = savedChat.parse(JSON.parse(String(row.value)));
      if (this.saved.settings !== hash(JSON.stringify(this.profile)))
        this.forget();
    } catch {
      this.saved = undefined;
      core.run("DELETE FROM settings WHERE key=?", reconnectKey);
      this.notice = "Check your chat settings before reconnecting.";
    }
  }
  get linked() {
    return this.core.active?.id === this.attachment ? this.attachment : null;
  }
  link(project: string | null) {
    if (project && project !== this.core.active?.id)
      throw Error("Select that project first.");
    this.attachment = project;
    this.endSession();
    this.search = "";
    this.offset = 0;
    this.notice = undefined;
  }
  get project() {
    return this.linked ?? "local";
  }
  private preferences(project: string) {
    const raw = this.core.rows(
      "SELECT value FROM settings WHERE key=?",
      "conversation:" + project,
    )[0]?.value;
    return raw ? settings.parse(JSON.parse(String(raw))) : undefined;
  }
  private get profile() {
    return this.preferences("local") ?? settings.parse({});
  }
  save(value: CoreSettings) {
    this.endSession();
    this.core.run(
      "INSERT OR REPLACE INTO settings VALUES(?,?)",
      "conversation:local",
      JSON.stringify(settings.parse(value)),
    );
  }
  private recent(search = "", limit = 30, offset = 0) {
    return this.core.rows(
      "SELECT * FROM core_turns WHERE project=? AND (?='' OR instr(lower(question||char(10)||coalesce(answer,'')),lower(?))>0) ORDER BY stamp DESC,rowid DESC LIMIT ? OFFSET ?",
      this.project,
      search,
      search,
      limit,
      offset,
    );
  }
  get state() {
    const results = this.recent(this.search, 31, this.offset);
    return conversation.parse({
      offset: this.offset,
      more: results.length > 30,
      settings: this.profile,
      linked: this.linked,
      personalEnabled: this.personalEnabled,
      reconnecting: !!this.checking,
      session: this.session,
      remembered: this.saved?.model,
      previousSettings: this.linked ? this.preferences(this.linked) : undefined,
      search: this.search,
      turns: results.slice(0, 30),
      summary:
        this.core.rows(
          "SELECT value FROM settings WHERE key=?",
          "summary:" + this.project,
        )[0]?.value ?? "",
      notice: this.notice,
    });
  }
  post(text: string, session?: string) {
    if (session !== this.session?.id)
      throw Error("Chat changed. Check the current model.");
    const question = prompt.parse(text),
      id = randomUUID();
    this.search = "";
    this.offset = 0;
    this.notice = undefined;
    this.core.transaction(() => {
      this.core.run(
        "INSERT INTO core_turns(id,project,question,intent,stamp) VALUES(?,?,?,?,?)",
        id,
        this.project,
        question,
        intent(question),
        Date.now(),
      );
      const topics = this.recent("", 14)
        .slice(5)
        .reverse()
        .map((t) => String(t.question).slice(0, 100));
      this.core.run(
        "INSERT OR REPLACE INTO settings VALUES(?,?)",
        "summary:" + this.project,
        topics.join(" · "),
      );
    });
    if (session) this.sessionTurns = [...this.sessionTurns.slice(-13), id];
    return id;
  }
  revise(id: string, question: string, direction: string) {
    if (
      this.recent("", 1)[0]?.id !== id ||
      !this.core.run(
        "UPDATE core_turns SET question=?,direction=?,intent=? WHERE id=? AND project=? AND answer IS NULL",
        prompt.parse(question),
        direction ? prompt.parse(direction) : "",
        intent(question),
        id,
        this.project,
      ).changes
    )
      throw Error("Only the latest unanswered question can be edited.");
  }
  private authorizedAnswer(t: Record<string, unknown>) {
    if (!t.answer) return null;
    if (t.document) {
      if (!this.profile.memory) return null;
      try {
        if (
          this.core.graphs.check(
            this.project,
            String(t.document),
            String(t.revision),
          ).role !== "worker"
        )
          return null;
      } catch {
        return null;
      }
    }
    return String(t.answer).slice(0, 1200);
  }
  compile(id: string) {
    const session = this.session;
    const [turn, ...past] = this.recent("", session ? 14 : 5);
    if (!turn || turn.id !== id || turn.answer !== null)
      throw Error("Review the latest question first.");
    const { instructions, context } = this.profile;
    const history = session
      ? past.filter((t) => this.sessionTurns.includes(String(t.id)) && t.answer)
      : past;
    return {
      instructions,
      preferences: context,
      requestInstructions: turn.direction,
      summary: session
        ? history
            .slice(4)
            .reverse()
            .map((t) => String(t.question).slice(0, 100))
            .join(" · ")
        : this.state.summary,
      intent: turn.intent,
      history: history
        .slice(0, 4)
        .reverse()
        .map((t) => ({
          question: String(t.question).slice(0, 600),
          answer: this.authorizedAnswer(t),
        })),
    };
  }
  async draft(id: string, signal: AbortSignal): Promise<TaskDraft> {
    const latest = this.recent("", 1)[0];
    if (latest?.id !== id || latest.answer !== null)
      throw Error("Review the latest question first.");
    const goal = String(latest.question),
      profile = this.profile,
      p = this.linked ? this.core.active : null;
    const draft: TaskDraft = {
      goal,
      project: p?.id ?? null,
      role: "auto",
      preferred: this.session?.model ?? profile.primary,
    };
    if (!p || !profile.memory || !this.core.graphs.authorized(p.id))
      return draft;
    const words = terms(goal).filter(
      (w) =>
        w.length > 2 &&
        !/^(what|why|how|can|you|could|would|that|does|are|have|our|should|tell|there|which|please)$/.test(
          w,
        ),
    );
    if (!words.length) return draft;
    await this.core.sync(p, signal);
    let best = 0;
    for (const doc of this.core.graphs.documents(p.id)) {
      signal.throwIfAborted();
      if (doc.role !== "worker" || doc.diagnostics.length) continue;
      const { view } = this.core.graphs.open(
        p.id,
        doc.documentId,
        doc.revision,
      );
      for (const n of view.nodes.values()) {
        const labels = new Set(
          terms([n.id, n.title, ...row(n).keywords].join(" ")),
        );
        const score = words.filter((w) => labels.has(w)).length;
        if (score > best) {
          draft.graph = {
            documentId: doc.documentId,
            revision: doc.revision,
            ids: [n.id],
          };
          best = score;
        }
      }
    }
    return draft;
  }
  complete(t: Task, graph?: TaskDraft["graph"]) {
    if (!t.turn || !t.output || t.project !== this.project) return;
    this.core.run(
      "UPDATE core_turns SET answer=?,model=?,tokens=?,document=?,revision=? WHERE project=? AND id=? AND answer IS NULL",
      t.output,
      t.model.provider + " · " + t.model.id,
      t.tokens ?? null,
      graph?.documentId ?? null,
      graph?.revision ?? null,
      t.project,
      t.turn,
    );
  }
}
