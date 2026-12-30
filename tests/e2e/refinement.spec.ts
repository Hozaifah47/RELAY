import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { once } from "node:events";
import {
  copyFile,
  mkdir,
  mkdtemp,
  rm,
  writeFile,
  stat,
} from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { launchDesktop } from "./harness";

test("review a local prompt, send authorized graph context once and review the returned note", async ({}, info) => {
  test.setTimeout(60000);
  const home = await mkdtemp(join(tmpdir(), "relay-brief-"));
  const notes = join(home, "notes");
  await mkdir(notes);
  await copyFile(
    "Relay-Codex-Kit/relay-briefs/playback.og",
    join(notes, "playback.og"),
  );
  const sent: string[] = [];
  const answer =
    'Use the existing timing contract.\n{"node":"timing-contract","note":"Confirm millisecond timestamps."}';
  const peer = createServer(async (req, res) => {
    if (req.method === "GET" && req.url === "/v1/models")
      return res.end(JSON.stringify({ data: [{ id: "local-coder" }] }));
    if (req.method !== "POST" || req.url !== "/v1/chat/completions")
      return res.writeHead(403).end();
    let body = "";
    for await (const chunk of req) body += chunk;
    sent.push(body);
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.end(
      "data: " +
        JSON.stringify({
          choices: [{ delta: { content: answer }, finish_reason: "stop" }],
        }) +
        "\n\ndata: [DONE]\n\n",
    );
  });
  peer.listen(0, "127.0.0.1");
  await once(peer, "listening");
  const address = peer.address();
  if (!address || typeof address === "string") throw Error();
  const launch = () => launchDesktop(home, notes, false, address.port);
  let desk = await launch().catch(async (error) => {
    peer.close();
    await rm(home, { recursive: true, force: true });
    throw error;
  });
  try {
    const button = (name: string) =>
      desk.page.getByRole("button", { name, exact: true }).first();
    const input = desk.page.locator("#relay-prompt");
    const consent = (response: number) =>
      desk.app.evaluate(({ dialog }, response) => {
        dialog.showMessageBox = async () => ({
          response,
          checkboxChecked: false,
        });
      }, response);
    await button("New mission").click();
    await button("Choose folder").click();
    await expect(desk.page.getByText(/1 ObjectGraph/)).toBeVisible();
    await button("Relay home").click();
    const original = "Plan a timing check. Keep the layout unchanged.";
    await input.fill(original);
    await button("Refine").press("Enter");
    const editor = desk.page.getByLabel("Refined prompt");
    await expect(editor).toBeFocused();
    await expect(
      desk.page.getByText(/Mode · PLAN · Suggested · One reasoning agent/),
    ).toBeVisible();
    const first = await editor.inputValue();
    await button("Regenerate").click();
    expect(await editor.inputValue()).not.toBe(first);
    await button("Use original").click();
    await expect(editor).toHaveValue(original);
    await editor.press("Escape");
    await expect(input).toHaveValue(original);
    await input.fill("/refine " + original);
    await input.press("Enter");
    await expect(editor).toHaveValue(first);
    await editor.fill(first + " Check boundaries.");
    for (const width of [360, 1366]) {
      await desk.app.evaluate(
        ({ BrowserWindow }, w) =>
          BrowserWindow.getAllWindows()[0].setContentSize(w, 768),
        width,
      );
      await expect.poll(() => desk.page.evaluate(() => innerWidth)).toBe(width);
      const modal = desk.page.getByRole("dialog");
      expect(
        await modal.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      ).toBe(true);
      await desk.page.screenshot({
        path: info.outputPath("refine-" + width + ".png"),
      });
    }
    await button("Review in Missions").click();
    await expect(
      desk.page.getByRole("heading", { name: original }),
    ).toBeVisible();
    expect(sent).toHaveLength(0);
    await button("Open model gateway").click();
    await desk.page.getByText("Model gateway · Local only").click();
    await button("Enable external requests").click();
    await button("Missions").click();
    await desk.page
      .getByRole("button", { name: /Plan a timing check/ })
      .first()
      .click();
    await consent(1);
    await button("Check Local models").click();
    await desk.page
      .getByLabel("World Tree context")
      .selectOption({ label: "playback.og" });
    await desk.page
      .getByLabel(/Node IDs from Yggdrasil/)
      .fill("timing-contract");
    await button("Preview agent task").click();
    await expect(button("Approve & run")).toBeEnabled();
    await expect(
      desk.page.getByText(/graph \d+\/\d+ tokens.*budget \d+\/\d+/),
    ).toBeVisible();
    await consent(0);
    await button("Approve & run").click();
    await expect(
      desk.page.getByText(/Permission denied/).first(),
    ).toBeVisible();
    expect(sent).toHaveLength(0);
    await consent(1);
    await button("Approve & run").click();
    await expect(button("Review memory note")).toBeVisible();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain("Check boundaries.");
    expect(sent[0]).toContain("timing-contract");
    expect(sent[0]).not.toContain("REVIEWER_ONLY");
    await consent(0);
    await button("Review memory note").click();
    await expect(
      desk.page.getByText(/Permission denied/).first(),
    ).toBeVisible();
    await consent(1);
    await button("Review memory note").click();
    await expect(button("Note saved")).toBeDisabled();
    await button("Relay home").click();
    await input.fill("/refine Save the backup plan");
    await input.press("Enter");
    await button("Save draft").click();
    await expect(
      desk.page.getByText(/Save the backup plan/).first(),
    ).toBeVisible();
    expect(desk.errors).toEqual([]);
    await desk.app.close();
    desk = await launch();
    await button("Missions").click();
    await expect(
      desk.page.getByText(/Save the backup plan/).first(),
    ).toBeVisible();
    await desk.page
      .getByRole("button", { name: /Plan a timing check/ })
      .first()
      .click();
    await expect(
      desk.page.getByText(/Use the existing timing contract/).first(),
    ).toBeVisible();
    expect(sent).toHaveLength(1);
  } finally {
    await desk.app.close();
    peer.close();
    await rm(home, { recursive: true, force: true });
  }
});

test("diagnostics stay offline at startup and refuse remote endpoints", async () => {
  const home = await mkdtemp(join(tmpdir(), "relay-diagnose-"));
  const bin = join(home, ".local/bin");
  await mkdir(bin, { recursive: true });
  await writeFile(
    join(bin, "t3"),
    `#!/bin/sh
echo check >> "$HOME/probed"
case "$*" in
 --help) echo "  mcp  Connect" ;;
 --version) echo t3 v0.1.18 ;;
 "mcp --help") echo "  url  Find" ;;
 "mcp url --help") echo --json ;;
 "mcp url --json") echo '{"url":"https://private.invalid/mcp","connect":true}' ;;
 *) exit 1 ;;
esac`,
    { mode: 0o700 },
  );
  const desk = await launchDesktop(home, home).catch(async (error) => {
    await rm(home, { recursive: true, force: true });
    throw error;
  });
  try {
    const { page } = desk;
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByText("T3 Code · unchecked").click();
    await expect(stat(join(home, "probed"))).rejects.toThrow();
    await page.getByRole("button", { name: "Run diagnostics" }).click();
    await expect(page.getByText(/remote blocked/)).toBeVisible();
    await expect(page.locator("body")).not.toContainText("private.invalid");
    await expect(
      page.getByRole("button", { name: "Connect through T3" }),
    ).toHaveCount(0);
    await page.getByLabel("Execution backend").selectOption("direct");
    await expect(page.getByLabel("Execution backend")).toHaveValue("direct");
  } finally {
    await desk.app.close();
    await rm(home, { recursive: true, force: true });
  }
});

test("permission changes require confirmation and monitoring opens Missions without a chat turn", async () => {
  const home = await mkdtemp(join(tmpdir(), "relay-revoke-"));
  try {
    const { app, page } = await launchDesktop(home, home);
    try {
      const button = (name: string) =>
        page.getByRole("button", { name, exact: true }).first();
      const command = async (text: string) => {
        await page.locator("#relay-prompt").fill(text);
        await page.locator("#relay-prompt").press("Enter");
      };
      await command("block browsing");
      await button("Cancel").click();
      const state = () => page.evaluate(() => window.relay.snapshot({}));
      expect((await state()).permissions?.rules).toEqual([]);
      await command("block browsing");
      await button("Apply change").click();
      await expect(button("Unblock Browser reads")).toBeVisible();
      await button("Relay home").click();
      await command("Revoke all permissions.");
      await button("Apply change").click();
      await expect(page.getByLabel("Current execution mode")).toHaveText(
        "Observe",
      );
      await expect(button("Unblock Browser reads")).toBeVisible();
      await button("Relay home").click();
      await command("show my running missions");
      await expect(page.locator("main h1")).toHaveText("Missions");
      expect((await state()).conversation?.turns).toEqual([]);
    } finally {
      await app.close();
    }
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test("reviewed drafts preserve whitespace and cannot become commands on edit", async () => {
  const home = await mkdtemp(join(tmpdir(), "relay-text-"));
  try {
    const { app, page } = await launchDesktop(home, home);
    try {
      await app.evaluate(({ ipcMain }) => {
        const calls: string[] = [];
        Object.assign(globalThis, { toolCalls: calls });
        for (const op of [
          "grantCalculator",
          "launchCalculator",
          "research",
          "stop",
          "teamStop",
          "agentDispatch",
        ]) {
          ipcMain.removeHandler("relay:" + op);
          ipcMain.handle("relay:" + op, () => {
            calls.push(op);
            throw Error("Unexpected command");
          });
        }
      });
      const input = page.locator("#relay-prompt");
      const button = (name: string) =>
        page.getByRole("button", { name, exact: true }).first();
      const original = "  /calculator\n  keep this example  ";
      await input.fill("/refine\n" + original);
      await input.press("Enter");
      await button("Use original").click();
      await button("Review in Missions").click();
      await expect(input).toHaveValue(original);
      await input.press("Control+End");
      await input.press("x");
      await expect(input).toHaveValue(original + "x");
      const saved = await page.evaluate(
        async () => (await window.relay.snapshot({})).delegation?.missions?.[0],
      );
      expect(saved).toMatchObject({ original, goal: original });
      for (const text of [
        "/calculator ",
        "/read https://example.org/page",
        "/stop ",
      ]) {
        await input.fill(text);
        await expect(page.getByRole("listbox")).toHaveCount(0);
        await input.press("Enter");
        await input.press("F5");
        await button("Preview mission request").click();
        await expect(input).toHaveValue(text);
      }
      expect(
        await app.evaluate(() => Reflect.get(globalThis, "toolCalls")),
      ).toEqual([]);
    } finally {
      await app.close();
    }
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});
