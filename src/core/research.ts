import { localPage, report } from "../shared/tools";
import { hash, sensitive } from "./files";
import { createRequire } from "node:module";
export class Research {
  private current?: string;
  constructor(private sandbox = true) {}
  async extract(target: string, signal: AbortSignal) {
    const url = localPage.parse(target);
    const { chromium } = createRequire(
      typeof __filename === "string" ? __filename : import.meta.url,
    )("playwright-core") as typeof import("playwright-core");
    signal.throwIfAborted();
    this.current = undefined;
    const source = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
    });
    const mime = source.headers.get("content-type") ?? "";
    if (!source.ok || !/^text\/(?:html|plain)\b/i.test(mime) || !source.body)
      throw Error("Expected local HTML or text.");
    const parts: Buffer[] = [];
    let bytes = 0;
    for await (const part of source.body) {
      bytes += part.length;
      if (bytes > 1048576) throw Error("Page exceeds 1 MiB.");
      parts.push(Buffer.from(part));
    }
    const browser = await chromium
      .launch({
        headless: true,
        chromiumSandbox: this.sandbox,
        timeout: 12000,
        env: { PATH: "/usr/bin:/bin", LANG: "C.UTF-8" },
      })
      .catch(() => {
        throw Error(
          "Chromium unavailable. Check Playwright installation and sandbox support.",
        );
      });
    const close = () => void browser.close();
    signal.addEventListener("abort", close, { once: true });
    try {
      signal.throwIfAborted();
      const ctx = await browser.newContext({
        javaScriptEnabled: false,
        acceptDownloads: false,
        serviceWorkers: "block",
      });
      const page = await ctx.newPage();
      let used = false;
      await ctx.route("**/*", (route) => {
        const r = route.request();
        if (
          used ||
          r.url() !== url ||
          r.method() !== "GET" ||
          r.resourceType() !== "document" ||
          r.frame() !== page.mainFrame() ||
          r.redirectedFrom()
        )
          return route.abort();
        used = true;
        return route.fulfill({
          status: 200,
          contentType: mime,
          body: Buffer.concat(parts),
          headers: {
            "content-security-policy":
              "default-src 'none'; base-uri 'none'; form-action 'none'; sandbox",
          },
        });
      });
      const response = await page.goto(url, {
        timeout: 8000,
        waitUntil: "domcontentloaded",
      });
      if (
        !response?.ok() ||
        response.url() !== url ||
        page.url() !== url ||
        !/^text\/(?:html|plain)\b/i.test(
          response.headers()["content-type"] ?? "",
        )
      )
        throw Error("Expected an HTML or text response without redirection.");
      const title = (await page.title()).slice(0, 160),
        text = (await page.locator("body").innerText({ timeout: 3000 })).slice(
          0,
          8000,
        );
      if (sensitive.test(title + text))
        throw Error("Page contains potentially sensitive data.");
      const forms = await page.locator("form").count();
      signal.throwIfAborted();
      const revision = (this.current = hash(
        JSON.stringify([url, title, text, forms, Date.now()]),
      ));
      return report.parse({
        url,
        title,
        text,
        stamp: Date.now(),
        forms,
        revision,
      });
    } finally {
      signal.removeEventListener("abort", close);
      await browser.close();
    }
  }
  deny(revision: string) {
    if (!this.current || this.current !== revision)
      throw Error("Expired form.");
    this.current = undefined;
    return "Submission denied. No form data sent.";
  }
}
