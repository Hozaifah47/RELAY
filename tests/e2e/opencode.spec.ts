import { expect, test } from "@playwright/test";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { launchDesktop } from "./harness";
import { installClis } from "./installed-clis";

test("OpenCode keeps checks local and only applies a passing edit after review", async () => {
  test.skip(
    process.env.RELAY_TEST_OPENCODE !== "1",
    "Requires installed OpenCode",
  );
  test.setTimeout(90000);
  // The profile includes the CLI executable. A tmpfs-backed /tmp can exhaust RAM.
  const cache = resolve(".cache");
  await mkdir(cache, { recursive: true });
  const home = await mkdtemp(join(cache, "relay-opencode-"));
  const root = join(home, "notes");
  const path = join(root, "counter.js");
  const original = "export const increment = x => x - 1;";
  const draft = "export const increment = x => x + 1;";
  const goal = "Fix increment by replacing subtraction with addition.";
  const requests: string[] = [];
  const server = createServer(async (req, res) => {
    if (req.headers.authorization) {
      res.writeHead(403).end();
      return;
    }
    if (req.method === "GET" && req.url === "/v1/models") {
      res.end(JSON.stringify({ data: [{ id: "local-check" }] }));
      return;
    }
    if (req.method !== "POST" || req.url !== "/v1/chat/completions") {
      res.writeHead(404).end();
      return;
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push(body);
    const reply = {
      choices: [{ delta: { content: draft }, finish_reason: "stop" }],
    };
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.end("data: " + JSON.stringify(reply) + "\n\ndata: [DONE]\n\n");
  });
  try {
    await mkdir(root);
    await writeFile(path, original);
    await installClis(home, true, ["opencode"]);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string")
      throw Error("Missing loopback port");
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
      await button("New mission").click();
      await button("Choose folder").click();
      await expect(button("notes")).toBeVisible();
      await page.keyboard.press("F2");
      await main.getByText("Model gateway · Local only").click();
      await button("Enable external requests").click();
      await main.getByText("Model gateway · External requests enabled").click();
      await main
        .locator("summary")
        .filter({ hasText: "Local · unchecked" })
        .click();
      await app.evaluate(
        ({ dialog }, { path, original, draft }) => {
          dialog.showOpenDialog = async () => ({
            canceled: false,
            filePaths: [path],
          });
          dialog.showMessageBox = async (
            _w,
            options?: Electron.MessageBoxOptions,
          ) => {
            const detail = options?.detail ?? "";
            const allow =
              detail.startsWith("Read the local model catalog") ||
              (detail.includes(path) &&
                ((detail.startsWith("Share the full contents of") &&
                  detail.includes("OpenCode") &&
                  detail.includes("QuickJS") &&
                  detail.includes("increment(7741)")) ||
                  (options?.message === "Apply this source edit?" &&
                    detail.includes("passed · increment(7741) expects 7742") &&
                    detail.includes("+ " + draft)) ||
                  (options?.message === "Restore the original file?" &&
                    detail.includes("+ " + original))));
            return { response: allow ? 1 : 0, checkboxChecked: false };
          };
        },
        { path, original, draft },
      );
      await button("Check OpenCode models").click();
      await main
        .getByLabel("Preferred model")
        .selectOption({ label: "OpenCode · local-check" });

      const run = async (expected: number, result: string, count: number) => {
        await main
          .getByRole("textbox", { name: "Task", exact: true })
          .fill(goal);
        await main.getByLabel("Task output").selectOption("edit");
        await button("Add function check").click();
        await main.getByLabel("Export name").fill("increment");
        await main.getByLabel("Arguments 1").fill("[7741]");
        await main.getByLabel("Expected result 1").fill(String(expected));
        await button("Choose source and preview").click();
        const preview = await main
          .locator("section")
          .filter({
            has: page.getByRole("heading", { name: /local-check · preview/ }),
          })
          .last()
          .locator("pre")
          .first()
          .innerText();
        expect(JSON.parse(preview)).toEqual({
          source: { extension: ".js", text: original },
          goal,
          tools: [],
          instructions: expect.any(String),
        });
        expect(preview).not.toMatch(
          /counter\.js|relay-opencode-|7741|7742|9948/,
        );
        expect(requests).toHaveLength(count - 1);
        await button("Review send").click();
        await expect(
          main.getByText(result + " · increment(7741) expects " + expected),
        ).toBeVisible({ timeout: 30000 });
        expect(requests).toHaveLength(count);
        expect(JSON.parse(requests[count - 1])).toEqual({
          model: "local-check",
          messages: [{ role: "user", content: preview }],
          stream: true,
          max_tokens: 1024,
        });
        expect(await readFile(path, "utf8")).toBe(original);
      };
      await run(9948, "mismatch", 1);
      await expect(button("Review edit")).toHaveCount(0);
      await button("Dismiss task").click();
      await run(7742, "passed", 2);
      expect(requests[1]).toBe(requests[0]);
      await button("Review edit").click();
      await expect(button("Review undo")).toBeVisible();
      expect(await readFile(path, "utf8")).toBe(draft);
      await button("Review undo").click();
      await expect(
        main.getByText(/Original restored and verified/),
      ).toBeVisible();
      expect(await readFile(path, "utf8")).toBe(original);
      expect(requests).toHaveLength(2);
      expect(errors).toEqual([]);
    } finally {
      await app.close();
    }
  } finally {
    server.close();
    server.closeAllConnections();
    await rm(home, { recursive: true, force: true });
  }
});
