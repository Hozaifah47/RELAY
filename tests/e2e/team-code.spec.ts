import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  writeFile,
  rm,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import { launchDesktop } from "./harness";
import { installClis } from "./installed-clis";

test("checks a team edit with a strict planner fixture, installed CLIs and local Qwen", async () => {
  test.skip(
    process.env.RELAY_TEST_OLLAMA !== "1",
    "Requires installed CLIs, cc and a local Qwen model",
  );
  test.setTimeout(680000);
  const model = "qwen2.5-coder:3b";
  const available = (await fetch("http://127.0.0.1:11434/api/tags", {
    redirect: "error",
  }).then((r) => r.json())) as {
    models: { name: string; remote_host?: string }[];
  };
  expect(available.models.some((m) => m.name === model && !m.remote_host)).toBe(
    true,
  );
  const cache = resolve(".cache");
  await mkdir(cache, { recursive: true });
  const home = await mkdtemp(join(cache, "relay-team-code-"));
  const root = join(home, "project"),
    file = join(root, "counter.js");
  const original = "export const increment = x => x - 1;";
  try {
    await mkdir(root);
    await writeFile(file, original);
    await installClis(home, true);
    await mkdir(join(home, ".local/bin"), { recursive: true });
    await mkdir(join(home, ".local/share/relay-agy"), {
      recursive: true,
      mode: 0o700,
    });
    execFileSync("cc", [
      "-DSTRICT_CHAT",
      "-DTEAM_PLAN",
      "tests/fixtures/agy.c",
      "-o",
      join(home, ".local/bin/agy"),
    ]);
    await chmod(join(home, ".local/bin/agy"), 0o700);
    const { app, page, errors } = await launchDesktop(home, root, false, 11434);
    try {
      const main = page.locator("main");
      const button = (name: string) =>
        page.getByRole("button", { name, exact: true }).first();
      await button("New mission").click();
      await button("Choose folder").click();
      await expect(button("project")).toBeVisible();
      await button("Settings").click();
      await page.getByLabel(/Execution mode/).selectOption("Autopilot");
      await expect(page.getByLabel("Current execution mode")).toHaveText(
        "Autopilot",
      );
      await page.keyboard.press("F2");
      await main.getByText("Model gateway · Local only").click();
      await button("Enable external requests").click();
      await main.getByText("Model gateway · External requests enabled").click();
      await main
        .locator("summary")
        .filter({ hasText: "Local · unchecked" })
        .click();
      await app.evaluate(({ dialog }, file) => {
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [file],
        });
        dialog.showMessageBox = async (...args: unknown[]) => {
          const { message, detail = "" } = args.at(
            -1,
          ) as Electron.MessageBoxOptions;
          const allowed =
            detail.startsWith("Read the local model catalog") ||
            detail.startsWith("Check Antigravity CLI") ||
            (detail.includes(file) &&
              (message === "Apply this source edit?" ||
                message === "Restore the original file?" ||
                (message ===
                  "Send one external plan request and run the local team?" &&
                  detail.includes(
                    "External planner · Antigravity / gemini-helium-high",
                  ) &&
                  detail.includes("Coder · Codex / qwen2.5-coder:3b") &&
                  detail.includes("Reviewer · OpenCode / qwen2.5-coder:3b") &&
                  detail.includes("increment(7741)"))));
          return { response: allowed ? 1 : 0, checkboxChecked: false };
        };
      }, file);
      await button("Check models and quota").click();
      await button("Check Codex models").click();
      await button("Check OpenCode models").click();
      await main
        .getByLabel("Preferred model")
        .selectOption({ label: "Codex · " + model });
      await main
        .getByRole("textbox", { name: "Task", exact: true })
        .fill(
          "Fix increment so it adds one to its argument. Keep the existing export.",
        );
      await main.getByLabel("Task output").selectOption("edit");
      await button("Add function check").click();
      await main.getByLabel("Export name").fill("increment");
      await main.getByLabel("Arguments 1").fill("[7741]");
      await main.getByLabel("Expected result 1").fill("7742");
      await button("Choose source and preview").click();
      await main.getByText("Coordinate a team", { exact: true }).press("Enter");
      await main
        .getByLabel("Team lead")
        .selectOption({ label: "External · Antigravity / gemini-helium-high" });
      await main
        .getByLabel("Reviewer")
        .selectOption({ label: "OpenCode / " + model });
      await button("Review team run").click();
      await expect(
        main.getByText(/edit ready|· failed|Permission denied/).first(),
      ).toBeVisible({ timeout: 610000 });
      const t = await page.evaluate(async () =>
        (await window.relay.agentStatus({})).delegation?.tasks.at(-1),
      );
      console.log(
        "Team edit",
        t?.status,
        t?.log,
        t?.coordination?.calls.map((c) => [
          c.stage,
          c.model.provider,
          c.status,
        ]),
        t?.coordination?.feedback,
      );
      expect(t?.edit?.results).toEqual(["passed"]);
      expect(t?.coordination?.verdict).toBe("accepted");
      expect(t?.coordination?.calls.map((c) => c.model.provider)).toEqual(
        expect.arrayContaining(["Antigravity", "Codex", "OpenCode"]),
      );
      expect(await readFile(file, "utf8")).toBe(original);
      await button("Review edit").click();
      await expect(button("Review undo")).toBeVisible();
      expect(await readFile(file, "utf8")).toContain("+");
      await button("Review undo").click();
      await expect(
        main.getByText(/Original restored and verified/),
      ).toBeVisible();
      expect(await readFile(file, "utf8")).toBe(original);
      expect(errors).toEqual([]);
    } finally {
      await app.close();
    }
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});
