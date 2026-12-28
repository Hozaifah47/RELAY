import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchDesktop } from "./harness";

test("mission chat runs only after review, follows up privately and survives restart", async ({}, info) => {
  const home = await mkdtemp(join(tmpdir(), "relay-mission-"));
  const requests: string[] = [];
  const server = createServer(async (req, res) => {
    if (req.method === "GET" && req.url === "/v1/models")
      return res.end(JSON.stringify({ data: [{ id: "local-coder" }] }));
    if (req.method !== "POST" || req.url !== "/v1/chat/completions")
      return res.writeHead(403).end();
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push(body);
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
    await button("Open model gateway").click();
    await desk.page.getByText("Model gateway · Local only").click();
    await button("Enable external requests").click();
    await button("Missions").click();
    await desk.page.getByRole("button", { name: new RegExp(goal) }).click();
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
    await button("Missions").click();
    await desk.page.getByRole("button", { name: new RegExp(goal) }).click();
    await expect(desk.page.getByText(answer, { exact: true })).toBeVisible();
    await button("Forget chat").click();
    await button("Forget this mission chat").click();
    await expect(
      desk.page.getByRole("heading", { name: "Missions", exact: true }),
    ).toBeVisible();
    expect(requests).toHaveLength(2);
    expect(desk.errors).toEqual([]);
  } finally {
    await desk.app.close();
    server.close();
    await rm(home, { recursive: true, force: true });
  }
});
