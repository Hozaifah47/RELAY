import type { MissionChat, Task } from "../shared/delegation";

type ReviewTask = Pick<Task, "id" | "missionId" | "status" | "edit" | "file">;

export function missionReviews(chat: MissionChat, tasks: ReviewTask[]) {
  const live = tasks.filter((task) => task.missionId === chat.id);
  const reviews: { id: string; kind: "Request" | "Edit" | "File" }[] = [];
  const preview = live.find((task) => task.status === "preview");
  if (preview) reviews.push({ id: preview.id, kind: "Request" });
  for (const { id } of chat.turns.toReversed()) {
    const task = live.find((task) => task.id === id);
    if (task?.status !== "completed") continue;
    if (task.edit?.state === "checked" && task.edit.digest)
      reviews.push({ id, kind: "Edit" });
    else if (task.file?.state === "staged" && task.file.mode === "review")
      reviews.push({ id, kind: "File" });
  }
  return reviews;
}

export function missionInbox(
  chats: MissionChat[],
  ready: string[],
  tasks: ReviewTask[],
) {
  return chats
    .flatMap((chat) => {
      const { id, goal, turns } = chat;
      const last = turns.at(-1);
      const notice =
        last &&
        ready.includes(last.id) &&
        (last.status === "failed" || last.status === "completed")
          ? last
          : undefined;
      const pending = missionReviews(chat, tasks);
      const reviews = new Set(pending.map((item) => item.kind));
      if (!notice && !reviews.size) return [];
      const failed = notice?.status === "failed";
      return [
        {
          id,
          goal,
          turn: notice?.id,
          failed,
          reviewId: pending[0]?.id,
          reviews: [...reviews],
          priority: failed ? 0 : reviews.size ? 1 : 2,
        },
      ];
    })
    .sort((a, b) => a.priority - b.priority);
}
