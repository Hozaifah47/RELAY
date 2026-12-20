import { afterEach, beforeEach, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  symlinkSync,
  readFileSync,
  mkdirSync,
  linkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { PersonalTools } from "../../src/core/personal";
import { readSelection, runReviewed } from "../../src/core/documents";
import {
  extractSnapshot,
  publicAddress,
  Research,
} from "../../src/core/research";
import { application } from "../../src/core/apps";
import { Relay } from "../../src/core/relay";
import { request, validate } from "../../src/shared/protocol";
import { webPage } from "../../src/shared/tools";
import { parse } from "../../src/renderer/terminal";

let home: string, core: Relay, tools: PersonalTools, file: string;
const signal = new AbortController().signal;
const approval = () => ({
  project: core.authority.project,
  expires: Date.now() + 120000,
});
const select = () =>
  tools.handle(
    { op: "selectFile", args: {} },
    signal,
    { ...approval(), file },
    "once",
  );
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "relay-personal-"));
  file = join(home, "reading.txt");
  writeFileSync(file, "Clock starts\r\n\r\nUse milliseconds.\r\n");
  core = new Relay(home, "migrations");
  tools = new PersonalTools(core);
});
afterEach(() => {
  core.db.close();
  rmSync(home, { recursive: true, force: true });
});

it("admits only named commands and main-owned approval envelopes", () => {
  expect(parse("Open calculator")).toEqual({
    kind: "tool",
    action: "calculator",
  });
  expect(parse("/file")).toEqual({ kind: "tool", action: "file" });
  expect(parse("/read https://example.org/news")).toEqual({
    kind: "tool",
    action: "read",
    url: "https://example.org/news",
  });
  expect(parse("/read http://192.168.0.1/").kind).toBe("error");
  expect(() => validate("selectFile", { file })).toThrow();
  expect(() =>
    validate("runScript", { script: "sh", revision: "0".repeat(64) }),
  ).toThrow();
  const cmd = {
    id: randomUUID(),
    op: "selectFile",
    args: {},
    review: { ...approval(), file },
    grant: "once",
  };
  expect(request.safeParse(cmd).success).toBe(true);
  for (const patch of [
    { review: undefined },
    { grant: undefined },
    { grant: "day" },
    { op: "grantCalculator" },
    { op: "snapshot" },
    { args: { path: file } },
    { review: approval() },
  ])
    expect(request.safeParse({ ...cmd, ...patch }).success).toBe(false);
});

it("blocks links, scoped content, secrets, fake screenshots and oversized inputs", async () => {
  const path = join(home, "alias.txt");
  symlinkSync(file, path);
  await expect(readSelection(path, signal)).rejects.toThrow();
  for (const body of [
    "::node[id=secret scope=reviewer]\nRestricted\n::end",
    "api_key=hidden",
    "a".repeat(1048577),
    "a\x00b",
  ]) {
    writeFileSync(file, body);
    await expect(readSelection(file, signal)).rejects.toThrow();
  }
  const png = join(home, "screen.png");
  writeFileSync(png, "not an image");
  await expect(readSelection(png, signal)).rejects.toThrow();
  writeFileSync(file, "one");
  linkSync(file, join(home, "linked.md"));
  await expect(readSelection(file, signal)).rejects.toThrow();
});
it("checks the executable and full reviewed document before running either fixed script", async () => {
  const events: string[] = [];
  core.activity = (code) => events.push(code);
  await select();
  const revision = tools.current!.file!.revision;
  const binary = application("/usr/bin/mawk").revision;
  for (const script of ["totals", "blanks"] as const) {
    await tools.handle(
      { op: "runScript", args: { script, revision } },
      signal,
      { ...approval(), binary },
      "once",
    );
    expect(tools.current?.message).toContain(
      script === "totals" ? "3 lines · 4 words" : "1 blank",
    );
  }
  expect(events).toEqual([
    "working",
    "done",
    "working",
    "done",
    "working",
    "done",
  ]);
  expect(tools.history().filter((r) => r.state === "verified")).toHaveLength(2);
  expect(readFileSync(file, "utf8")).toContain("Clock starts");
  expect(await runReviewed("totals", "", signal)).toContain("0 lines");
  expect(await runReviewed("blanks", " \t\ntext\n", signal)).toContain(
    "1 blank",
  );
  await expect(
    runReviewed("totals", "words", AbortSignal.abort()),
  ).rejects.toThrow();
});
it("never dispatches expired, absent, cross-workspace or changed-input approvals", async () => {
  await select();
  const args = {
    revision: tools.current!.file!.revision,
    script: "totals" as const,
  };
  const command = { op: "runScript" as const, args };
  const review = {
    ...approval(),
    binary: application("/usr/bin/mawk").revision,
  };
  await expect(tools.handle(command, signal)).rejects.toThrow();
  for (const patch of [
    { expires: 0 },
    { project: randomUUID() },
    { binary: "0".repeat(64) },
  ])
    await expect(
      tools.handle(command, signal, { ...review, ...patch }, "once"),
    ).rejects.toThrow();
  await select();
  writeFileSync(file, "different");
  await expect(tools.handle(command, signal, review, "once")).rejects.toThrow(
    "changed",
  );
  expect(tools.history().some((r) => r.tool === "script")).toBe(false);
  expect(tools.current).toBeUndefined();
});
it("Observe, explicit blocks and revocation win over native review", async () => {
  core.authority.setMode("Observe");
  await select();
  const revision = tools.current!.file!.revision;
  const review = {
    ...approval(),
    binary: application("/usr/bin/mawk").revision,
  };
  for (const mode of ["Observe", "Autopilot"] as const) {
    core.authority.setMode(mode);
    if (mode === "Autopilot") {
      core.authority.block("local", "script");
      await select();
    }
    await expect(
      tools.handle(
        { op: "runScript", args: { revision, script: "totals" } },
        signal,
        review,
        "once",
      ),
    ).rejects.toThrow("blocked");
  }
  core.authority.block("local", "document");
  await expect(select()).rejects.toThrow("blocked");
  expect(tools.history().every((r) => r.tool === "document")).toBe(true);
});
it("keeps content out of durable checks and drops project audit references on revocation", async () => {
  const folder = join(home, "notes");
  mkdirSync(folder);
  writeFileSync(join(folder, "a.txt"), "Initial");
  writeFileSync(join(folder, "b.txt"), "Other");
  const snap = await core.handle({ op: "pick", args: {} }, folder);
  const [a, b] = snap.sources,
    project = snap.project!;
  const compare = {
    op: "compare" as const,
    args: { project, a: a.id, b: b.id, left: a.revision, right: b.revision },
  };
  await tools.handle(compare, signal, approval(), "once");
  expect(tools.current?.comparison?.[0]).toContain("Initial");
  expect(tools.current?.sources?.[0].revision).toBe(a.revision);
  writeFileSync(join(folder, "a.txt"), "Updated");
  await expect(
    tools.handle(compare, signal, approval(), "once"),
  ).rejects.toThrow("changed");
  core.authority.block(project, "compare");
  await expect(
    tools.handle(compare, signal, approval(), "once"),
  ).rejects.toThrow("blocked");
  await select();
  core.db.close();
  core = new Relay(home, "migrations");
  tools = new PersonalTools(core);
  expect(tools.current).toBeUndefined();
  expect(tools.history().length).toBeGreaterThan(0);
  expect(JSON.stringify(tools.history())).not.toMatch(
    /reading.txt|Clock starts|Initial/,
  );
  core.forget(project);
  expect(core.rows("SELECT * FROM tool_scopes")).toHaveLength(0);
});
it("checks the complete DNS answer set and canonical URLs before connection", () => {
  for (const raw of [
    "http://example.org/",
    "https://127.0.0.1/",
    "https://[::1]/",
    "https://user@site.org/",
    "https://public.org:1234/",
    "https://public.org/a?token=value",
    "https://a.local/",
    "https://localhost/",
    "file:///tmp/doc",
    "https://a.org/../b",
    "http://127.0.0.1:4000/ghp_" + "x".repeat(30),
  ])
    expect(webPage.safeParse(raw).success).toBe(false);
  for (const address of [
    "192.168.0.1",
    "169.254.169.254",
    "127.0.0.1",
    "100.64.0.3",
    "10.1.2.3",
    "0.0.0.0",
    "172.31.2.1",
    "::1",
    "::ffff:192.168.0.1",
    "255.255.255.255",
  ])
    expect(() => publicAddress(["8.8.8.8", address])).toThrow();
  expect(publicAddress(["8.8.8.8"])).toBe("8.8.8.8");
});
it("retains only readable text and same-origin review links, never form values", () => {
  const item = extractSnapshot(
    "https://example.org/",
    "<title>Notes</title><p>Result</p><a href='/next'>Next</a><a href='/new' target='_blank'>Popup</a><a href='/file' download>Download</a><a href='https://other.org/'>Other</a><form action='https://other.org/'><input type=file><input value=PRIVATE></form><script>PRIVATE</script>",
    false,
  );
  expect(item.links).toEqual(["https://example.org/next"]);
  expect(item.form).toMatchObject({
    target: "Blocked destination",
    fields: 2,
    uploads: 1,
  });
  expect(JSON.stringify(item)).not.toContain("PRIVATE");
  expect(() =>
    extractSnapshot("https://example.org/", "password=private", true),
  ).toThrow("sensitive");
});
it("checks approval at dispatch and rejects invalid UTF-8 before creating a citation", async () => {
  const hits: string[] = [];
  const server = createServer((request, response) => {
    hits.push(request.url!);
    response.setHeader("content-type", "text/plain");
    response.end(Buffer.from([0xfe, 0xff, 0x41]));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const addr = server.address();
    if (!addr || typeof addr === "string") throw Error();
    const origin = "http://127.0.0.1:" + addr.port;
    const reader = new Research(false);
    await expect(
      reader.extract(origin + "/stale", signal, () => {
        throw Error("Approval expired");
      }),
    ).rejects.toThrow("Approval expired");
    await expect(
      reader.extract(origin + "/invalid", signal, () =>
        signal.throwIfAborted(),
      ),
    ).rejects.toThrow("UTF-8");
    expect(hits).toEqual(["/invalid"]);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
it("blocks all browser work during takeover, rejects attachments and stops a stalled read", async () => {
  const hits: string[] = [];
  const server = createServer((req, res) => {
    hits.push(req.url!);
    if (req.url === "/wait") return;
    res.setHeader("content-type", "text/html");
    if (req.url === "/download")
      res.setHeader("content-disposition", "attachment");
    res.end("<p>Receipt</p><form action='/submit'></form>");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const addr = server.address();
    if (!addr || typeof addr === "string") throw Error();
    const base = "http://127.0.0.1:" + addr.port;
    const read = (path: string, sig = signal) =>
      tools.handle(
        { op: "research", args: { url: base + path } },
        sig,
        approval(),
        "once",
      );
    tools = new PersonalTools(core, new Research(false));
    await read("/");
    const revision = tools.current!.report!.revision;
    const control = (manual: boolean) =>
      tools.handle(
        { op: "browserControl", args: { revision, manual } },
        signal,
      );
    await control(true);
    await expect(read("/private")).rejects.toThrow("control");
    await expect(
      tools.handle({ op: "denyForm", args: { revision } }, signal),
    ).rejects.toThrow();
    await control(false);
    await tools.handle({ op: "denyForm", args: { revision } }, signal);
    await expect(
      tools.handle({ op: "denyForm", args: { revision } }, signal),
    ).rejects.toThrow();
    expect(hits).toEqual(["/"]);
    await expect(read("/download")).rejects.toThrow("downloads");
    const stop = new AbortController();
    server.once("request", () => stop.abort());
    await expect(read("/wait", stop.signal)).rejects.toThrow();
    core.authority.block("local", "research");
    await expect(read("/blocked")).rejects.toThrow();
    expect(hits).toEqual(["/", "/download", "/wait"]);
    expect(tools.current).toBeUndefined();
  } finally {
    server.closeAllConnections();
    server.close();
  }
}, 20000);
