import { expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Research } from "../../src/core/research";
import { Broker, authorize } from "../../src/core/policy";
import { application, launch } from "../../src/core/apps";
import { Relay } from "../../src/core/relay";
import { compare } from "../../src/core/compare";
import { localPage } from "../../src/shared/tools";
it("denies unknown paths and limits delegated authority", () => {
  const user = {
    worker: "owner",
    tools: ["read"],
    project: "a",
    denied: [],
    expires: Date.now() + 1000,
  };
  expect(authorize(user, { ...user, worker: "delegate" }, "a", "read")).toBe(
    true,
  );
  expect(authorize(user, { ...user, tools: ["write"] }, "a", "write")).toBe(
    false,
  );
  expect(authorize(user, { ...user, denied: ["read"] }, "a", "read")).toBe(
    false,
  );
  expect(authorize(user, user, "b", "read")).toBe(false);
  for (const url of [
    "file:///etc",
    "http://localhost:8080/",
    "http://127.0.0.1:8080/../",
    "https://example.com/",
  ])
    expect(localPage.safeParse(url).success).toBe(false);
});
it("reopens a grant, launches a disposable process, rejects changed inputs and runs scoped MCP comparison", async () => {
  const root = mkdtempSync(join(tmpdir(), "relay-app-"));
  let r = new Relay(root, "migrations");
  try {
    const executable = realpathSync("/usr/bin/true");
    const alias = join(root, "alias");
    symlinkSync(executable, alias);
    expect(() => application(alias)).toThrow("Unreviewed application.");
    const target = application(executable),
      controller = new AbortController();
    new Broker(r).remember("launch", target, Date.now() + 30000);
    r.db.close();
    r = new Relay(root, "migrations");
    const broker = new Broker(r);
    expect(await launch(broker, target, controller.signal)).toBeGreaterThan(0);
    expect(broker.permits("launch", { ...target, args: ["extra"] })).toBe(
      false,
    );
    broker.revoke("launch");
    await expect(launch(broker, target, controller.signal)).rejects.toThrow();
    const snap = await r.handle({ op: "pick", args: {} }, "tests/notes");
    const changes = await compare(
      r,
      {
        project: snap.project!,
        a: snap.sources[0].id,
        b: snap.sources[1].id,
        left: snap.sources[0].revision,
        right: snap.sources[1].revision,
      },
      controller.signal,
    );
    expect(changes.join("")).toContain("Playback");
  } finally {
    r.db.close();
    rmSync(root, { recursive: true, force: true });
  }
});
it("extracts a cited local page without contacting a form, a redirect target or any subresource", async () => {
  let requests: string[] = [];
  const server = createServer((req, res) => {
    requests.push(req.method + " " + req.url);
    if (req.url === "/redirect") {
      res.writeHead(302, { Location: "/private" });
      res.end();
      return;
    }
    res.writeHead(200, { "content-type": "text/html" });
    res.end(
      '<h1>Local archive</h1><p>Playback review</p><img src="/private"><form method="POST" action="/send"><button>Send</button></form><script>fetch("/private")</script>',
    );
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  try {
    const addr = server.address();
    if (!addr || typeof addr === "string") throw Error();
    const origin = "http://127.0.0.1:" + addr.port;
    const browser = new Research(false),
      signal = new AbortController().signal;
    const report = await browser.extract(origin + "/", signal, () =>
      signal.throwIfAborted(),
    );
    expect(report.text).toContain("Playback review");
    expect(report.engine).toBe("Chromium");
    expect(report.url).toBe(origin + "/");
    expect(report.forms).toBe(1);
    expect(browser.deny(report.revision)).toContain("denied");
    expect(requests).toEqual(["GET /"]);
    requests = [];
    await expect(
      browser.extract(origin + "/redirect", signal, () =>
        signal.throwIfAborted(),
      ),
    ).rejects.toThrow();
    expect(requests).toEqual(["GET /redirect"]);
  } finally {
    server.close();
  }
}, 20000);
