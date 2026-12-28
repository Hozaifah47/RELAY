import { test, expect } from "@playwright/test";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { launchDesktop } from "./harness";
import { installClis } from "./installed-clis";

test("OpenCode hands only a reviewed summary and path to a fresh Codex session", async ({}, info) => {
  test.skip(process.env.RELAY_TEST_CLI !== "1", "Requires both installed CLIs");
  test.setTimeout(180000);
  const cache = resolve(".cache");
  await mkdir(cache, { recursive: true });
  const home = await mkdtemp(join(cache, "relay-handoff-"));
  const root = join(home, "demo");
  const file = join(root, "src/counter.js");
  const original = "export const increment = x => x - 1; // SOURCE_ONLY";
  const goal = "Explain the mistake in increment in one short sentence.";
  const requests: string[] = [];
  const live = process.env.RELAY_TEST_OLLAMA === "1";
  const model = live ? "qwen2.5-coder:3b" : "counter-model";
  const server = createServer(async (req, res) => {
    if (req.headers.authorization) return res.writeHead(403).end();
    if (req.url === "/v1/models" && req.method === "GET")
      return res.end(JSON.stringify({ data: [{ id: model }] }));
    if (req.url !== "/v1/chat/completions" || req.method !== "POST")
      return res.writeHead(404).end();
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push(body);
    let content =
      requests.length === 1
        ? "Increment subtracts one. RESPONSE_ONLY"
        : "Use addition.";
    if (live) {
      try {
        const response = await fetch("http://127.0.0.1:11434/api/chat", {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(65000),
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            messages: JSON.parse(body).messages,
            stream: false,
            keep_alive: 0,
            options: {
              num_ctx: 1024,
              num_predict: 80,
              num_thread: 2,
              temperature: 0,
            },
          }),
        });
        if (!response.ok) throw Error("Local model failed");
        content = (await response.json()).message.content;
      } catch {
        return res.writeHead(502).end();
      }
    }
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
    if (live) {
      const tags = await fetch("http://127.0.0.1:11434/api/tags", {
        redirect: "error",
      }).then((r) => r.json());
      expect(
        tags.models.some(
          (m: {
            name: string;
            remote_host?: string;
            remote_model?: string;
            digest: string;
          }) =>
            m.name === model && m.digest && !m.remote_host && !m.remote_model,
        ),
      ).toBe(true);
    }
    await mkdir(join(root, "src"), { recursive: true });
    await writeFile(file, original);
    await writeFile(join(root, "other.js"), "// NEVER_SHARE");
    await installClis(home, true);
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
      await expect(button("demo")).toBeVisible();
      await page.keyboard.press("F2");
      await main.getByText("Model gateway · Local only").click();
      await button("Enable external requests").click();
      await main.getByText("Model gateway · External requests enabled").click();
      await main
        .locator("summary")
        .filter({ hasText: "Local · unchecked" })
        .click();
      await app.evaluate(
        ({ dialog }, { file, original }) => {
          dialog.showOpenDialog = async () => ({
            canceled: false,
            filePaths: [file],
          });
          dialog.showMessageBox = async (...args: unknown[]) => {
            const { detail = "" } = args.at(-1) as Electron.MessageBoxOptions;
            const allow =
              detail.startsWith("Read the local model catalog") ||
              (detail.includes(file) &&
                detail.includes("OpenCode for inspection only") &&
                detail.includes(original));
            return { response: allow ? 1 : 0, checkboxChecked: false };
          };
        },
        { file, original },
      );
      await button("Check Codex models").click();
      await button("Check OpenCode models").click();
      await button("Relay home").click();
      const composer = page.locator("#relay-prompt");
      for (const note of ["PRIVATE_NOTE", "Inspect the counter DRAFT_ONLY"]) {
        await composer.fill(note);
        await composer.press("Enter");
        await expect(main.getByText(note, { exact: true })).toBeVisible();
      }
      await main
        .locator("article")
        .filter({ hasText: "DRAFT_ONLY" })
        .getByRole("button", { name: "Draft agent task" })
        .click();
      const editor = main.getByLabel("Task from chat");
      await expect(editor).toHaveValue("Inspect the counter DRAFT_ONLY");
      await editor.fill(goal);
      await main
        .getByLabel("Preferred model")
        .selectOption({ label: "OpenCode · " + model });
      await main.getByLabel("Task output").selectOption("inspect");
      await button("Choose source and preview").click();
      await expect(button("Review send")).toBeVisible();
      expect(requests).toEqual([]);
      await button("Review send").click();
      await expect(page.getByTitle("Inspect · " + model).first()).toContainText(
        "running",
      );
      const control = main.getByText("Hand off to Codex", { exact: true });
      await expect(control).toBeVisible({ timeout: 85000 });
      const history = main.getByText("Run history", { exact: true });
      await expect(main.getByText(/Ready for review/)).toBeHidden();
      await history.press("Enter");
      await expect(main.getByText(/Ready for review/)).toBeVisible();
      await history.press("Enter");
      await control.press("Enter");
      await expect(control).toBeFocused();
      const draft = main.getByLabel("Handoff summary");
      const findings = await draft.inputValue();
      console.log("Inspection", findings);
      expect(findings).toMatch(
        /subtract|decreas|decrement|minus|instead|x - 1/i,
      );
      const summary =
        findings.replace(/RESPONSE_ONLY|SOURCE_ONLY/g, "").trim() +
        " Suggest the correct operation in one sentence.";
      const expected = JSON.stringify({ summary, paths: ["src/counter.js"] });
      await app.evaluate(({ dialog }, expected) => {
        let denied = false;
        dialog.showMessageBox = async (...args: unknown[]) => {
          const { detail = "" } = args.at(-1) as Electron.MessageBoxOptions;
          const allow =
            denied &&
            detail.includes("Start Codex") &&
            detail.endsWith(expected) &&
            !/SOURCE_ONLY|RESPONSE_ONLY|NEVER_SHARE/.test(detail);
          denied = true;
          return { response: allow ? 1 : 0, checkboxChecked: false };
        };
      }, expected);
      await draft.fill("");
      await main
        .getByRole("combobox", { name: "Codex model", exact: true })
        .selectOption(model);
      await expect(button("Preview handoff")).toBeDisabled();
      await draft.fill(summary);
      await draft.evaluate((el) =>
        el.closest("details")!.scrollIntoView({ block: "center" }),
      );
      await page.screenshot({ path: info.outputPath("handoff-form.png") });
      await button("Preview handoff").click();
      await expect(main.getByText(expected, { exact: true })).toBeVisible();
      await expect(
        main.getByRole("region", { name: /Codex .* preview/ }),
      ).toBeFocused();
      await page.screenshot({ path: info.outputPath("handoff-review.png") });
      await button("Review send").click();
      await expect(page.getByText(/Permission denied/).first()).toBeVisible();
      expect(requests).toHaveLength(1);
      await button("Review send").click();
      await expect(page.getByTitle("Handoff · " + model).first()).toContainText(
        "running",
      );
      await expect(main.getByText(/Open F3 Memory/)).toBeVisible({
        timeout: 85000,
      });
      expect(requests).toHaveLength(2);
      expect(requests[0]).toContain(goal);
      expect(requests[0]).toContain("SOURCE_ONLY");
      expect(requests.join("")).not.toMatch(
        /NEVER_SHARE|PRIVATE_NOTE|DRAFT_ONLY/,
      );
      expect(JSON.parse(requests[1])).toEqual({
        model,
        messages: [{ role: "user", content: expected }],
        stream: true,
        max_tokens: 1024,
      });
      const result = await page.evaluate(
        async () => (await window.relay.agentStatus({})).delegation!,
      );
      console.log("Codex reply", result.tasks.at(-1)?.output);
      expect(result.tasks.at(-1)?.output).toMatch(/add|plus|\+|increas/i);
      expect(JSON.stringify(result.history)).not.toMatch(
        /counter\.js|SOURCE_ONLY|Increment subtracts/,
      );
      await page.keyboard.press("F3");
      const handoffs = main.getByRole("region", { name: "Agent handoffs" });
      await handoffs.locator("summary").press("Enter");
      await expect(handoffs.locator("summary")).toBeFocused();
      await expect(handoffs.locator("pre")).toHaveText(expected);
      expect(await handoffs.locator("pre").textContent()).toBe(
        JSON.parse(requests[1]).messages[0].content,
      );
      await page.screenshot({ path: info.outputPath("handoff-memory.png") });
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].setContentSize(360, 720),
      );
      await expect
        .poll(() => page.evaluate(() => window.innerWidth))
        .toBeLessThanOrEqual(360);
      await expect
        .poll(() => handoffs.evaluate((e) => e.scrollWidth <= e.clientWidth))
        .toBe(true);
      await page.screenshot({ path: info.outputPath("handoff-mobile.png") });
      expect(await readFile(file, "utf8")).toBe(original);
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
