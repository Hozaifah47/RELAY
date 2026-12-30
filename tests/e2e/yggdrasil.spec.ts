import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { mkdir, mkdtemp, copyFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { launchDesktop } from "./harness";

test("Yggdrasil follows the selected reader, never lights an unconfirmed turn and supports List", async () => {
  const home = await mkdtemp(join(tmpdir(), "relay-yggdrasil-")),
    notes = join(home, "notes");
  await mkdir(notes);
  await copyFile(
    "Relay-Codex-Kit/relay-briefs/playback.og",
    join(notes, "playback.og"),
  );
  const exercise =
    process.env.RELAY_TEST_ACCEPTANCE === "1" && !process.env.RELAY_BINARY;
  const requests: string[] = [];
  const server = createServer(async (req, res) => {
    if (req.headers.authorization) return res.writeHead(403).end();
    if (req.method === "GET" && req.url === "/v1/models")
      return res.end(JSON.stringify({ data: [{ id: "reader-test" }] }));
    if (req.method !== "POST" || req.url !== "/v1/chat/completions")
      return res.writeHead(404).end();
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push(body);
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.end(
      "data: " +
        JSON.stringify({
          choices: [
            { delta: { content: "Separate reply" }, finish_reason: "stop" },
          ],
        }) +
        "\n\ndata: [DONE]\n\n",
    );
  });
  try {
    let port: number | undefined;
    if (!exercise) {
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      const addr = server.address();
      if (!addr || typeof addr === "string")
        throw Error("Missing local endpoint.");
      port = addr.port;
    }
    const { app, page, errors } = await launchDesktop(home, notes, false, port);
    try {
      page.setDefaultTimeout(5000);
      const button = (name: string) =>
        page.getByRole("button", { name, exact: true }).first();
      const click = (name: string) => button(name).click();
      const map = page.getByRole("group", { name: "Yggdrasil memory map" });
      const confirmed = map.locator('[data-mark="confirmed"]');
      const turn = page.getByLabel("Context turn");
      await click("New mission");
      await click("Choose folder");
      await expect(page.getByText(/1 ObjectGraph/)).toBeVisible();
      await page.keyboard.press("F3");
      await click("Explorer");
      await expect(map).toHaveCount(0);
      await click("World Tree");
      const title = page.getByRole("heading", {
        name: "Yggdrasil",
        exact: true,
      });
      await expect(title).toBeVisible();
      await map.getByRole("button").first().click();
      await expect(button("Focus timing-contract")).toBeVisible();
      await expect(title).toBeVisible();
      await expect(confirmed).toHaveCount(0);
      await button("Focus timing-contract").press("ArrowRight");
      await expect(button("Focus audio-clock")).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(button("Focus audio-clock")).toHaveAttribute(
        "aria-current",
        "true",
      );
      await click("Add to preview");
      await expect(button("Select audio-clock")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await click("Remove from preview");
      await expect(button("Select audio-clock")).toHaveAttribute(
        "aria-pressed",
        "false",
      );
      await click("View source");
      await expect(
        page.getByRole("region", { name: "Context evidence" }),
      ).toContainText("Convert to milliseconds once");
      await click("Back to context");
      await click("Select seek-behavior");
      await click("Preview (1)");
      await expect(map.locator('[data-mark="preview"]')).toHaveCount(3);
      await click("Send to local worker");
      await expect(confirmed).toHaveCount(3);
      const delivered = await turn.inputValue();
      await click("Clear selection");
      await click("Select theme");
      await click("Preview (1)");
      await expect(confirmed).toHaveCount(0);
      const pending = await turn.inputValue();
      await click("All files");
      // Reopen a disposable interrupted turn with no reader acknowledgment.
      const db = new DatabaseSync(join(home, "profile", "relay.sqlite"));
      try {
        expect(
          db
            .prepare(
              "UPDATE graph_receipts SET evidence=json_set(evidence,'$.events[#]',json_object('stage','sent, unconfirmed','stamp',1)) WHERE turn=?",
            )
            .run(pending).changes,
        ).toBe(1);
      } finally {
        db.close();
      }
      await map.getByRole("button").first().click();
      await expect(map.locator('[data-mark="unconfirmed"]')).toHaveCount(1);
      await expect(confirmed).toHaveCount(0);
      await expect(page.locator('[data-confirmed="true"]')).toHaveCount(0);
      const reader = page
        .getByRole("button", { name: /Local worker.*playback.og.*confirmed/i })
        .first();
      await reader.click();
      await expect(turn).toHaveValue(delivered);
      await expect(confirmed).toHaveCount(3);
      await turn.selectOption(pending);
      await expect(confirmed).toHaveCount(0);
      await reader.click();
      await expect(confirmed).toHaveCount(3);
      await page.getByLabel("Filter nodes").selectOption("Turn");
      await expect(map.locator("button")).toHaveCount(3);
      await page.getByLabel("Filter nodes").selectOption("Direct");
      await expect(confirmed).toHaveCount(1);
      await click("Zoom in");
      await expect(page.getByText("120%", { exact: true })).toBeVisible();
      await click("Fit");
      await click("Zoom out");
      await expect(page.getByText("80%", { exact: true })).toBeVisible();
      await click("Fit");
      await click("Explorer");
      await expect(page.locator("canvas")).toHaveCount(0);
      await expect(page.locator('[data-confirmed="true"]')).toHaveCount(1);
      await click("World Tree");
      if (exercise) {
        await page.evaluate(async () => {
          const { project } = await window.relay.snapshot({});
          await window.relay.agentStart({
            project,
            original: "Separate task",
            goal: "Separate task",
          });
        });
      } else {
        expect(await page.evaluate(() => "agentStart" in window.relay)).toBe(
          false,
        );
        await app.evaluate(
          ({ dialog }, endpoint) => {
            dialog.showMessageBox = async (...args: unknown[]) => {
              const { detail = "" } = args.at(-1) as Electron.MessageBoxOptions;
              const allow =
                detail.includes(endpoint) &&
                (detail.startsWith("Check the model catalog at ") ||
                  (detail.includes("Separate task") &&
                    detail.includes("reader-test")));
              return { response: allow ? 1 : 0, checkboxChecked: false };
            };
          },
          "http://127.0.0.1:" + port + "/v1",
        );
        await page.keyboard.press("F2");
        await page
          .locator("main")
          .getByText("Model gateway · Local only")
          .click();
        await click("Enable external requests");
        await page.evaluate(async () => {
          const api = window.relay;
          const { project } = await api.snapshot({});
          await api.agentCatalog({ project, provider: "Local" });
          const result = await api.agentPreview({
            project,
            goal: "Separate task",
            role: "auto",
            preferred: { provider: "Local", id: "reader-test" },
          });
          const task = result.delegation!.tasks.at(-1)!;
          await api.agentDispatch({
            project,
            id: task.id,
            digest: task.digest,
          });
        });
        await expect
          .poll(() =>
            page.evaluate(
              async () =>
                (await window.relay.agentStatus({})).delegation?.tasks.at(-1)
                  ?.output,
            ),
          )
          .toBe("Separate reply");
        expect(requests).toHaveLength(1);
        expect(JSON.parse(JSON.parse(requests[0]).messages[0].content)).toEqual(
          {
            goal: "Separate task",
            tools: [],
            instructions: expect.any(String),
          },
        );
      }
      await page.keyboard.press("F3");
      await page
        .getByRole("button", {
          name: exercise
            ? /Codex.*Separate task/
            : /Local.*reader-test.*completed/i,
        })
        .first()
        .click();
      await expect(
        page.getByText(/No confirmed context delivery/),
      ).toBeVisible();
      await expect(confirmed).toHaveCount(0);
      await reader.click();
      await expect(turn).toHaveValue(delivered);
      await click("Return");
      await expect(map).toHaveCount(0);
      expect(errors).toEqual([]);
    } finally {
      await app.close();
    }
  } finally {
    server.closeAllConnections();
    server.close();
    await rm(home, { recursive: true, force: true });
  }
});

test("clusters a thousand duplicate labels and resizes without overlap", async () => {
  const home = await mkdtemp(join(tmpdir(), "relay-yggdrasil-large-")),
    notes = join(home, "notes");
  await mkdir(notes);
  await writeFile(
    join(notes, "large.og"),
    Array.from(
      { length: 1000 },
      (_, i) =>
        "::node[id=n-" + i + ' type=concept title="Duplicate"]\nentry\n::end\n',
    ).join("\n"),
  );
  const { app, page, errors } = await launchDesktop(home, notes);
  try {
    const click = (name: string) =>
      page
        .getByRole("button", { name, exact: true })
        .first()
        .click({ timeout: 5000 });
    const map = page.getByRole("group", { name: "Yggdrasil memory map" });
    const points = map.locator("button[data-point]");
    const frame = () =>
      page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
    await click("New mission");
    await click("Choose folder");
    await expect(page.getByText(/1 ObjectGraph/)).toBeVisible();
    await page.keyboard.press("F3");
    await expect(points).toHaveCount(1);
    let start = Date.now();
    await points.first().click();
    await expect(page.getByText(/1–64 \/ 1000/)).toBeVisible();
    await frame();
    const open = Date.now() - start;
    const intervals = await points.evaluateAll(async (buttons) => {
      const times: number[] = [];
      for (let i = 0; i <= 30; i++) {
        (buttons[i % buttons.length] as HTMLButtonElement).focus();
        times.push(
          await new Promise<number>((resolve) =>
            requestAnimationFrame(resolve),
          ),
        );
      }
      const gaps = times
        .slice(1)
        .map((t, i) => t - times[i])
        .sort((a, b) => a - b);
      return { median: gaps[14], p95: gaps[28] };
    });
    console.log("Yggdrasil focus frames ms", intervals);
    expect(intervals.median).toBeGreaterThan(0);
    const resize = [];
    for (const w of [1024, 1366, 1024, 1366]) {
      start = Date.now();
      await app.evaluate(
        ({ BrowserWindow }, w) =>
          BrowserWindow.getAllWindows()[0].setContentSize(
            w,
            w === 1024 ? 700 : 768,
          ),
        w,
      );
      await frame();
      resize.push(Date.now() - start);
      const labels = await points.evaluateAll((els) =>
        els.map((el) => el.getBoundingClientRect().toJSON()),
      );
      expect(labels.length).toBeGreaterThan(1);
      expect(labels.length).toBeLessThanOrEqual(12);
      for (const [i, a] of labels.entries())
        for (const b of labels.slice(i + 1))
          expect(
            a.right <= b.left ||
              b.right <= a.left ||
              a.bottom <= b.top ||
              b.bottom <= a.top,
          ).toBe(true);
    }
    await points.first().click();
    await click("Back");
    await click("Next");
    await expect(page.getByText(/65–128 \/ 1000/)).toBeVisible();
    await click("Previous");
    await expect(page.getByText(/1–64 \/ 1000/)).toBeVisible();
    start = Date.now();
    await page.getByLabel("Find a node").fill("n-999");
    await expect(points).toHaveCount(1);
    await click("Focus n-999");
    await frame();
    console.log("Yggdrasil 1000 nodes ms", {
      open,
      resize,
      searchAndFocus: Date.now() - start,
    });
    await expect(
      page.getByRole("heading", { name: "Duplicate" }),
    ).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await app.close();
    await rm(home, { recursive: true, force: true });
  }
});
