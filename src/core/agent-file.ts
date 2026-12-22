import { mkdtempSync, rmSync, lstatSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { Task } from "../shared/delegation";
import type { AgentAdapter } from "./adapters/agent";
import type { Relay } from "./relay";
import { ModelError } from "./adapters/model";
import { atDirectory, checkOutput, createProjectNote } from "./outputs";
import { hash } from "./files";
import { Broker } from "./policy";
import { containsSecret } from "../shared/privacy";

export function fileIntent(core: Relay, t: Task) {
  const project = core.active;
  const file = t.file;
  if (
    !file ||
    !project ||
    project.id !== t.project ||
    t.turn ||
    file.name !== "relay-" + t.id + ".md" ||
    (file.mode === "automatic" && core.authority.mode !== "Autopilot")
  )
    throw new ModelError("policy");
  for (const principal of ["owner", t.model.provider])
    core.authority.guard("agent_file", "create", project.id, principal);
  const identity = project.identity.replace("-", ":");
  atDirectory(project.root, identity, (dir) => {
    if (lstatSync(join(dir, file.name), { throwIfNoEntry: false }))
      throw Error("File already exists. Original preserved.");
  });
  return {
    project: project.id,
    worker: "owner",
    delegate: t.model.provider,
    task: t.id,
    tool: "agent_file" as const,
    action: "create",
    path: join(project.root, file.name),
    destination: identity,
    revision: hash(
      JSON.stringify([
        t.id,
        t.digest,
        t.model.provider,
        t.model.id,
        file.mode,
        file.mode === "review" ? file.digest : undefined,
      ]),
    ),
  };
}

export async function stageFile(agent: AgentAdapter, text: string) {
  if (
    !text.trim() ||
    Buffer.byteLength(text) > 16384 ||
    /[\x00-\x08\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(
      text.replaceAll("\r\n", "\n"),
    ) ||
    Buffer.from(text).toString() !== text ||
    containsSecret(text)
  )
    throw new ModelError("invalid response");
  const digest = hash(text);
  if (agent.stageFile) await agent.stageFile(text);
  else {
    const directory = mkdtempSync(join(tmpdir(), "relay-draft-"));
    try {
      const identity = atDirectory(directory, undefined, (_, key) => key);
      checkOutput({ directory, identity }, "draft.md", digest, text);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }
  return digest;
}

export async function publishFile(
  core: Relay,
  t: Task,
  digest: string,
  signal?: AbortSignal,
) {
  const file = t.file;
  if (
    !file ||
    file.state !== "staged" ||
    digest !== file.digest ||
    hash(t.output) !== digest ||
    (file.mode === "review" ? t.status !== "completed" : t.status !== "running")
  )
    throw new ModelError("policy");
  const intent = fileIntent(core, t);
  if (file.mode === "automatic") core.authority.consume(intent, signal);
  else core.authority.reviewed(intent, signal);
  const directory = core.active!.root;
  // A crash between creation and read-back must never look safe to retry.
  if (
    !core.run(
      "UPDATE model_receipts SET payload=json_set(payload,'$.file.state','uncertain') WHERE turn=? AND project=? AND json_extract(payload,'$.file.name')=? AND json_extract(payload,'$.file.state') IN ('planned','staged')",
      t.id,
      t.project,
      file.name,
    ).changes
  )
    throw Error("Task record unavailable. No file created.");
  file.state = "uncertain";
  await new Broker(core).record(
    "agent_file",
    hash(JSON.stringify([intent.revision, digest])),
    async () => {
      createProjectNote(directory, intent.destination, t.id, digest, t.output);
      file.state = "created";
    },
  );
  t.log.push("New file created and verified.");
}
