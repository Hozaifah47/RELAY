import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchDesktop } from "./harness";

test("a chat task stays private while editing, checking models and changing workspace", async ({}, info) => {
  const home = await mkdtemp(join(tmpdir(), "relay-draft-"));
  const root = join(home, "notes");
  const posts: string[] = [];
  const server = createServer(async (req, res) => {
    if (req.method === "GET" && req.url === "/v1/models")
      return res.end(JSON.stringify({ data: [{ id: "local-test" }] }));
    posts.push(req.url ?? "unknown");
    res.writeHead(403).end();
  });
  try {
    await mkdir(root);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw Error();
    const { app, page, errors } = await launchDesktop(
      home,
      root,
      false,
      address.port,
    );
    try {
      const main = page.locator("main");
      const button = (name: string) =>
        page.getByRole("button", { name, exact: true }).first();
      const input = page.locator("#relay-prompt");
      const editor = main.getByLabel("Task from chat");
      const question = "Prepare a weekend checklist";
      const edited = "List the equipment for a short hike";
      for (const text of ["Private earlier message", question]) {
        await input.fill(text);
        await input.press("Enter");
        await expect(main.getByText(text, { exact: true })).toBeVisible();
      }
      await input.fill("Unsent personal note");
      const draft = main
        .locator("article")
        .filter({ hasText: question })
        .getByRole("button", { name: "Draft agent task" });
      await draft.click();
      await expect(editor).toBeFocused();
      await expect(editor).toHaveValue(question);
      await editor.fill(edited);
      await app.evaluate(({ BrowserWindow, dialog }) => {
        BrowserWindow.getAllWindows()[0].setContentSize(360, 680);
        dialog.showMessageBox = async (...args: unknown[]) => {
          const box = args.at(-1) as Electron.MessageBoxOptions;
          if (
            !box.detail?.startsWith(
              "Check the model catalog at http://127.0.0.1:",
            )
          )
            throw Error("Unexpected send");
          return { response: 1, checkboxChecked: false };
        };
      });
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(360);
      await expect(button("Discard draft")).toBeVisible();
      await expect(button("Relay home")).toBeInViewport();
      expect(
        await page
          .locator("header")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      ).toBe(true);
      expect(
        await main.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      ).toBe(true);
      await page.screenshot({ path: info.outputPath("draft-360.png") });
      await page.keyboard.press("F2");
      await main.getByText("Model gateway · Local only").click();
      await button("Enable external requests").click();
      await button("Relay home").click();
      await expect(input).toHaveValue("Unsent personal note");
      await button("Resume task draft").click();
      await expect(editor).toHaveValue(edited);
      await button("Check Local models").click();
      await expect(button("Preview agent task")).toBeEnabled();
      await expect(editor).toBeFocused();
      await expect(editor).toBeInViewport();
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].setContentSize(1366, 768),
      );
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(1366);
      expect(
        await page.locator("header").evaluate((el) => {
          const bounds = el.getBoundingClientRect();
          return Array.from(el.querySelectorAll("button")).every((button) => {
            const rect = button.getBoundingClientRect();
            return (
              rect.top >= bounds.top &&
              rect.bottom <= bounds.bottom &&
              rect.right <= bounds.right &&
              button.scrollHeight <= button.clientHeight + 1
            );
          });
        }),
      ).toBe(true);
      await page.screenshot({ path: info.outputPath("draft-1366.png") });
      await button("Preview agent task").click();
      await expect(button("Review send")).toBeVisible();
      const task = await page.evaluate(async () =>
        (await window.relay.agentStatus({})).delegation?.tasks.at(-1),
      );
      expect(task?.status).toBe("preview");
      expect(task?.wire).toContain(edited);
      expect(task?.wire).not.toMatch(
        /Private earlier|weekend checklist|Unsent personal/,
      );
      await button("Dismiss task").click();
      await button("Relay home").click();
      await expect(input).toHaveValue("Unsent personal note");
      await draft.click();
      await button("Discard draft").click();
      await expect(button("Resume task draft")).toHaveCount(0);
      await draft.click();
      await button("Relay home").click();
      await button("New mission").click();
      await button("Choose folder").click();
      await expect(button("notes")).toBeVisible();
      await button("Relay home").click();
      await expect(button("Resume task draft")).toHaveCount(0);
      await expect(input).toHaveValue("Unsent personal note");
      expect(posts).toEqual([]);
      expect(errors).toEqual([]);
    } finally {
      await app.close();
    }
  } finally {
    server.close();
    await rm(home, { recursive: true, force: true });
  }
});

test("Core keeps a conversation through switching, streamed replies, background work and restart", async ({}, info) => {
  const home = await mkdtemp(join(tmpdir(), "relay-dialogue-"));
  const calls: { model: string; messages: { content: string }[] }[] = [];
  const exercise = process.env.RELAY_TEST_ACCEPTANCE === "1";
  const server = createServer(async (req, res) => {
    if (req.url === "/v1/models") {
      res.end(JSON.stringify({ data: [{ id: "first" }, { id: "second" }] }));
      return;
    }
    if (req.url !== "/v1/chat/completions") {
      res.writeHead(404).end();
      return;
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    if (body.includes("Background job")) {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.write('data: {"choices":[{"delta":{"content":"Working"}}]}\n\n');
      return;
    }
    calls.push(JSON.parse(body));
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.end(
      "data: " +
        JSON.stringify({
          choices: [
            {
              delta: { content: "Answer " + calls.length },
              finish_reason: "stop",
            },
          ],
          usage: { total_tokens: 22 },
        }) +
        "\n\ndata: [DONE]\n\n",
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw Error();
  const launch = () => launchDesktop(home, home, false, address.port);
  let desk = await launch();
  try {
    const { app, page } = desk;
    const main = page.locator("main");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true }).first();
    const send = async (text: string) => {
      const input = page.getByLabel("Mission goal");
      await input.fill(text);
      await input.press("Enter");
    };
    page.setDefaultTimeout(5500);
    await expect(main.locator("h1")).toHaveText("RELAY Core");
    await page.screenshot({ path: info.outputPath("home.png") });
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setContentSize(360, 620),
    );
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(360);
    expect(
      await main.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
    await page.screenshot({ path: info.outputPath("core-360.png") });
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setContentSize(1366, 720),
    );
    await send("Brainstorm names for this project");
    await expect(main.getByText(/Saved locally/)).toBeVisible();
    expect(
      (await page.evaluate(() => window.relay.snapshot({}))).history,
    ).toHaveLength(0);
    await main.getByText("Models and instructions").click();
    await button("Enable model connections").click();
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({
        response: 1,
        checkboxChecked: false,
      });
    });
    await button("Check Local").click();
    await main
      .getByLabel("Primary model")
      .selectOption({ label: "Local · first" });
    await button("Rebuild prompt").click();
    await main.getByText(/Compiled prompt/).click();
    await expect(main.locator("pre")).toContainText("Brainstorm");
    await main.getByLabel("Instructions for this reply").fill("Use two words.");
    await button("Apply prompt edits").click();
    await expect(main.locator("pre")).toContainText("Use two words.");
    expect(calls).toHaveLength(0);
    await button("Review reply request").click();
    await expect(main.getByText("Answer 1", { exact: true })).toBeVisible();
    await main
      .getByLabel("Primary model")
      .selectOption({ label: "Local · second" });
    await button("Team").click();
    if (exercise) {
      await main
        .getByRole("combobox", { name: "Mission" })
        .selectOption("notes");
      await main.getByLabel("Route").selectOption("Solo");
      await main
        .getByLabel(/Tasks · Name/)
        .fill(
          Array.from(
            { length: 12 },
            (_, i) => "Part" + i + " | | Item " + i,
          ).join("\n"),
        );
      await button("Review team plan").click();
      await button("Run remaining tasks").click();
    } else {
      await page.keyboard.press("F2");
      await main.getByText("Model gateway · Local only").click();
      await button("Enable external requests").click();
      await main.getByText("Model gateway · External requests enabled").click();
      await button("Team").click();
      await main
        .getByRole("textbox", { name: "Task", exact: true })
        .fill("Background job");
      await button("Preview agent task").click();
      await button("Review send").click();
      await expect(main.getByText("Working", { exact: true })).toBeVisible();
    }
    await button("Relay home").click();
    await expect(
      main.getByText(exercise ? /Team · running/ : /first · running/),
    ).toBeVisible();
    await send("What about the second one?");
    await button("Review reply request").click();
    await expect(main.getByText("Answer 2", { exact: true })).toBeVisible();
    expect(calls.map((c) => c.model)).toEqual(["first", "second"]);
    expect(calls[1].messages[0].content).toContain("Answer 1");
    await expect(
      main.getByText(
        exercise ? /Team · (running|succeeded)/ : /first · running/,
      ),
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath("conversation.png") });
    await main.getByLabel("Search conversation").fill("Brainstorm");
    await button("Search").click();
    await expect(main.getByText("Answer 2", { exact: true })).toHaveCount(0);
    if (!exercise) {
      await button("Team").click();
      await button("Stop task").click();
      await expect(main.getByText("Recent tasks · 1")).toBeVisible();
    }
    expect(desk.errors).toEqual([]);
    await app.close();
    desk = await launch();
    await expect(
      desk.page.getByText("Answer 2", { exact: true }),
    ).toBeVisible();
    await desk.page
      .getByRole("article")
      .filter({ hasText: "What about the second one?" })
      .getByRole("button", { name: "Create mission" })
      .click();
    await expect(desk.page.getByLabel("Mission goal")).toHaveValue(
      "What about the second one?",
    );
    if (!exercise) {
      await desk.page
        .getByRole("button", { name: "Team", exact: true })
        .first()
        .click();
      const history = desk.page
        .locator("details")
        .filter({ has: desk.page.getByText("Recent tasks · 1") })
        .last();
      await history.locator("summary").click();
      await expect(
        history.getByText("Local · first · cancelled"),
      ).toBeVisible();
      await expect(history).not.toContainText("Background job");
      await desk.app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].setContentSize(360, 720),
      );
      await expect.poll(() => desk.page.evaluate(() => innerWidth)).toBe(360);
      await history.scrollIntoViewIfNeeded();
      expect(
        await history.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      ).toBe(true);
      await desk.page.screenshot({ path: info.outputPath("task-history.png") });
    }
    expect(calls).toHaveLength(2);
  } finally {
    await desk.app.close();
    server.close();
    server.closeAllConnections();
    await rm(home, { recursive: true, force: true });
  }
});

test("personal chat streams across a project switch and keeps project history separate", async () => {
  const home = await mkdtemp(join(tmpdir(), "relay-personal-"));
  const notes = join(home, "notes");
  await mkdir(notes);
  const requests: string[] = [];
  let finish: (() => void) | undefined;
  const server = createServer(async (req, res) => {
    if (req.url === "/v1/models") {
      res.end(JSON.stringify({ data: [{ id: "local-chat" }] }));
      return;
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push(body);
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.write('data: {"choices":[{"delta":{"content":"In progress"}}]}\n\n');
    finish = () =>
      res.end(
        'data: {"choices":[{"delta":{"content":" and done"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
      );
    if (requests.length > 1) finish();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw Error();
  const launch = () => launchDesktop(home, notes, false, address.port);
  let desk = await launch();
  const main = () => desk.page.locator("main");
  const button = (name: string) =>
    desk.page.getByRole("button", { name, exact: true }).first();
  const input = () => desk.page.getByLabel("Mission goal");
  const post = async (text: string) => {
    await input().fill(text);
    await input().press("Enter");
  };
  try {
    await desk.app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({
        response: 1,
        checkboxChecked: false,
      });
    });
    await expect(button("Choose folder")).toHaveCount(0);
    await expect(button("Attach folder")).toHaveCount(0);
    await main()
      .locator("summary")
      .filter({ hasText: "Models and instructions" })
      .click();
    await button("Enable model connections").click();
    await button("Check Local").click();
    await main()
      .getByLabel("Primary model")
      .selectOption({ label: "Local · local-chat" });
    await post("Discuss my weekend");
    await button("Review reply request").click();
    await expect(
      main().getByText("In progress", { exact: true }),
    ).toBeVisible();
    await input().fill("Unsent personal text");
    await button("New mission").click();
    await expect(input()).toHaveValue("");
    await button("Choose folder").click();
    await expect(button("notes")).toBeVisible();
    await button("Relay home").click();
    await expect(button("notes")).toHaveCount(0);
    await expect(button("Attach folder")).toHaveCount(0);
    await expect(input()).toHaveValue("Unsent personal text");
    await expect(button("Interrupt reply")).toBeVisible();
    finish!();
    await expect(
      main().getByText("In progress and done", { exact: true }),
    ).toBeVisible();
    await button("Settings").click();
    await button("Open project chat").click();
    await expect(main()).not.toContainText("Discuss my weekend");
    await expect(input()).toHaveValue("");
    await post("Private project line");
    await expect(main()).toContainText("Saved locally");
    await button("Return to personal chat").click();
    await expect(main()).not.toContainText("Private project line");
    await expect(input()).toHaveValue("Unsent personal text");
    await post("Continue our discussion");
    await button("Review reply request").click();
    await expect(
      main().getByText("In progress and done", { exact: true }),
    ).toHaveCount(2);
    expect(requests).toHaveLength(2);
    expect(requests[1]).toContain("Discuss my weekend");
    expect(requests[1]).not.toContain("Private project line");
    expect(
      (await desk.page.evaluate(() => window.relay.snapshot({}))).gateway
        ?.localOnly,
    ).toBe(true);
    expect(desk.errors).toEqual([]);
    await desk.app.close();
    desk = await launch();
    await expect(main().locator("h1")).toHaveText("RELAY Core");
    await expect(main()).toContainText("Continue our discussion");
    await expect(main()).not.toContainText("Private project line");
    await expect(button("notes")).toHaveCount(0);
    await button("Settings").click();
    await button("Open project chat").click();
    await expect(main()).toContainText("Private project line");
    await expect(main()).not.toContainText("Discuss my weekend");
    await main().getByText("Models and instructions").click();
    await button("Enable model connections").click();
    await expect(button("Check Local")).toBeVisible();
    await button("Return to personal chat").click();
    await expect(main()).toContainText("Continue our discussion");
    await post("Keep this offline");
    await expect(main()).toContainText("Saved locally");
    const snapshot = () => desk.page.evaluate(() => window.relay.snapshot({}));
    expect(await snapshot()).toMatchObject({
      conversation: { personalEnabled: false, linked: null },
      gateway: { localOnly: false },
    });
    await main().getByText("Models and instructions").click();
    await button("Enable model connections").click();
    await button("Return to local only").click();
    await expect(button("Enable model connections")).toBeVisible();
    expect((await snapshot()).gateway?.localOnly).toBe(false);
    await button("Settings").click();
    await button("Open project chat").click();
    await main().getByText("Models and instructions").click();
    await button("Return to local only").click();
    await button("Return to personal chat").click();
    await expect(main()).toContainText("Keep this offline");
    await main().getByText("Models and instructions").click();
    await button("Enable model connections").click();
    await expect(button("Check Local")).toBeVisible();
    expect(await snapshot()).toMatchObject({
      conversation: { personalEnabled: true, linked: null },
      gateway: { localOnly: true },
    });
    expect(requests).toHaveLength(2);
    expect(desk.errors).toEqual([]);
  } finally {
    await desk.app.close();
    server.close();
    server.closeAllConnections();
    await rm(home, { recursive: true, force: true });
  }
});

test("continuous personal chat reviews once, remembers replies and ends on disconnect or restart", async ({}, info) => {
  const home = await mkdtemp(join(tmpdir(), "relay-chat-session-"));
  const calls: string[] = [];
  const server = createServer(async (req, res) => {
    if (req.url === "/v1/models") {
      res.end(JSON.stringify({ data: [{ id: "first" }, { id: "second" }] }));
      return;
    }
    if (req.url !== "/v1/chat/completions" || req.method !== "POST") {
      res.writeHead(404).end();
      return;
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    calls.push(body);
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    if (body.includes("Wait here")) {
      res.write('data: {"choices":[{"delta":{"content":"Working"}}]}\n\n');
      return;
    }
    const answer =
      calls.length === 1
        ? "How about the riverside trail?"
        : "It takes about an hour.";
    res.end(
      "data: " +
        JSON.stringify({
          choices: [{ delta: { content: answer }, finish_reason: "stop" }],
        }) +
        "\n\ndata: [DONE]\n\n",
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw Error();
  const launch = () => launchDesktop(home, home, false, address.port);
  let desk = await launch();
  try {
    const { app, page } = desk;
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true }).first();
    const input = page.locator("#relay-prompt");
    const send = async (text: string) => {
      await input.fill(text);
      await input.press("Enter");
    };
    await app.evaluate(({ dialog }) => {
      let denied = false;
      dialog.showMessageBox = async (...args: unknown[]) => {
        const options = args.at(-1) as { message: string; detail?: string };
        if (options.message === "Start continuous personal chat?") {
          if (!options.detail?.includes("second"))
            throw Error("Wrong destination");
          if (!denied) {
            denied = true;
            return { response: 0, checkboxChecked: false };
          }
        } else if (options.message !== "Check account for personal chat?") {
          throw Error("Unexpected per-message confirmation");
        }
        return { response: 1, checkboxChecked: false };
      };
    });
    await send("Keep this earlier note private");
    await expect(page.getByText(/Saved locally/)).toBeVisible();
    await button("Connect local model").click();
    await expect(button("Start continuous chat")).toBeVisible();
    await page
      .getByRole("combobox", { name: "Chat model", exact: true })
      .selectOption({ label: "Local · second" });
    await button("Start continuous chat").click();
    await expect(page.getByText(/Chat approval cancelled/)).toBeVisible();
    expect(calls).toHaveLength(0);
    await button("Start continuous chat").click();
    await expect(button("End chat")).toBeVisible();
    await expect(input).toBeFocused();
    expect(calls).toHaveLength(0);
    await send("Suggest a walk");
    await expect(
      page.getByText("How about the riverside trail?", { exact: true }),
    ).toBeVisible();
    await input.fill("How long does that take?");
    await button("Send message").click();
    await expect(
      page.getByText("It takes about an hour.", { exact: true }),
    ).toBeVisible();
    await expect(input).toBeFocused();
    expect(calls.map((body) => JSON.parse(body).model)).toEqual([
      "second",
      "second",
    ]);
    expect(calls[1]).toContain("How about the riverside trail?");
    expect(calls.join("")).not.toContain("Keep this earlier note private");
    await expect(
      page.getByRole("log", { name: "Conversation" }).locator("article").last(),
    ).toContainText("It takes about an hour.");
    await expect(button("Review reply request")).toHaveCount(0);
    for (const [width, height] of [
      [1366, 768],
      [360, 640],
    ]) {
      await app.evaluate(
        ({ BrowserWindow }, size) =>
          BrowserWindow.getAllWindows()[0].setContentSize(size[0], size[1]),
        [width, height],
      );
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
      await expect
        .poll(() =>
          page
            .locator("main")
            .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        )
        .toBe(true);
      await expect(
        page.getByText("It takes about an hour.", { exact: true }),
      ).toBeInViewport();
      await page.screenshot({
        path: info.outputPath("chat-" + width + ".png"),
      });
    }
    await send("Wait here");
    await expect(button("Interrupt reply")).toBeVisible();
    await button("Interrupt reply").click();
    await expect(button("Interrupt reply")).toHaveCount(0);
    await button("End chat").click();
    await expect(button("Connect local model")).toBeVisible();
    await send("An offline note");
    await expect(page.getByText(/Saved locally/)).toBeVisible();
    expect(calls).toHaveLength(3);
    await button("Connect local model").click();
    await button("Start continuous chat").click();
    await expect(button("End chat")).toBeVisible();
    expect(desk.errors).toEqual([]);
    await app.close();
    desk = await launch();
    await expect(
      desk.page.getByText("It takes about an hour.", { exact: true }),
    ).toBeVisible();
    await expect(
      desk.page.getByRole("button", { name: "End chat", exact: true }),
    ).toHaveCount(0);
    expect(calls).toHaveLength(3);
  } finally {
    await desk.app.close().catch(() => {});
    server.close();
    server.closeAllConnections();
    await rm(home, { recursive: true, force: true });
  }
});
