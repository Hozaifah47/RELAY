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
import { checkBehavior } from "../../src/core/source-check";
import { launchDesktop } from "./harness";
import { installClis } from "./installed-clis";
import { counterReviewer } from "./counter-reviewer";

import { planInstruction } from "../../src/shared/delegation";
import { counterFault, faultGoal } from "./counter-fault";

const privateRepair = process.env.RELAY_TEST_COUNTER_FAULT === "private";
const seeded = privateRepair || process.env.RELAY_TEST_COUNTER_FAULT === "1";
const mission = process.env.RELAY_TEST_MISSION === "1";
const simulated =
  !seeded &&
  mission &&
  process.env.RELAY_TEST_CLI === "1" &&
  process.env.RELAY_TEST_REPAIR !== "1" &&
  !process.env.RELAY_TEST_REVIEWER &&
  process.env.RELAY_TEST_OLLAMA !== "1";
const model = simulated ? "fixture-coder" : "qwen2.5-coder:3b";
const reviewer = simulated
  ? "fixture-reviewer"
  : process.env.RELAY_TEST_REVIEWER;
const external = !reviewer || process.env.RELAY_TEST_PLANNER_FIXTURE === "1";
const repair = seeded || simulated || process.env.RELAY_TEST_REPAIR === "1";
const goal = seeded
  ? faultGoal
  : repair
    ? "Two-pass counter exercise. Final API for review and repair: export increment(x) returning x + 1 and decrement(x) returning x - 1. Reviewer: report any missing export by name. Repair: implement both exports. Plan one task. First pass (work and combine) must only change the minus sign in the existing function to plus. Do not add any exports until repair."
    : "Fix increment so it adds one to its argument. Keep the existing export.";
const plan = JSON.stringify({
  stage: "plan",
  goal,
  tools: [],
  instructions: planInstruction + " Do not invoke tools.",
});
const title = privateRepair
  ? "private export checks trigger real local repair before model review"
  : seeded
    ? "real local reviewer and coder recover a deliberately removed export"
    : simulated
      ? "repairs a mission edit with installed CLIs and simulated local responses"
      : repair
        ? "repairs an incomplete counter after a real local reviewer requests changes"
        : reviewer
          ? "uses distinct local Codex and OpenCode models for a checked edit and restores the receipt"
          : "checks a team edit with a strict planner fixture, installed CLIs and local Qwen";

async function counterResults(source: string) {
  const results = [];
  for (const [name, delta] of [
    ["increment", 1],
    ["decrement", -1],
  ] as const) {
    const cases = [-5, 0, 19].map((x) => ({
      args: [x],
      expected: x + delta,
    }));
    results.push(
      await checkBehavior(source, { name, cases }, AbortSignal.timeout(5000)),
    );
  }
  return results;
}

test((external ? "Strict planner fixture · " : "") + title, async () => {
  test.skip(
    !simulated && process.env.RELAY_TEST_OLLAMA !== "1",
    "Requires installed CLIs, cc and a local Qwen model",
  );
  test.setTimeout(simulated ? 120000 : 680000);
  if (repair)
    expect(
      reviewer,
      "Set RELAY_TEST_REVIEWER to a second local model",
    ).toBeTruthy();
  if (reviewer) expect(reviewer).not.toBe(model);
  if (!simulated) {
    const available = (await fetch("http://127.0.0.1:11434/api/tags", {
      redirect: "error",
    }).then((r) => r.json())) as {
      models: {
        name: string;
        remote_host?: string;
        remote_model?: string;
        digest: string;
      }[];
    };
    const local = (id: string) => {
      const entry = available.models.find(
        (m) => m.name === id && !m.remote_host && !m.remote_model,
      );
      expect(entry?.digest, "Missing local Ollama model " + id).toBeTruthy();
      return entry!.digest;
    };
    const coderDigest = local(model);
    if (reviewer) expect(local(reviewer)).not.toBe(coderDigest);
  }
  const cache = resolve(".cache");
  await mkdir(cache, { recursive: true });
  const home = await mkdtemp(join(cache, "relay-team-code-"));
  const root = join(home, "project"),
    file = join(root, "counter.js");
  const original = "export const increment = x => x - 1;";
  let fault: Awaited<ReturnType<typeof counterFault>> | undefined;
  let fixture: Awaited<ReturnType<typeof counterReviewer>> | undefined;
  try {
    if (seeded) fault = await counterFault(model, reviewer!);
    if (simulated) fixture = await counterReviewer(model, reviewer!, external);
    await mkdir(root);
    await writeFile(file, original);
    await installClis(home, true);
    if (external) {
      await mkdir(join(home, ".local/bin"), { recursive: true });
      await mkdir(join(home, ".local/share/relay-agy"), {
        recursive: true,
        mode: 0o700,
      });
      execFileSync("cc", [
        "-DSTRICT_CHAT",
        "-DTEAM_PLAN",
        "-DEXPECTED_PLAN=" +
          JSON.stringify(
            JSON.stringify({ event: "user", message: { content: plan } }) +
              "\n",
          ),
        "tests/fixtures/agy.c",
        "-o",
        join(home, ".local/bin/agy"),
      ]);
      await chmod(join(home, ".local/bin/agy"), 0o700);
    }
    const launch = () =>
      launchDesktop(home, root, false, fault?.port ?? fixture?.port ?? 11434);
    let receipt;
    const { app, page, errors } = await launch();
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
      if (reviewer) {
        const limit = page.getByLabel("Limit teams to one active worker");
        await limit.press("Space");
        await expect(limit).toBeChecked();
      }
      await page.keyboard.press("F2");
      await main.getByText("Model gateway · Local only").click();
      await button("Enable external requests").click();
      await main.getByText("Model gateway · External requests enabled").click();
      await main
        .locator("summary")
        .filter({ hasText: "Local · unchecked" })
        .click();
      await app.evaluate(
        (
          { dialog },
          { file, reviewer, model, goal, privateRepair, external, plan },
        ) => {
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
              (external && detail.startsWith("Check Antigravity CLI")) ||
              (detail.includes(file) &&
                (message === "Apply this source edit?" ||
                  message === "Restore the original file?" ||
                  ((!external
                    ? message === "Run this local team once?" &&
                      detail.includes("Lead · Codex / " + model + "\n")
                    : message ===
                        "Send one external plan request and run the local team?" &&
                      detail.includes(
                        "External planner · Antigravity / gemini-helium-high",
                      ) &&
                      detail.includes(
                        "Only this request goes to the planner\n\n" +
                          plan +
                          "\n\nLocal work and review",
                      ) &&
                      detail.includes("Coder · Codex / " + model + "\n")) &&
                    detail.includes(
                      "Reviewer · OpenCode / " + (reviewer || model) + "\n",
                    ) &&
                    detail.includes(goal) &&
                    (!privateRepair ||
                      detail.includes("decrement(8326) expects 8325")) &&
                    detail.includes("increment(7741)"))));
            return { response: allowed ? 1 : 0, checkboxChecked: false };
          };
        },
        { file, reviewer, model, goal, privateRepair, external, plan },
      );
      if (external) await button("Check models and quota").click();
      await button("Check Codex models").click();
      await button("Check OpenCode models").click();
      if (mission) {
        const composer = page.locator("#relay-prompt");
        await composer.fill("/core");
        await composer.press("Enter");
        await expect(
          page.getByLabel("Message RELAY or enter a Mission goal"),
        ).toBeVisible();
        await composer.fill("/mission " + goal);
        await composer.press("Enter");
        await expect(composer).toHaveValue(goal);
      }
      await main
        .getByLabel("Preferred model")
        .selectOption({ label: "Codex · " + model });
      if (!mission)
        await main
          .getByRole("textbox", { name: "Task", exact: true })
          .fill(goal);
      await main.getByLabel("Task output").selectOption("edit");
      await button("Add function check").click();
      await main.getByLabel("Export name").fill("increment");
      await main.getByLabel("Arguments 1").fill("[7741]");
      await main.getByLabel("Expected result 1").fill("7742");
      if (privateRepair) {
        await button("Add case").click();
        await main.getByLabel("Export name 2").fill("decrement");
        await main.getByLabel("Arguments 2").fill("[8326]");
        await main.getByLabel("Expected result 2").fill("8325");
      }
      await button("Choose source and preview").click();
      await expect(
        main.getByText("Coordinate a team", { exact: true }),
      ).toBeVisible();
      const preview = await page.evaluate(async () =>
        (await window.relay.agentStatus({})).delegation?.tasks.at(-1),
      );
      if (mission) expect(preview?.missionId).toBeTruthy();
      await main.getByText("Coordinate a team", { exact: true }).press("Enter");
      if (external)
        await main.getByLabel("Team lead").selectOption({
          label: "External · Antigravity / gemini-helium-high",
        });
      await main
        .getByLabel("Reviewer")
        .selectOption({ label: "OpenCode / " + (reviewer || model) });
      await button(external ? "Review team run" : "Run local team").click();
      const currentTask = () =>
        page.evaluate(async () =>
          (await window.relay.agentStatus({})).delegation?.tasks.at(-1),
        );
      if (repair) {
        await expect
          .poll(
            async () => {
              const task = await currentTask();
              return (
                task?.coordination?.verdict === "changes requested" ||
                (!!task && !["running", "preview"].includes(task.status))
              );
            },
            { timeout: 610000, intervals: [250] },
          )
          .toBe(true);
        const task = await currentTask();
        const team = task?.coordination;
        console.log("First review", team?.verdict, team?.feedback);
        if (team?.verdict === "accepted" && task?.output)
          console.log(
            "Immediate approval checks",
            await counterResults(task.output),
          );
        if (seeded) expect(fault?.injected()).toBe(true);
        expect(team?.verdict).toBe("changes requested");
        if (privateRepair) {
          expect(task?.log).toContain("Local function check failed.");
          expect(team?.feedback).toMatch(/private function check failed/i);
          expect(team?.calls.some((c) => c.stage === "review")).toBe(false);
        } else {
          expect(team?.feedback).toMatch(/decrement/i);
          if (seeded) {
            expect(team?.feedback).toMatch(/missing export[: ]+decrement\b/i);
            expect(team?.feedback).not.toMatch(
              /missing (?:export[: ]+(?:for )?)?(?:function )?[`"']?increment\b/i,
            );
          }
        }
        expect(task?.output).toBe("");
        expect(await readFile(file, "utf8")).toBe(original);
        expect(await button("Review edit").isVisible()).toBe(false);
        fixture?.release();
      }
      await expect(
        main.getByText(/edit ready|· failed|Permission denied/).first(),
      ).toBeVisible({ timeout: 610000 });
      const t = await currentTask();
      console.log(
        "Team edit",
        t?.status,
        t?.log,
        t?.coordination?.calls.map((c) => [
          c.stage,
          c.model.provider,
          c.model.id,
          c.status,
        ]),
        t?.coordination?.feedback,
      );
      expect(await readFile(file, "utf8")).toBe(original);
      if (t?.status === "failed") {
        expect(t.output).toBe("");
        expect(await button("Review edit").isVisible()).toBe(false);
      }
      if (mission) {
        expect(t?.missionId).toBe(preview?.missionId);
        const chats = await page.evaluate(
          async () => (await window.relay.agentStatus({})).delegation?.missions,
        );
        expect(chats).toMatchObject([
          {
            id: t!.missionId,
            turns: [{ id: t!.id, goal, status: "completed" }],
          },
        ]);
        expect(chats![0].turns[0].answer).toBeUndefined();
      }
      expect(t?.edit?.results).toEqual(
        privateRepair ? ["passed", "passed"] : ["passed"],
      );
      expect(t?.coordination?.verdict).toBe("accepted");
      const calls = t!.coordination!.calls;
      const coder = { provider: "Codex", id: model };
      const peer = { provider: "OpenCode", id: reviewer || model };
      expect(calls[0]).toMatchObject({
        stage: "plan",
        status: "completed",
        model: !external
          ? coder
          : { provider: "Antigravity", id: "gemini-helium-high" },
      });
      expect(calls.filter((c) => c.stage === "plan")).toHaveLength(1);
      expect(calls.some((c) => c.stage === "work")).toBe(true);
      expect(calls.some((c) => c.stage === "combine")).toBe(true);
      expect(calls.at(-1)).toMatchObject({ stage: "review", model: peer });
      if (repair) {
        const revisions = calls.filter((c) => c.stage === "repair");
        expect([1, 2]).toContain(revisions.length);
        expect(t!.coordination!.repairs).toBe(revisions.length);
        const stages = calls.map((c) => c.stage);
        expect(stages.slice(stages.indexOf("combine"))).toEqual([
          "combine",
          ...(privateRepair ? [] : ["review"]),
          ...revisions.flatMap(() => ["repair", "review"]),
        ]);
        expect(await counterResults(t!.output)).toEqual([
          ["passed", "passed", "passed"],
          ["passed", "passed", "passed"],
        ]);
      }
      if (simulated && external) {
        expect(calls.filter((c) => c.stage === "work")).toMatchObject([
          { model: coder, status: "completed" },
          { model: peer, status: "failed" },
          { model: coder, status: "completed" },
        ]);
        expect(t!.coordination!.steps[1].model).toEqual(coder);
      }
      for (const call of calls.slice(1)) {
        if (simulated && external && call === calls[2]) continue;
        expect(call.status).toBe("completed");
        if (call.stage === "work")
          expect([coder, peer]).toContainEqual(call.model);
        else expect(call.model).toEqual(call.stage === "review" ? peer : coder);
      }
      expect(await readFile(file, "utf8")).toBe(original);
      if (mission) {
        const composer = page.locator("#relay-prompt");
        const draft = "Keep this follow-up for later";
        await composer.fill(draft);
        await button("Relay home").click();
        await button("Review mission").press("Enter");
        const target = main.getByRole("heading", {
          name: "Edit awaiting review",
        });
        await expect(target).toBeFocused();
        await expect(target).toBeInViewport({ ratio: 1 });
        await expect(composer).toHaveValue(draft);
        await button("All missions").click();
        await button("1 pending review").press("Enter");
        await expect(target).toBeFocused();
        await expect(composer).toHaveValue(draft);
        await target.press("Enter");
        if (simulated) {
          await composer.press("Enter");
          await expect(button("Next review · 1/2")).toBeVisible();
          await button("All missions").click();
          await button("2 pending reviews").press("Enter");
          const request = main.getByRole("heading", {
            name: "Request awaiting review",
          });
          await expect(request).toBeFocused();
          await button("Next review · 1/2").press("Enter");
          await expect(target).toBeFocused();
          await expect(target).toBeInViewport({ ratio: 1 });
          await button("Next review · 2/2").press("Enter");
          await expect(request).toBeFocused();
          await main
            .getByRole("region", { name: /preview/ })
            .getByRole("button", { name: "Dismiss task" })
            .click();
          await expect(request).toHaveCount(0);
          await expect(target).toBeVisible();
        }
        await expect(button("Review edit")).toBeVisible();
        expect(await readFile(file, "utf8")).toBe(original);
      }
      await button("Review edit").click();
      await expect(button("Review undo")).toBeVisible();
      expect(await readFile(file, "utf8")).toBe(t!.output);
      await button("Review undo").click();
      await expect(
        main.getByText(/Original restored and verified/),
      ).toBeVisible();
      expect(await readFile(file, "utf8")).toBe(original);
      expect(errors).toEqual([]);
      receipt = await page.evaluate(
        async () => (await window.relay.agentStatus({})).delegation?.history[0],
      );
      expect(receipt).toMatchObject({
        id: t!.id,
        outcome: "completed",
        coordination: { calls, verdict: "accepted" },
      });
      expect(JSON.stringify(receipt)).not.toMatch(
        /"args"|"expected"|increment\(7741\)|export const|Fix increment|decrement|counter module/i,
      );
    } finally {
      await app.close();
    }
    const reopened = await launch();
    try {
      const state = await reopened.page.evaluate(
        async () => (await window.relay.agentStatus({})).delegation,
      );
      expect(state?.tasks).toEqual([]);
      expect(state?.history).toEqual([receipt]);
      expect(await readFile(file, "utf8")).toBe(original);
      expect(reopened.errors).toEqual([]);
    } finally {
      await reopened.app.close();
    }
  } finally {
    fault?.close();
    fixture?.close();
    await rm(home, { recursive: true, force: true });
  }
});
