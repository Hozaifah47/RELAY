import type { MissionChat, Task } from "../shared/delegation";

export function missionInbox(
  chats: MissionChat[],
  ready: string[],
  tasks: Pick<Task, "id" | "missionId" | "status" | "edit" | "file">[],
) {
  return chats
    .flatMap(({ id, goal, turns }) => {
      const last = turns.at(-1);
      const notice =
        last &&
        ready.includes(last.id) &&
        (last.status === "failed" || last.status === "completed")
          ? last
          : undefined;
      const reviews = new Set<string>();
      for (const task of tasks) {
        if (task.missionId !== id) continue;
        if (task.status === "preview") reviews.add("Request");
        if (
          task.status !== "completed" ||
          !turns.some((turn) => turn.id === task.id)
        )
          continue;
        if (task.edit?.state === "checked" && task.edit.digest)
          reviews.add("Edit");
        if (task.file?.state === "staged" && task.file.mode === "review")
          reviews.add("File");
      }
      if (!notice && !reviews.size) return [];
      const failed = notice?.status === "failed";
      return [
        {
          id,
          goal,
          turn: notice?.id,
          failed,
          reviews: [...reviews],
          priority: failed ? 0 : reviews.size ? 1 : 2,
        },
      ];
    })
    .sort((a, b) => a.priority - b.priority);
}
