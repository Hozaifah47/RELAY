import { Resolver } from "node:dns/promises";
import { isUtf8 } from "node:buffer";
import { get as httpsGet } from "node:https";
import { get as httpGet, type IncomingMessage } from "node:http";
import { BlockList, isIPv4 } from "node:net";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { parse, type DefaultTreeAdapterTypes } from "parse5";
import { localPage, webPage, report, type Report } from "../shared/tools";
import { hash, sensitive } from "./files";

const excluded = new BlockList();
for (const entry of [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.0.2.0/24",
  "192.31.196.0/24",
  "192.52.193.0/24",
  "192.88.99.0/24",
  "192.168.0.0/16",
  "192.175.48.0/24",
  "198.18.0.0/15",
  "198.51.100.0/24",
  "203.0.113.0/24",
  "224.0.0.0/3",
]) {
  const [network, bits] = entry.split("/");
  excluded.addSubnet(network, Number(bits));
}

export function publicAddress(answers: string[]) {
  if (
    !answers.length ||
    answers.some((ip) => !isIPv4(ip) || excluded.check(ip))
  )
    throw Error("Private or unsupported network destination.");
  return answers[0];
}
async function readPage(
  url: string,
  signal: AbortSignal,
  checkDispatch: () => void,
) {
  const target = new URL(url);
  const local = localPage.safeParse(url).success;
  let address = "127.0.0.1";
  if (!local) {
    const resolver = new Resolver({ timeout: 2500, tries: 2 });
    const stop = () => resolver.cancel();
    signal.throwIfAborted();
    signal.addEventListener("abort", stop, { once: true });
    try {
      address = publicAddress(await resolver.resolve4(target.hostname));
    } finally {
      signal.removeEventListener("abort", stop);
    }
  }
  signal.throwIfAborted();
  // Pin the reviewed host to the checked address. Do not pass through a proxy or a second resolver.
  checkDispatch();
  const source = await new Promise<IncomingMessage>((resolve, reject) => {
    const options = {
      hostname: address,
      port: local ? Number(target.port) : 443,
      path: target.pathname,
      headers: {
        Host: target.host,
        Accept: "text/html, text/plain",
        "Accept-Encoding": "identity",
      },
      agent: false as const,
      signal,
    };
    const req = local
      ? httpGet(options, resolve)
      : httpsGet(
          { ...options, servername: target.hostname, rejectUnauthorized: true },
          resolve,
        );
    req.once("error", reject);
  });
  try {
    const mime = source.headers["content-type"] ?? "";
    if (
      source.statusCode !== 200 ||
      source.headers["content-disposition"] ||
      (source.headers["content-encoding"] &&
        source.headers["content-encoding"] !== "identity") ||
      !/^text\/(?:html|plain)(?:;|$)/i.test(mime)
    )
      throw Error(
        "Only direct HTML and text responses are supported. Redirects and downloads are blocked.",
      );
    const parts: Buffer[] = [];
    let length = 0;
    for await (const part of source) {
      length += part.length;
      if (length > 1048576) throw Error("Page exceeds 1 MiB.");
      parts.push(part);
    }
    const bytes = Buffer.concat(parts);
    if (!isUtf8(bytes) || bytes.includes(0))
      throw Error("Expected a UTF-8 text page.");
    return {
      body: bytes.toString("utf8"),
      plain: /^text\/plain/i.test(mime),
    };
  } finally {
    source.destroy();
  }
}

export function extractSnapshot(url: string, body: string, plain: boolean) {
  const links = new Set<string>();
  let title = "",
    forms = 0,
    form: Report["form"];
  const text: string[] = [];
  if (plain) text.push(body);
  else {
    const queue: DefaultTreeAdapterTypes.Node[] = [parse(body)];
    while (queue.length) {
      const node = queue.pop()!;
      if ("value" in node && node.nodeName === "#text") text.push(node.value);
      if ("tagName" in node) {
        const attr = (key: string) =>
          node.attrs.find((a) => a.name === key)?.value;
        const tag = node.tagName;
        if (tag === "title") {
          title = node.childNodes
            .map((n) => ("value" in n ? n.value : ""))
            .join("")
            .trim()
            .slice(0, 160);
          continue;
        }
        if (
          [
            "script",
            "noscript",
            "style",
            "template",
            "iframe",
            "object",
            "svg",
            "textarea",
            "select",
          ].includes(tag) ||
          attr("hidden") !== undefined
        )
          continue;
        if (
          tag === "a" &&
          attr("href") &&
          links.size < 12 &&
          !attr("target") &&
          attr("download") === undefined
        ) {
          const link = URL.parse(attr("href")!, url);
          if (
            link &&
            link.origin === new URL(url).origin &&
            webPage.safeParse(link.href).success &&
            link.href !== url
          )
            links.add(link.href);
        }
        if (tag === "form") {
          forms++;
          if (!form) {
            const action = URL.parse(attr("action") ?? "", url);
            form = {
              target:
                action &&
                action.origin === new URL(url).origin &&
                webPage.safeParse(action.href).success
                  ? action.href
                  : "Blocked destination",
              method: attr("method")?.toLowerCase() === "post" ? "POST" : "GET",
              fields: 0,
              uploads: 0,
            };
            const items = [...node.childNodes];
            while (items.length) {
              const field = items.pop()!;
              if (!("tagName" in field)) continue;
              if (["input", "textarea", "select"].includes(field.tagName)) {
                form.fields++;
                if (
                  field.attrs.some(
                    (a) =>
                      a.name === "type" && a.value.toLowerCase() === "file",
                  )
                )
                  form.uploads++;
              }
              for (const child of field.childNodes) items.push(child);
            }
          }
          continue;
        }
        if (
          [
            "p",
            "br",
            "div",
            "h1",
            "h2",
            "h3",
            "li",
            "tr",
            "section",
            "a",
          ].includes(tag)
        )
          text.push("\n");
      }
      if ("childNodes" in node)
        for (let i = node.childNodes.length - 1; i >= 0; i--)
          queue.push(node.childNodes[i]);
    }
  }
  const content = plain
    ? body
    : text
        .join(" ")
        .split("\n")
        .map((s) => s.trim().replace(/[ \t]+/g, " "))
        .filter(Boolean)
        .join("\n");
  if (sensitive.test(title + "\n" + content))
    throw Error("Page contains potentially sensitive data.");
  return {
    title,
    text: content.slice(0, 8000),
    truncated: content.length > 8000,
    forms,
    form,
    links: [...links],
  };
}

export class Research {
  private current?: Report;
  constructor(private sandbox = true) {}
  clear() {
    this.current = undefined;
  }
  get manual() {
    return !!this.current?.manual;
  }
  control(revision: string, manual: boolean) {
    if (
      !this.current ||
      this.current.revision !== revision ||
      this.manual === manual
    )
      throw Error("Expired browser review.");
    this.current = { ...this.current, manual };
    return this.current;
  }
  async extract(
    target: string,
    signal: AbortSignal,
    checkDispatch: () => void,
  ) {
    if (this.manual) throw Error("Return control before reading another page.");
    this.clear();
    const url = webPage.parse(target);
    signal.throwIfAborted();
    const source = await readPage(
      url,
      AbortSignal.any([signal, AbortSignal.timeout(8000)]),
      checkDispatch,
    );
    const snapshot = extractSnapshot(url, source.body, source.plain);
    signal.throwIfAborted();
    const { chromium } = createRequire(
      typeof __filename === "string" ? __filename : import.meta.url,
    )("playwright-core") as typeof import("playwright-core");
    const browser = await chromium
      .launch({
        headless: true,
        chromiumSandbox: this.sandbox,
        timeout: 8000,
        env: { PATH: "/usr/bin:/bin", LANG: "C.UTF-8" },
      })
      .catch(() => undefined);
    if (browser) {
      const close = () => void browser.close();
      signal.addEventListener("abort", close, { once: true });
      try {
        signal.throwIfAborted();
        const ctx = await browser.newContext({
          javaScriptEnabled: false,
          acceptDownloads: false,
          serviceWorkers: "block",
          offline: true,
        });
        await ctx.route("**/*", (r) => r.abort());
        const page = await ctx.newPage();
        page.on("popup", (p) => void p.close());
        page.on("download", (d) => void d.cancel());
        const safe = snapshot.text
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;")
          .replaceAll(">", "&gt;");
        await page.setContent(
          "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; form-action 'none'\"><pre>" +
            safe +
            "</pre>",
          { timeout: 3000 },
        );
        const rendered = await page.locator("pre").innerText({ timeout: 3000 });
        if (rendered.trim() !== snapshot.text.replaceAll("\r\n", "\n").trim())
          throw Error("Browser snapshot mismatch.");
      } finally {
        signal.removeEventListener("abort", close);
        await browser.close();
      }
    }
    signal.throwIfAborted();
    this.current = report.parse({
      ...snapshot,
      url,
      stamp: Date.now(),
      manual: false,
      rejected: false,
      engine: browser ? "Chromium" : "Static parser",
      sourceHash: hash(source.body),
      revision: hash(JSON.stringify([url, randomUUID()])),
    });
    return this.current;
  }
  deny(revision: string) {
    if (
      this.manual ||
      !this.current?.form ||
      this.current.rejected ||
      this.current.revision !== revision
    )
      throw Error("Expired form.");
    this.current = { ...this.current, rejected: true };
    return "Submission denied. No form data sent.";
  }
}
