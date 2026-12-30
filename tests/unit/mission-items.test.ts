import { expect, it } from "vitest";
import { missionInbox, missionReviews } from "../../src/renderer/missionItems";
import type { MissionChat } from "../../src/shared/delegation";

function chat(
  id: string,
  status: "failed" | "completed" = "completed",
): MissionChat {
  return {
    id,
    goal: id,
    turns: [
      {
        id: id + "1",
        goal: id,
        status,
        clipped: false,
        provider: "Local",
        model: "model",
      },
    ],
  };
}

it("orders failures before pending reviews and results and ignores stale notices and unrelated tasks", () => {
  const items = missionInbox(
    [chat("a"), chat("b", "failed"), chat("c"), chat("d")],
    ["a1", "b1", "d0"],
    [
      { id: "e1", missionId: "e", status: "preview" },
      { id: "c2", missionId: "c", status: "preview" },
    ],
  );
  expect(items.map((i) => [i.id, i.turn])).toEqual([
    ["b", "b1"],
    ["c", undefined],
    ["a", "a1"],
  ]);
});

it("keeps actionable reviews after dismissal and drops applied or unavailable edits", () => {
  const tasks: Parameters<typeof missionInbox>[2] = [
    {
      id: "a1",
      missionId: "a",
      status: "completed",
      edit: { state: "checked", digest: "a".repeat(64), path: "index.ts" },
    },
    {
      id: "b1",
      missionId: "b",
      status: "completed",
      file: { state: "staged", mode: "review", name: "report" },
    },
    {
      id: "c0",
      missionId: "c",
      status: "completed",
      edit: { state: "checked", digest: "b".repeat(64), path: "index.ts" },
    },
  ];
  const chats = [chat("a"), chat("b"), chat("c")];
  expect(missionInbox(chats, ["a1"], tasks)[0].turn).toBe("a1");
  expect(missionInbox(chats, [], tasks).map((i) => i.reviews)).toEqual([
    ["Edit"],
    ["File"],
  ]);
  tasks[0].edit!.state = "applied";
  tasks[1].file!.state = "created";
  expect(missionInbox(chats, [], tasks)).toEqual([]);
});

it("targets a preview before older reviews and keeps separate IDs for repeated edits", () => {
  const mission = chat("a");
  mission.turns.push({ ...mission.turns[0], id: "a2" });
  const edits: Parameters<typeof missionReviews>[1] = mission.turns.map(
    ({ id }) => ({
      id,
      missionId: "a",
      status: "completed",
      edit: { state: "checked", digest: "a".repeat(64), path: id },
    }),
  );
  const tasks: typeof edits = [
    ...edits,
    { id: "a3", missionId: "a", status: "preview" },
  ];
  expect(missionReviews(mission, tasks).map((r) => r.id)).toEqual([
    "a3",
    "a2",
    "a1",
  ]);
  expect(missionInbox([mission], ["a2"], tasks)[0]).toMatchObject({
    turn: "a2",
    reviewId: "a3",
  });
  expect(missionInbox([mission], [], edits)[0].reviewId).toBe("a2");
});
