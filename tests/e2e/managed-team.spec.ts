import { once } from "node:events";
import { createServer } from "node:http";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { test, expect } from "@playwright/test";
import { launchDesktop } from "./harness";
import { installClis } from "./installed-clis";

test("coordinates installed Codex and OpenCode with one local team approval", async ({}, info) => {
  test.skip(
    process.env.RELAY_TEST_CLI !== "1",
    "Requires both installed CLIs and Bubblewrap",
  );
  test.setTimeout(120000);
  const cache = resolve(".cache");
  await mkdir(cache, { recursive: true });
  const home = await mkdtemp(join(cache, "relay-managed-"));
  const requests: string[] = [];
  const serial = process.env.RELAY_TEST_SERIAL_QUEUE === "1";
  const manual = serial || process.env.RELAY_TEST_MANUAL_QUEUE === "1";
  let finishContent!: () => void;
  const paused = new Promise<void>((resolve) => {
    finishContent = resolve;
  });
  let releaseLayout!: () => void, releaseContent!: () => void;
  const layoutStarted = new Promise<void>((resolve) => {
    releaseContent = resolve;
  });
  const labelsStarted = new Promise<void>((resolve) => {
    releaseLayout = resolve;
  });
  const server = createServer(async (req, res) => {
    if (req.headers.authorization) return res.writeHead(403).end();
    if (req.url === "/v1/models" && req.method === "GET")
      return res.end(
        JSON.stringify({ data: [{ id: "worker-a" }, { id: "worker-b" }] }),
      );
    if (req.url !== "/v1/chat/completions" || req.method !== "POST")
      return res.writeHead(404).end();
    let body = "";
    for await (const chunk of req) body += chunk;
    if (body.includes("private brainstorming note"))
      return res.writeHead(403).end();
    const { model, messages } = JSON.parse(body);
    const input = JSON.parse(messages[0].content);
    const { stage, assignment, answer } = input;
    requests.push(stage + " " + model);
    // Keep the first worker busy. Content must unblock Labels without waiting for Layout.
    if (assignment === "Propose the layout") {
      releaseContent();
      // A real resource throttle must fail the overlap assertion without hanging the fixture.
      const timer = setTimeout(releaseLayout, 15000);
      try {
        await labelsStarted;
      } finally {
        clearTimeout(timer);
      }
    }
    if (assignment === "Draft the content") {
      await layoutStarted;
      if (manual) await paused;
    }
    if (assignment === "Review labels") releaseLayout();
    const content =
      stage === "plan"
        ? JSON.stringify({
            tasks: [
              {
                id: "Layout",
                needs: [],
                text: "Propose the layout",
                role: "light",
              },
              {
                id: "Content",
                needs: [],
                text: "Draft the content",
                role: "light",
              },
              {
                id: "Labels",
                needs: ["Content"],
                text: "Review labels",
                role: "light",
              },
            ],
          })
        : stage === "work"
          ? assignment === "Review labels"
            ? input.prerequisites[0]?.result + " with labels"
            : assignment + " done"
          : stage === "combine"
            ? input.contributions[2].result
            : stage === "review"
              ? JSON.stringify({
                  defects:
                    answer === "Revised outline"
                      ? []
                      : ["Mention the keyboard controls"],
                })
              : stage === "repair" &&
                  input.feedback === "Mention the keyboard controls"
                ? "Revised outline"
                : "";
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.end(
      "data: " +
        JSON.stringify({
          choices: [{ delta: { content }, finish_reason: "stop" }],
        }) +
        "\n\ndata: [DONE]\n\n",
    );
  });
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const addr = server.address();
    if (!addr || typeof addr === "string") throw Error();
    await installClis(home, true);
    const { app, page, errors } = await launchDesktop(
      home,
      home,
      false,
      addr.port,
    );
    try {
      const main = page.locator("main");
      const click = (name: string) =>
        page.getByRole("button", { name, exact: true }).first().click();
      await click("Settings");
      await page.getByLabel(/Execution mode/).selectOption("Autopilot");
      await expect(page.getByLabel("Current execution mode")).toHaveText(
        "Autopilot",
      );
      await page.keyboard.press("F2");
      await main.getByText("Model gateway · Local only").click();
      await click("Enable external requests");
      await main.getByText("Model gateway · External requests enabled").click();
      await main
        .locator("summary")
        .filter({ hasText: "Local · unchecked" })
        .click();
      await app.evaluate(({ dialog }) => {
        let first = true;
        dialog.showMessageBox = async (...args: unknown[]) => {
          const { detail = "", message } = args.at(
            -1,
          ) as Electron.MessageBoxOptions;
          let accept = detail.startsWith("Read the local model catalog");
          if (
            message === "Run this local team once?" &&
            detail.includes("Lead · Codex / worker-a") &&
            detail.includes("Reviewer · OpenCode / worker-b") &&
            detail.includes("Prepare a site outline") &&
            detail.includes("11 calls")
          ) {
            accept = !first;
            first = false;
          }
          return { response: accept ? 1 : 0, checkboxChecked: false };
        };
      });
      await click("Check Codex models");
      await click("Check OpenCode models");
      const composer = page.locator("#relay-prompt");
      await composer.fill("/core");
      await composer.press("Enter");
      await expect(
        page.getByLabel("Message RELAY or enter a Mission goal"),
      ).toBeVisible();
      const natural = process.env.RELAY_TEST_MISSION === "1";
      if (natural) {
        const privateNote =
          "Ask the team to keep my private brainstorming note";
        await composer.fill(privateNote);
        await click("Chat instead");
        await composer.press("Enter");
        await expect(
          main.getByText(privateNote, { exact: true }),
        ).toBeVisible();
        await expect(composer).toHaveValue("");
        expect(
          (
            await page.evaluate(
              async () => (await window.relay.agentStatus({})).delegation,
            )
          )?.missions,
        ).toEqual([]);
      }
      await composer.fill(
        natural
          ? "Ask the team to Prepare a site outline"
          : "/team Prepare a site outline",
      );
      if (natural)
        await expect(
          page.getByRole("button", { name: "Chat instead" }),
        ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Preview team", exact: true }),
      ).toBeVisible();
      await composer.press("Enter");
      await expect(
        main.getByRole("heading", { name: "Prepare a site outline" }),
      ).toBeVisible();
      await expect(composer).toHaveValue("");
      const teamButton = page.getByRole("button", {
        name: "Preview team",
        exact: true,
      });
      await composer.fill("Draft while waiting");
      await expect(teamButton).toBeDisabled();
      await composer.fill("");
      await expect(teamButton).toHaveCount(0);
      expect(requests).toHaveLength(0);
      await main
        .getByLabel("Reviewer")
        .selectOption({ label: "OpenCode / worker-b" });
      await expect(main.getByText(/two assignments in parallel/)).toBeVisible();
      await click("Run local team");
      await expect(page.getByText(/Permission denied/).first()).toBeVisible();
      expect(requests).toHaveLength(0);
      if (manual) {
        await main.getByLabel("Assignment mode").selectOption("manual");
        const preference = main.getByLabel("Worker selection");
        await preference.selectOption("min-resource");
        await expect(preference).toHaveValue("min-resource");
        await preference.selectOption("balanced");
      }
      await click("Run local team");
      if (manual) {
        await expect(main.getByText(/Queue paused/)).toBeVisible({
          timeout: 20000,
        });
        expect(requests).toHaveLength(1);
        await main.getByLabel("Assign Labels").selectOption("reviewer");
        const limit = main
          .getByRole("region", { name: "Assignment queue" })
          .getByRole("combobox", { name: "Worker limit" });
        await limit.selectOption("1");
        await expect(limit).toHaveValue("1");
        if (serial) {
          await main.getByLabel("Assign Content").selectOption("reviewer");
          await expect(main.getByText("Current capacity · 1")).toBeVisible();
        } else {
          await limit.selectOption("2");
          await expect(limit).toHaveValue("2");
        }
        await click("Resume queue");
        await expect
          .poll(() => requests.length, { timeout: 12000 })
          .toBe(serial ? 2 : 3);
        await click("Pause queue");
        await expect(
          main.getByText(/New assignments are on hold/),
        ).toBeVisible();
        if (serial) releaseLayout();
        finishContent();
        await expect(
          main.getByText(/1 of 3 assignments complete/),
        ).toBeVisible();
        expect(requests).toHaveLength(serial ? 2 : 3);
        await click("Resume queue");
      }
      await expect(
        main.getByText("Revised outline", { exact: true }),
      ).toBeVisible({ timeout: 75000 });
      const calls = await page.evaluate(
        async () =>
          (await window.relay.agentStatus({})).delegation?.history[0]
            ?.coordination?.calls,
      );
      expect(calls).toHaveLength(8);
      expect(new Set(calls!.map((c) => c.sessionId)).size).toBe(8);
      for (const call of calls!)
        expect(call.sessionId).toMatch(
          call.model.provider === "Codex" ? /^[a-f0-9-]{36}$/ : /^ses_/,
        );
      const [layout, content, labels] = calls!.filter(
        (c) => c.stage === "work",
      );
      expect(labels.started).toBeGreaterThanOrEqual(content.finished!);
      if (serial) {
        expect(content.started).toBeGreaterThanOrEqual(layout.finished!);
      } else {
        expect(Math.max(layout.started, content.started)).toBeLessThan(
          Math.min(layout.finished!, content.finished!),
        );
        expect(labels.started).toBeLessThan(layout.finished!);
      }
      expect(requests.slice(1, 3).sort()).toEqual([
        "work worker-a",
        "work worker-b",
      ]);
      expect(requests.slice(3)).toEqual([
        "work worker-b",
        "combine worker-a",
        "review worker-b",
        "repair worker-a",
        "review worker-b",
      ]);
      await main.getByText(/Labels · OpenCode/).press("Enter");
      await expect(
        main.getByText("Draft the content done with labels", { exact: true }),
      ).toBeVisible();
      const followUp = "Check the outline for missing sections";
      await composer.fill(natural ? followUp : "/team " + followUp);
      for (const width of [1366, 1024, 360]) {
        await app.evaluate(
          ({ BrowserWindow }, w) =>
            BrowserWindow.getAllWindows()[0].setContentSize(
              w,
              w === 1366 ? 768 : 700,
            ),
          width,
        );
        await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
        await main.getByText(/Labels · OpenCode/).scrollIntoViewIfNeeded();
        expect(
          await main.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        ).toBe(true);
        await expect(teamButton).toBeInViewport({ ratio: 1 });
        await page.screenshot({
          path: info.outputPath("team-" + width + ".png"),
        });
      }
      {
        if (natural) {
          await composer.press("Tab");
          await expect(teamButton).toBeFocused();
          await teamButton.press("Enter");
        } else await composer.press("Enter");
        await expect(composer).toHaveValue("");
        await expect(
          page.getByRole("button", { name: "Run local team" }),
        ).toBeVisible();
        const state = await page.evaluate(
          async () => (await window.relay.agentStatus({})).delegation,
        );
        expect(state?.missions).toHaveLength(1);
        const preview = state?.tasks.at(-1);
        expect(preview).toMatchObject({
          missionId: state?.missions?.[0].id,
          teamOnly: true,
          status: "preview",
        });
        expect(JSON.parse(preview!.wire!).context.previousAnswer).toBe(
          "Revised outline",
        );
        expect(requests).toHaveLength(8);
        await click("Relay home");
        await main
          .getByRole("button", { name: /Mission .*Prepare a site outline/ })
          .click();
        await expect(
          main.getByText("Revised outline", { exact: true }),
        ).toBeVisible();
        await page.keyboard.press("F2");
        await expect(
          main.getByText("Recent tasks · 1", { exact: true }),
        ).toBeVisible();
      }
      await main.getByText("Recent tasks · 1", { exact: true }).press("Enter");
      await main
        .locator("article summary")
        .filter({ hasText: "8 calls" })
        .press("Enter");
      await expect(main.getByText(/8\. review · OpenCode/)).toBeVisible();
      expect(errors).toEqual([]);
    } finally {
      await app.close();
    }
    const reopened = await launchDesktop(home, home, false, addr.port);
    try {
      await reopened.page
        .getByRole("button", { name: "Missions", exact: true })
        .first()
        .click();
      await reopened.page
        .getByRole("button", { name: /Prepare a site outline/ })
        .click();
      await expect(
        reopened.page.getByText("Revised outline", { exact: true }),
      ).toBeVisible();
      const saved = await reopened.page.evaluate(
        async () => (await window.relay.agentStatus({})).delegation,
      );
      expect(saved?.missions).toHaveLength(1);
      expect(saved?.missions?.[0].turns).toHaveLength(1);
      expect(saved?.tasks).toHaveLength(0);
      expect(requests).toHaveLength(8);
      expect(reopened.errors).toEqual([]);
    } finally {
      await reopened.app.close();
    }
  } finally {
    finishContent();
    releaseContent();
    releaseLayout();
    server.close();
    server.closeAllConnections();
    await rm(home, { recursive: true, force: true });
  }
});
