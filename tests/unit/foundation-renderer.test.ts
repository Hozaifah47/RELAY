import { describe, expect, it } from "vitest";
import {
  allowedRequest,
  asset,
  rendererFlags,
  rendererURL,
  serveRenderer,
  startURL,
} from "../../src/main/renderer-policy";
import { commands, validate } from "../../src/shared/protocol";

describe("renderer trust boundary", () => {
  it("locks packaged rendering to the application and permits only exact loopback development origins", () => {
    expect(rendererURL(true, "https://untrusted.invalid")).toEqual(startURL);
    expect(rendererURL(false)).toEqual(startURL);
    for (const value of [
      "file:///tmp/index.html",
      "https://localhost:8080/",
      "http://0.0.0.0:8080/",
      "http://localhost:1234/login",
      "http://127.0.0.1:5173@evil.invalid/",
      "http://localhost:70000/",
    ])
      expect(() => rendererURL(false, value)).toThrow();
    const url = rendererURL(false, "http://127.0.0.1:5173");
    expect(allowedRequest(url, url + "@vite/client")).toBe(true);
    expect(allowedRequest(url, "ws://127.0.0.1:5173/some")).toBe(true);
    expect(allowedRequest(url, "http://127.0.0.1:5174/")).toBe(false);
    expect(allowedRequest(url, "https://127.0.0.1:5173/")).toBe(false);
    expect(allowedRequest(startURL, url)).toBe(false);
  });
  it("allows the built entry and asset names only", async () => {
    const serve = serveRenderer("src/renderer");
    const page = await serve(new Request(startURL));
    expect(page.status).toBe(200);
    expect(page.headers.get("content-security-policy")).toContain(
      "connect-src 'none'",
    );
    expect(
      (await serve(new Request(startURL, { method: "POST" }))).status,
    ).toBe(403);
    expect(asset("relay://app/assets/index-Dp0_.js")).toEqual({
      name: "assets/index-Dp0_.js",
      type: "text/javascript",
    });
    for (const path of [
      "relay://other/index.html",
      "relay://app/../secret",
      "file:///tmp/data",
      "relay://app/assets/../index.js",
      "relay://app/assets/a%2fb.js",
      "relay://app/assets/notes.db",
      "relay://app/index.html#key",
      "relay://app/assets/test.js?file=foo",
      "relay://app/assets/privileged.cjs",
    ])
      expect(asset(path)).toBeUndefined();
  });
  it("keeps the privileged renderer capabilities disabled", () => {
    expect(rendererFlags).toMatchObject({
      spellcheck: false,
      sandbox: true,
      webSecurity: true,
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      webviewTag: false,
      allowRunningInsecureContent: false,
    });
    expect(() => validate("snapshot", { folder: "/tmp" })).toThrow();
    expect(() =>
      validate("plan", { target: "anything", tool: "delete" }),
    ).toThrow();
    for (const forbidden of [
      "constructor",
      "__proto__",
      "invoke",
      "exec",
      "readFile",
      "send",
      "on",
      "spawn",
    ]) {
      expect(() => validate(forbidden, {})).toThrow();
      expect(Object.hasOwn(commands, forbidden)).toBe(false);
    }
  });
});
