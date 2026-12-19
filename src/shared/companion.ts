import { z } from "zod";
export const companionSettings = z.strictObject({
  mode: z.enum(["perch", "roam", "off"]),
  corner: z.enum(["left", "right"]),
  updates: z.boolean(),
  trail: z.boolean(),
  reduced: z.boolean(),
});
export type CompanionSettings = z.infer<typeof companionSettings>;
export const defaultCompanion: CompanionSettings = {
  mode: "perch",
  corner: "right",
  updates: true,
  trail: true,
  reduced: false,
};
export const activity = z.strictObject({
  activity: z.enum([
    "idle",
    "working",
    "testing",
    "passed",
    "review",
    "done",
    "paused",
    "failed",
    "blocked",
    "offline",
  ]),
});
export type Activity = z.infer<typeof activity>["activity"];
export function supportedDesktop(platform: string, env: NodeJS.ProcessEnv) {
  return (
    platform === "linux" &&
    !!env.DISPLAY &&
    env.XDG_SESSION_TYPE === "x11" &&
    !env.WAYLAND_DISPLAY
  );
}
