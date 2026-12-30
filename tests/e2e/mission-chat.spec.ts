import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdir, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchDesktop } from "./harness";

test("mission chat runs only after review, follows up privately and survives restart", async ({}, info) => {
  const home = await mkdtemp(join(tmpdir(), "relay-mission-"));
  const requests: string[] = [];
  let releaseReply!: () => void;
  const firstReply = new Promise<void>((resolve) => {
    releaseReply = resolve;
  });
  const server = createServer(async (req, res) => {
    if (req.method === "GET" && req.url === "/v1/models")
      return res.end(JSON.stringify({ data: [{ id: "local-coder" }] }));
    if (req.method !== "POST" || req.url !== "/v1/chat/completions")
      return res.writeHead(403).end();
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push(body);
    if (requests.length === 3 || requests.length === 4)
      return res.writeHead(400).end();
    if (requests.length === 1) await firstReply;
    const content =
      requests.length === 1
        ? "Check the input and return an empty list."
        : "Return [] if the input is empty.";
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.end(
      "data: " +
        JSON.stringify({
          choices: [{ delta: { content }, finish_reason: "stop" }],
        }) +
        "\n\ndata: [DONE]\n\n",
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const addr = server.address();
  if (!addr || typeof addr === "string") throw Error();
  const launch = () => launchDesktop(home, home, false, addr.port);
  let desk = await launch();
  try {
    const button = (name: string) =>
      desk.page.getByRole("button", { name, exact: true }).first();
    const input = desk.page.locator("#relay-prompt");
    const goal = "Fix the empty list case";
    await input.fill("Earlier private conversation");
    await input.press("Enter");
    await expect(
      desk.page.getByText("Earlier private conversation", { exact: true }),
    ).toBeVisible();
    await input.fill(goal);
    await expect(button("Chat instead")).toBeVisible();
    await input.press("Enter");
    await expect(desk.page.getByRole("heading", { name: goal })).toBeVisible();
    const enableGateway = async () => {
      await button("Open model gateway").click();
      await desk.page.getByText("Model gateway · Local only").click();
      await button("Enable external requests").click();
      await button("Missions").click();
      await desk.page.getByRole("button", { name: new RegExp(goal) }).click();
    };
    await enableGateway();
    const consent = (response: number) =>
      desk.app.evaluate(({ dialog }, response) => {
        dialog.showMessageBox = async () => ({
          response,
          checkboxChecked: false,
        });
      }, response);
    await consent(1);
    await button("Check Local models").click();
    await expect(button("Preview agent task")).toBeEnabled();
    await expect(input).toHaveValue(goal);
    await input.press("Enter");
    await expect(button("Review send")).toBeVisible();
    await consent(0);
    await button("Review send").click();
    await expect(
      desk.page.getByText(/Permission denied/).first(),
    ).toBeVisible();
    expect(requests).toHaveLength(0);
    await consent(1);
    await button("Review send").click();
    await expect.poll(() => requests.length).toBe(1);
    await button("Relay home").click();
    await input.fill("Keep this personal draft");
    await expect(button("Open mission")).toHaveCount(0);
    releaseReply();
    await expect(button("Open mission")).toBeVisible();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("Keep this personal draft");
    await expect(
      desk.page.getByText("Check the input and return an empty list.", {
        exact: true,
      }),
    ).toHaveCount(0);
    await button("Dismiss mission notice").click();
    await expect(button("Open mission")).toHaveCount(0);
    await desk.page.getByRole("button", { name: new RegExp(goal) }).click();
    await expect(
      desk.page.getByText("Check the input and return an empty list.", {
        exact: true,
      }),
    ).toBeVisible();
    await input.fill("Make that shorter");
    await input.press("Enter");
    await expect(button("Review send")).toBeVisible();
    expect(requests).toHaveLength(1);
    await button("Review send").click();
    const answer = "Return [] if the input is empty.";
    await expect(desk.page.getByText(answer, { exact: true })).toBeVisible();
    expect(requests).toHaveLength(2);
    expect(requests[1]).toContain("previousAnswer");
    expect(requests.join(" ")).not.toContain("Earlier private conversation");
    for (const width of [1366, 360]) {
      await desk.app.evaluate(
        ({ BrowserWindow }, width) =>
          BrowserWindow.getAllWindows()[0].setContentSize(width, 768),
        width,
      );
      await expect.poll(() => desk.page.evaluate(() => innerWidth)).toBe(width);
      await desk.page
        .getByText(answer, { exact: true })
        .scrollIntoViewIfNeeded();
      expect(
        await desk.page
          .locator("main")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      ).toBe(true);
      await desk.page.screenshot({
        path: info.outputPath("mission-" + width + ".png"),
      });
    }
    expect(desk.errors).toEqual([]);
    await desk.app.close();
    desk = await launch();
    await expect(button("Open mission")).toBeVisible();
    const personal = await desk.page.evaluate(
      async () => (await window.relay.agentStatus({})).conversation?.turns,
    );
    expect(personal).toHaveLength(1);
    expect(JSON.stringify(personal)).not.toContain(answer);
    for (const width of [1366, 1024, 360]) {
      await desk.app.evaluate(
        ({ BrowserWindow }, w) =>
          BrowserWindow.getAllWindows()[0].setContentSize(
            w,
            w === 1366 ? 768 : 700,
          ),
        width,
      );
      await expect.poll(() => desk.page.evaluate(() => innerWidth)).toBe(width);
      await expect(button("Open mission")).toBeInViewport({ ratio: 1 });
      await expect(button("Dismiss mission notice")).toBeInViewport({
        ratio: 1,
      });
      await desk.page.screenshot({
        path: info.outputPath("notice-" + width + ".png"),
      });
    }
    await button("Open mission").press("Enter");
    await expect(desk.page.getByText(answer, { exact: true })).toBeVisible();
    await button("Relay home").click();
    await expect(button("Open mission")).toHaveCount(0);
    await desk.page.getByRole("button", { name: new RegExp(goal) }).click();
    await expect(desk.page.getByText(answer, { exact: true })).toBeVisible();
    const retry = "Check the empty input again";
    const composer = desk.page.locator("#relay-prompt");
    await enableGateway();
    await consent(1);
    await button("Check Local models").click();
    await composer.fill(retry);
    await expect(button("Preview agent task")).toBeEnabled();
    await composer.press("Enter");
    await button("Review send").click();
    await expect(button("Restore draft")).toBeDisabled();
    await button("Relay home").click();
    await button("Review mission").click();
    await expect(button("Restore draft")).toBeDisabled();
    await composer.fill("My current draft");
    await expect(button("Restore draft")).toHaveCount(0);
    await composer.fill("");
    await desk.page.getByLabel("I checked the previous run").check();
    for (const width of [1366, 1024, 360]) {
      await desk.app.evaluate(
        ({ BrowserWindow }, w) =>
          BrowserWindow.getAllWindows()[0].setContentSize(
            w,
            w === 1366 ? 768 : 700,
          ),
        width,
      );
      await expect.poll(() => desk.page.evaluate(() => innerWidth)).toBe(width);
      await button("Restore draft").scrollIntoViewIfNeeded();
      await expect(button("Restore draft")).toBeInViewport({ ratio: 1 });
      expect(
        await desk.page
          .locator("main")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      ).toBe(true);
      await desk.page.screenshot({
        path: info.outputPath("recovery-" + width + ".png"),
      });
    }
    await button("Restore draft").press("Enter");
    await expect(composer).toHaveValue(retry);
    await expect(composer).toBeFocused();
    expect(requests).toHaveLength(3);
    await expect(button("Review send")).toHaveCount(0);
    await expect(button("Preview agent task")).toHaveCount(0);
    await expect(
      desk.page.getByText(/Local\s+· no models available/),
    ).toBeVisible();
    await button("Check Local models").press("Enter");
    await expect(button("Preview agent task")).toBeEnabled();
    await expect(composer).toHaveValue(retry);
    expect(requests).toHaveLength(3);
    await composer.press("Enter");
    await expect(button("Review send")).toBeVisible();
    expect(requests).toHaveLength(3);
    await button("Forget chat").click();
    await button("Forget this mission chat").click();
    await expect(
      desk.page.getByRole("heading", { name: "Missions", exact: true }),
    ).toBeVisible();
    expect(requests).toHaveLength(3);

    const prepare = async (title: string) => {
      await button("Relay home").click();
      await composer.fill("/mission " + title);
      await composer.press("Enter");
      await expect(
        desk.page.getByRole("heading", { name: title }),
      ).toBeVisible();
      if (requests.length === 4) await button("Check Local models").click();
      await expect(button("Preview agent task")).toBeEnabled();
      await composer.press("Enter");
      await expect(button("Review send")).toBeVisible();
    };
    await prepare("Inspect the parser");
    await button("Review send").click();
    await expect(button("Restore draft")).toBeDisabled();
    await prepare("Check the formatter");
    await button("Relay home").click();
    const inbox = button("Mission inbox · 2");
    await inbox.press("Enter");
    const panel = desk.page.getByRole("dialog", { name: "Mission inbox" });
    const rows = panel.getByRole("article");
    await expect(rows.first()).toContainText("Inspect the parser");
    await expect(rows.last()).toContainText("Request awaiting review");
    await desk.page.keyboard.press("Escape");
    await expect(inbox).toBeFocused();
    await inbox.click();
    await rows.last().getByRole("button", { name: "Review mission" }).click();
    const request = desk.page.getByRole("heading", {
      name: "Request awaiting review",
    });
    await expect(request).toBeFocused();
    await request.press("Enter");
    await expect(button("Review send")).toBeVisible();
    for (const width of [1366, 1024, 360]) {
      await desk.app.evaluate(
        ({ BrowserWindow }, width) =>
          BrowserWindow.getAllWindows()[0].setContentSize(width, 700),
        width,
      );
      await expect.poll(() => desk.page.evaluate(() => innerWidth)).toBe(width);
      await button("Relay home").click();
      await inbox.press("Enter");
      await rows
        .last()
        .getByRole("button", { name: "Review mission" })
        .press("Enter");
      await expect(request).toBeFocused();
      await expect(request).toBeInViewport({ ratio: 1 });
      await desk.page.screenshot({
        path: info.outputPath("review-" + width + ".png"),
      });
    }
    expect(requests).toHaveLength(4);
    await button("Review send").click();
    await expect(desk.page.getByText(answer, { exact: true })).toBeVisible();
    await button("Relay home").click();
    await inbox.click();
    await expect(rows.first()).toContainText("Run failed");
    await expect(rows.last()).toContainText("Result ready");
    for (const width of [1366, 1024, 360]) {
      await desk.app.evaluate(
        ({ BrowserWindow }, width) =>
          BrowserWindow.getAllWindows()[0].setContentSize(width, 700),
        width,
      );
      await expect.poll(() => desk.page.evaluate(() => innerWidth)).toBe(width);
      expect(
        await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      ).toBe(true);
      await expect(
        rows.last().getByRole("button", { name: "Dismiss notice" }),
      ).toBeInViewport({ ratio: 1 });
      await desk.page.screenshot({
        path: info.outputPath("inbox-" + width + ".png"),
      });
    }
    await rows.last().getByRole("button", { name: "Dismiss notice" }).click();
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("Inspect the parser");
    await rows
      .first()
      .getByRole("button", { name: "Review mission" })
      .press("Enter");
    await expect(button("Restore draft")).toBeDisabled();
    await button("Relay home").click();
    await expect(button("Review mission")).toHaveCount(0);
    expect(requests).toHaveLength(5);
    expect(desk.errors).toEqual([]);
  } finally {
    releaseReply();
    await desk.app.close();
    server.close();
    await rm(home, { recursive: true, force: true });
  }
});

test("Missions keeps a staged file pending until its exact contents are approved", async ({}, info) => {
  const home = await mkdtemp(join(tmpdir(), "relay-list-"));
  const root = join(home, "notes");
  const content = "# Parser notes\n\nKeep empty lists intact.";
  let sends = 0;
  const server = createServer((req, res) => {
    if (req.method === "GET" && req.url === "/v1/models")
      return res.end(JSON.stringify({ data: [{ id: "local-writer" }] }));
    if (req.method !== "POST" || req.url !== "/v1/chat/completions")
      return res.writeHead(403).end();
    req.resume();
    sends++;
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
    await mkdir(root);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const addr = server.address();
    if (!addr || typeof addr === "string") throw Error();
    const { app, page, errors } = await launchDesktop(
      home,
      root,
      false,
      addr.port,
    );
    try {
      page.setDefaultTimeout(7000);
      const button = (name: string) =>
        page.getByRole("button", { name, exact: true }).first();
      const input = page.locator("#relay-prompt");
      const title = "Summarize the parser changes for the next release";
      await button("New mission").click();
      await button("Choose folder").click();
      await expect(button("notes")).toBeVisible();
      await button("Relay home").click();
      await input.fill("/mission " + title);
      await input.press("Enter");
      await button("Open model gateway").click();
      await page.getByText("Model gateway · Local only").click();
      await button("Enable external requests").click();
      await button("Missions").click();
      const list = page.getByRole("region", { name: "Mission chats" });
      const chat = list.getByRole("button", { name: new RegExp(title) });
      const pending = list.getByRole("button", {
        name: "1 pending review",
        exact: true,
      });
      await chat.click();
      await app.evaluate(
        ({ dialog }, { root, content }) => {
          let declined = false;
          dialog.showMessageBox = async (
            _w,
            o?: Electron.MessageBoxOptions,
          ) => {
            const detail = o?.detail ?? "";
            let allow =
              detail.startsWith(
                "Check the model catalog at http://127.0.0.1:",
              ) || detail.startsWith("Stage a Markdown draft");
            if (
              o?.message === "Create the reviewed file?" &&
              detail.includes(root + "/relay-") &&
              detail.endsWith(content)
            ) {
              allow = declined;
              declined = true;
            }
            return { response: allow ? 1 : 0, checkboxChecked: false };
          };
        },
        { root, content },
      );
      await button("Check Local models").click();
      await page.getByLabel("Task output").selectOption("review");
      await input.press("Enter");
      await button("Review send").click();
      await expect(button("Review file")).toBeVisible();
      const draft = "Keep my next question";
      await input.fill(draft);
      await button("All missions").click();
      await expect(pending).toHaveAccessibleDescription(title);
      await chat.press("Enter");
      await expect(input).toBeFocused();
      await expect(input).toHaveValue(draft);
      await button("All missions").click();
      for (const width of [1366, 1024, 360]) {
        await app.evaluate(
          ({ BrowserWindow }, w) =>
            BrowserWindow.getAllWindows()[0].setContentSize(w, 768),
          width,
        );
        await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
        await chat.focus();
        await page.keyboard.press("Tab");
        await expect(pending).toBeFocused();
        await expect(pending).toBeInViewport({ ratio: 1 });
        expect(
          await list.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        ).toBe(true);
        await page.screenshot({
          path: info.outputPath("list-" + width + ".png"),
        });
      }
      const heading = page.getByRole("heading", {
        name: "File awaiting review",
      });
      await pending.press("Enter");
      await expect(heading).toBeFocused();
      await expect(heading).toBeInViewport({ ratio: 1 });
      await expect(input).toHaveValue(draft);
      expect(await readdir(root)).toEqual([]);
      await button("Review file").click();
      await expect(page.getByText(/Permission denied/).first()).toBeVisible();
      expect(await readdir(root)).toEqual([]);
      await button("All missions").click();
      await pending.click();
      await expect(heading).toBeFocused();
      await button("Review file").click();
      await expect(
        page.getByText(/New file created and verified/).first(),
      ).toBeVisible();
      const files = await readdir(root);
      expect(files).toHaveLength(1);
      expect(await readFile(join(root, files[0]), "utf8")).toBe(content);
      await button("All missions").click();
      await expect(chat).toBeVisible();
      await expect(pending).toHaveCount(0);
      expect(sends).toBe(1);
      expect(errors).toEqual([]);
    } finally {
      await app.close();
    }
  } finally {
    server.close();
    await rm(home, { recursive: true, force: true });
  }
});
