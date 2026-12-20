import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const startURL = "relay://app/index.html";
export const securityHeaders = {
  "Content-Security-Policy": [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; "),
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store",
};

export const rendererFlags = {
  spellcheck: false,
  sandbox: true,
  contextIsolation: true,
  webSecurity: true,
  nodeIntegration: false,
  nodeIntegrationInWorker: false,
  nodeIntegrationInSubFrames: false,
  allowRunningInsecureContent: false,
  webviewTag: false,
  navigateOnDragDrop: false,
} as const;

export function rendererURL(packaged: boolean, dev?: string) {
  if (packaged || !dev) return startURL;
  if (!/^http:\/\/(?:127\.0\.0\.1|localhost):[1-9]\d{0,4}\/?$/.test(dev))
    throw Error("Expected a local development server.");
  return new URL(dev).href;
}

const contentTypes: Record<string, string> = {
  js: "text/javascript",
  css: "text/css",
  woff2: "font/woff2",
  png: "image/png",
  svg: "image/svg+xml",
};
export function asset(url: string) {
  if (url === startURL) return { name: "index.html", type: "text/html" };
  const match =
    /^relay:\/\/app\/assets\/([A-Za-z0-9_-]+\.(js|css|woff2|png|svg))$/.exec(
      url,
    );
  if (!match) return;
  return { name: "assets/" + match[1], type: contentTypes[match[2]] };
}
export function serveRenderer(root: string) {
  return async (request: Request) => {
    const resource = asset(request.url);
    if (!resource || request.method !== "GET")
      return new Response(null, { status: 403 });
    try {
      const bytes = await readFile(join(root, resource.name));
      return new Response(bytes, {
        headers: { ...securityHeaders, "Content-Type": resource.type },
      });
    } catch {
      return new Response(null, { status: 404 });
    }
  };
}

export function allowedRequest(entry: string, raw: string) {
  if (entry === startURL) return !!asset(raw);
  try {
    const dev = new URL(entry),
      url = new URL(raw);
    return (
      ["http:", "ws:"].includes(url.protocol) &&
      url.host === dev.host &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
