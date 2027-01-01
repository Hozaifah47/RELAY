import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { test, expect, type TestInfo } from "@playwright/test";
import {
  readFile,
  readdir,
  mkdir,
  mkdtemp,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { installClis } from "./installed-clis";
import { accountProfile, accountRuntime } from "../fixtures/account-runtime";
import { launchDesktop } from "./harness";

test("manages two installed CLI sessions with no account access", async ({}, info) => {
  test.skip(
    process.env.RELAY_TEST_CLI !== "1",
    "Requires isolated CLI installations",
  );
  const home = await mkdtemp(resolve(".cache/relay-cli-ui-"));
  const payloads: string[] = [];
  const server = createServer(async (req, res) => {
    if (req.url === "/v1/models" && req.method === "GET") {
      res.end(JSON.stringify({ data: [{ id: "desktop-test" }] }));
      return;
    }
    if (req.url !== "/v1/chat/completions" || req.method !== "POST") {
      res.writeHead(404).end();
      return;
    }
    let body = "";
    for await (const b of req) body += b;
    payloads.push(body);
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.end(
      'data: {"choices":[{"delta":{"content":"Local response"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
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
      await page.keyboard.press("F2");
      await main.getByText(/Installed CLI sessions/).press("Enter");
      await app.evaluate(({ dialog }) => {
        dialog.showMessageBox = async () => ({
          response: 0,
          checkboxChecked: false,
        });
      });
      await click("Launch Codex");
      await expect(page.getByText(/Permission denied/).first()).toBeVisible();
      await expect(main.getByText(/idle/)).toHaveCount(2);
      await app.evaluate(({ dialog }) => {
        dialog.showMessageBox = async (
          _win,
          options?: Electron.MessageBoxOptions,
        ) => {
          if (!options?.detail?.includes("disposable session"))
            throw Error("Unexpected approval");
          return { response: 1, checkboxChecked: false };
        };
      });
      await click("Launch Codex");
      await click("Launch OpenCode");
      await expect(main.getByText(/^ready ·/)).toHaveCount(2, {
        timeout: 16000,
      });
      await main.evaluate((el) => (el.scrollTop = 0));
      await page.screenshot({ path: info.outputPath("cli-1366.png") });
      for (const [w, h] of [
        [1024, 700],
        [360, 620],
      ]) {
        await app.evaluate(
          ({ BrowserWindow }, [w, h]) =>
            BrowserWindow.getAllWindows()[0].setContentSize(w, h),
          [w, h],
        );
        await expect.poll(() => page.evaluate(() => innerWidth)).toBe(w);
        await main
          .getByRole("button", { name: "Stop OpenCode" })
          .scrollIntoViewIfNeeded();
        expect(
          await main.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        ).toBe(true);
        await page.screenshot({ path: info.outputPath("cli-" + w + ".png") });
      }
      await click("Stop Codex");
      await expect(main.getByText(/^ready ·/)).toHaveCount(1);
      await click("Stop");
      await expect(main.getByText(/^stopped ·/)).toHaveCount(2);
      await app.evaluate(({ BrowserWindow, dialog }) => {
        BrowserWindow.getAllWindows()[0].setContentSize(1366, 768);
        dialog.showMessageBox = async (
          _win,
          opts?: Electron.MessageBoxOptions,
        ) => {
          const detail = opts?.detail ?? "";
          const valid =
            detail.startsWith("Read the local model catalog") ||
            (/^Start (Codex|OpenCode) /.test(detail) &&
              detail.includes("desktop-test at http://127.0.0.1:") &&
              detail.includes("No project mount"));
          return { response: valid ? 1 : 0, checkboxChecked: false };
        };
      });
      await main.getByText("Model gateway · Local only").click();
      await click("Enable external requests");
      await main.getByText("Model gateway · External requests enabled").click();
      await main
        .locator("summary")
        .filter({ hasText: "Local · unchecked" })
        .click();
      for (const name of ["Codex", "OpenCode"]) {
        await click("Check " + name + " models");
        await main
          .getByLabel("Preferred model")
          .selectOption({ label: name + " · desktop-test" });
        await main
          .getByRole("textbox", { name: "Task", exact: true })
          .fill("Review " + name);
        await click("Preview agent task");
        const task = main
          .locator("section")
          .filter({
            has: page.getByRole("heading", {
              name: new RegExp("^" + name + " · desktop-test"),
            }),
          })
          .last();
        const wire = await task.locator("pre").innerText();
        const before = payloads.length;
        await click("Review send");
        await expect(task.locator("h3")).toContainText("completed", {
          timeout: 15000,
        });
        await expect(task.locator("pre")).toHaveText("Local response");
        expect(payloads).toHaveLength(before + 1);
        expect(JSON.parse(payloads[before]).messages).toEqual([
          { role: "user", content: wire },
        ]);
      }
      await main.getByText("Recent tasks · 2").click();
      await main.getByText("Recent tasks · 2").scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath("cli-turns.png") });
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

test("reviews each API catalog in Team and keeps both out of chat", async ({}, info) => {
  test.skip(
    process.env.RELAY_TEST_CLI !== "1",
    "Requires isolated CLI installations",
  );
  const home = await mkdtemp(resolve(".cache/relay-cli-api-"));
  try {
    await installClis(home);
    const reviewKey = crypto.randomUUID();
    const { app, page, errors } = await launchDesktop(home, home, true, {
      reviewKey,
    });
    try {
      const main = page.locator("main");
      const button = (name: string) =>
        main.getByRole("button", { name, exact: true });
      await main
        .locator("summary")
        .filter({ hasText: "Models and instructions" })
        .click();
      await button("Enable model connections").click();
      await expect(button("Check Codex")).toBeVisible();
      await expect(
        main.getByRole("button", { name: /Check (Codex|OpenCode)-API/ }),
      ).toHaveCount(0);
      await page.keyboard.press("F2");
      await main.getByText("Model gateway · Local only").click();
      await button("Enable external requests").click();
      await main.getByText("Model gateway · External requests enabled").click();
      await main
        .locator("summary")
        .filter({ hasText: "Local · unchecked" })
        .click();
      const reviews = await app.evaluateHandle(({ dialog }, key) => {
        const seen: string[] = [];
        dialog.showMessageBox = async (
          _win,
          opts?: Electron.MessageBoxOptions,
        ) => {
          const detail = opts?.detail ?? "";
          const name = detail.match(/for (Codex-API|OpenCode-API) /)?.[1];
          if (
            !name ||
            !detail.includes("https://example.invalid/v1") ||
            !detail.includes("configured API key") ||
            JSON.stringify(opts).includes(key)
          )
            throw Error("Unexpected API prompt");
          seen.push(name);
          return { response: 0, checkboxChecked: false };
        };
        return seen;
      }, reviewKey);
      const expected: string[] = [];
      for (const name of ["Codex-API", "OpenCode-API"]) {
        expected.push(name);
        await button("Check " + name + " models").click();
        await expect.poll(() => reviews.jsonValue()).toEqual(expected);
        await expect(page.getByText(/Permission denied/).first()).toBeVisible();
      }
      expect(await page.locator("body").innerText()).not.toContain(reviewKey);
      await page.screenshot({ path: info.outputPath("cli-api.png") });
      expect(errors).toEqual([]);
    } finally {
      await app.close();
    }
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test("reviews a Codex file, authorizes one OpenCode file and applies two checked edits", async ({}, info) => {
  await reviewPair(info, false);
});

test("reviews a Codex file and commits both checked edits after Git approval", async ({}, info) => {
  await reviewPair(info, true);
});

test("reviews a Codex file and merges two isolated task branches after approval", async ({}, info) => {
  await reviewPair(info, true, true);
});

async function reviewPair(info: TestInfo, commit: boolean, branches = false) {
  test.skip(process.env.RELAY_TEST_CLI !== "1", "Requires installed CLIs");
  const home = await mkdtemp(resolve(".cache/relay-file-"));
  const root = join(home, "notes");
  const requests: string[] = [];
  const server = createServer(async (req, res) => {
    if (req.url === "/v1/models" && req.method === "GET") {
      res.end(JSON.stringify({ data: [{ id: "writer" }] }));
      return;
    }
    if (req.url !== "/v1/chat/completions" || req.method !== "POST") {
      res.writeHead(404).end();
      return;
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push(body);
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    if (body.includes("adjustScore")) {
      res.end(
        'data: {"choices":[{"delta":{"content":"export const adjustScore = x => x + 1;"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
      );
      return;
    }
    if (body.includes("sourceCheck")) {
      res.end(
        'data: {"choices":[{"delta":{"content":"export const sourceCheck = 2;"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
      );
      return;
    }
    res.end(
      'data: {"choices":[{"delta":{"content":"# Summary ✦"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
    );
  });
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const addr = server.address();
    if (!addr || typeof addr === "string") throw Error();
    await mkdir(root);
    await installClis(home, true);
    const { app, page, errors } = await launchDesktop(
      home,
      root,
      false,
      addr.port,
    );
    try {
      page.setDefaultTimeout(12000);
      const main = page.locator("main");
      const click = (name: string) =>
        page.getByRole("button", { name, exact: true }).first().click();
      await click("New mission");
      await click("Choose folder");
      await expect(
        page.getByRole("button", { name: "notes", exact: true }),
      ).toBeVisible();
      await page.keyboard.press("F2");
      await main.getByText("Model gateway · Local only").click();
      await click("Enable external requests");
      await main.getByText("Model gateway · External requests enabled").click();
      await main
        .locator("summary")
        .filter({ hasText: "Local · unchecked" })
        .click();
      await app.evaluate(({ dialog }, folder) => {
        let declined = false;
        dialog.showMessageBox = async (_w, o?: Electron.MessageBoxOptions) => {
          const detail = o?.detail ?? "";
          const path =
            detail.includes(folder + "/relay-") && detail.includes('.md"');
          let allow =
            detail.startsWith("Read the local model catalog") ||
            (path &&
              detail.startsWith("Stage a Markdown draft") &&
              detail.includes("Codex writes and reads")) ||
            (path &&
              detail.startsWith("Allow RELAY to create") &&
              o?.buttons?.[1] === "Send and create file");
          if (
            path &&
            o?.message === "Create the reviewed file?" &&
            detail.endsWith("# Summary ✦")
          ) {
            allow = declined;
            declined = true;
          }
          return { response: allow ? 1 : 0, checkboxChecked: false };
        };
      }, root);
      const preview = async (name: string, mode: string) => {
        await click("Check " + name + " models");
        await main
          .getByLabel("Preferred model")
          .selectOption({ label: name + " · writer" });
        await main
          .getByRole("textbox", { name: "Task", exact: true })
          .fill("Draft a short summary");
        await main.getByLabel("Task output").selectOption(mode);
        await click("Preview agent task");
        await expect(main.getByLabel("Task output")).toHaveValue("");
      };
      await preview("Codex", "review");
      await click("Review send");
      await expect(
        main.getByText(/Codex verified the isolated draft/),
      ).toBeVisible({ timeout: 15000 });
      await click("Review file");
      await expect(page.getByText(/Permission denied/).first()).toBeVisible();
      expect(await readdir(root)).toEqual([]);
      await page.screenshot({ path: info.outputPath("draft-review.png") });
      await click("Review file");
      await expect(
        main.getByText(/New file created and verified/),
      ).toBeVisible();
      expect(await readdir(root)).toHaveLength(1);
      await click("Settings");
      await page.getByLabel(/Execution mode/).selectOption("Autopilot");
      await expect(page.getByLabel("Current execution mode")).toHaveText(
        "Autopilot",
      );
      await page.keyboard.press("F2");
      const open = main
        .locator("summary")
        .filter({ hasText: "Local · unchecked" });
      if (
        !(await main
          .getByRole("button", { name: "Check OpenCode models" })
          .isVisible())
      )
        await open.click();
      await preview("OpenCode", "automatic");
      await click("Review send and file");
      await expect(main.getByText(/New file created and verified/)).toBeVisible(
        { timeout: 15000 },
      );
      const files = await readdir(root);
      expect(files).toHaveLength(2);
      for (const name of files) {
        expect(name).toMatch(/^relay-[0-9a-f-]{36}\.md$/);
        expect(await readFile(join(root, name), "utf8")).toBe("# Summary ✦");
      }
      expect(requests).toHaveLength(2);
      expect(requests.join("")).not.toContain(root);

      const source = join(root, "score.ts");
      await click("Check Codex models");
      // Finish the account check before replacing its native approval handler.
      await main
        .getByLabel("Preferred model")
        .selectOption({ label: "Codex · writer" });
      const initial = "export const sourceCheck = 1;";
      await writeFile(source, initial);
      await app.evaluate(({ dialog }, path) => {
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [path],
        });
        let declined = false;
        dialog.showMessageBox = async (_w, o?: Electron.MessageBoxOptions) => {
          const detail = o?.detail ?? "";
          let allow =
            detail.includes(path) &&
            detail.startsWith("Share the full contents of") &&
            detail.includes("sourceCheck = 1") &&
            detail.includes("Codex");
          if (
            detail.includes(path) &&
            o?.message === "Apply this source edit?" &&
            detail.includes("- export const sourceCheck = 1;") &&
            detail.includes("+ export const sourceCheck = 2;")
          ) {
            allow = declined;
            declined = true;
          }
          if (
            detail.includes(path) &&
            o?.message === "Restore the original file?" &&
            detail.includes("+ export const sourceCheck = 1;")
          )
            allow = true;
          return { response: allow ? 1 : 0, checkboxChecked: false };
        };
      }, source);
      await main
        .getByRole("textbox", { name: "Task", exact: true })
        .fill("Change the count to two");
      await main.getByLabel("Task output").selectOption("edit");
      await click("Choose source and preview");
      await click("Review send");
      const action = main.getByRole("button", {
        name: "Review edit",
        exact: true,
      });
      await expect(action).toBeVisible({ timeout: 15000 });
      await action.focus();
      await action.press("Enter");
      await expect(page.getByText(/Permission denied/).first()).toBeVisible();
      expect(await readFile(source, "utf8")).toBe(initial);
      for (const width of [1366, 1024, 360]) {
        await page.setViewportSize({ width, height: 768 });
        await action.scrollIntoViewIfNeeded();
        await expect(action).toBeInViewport();
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        await page.screenshot({
          path: info.outputPath("edit-" + width + ".png"),
        });
      }
      await click("Review edit");
      await expect(main.getByText(/Edit applied and verified/)).toBeVisible();
      expect(await readFile(source, "utf8")).toBe(
        "export const sourceCheck = 2;",
      );
      await click("Review undo");
      await expect(
        main.getByText(/Original restored and verified/),
      ).toBeVisible();
      expect(await readFile(source, "utf8")).toBe(initial);
      expect(requests).toHaveLength(3);
      expect(requests[2]).toContain("sourceCheck = 1");
      expect(requests[2]).not.toContain("score.ts");
      expect(requests[2]).not.toContain(root);
      await click("Dismiss task");
      const modulePath = join(root, "adjust.mjs");
      const base = "export const adjustScore = x => x - 1;";
      await writeFile(modulePath, base);
      const git = (...args: string[]) =>
        execFileSync(
          "git",
          [
            "-C",
            root,
            "-c",
            "user.name=Test",
            "-c",
            "user.email=test@example.org",
            "-c",
            "commit.gpgsign=false",
            ...args,
          ],
          { encoding: "utf8" },
        ).trim();
      if (commit) {
        git("init", "-q", "-b", "main");
        git("add", "score.ts", "adjust.mjs");
        git("commit", "-qm", "baseline");
      }
      const before = commit ? git("rev-parse", "HEAD") : "";
      await app.evaluate(({ dialog }, path) => {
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
            detail.includes(path) &&
            detail.includes("QuickJS") &&
            detail.includes("adjustScore(937) expects 938") &&
            (detail.startsWith("Share the full contents of") ||
              (options?.message === "Apply this source edit?" &&
                detail.includes("passed · adjustScore(-1) expects 0") &&
                detail.includes("+ export const adjustScore = x => x + 1;")));
          return { response: allow ? 1 : 0, checkboxChecked: false };
        };
      }, modulePath);
      await main
        .getByLabel("Preferred model")
        .selectOption({ label: "OpenCode · writer" });
      await main
        .getByRole("textbox", { name: "Task", exact: true })
        .fill("Increment the score.");
      await main.getByLabel("Task output").selectOption("edit");
      await click("Add function check");
      await click("Remove check");
      await click("Add function check");
      await main.getByLabel("Export name").fill("adjustScore");
      await main.getByLabel("Arguments 1").fill("[937]");
      await main.getByLabel("Expected result 1").fill("wrong");
      await expect(
        main.getByRole("button", { name: "Choose source and preview" }),
      ).toBeDisabled();
      await main.getByLabel("Expected result 1").fill("938");
      await click("Add case");
      await click("Remove last case");
      await click("Add case");
      await main.getByLabel("Arguments 2").fill("[-1]");
      await main.getByLabel("Expected result 2").fill("0");
      for (const width of [1366, 1024, 360]) {
        await page.setViewportSize({ width, height: 768 });
        await main
          .getByText("Local function check", { exact: true })
          .evaluate((el) => el.scrollIntoView({ block: "start" }));
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        await page.screenshot({
          path: info.outputPath("cases-" + width + ".png"),
        });
      }
      await click("Choose source and preview");
      await expect(
        main.getByText(/adjustScore\(937\) expects 938/),
      ).toBeVisible();
      await click("Review send");
      await expect(
        main.getByText(/passed · adjustScore\(-1\) expects 0/),
      ).toBeVisible({ timeout: 15000 });
      expect(requests).toHaveLength(4);
      expect(requests[3]).not.toMatch(/937|938|adjust\.mjs/);
      expect(await readFile(modulePath, "utf8")).toBe(base);
      for (const width of [1366, 1024, 360]) {
        await page.setViewportSize({ width, height: 768 });
        await action.focus();
        const evidence = main.getByText("Draft results · QuickJS");
        await evidence.evaluate((el) => el.scrollIntoView({ block: "start" }));
        await expect(evidence).toBeInViewport();
        await expect(action).toBeInViewport();
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        await page.screenshot({
          path: info.outputPath("behavior-" + width + ".png"),
        });
      }
      await app.evaluate(
        ({ dialog }, [ts, js]) => {
          dialog.showOpenDialog = async () => ({
            canceled: false,
            filePaths: [ts],
          });
          let declined = false;
          let declinedCommit = false;
          let declinedPrepare = false;
          let declinedBranches = false;
          dialog.showMessageBox = async (
            _w,
            o?: Electron.MessageBoxOptions,
          ) => {
            const detail = o?.detail ?? "";
            let allow =
              detail.startsWith("Share the full contents of") &&
              detail.includes(ts) &&
              detail.includes("Codex");
            if (
              (o?.message === "Apply both source edits?" ||
                o?.message === "Create two isolated review branches?" ||
                (o?.message === "Merge both reviewed branches locally?" &&
                  detail.includes("refs/heads/main") &&
                  detail.includes("relay/task/edit1-") &&
                  detail.includes("relay/task/edit2-") &&
                  detail.includes("diff --git")) ||
                o?.message === "Prepare a local Git review?" ||
                (o?.message === "Commit both edits locally?" &&
                  detail.includes("refs/heads/main"))) &&
              o.defaultId === 0 &&
              [
                ts,
                js,
                "Codex",
                "OpenCode",
                "passed · adjustScore(-1) expects 0",
                "+ export const sourceCheck = 2;",
                "+ export const adjustScore = x => x + 1;",
              ].every((line) => detail.includes(line))
            ) {
              if (o.message === "Prepare a local Git review?") {
                allow = declinedPrepare;
                declinedPrepare = true;
              } else if (o.message === "Create two isolated review branches?") {
                allow = declinedBranches;
                declinedBranches = true;
              } else if (
                o.message === "Commit both edits locally?" ||
                o.message === "Merge both reviewed branches locally?"
              ) {
                allow = declinedCommit;
                declinedCommit = true;
              } else {
                allow = declined;
                declined = true;
              }
            }
            return { response: allow ? 1 : 0, checkboxChecked: false };
          };
        },
        [source, modulePath],
      );
      await main
        .getByLabel("Preferred model")
        .selectOption({ label: "Codex · writer" });
      await main
        .getByRole("textbox", { name: "Task", exact: true })
        .fill("Set the count to two.");
      await main.getByLabel("Task output").selectOption("edit");
      await click("Choose source and preview");
      await click("Review send");
      const choice = main
        .getByRole("combobox", { name: "Review with" })
        .first();
      await expect(choice).toBeVisible({ timeout: 15000 });
      expect(requests).toHaveLength(5);
      expect(requests[4]).not.toMatch(/adjustScore|937|938|score\.ts/);
      await expect(choice).toHaveValue("");
      await choice.selectOption({ index: 1 });
      const both = main.getByRole("button", { name: "Review both edits" });
      for (const width of [1366, 1024, 360]) {
        await page.setViewportSize({ width, height: 768 });
        await both.focus();
        await both.evaluate((el) => el.scrollIntoView({ block: "center" }));
        await expect(choice).toBeInViewport();
        expect(await choice.evaluate((el) => el.clientWidth)).toBeGreaterThan(
          250,
        );
        await expect(both).toBeInViewport();
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        await page.screenshot({
          path: info.outputPath("pair-" + width + ".png"),
        });
      }
      await both.press("Enter");
      await expect(page.getByText(/Permission denied/).first()).toBeVisible();
      expect(await readFile(source, "utf8")).toBe(initial);
      expect(await readFile(modulePath, "utf8")).toBe(base);
      if (commit) {
        await click("Prepare Git review");
        await expect(page.getByText(/Permission denied/).first()).toBeVisible();
        await expect(
          main.getByRole("button", { name: "Review local commit" }),
        ).toHaveCount(0);
        expect(git("rev-parse", "HEAD")).toBe(before);
        await click("Prepare Git review");
        await expect(main.getByText(/Local branch · main/)).toBeVisible();
        expect(git("rev-parse", "HEAD")).toBe(before);
        await page.screenshot({
          path: info.outputPath("local-commit-360.png"),
        });
        if (branches) {
          await click("Validate in separate branches");
          await expect(
            page.getByText(/Permission denied/).first(),
          ).toBeVisible();
          expect(git("branch", "--list", "relay/*")).toBe("");
          await click("Validate in separate branches");
          const combined = main.getByRole("region", {
            name: "Combined branch review",
          });
          await expect(combined).toContainText("diff --git");
          await expect(combined).toContainText("relay/task/edit2-");
          await expect(combined.locator("summary")).toHaveCount(2);
          await combined.locator("summary").first().press("Enter");
          await expect(combined.getByText(/relay\/task\/edit1-/)).toBeVisible();
          await combined.locator("summary").first().press("Enter");
          expect(git("branch", "--list", "relay/*").split("\n")).toHaveLength(
            2,
          );
          for (const width of [1366, 360]) {
            await page.setViewportSize({ width, height: 768 });
            await combined.scrollIntoViewIfNeeded();
            expect(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            ).toBe(true);
            await page.screenshot({
              path: info.outputPath("workspace-" + width + ".png"),
            });
          }
        }
        await click(branches ? "Review branch merge" : "Review local commit");
        await expect(page.getByText(/Permission denied/).first()).toBeVisible();
        expect(git("rev-parse", "HEAD")).toBe(before);
        expect(await readFile(source, "utf8")).toBe(initial);
        expect(await readFile(modulePath, "utf8")).toBe(base);
        await click(branches ? "Review branch merge" : "Review local commit");
      } else await both.press("Enter");
      await expect(
        main.getByRole("button", { name: "Review undo" }),
      ).toHaveCount(2);
      if (commit) {
        expect(git("rev-parse", "HEAD^")).toBe(before);
        expect(
          git("show", "-s", "--format=%P", "HEAD").split(" "),
        ).toHaveLength(branches ? 3 : 1);
        expect(git("branch", "--list", "relay/*")).toBe("");
        expect(
          git("worktree", "list", "--porcelain").split("worktree "),
        ).toHaveLength(2);
        expect(git("diff", "--name-only", before, "HEAD")).toBe(
          "adjust.mjs\nscore.ts",
        );
      } else expect(await readdir(root)).not.toContain(".git");
      expect(await readFile(source, "utf8")).toBe(
        "export const sourceCheck = 2;",
      );
      expect(requests).toHaveLength(5);

      await expect
        .poll(() => readFile(modulePath, "utf8"))
        .toBe("export const adjustScore = x => x + 1;");
      expect(errors).toEqual([]);
    } finally {
      await app.close();
    }
  } finally {
    server.close();
    server.closeAllConnections();
    await rm(home, { recursive: true, force: true });
  }
}

test("reviews a dedicated Codex account task in Team and keeps it out of Core", async ({}, info) => {
  await accountReview(info, "ok");
});

test("warns after stopping a dedicated Codex account task during a reply", async ({}, info) => {
  await accountReview(info, "hold");
});

async function accountReview(info: TestInfo, mode: "ok" | "hold") {
  test.skip(process.env.RELAY_TEST_CLI !== "1", "Requires Bubblewrap and cc");
  const home = await mkdtemp(join(tmpdir(), "relay-native-"));
  try {
    accountRuntime(home);
    accountProfile(home, mode);
    const { app, page, errors } = await launchDesktop(home, home, true);
    try {
      const main = page.locator("main");
      const button = (name: string) =>
        main.getByRole("button", { name, exact: true });
      await main
        .locator("summary")
        .filter({ hasText: "Models and instructions" })
        .click();
      await button("Enable model connections").click();
      await expect(
        main.getByRole("button", { name: /Check Codex-Account/ }),
      ).toHaveCount(0);
      await page.keyboard.press("F2");
      await main.getByText("Model gateway · Local only").click();
      await button("Enable external requests").click();
      await main.getByText("Model gateway · External requests enabled").click();
      await main
        .locator("summary")
        .filter({ hasText: "Codex-Account · unchecked" })
        .click();
      const consent = (send: boolean) =>
        app.evaluate(({ dialog }, send) => {
          dialog.showMessageBox = async (...args: unknown[]) => {
            const detail =
              (args.at(-1) as Electron.MessageBoxOptions).detail ?? "";
            const accept =
              detail.includes("dedicated ChatGPT login") &&
              (detail.includes("Check models and usage limits") ||
                (send &&
                  detail.includes("Model · reviewed") &&
                  detail.includes("approved text") &&
                  detail.includes("Do not use tools.")));
            return { response: accept ? 1 : 0, checkboxChecked: false };
          };
        }, send);
      await consent(false);
      await button("Check Codex-Account models").click();
      await expect(main.getByText(/Primary 70%/)).toBeVisible();
      await main
        .getByLabel("Preferred model")
        .selectOption({ label: "Codex-Account · Listed model" });
      await main
        .getByRole("textbox", { name: "Task", exact: true })
        .fill("approved text");
      await button("Preview agent task").click();
      await expect(
        main.getByText(/Codex-Account · reviewed · preview/),
      ).toBeVisible();
      for (const width of [1366, 360]) {
        await app.evaluate(
          ({ BrowserWindow }, width) =>
            BrowserWindow.getAllWindows()[0].setContentSize(width, 720),
          width,
        );
        await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
        await main
          .getByText(/OpenAI · Dedicated ChatGPT login/)
          .scrollIntoViewIfNeeded();
        expect(
          await main.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        ).toBe(true);
        await page.screenshot({
          path: info.outputPath("account-" + width + ".png"),
        });
      }
      await button("Review send").click();
      await expect(page.getByText(/Permission denied/).first()).toBeVisible();
      await expect(
        main.getByText(/Codex-Account · reviewed · preview/),
      ).toBeVisible();
      await consent(true);
      await button("Review send").click();
      await expect(
        main.getByText("Reviewed reply", { exact: true }),
      ).toBeVisible();
      if (mode === "hold") {
        await button("Stop task").click();
        await expect(
          main.getByText("Reviewed reply", { exact: true }),
        ).toHaveCount(0);
      } else {
        await expect(main.getByText(/reported total 41/)).toBeVisible();
      }
      const recent = main.getByText("Recent tasks · 1", { exact: true });
      await recent.focus();
      await page.keyboard.press("Enter");
      await expect(
        main
          .locator("article")
          .getByText(
            mode === "hold"
              ? "The provider may have received the prompt. Check the account before sending it again."
              : "Reply received.",
            { exact: true },
          ),
      ).toBeVisible();
      expect(
        await main.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      ).toBe(true);
      expect(errors).toEqual([]);
    } finally {
      await app.close();
    }
  } finally {
    await rm(home, { recursive: true, force: true });
  }
}
