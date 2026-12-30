import { it, expect } from "vitest";
import { once } from "node:events";
import { createServer } from "node:http";
import { connectMcp } from "../../src/core/adapters/t3-mcp";
import { t3Authorization } from "../../src/shared/execution";

it("keeps OAuth on loopback, binds the callback and reads the advertised tools through the SDK", async () => {
  let origin = "";
  const checks: string[] = [];
  const mutations = [
    "t3_thread_launch",
    "t3_thread_send",
    "t3_thread_interrupt",
  ];
  const server = createServer(async (req, res) => {
    const path = req.url ?? "";
    res.setHeader("Content-Type", "application/json");
    const json = (value: unknown) => res.end(JSON.stringify(value));
    let body = "";
    for await (const chunk of req) body += chunk;
    if (path.startsWith("/.well-known/oauth-protected-resource"))
      return json({
        resource: origin + "/mcp",
        authorization_servers: [origin],
      });
    if (path.startsWith("/.well-known/oauth-authorization-server"))
      return json({
        issuer: origin,
        authorization_endpoint: origin + "/oauth/mcp/authorize",
        token_endpoint: origin + "/token",
        registration_endpoint: origin + "/register",
        token_endpoint_auth_methods_supported: ["none"],
        response_types_supported: ["code"],
        code_challenge_methods_supported: ["S256"],
      });
    if (path === "/register")
      return json({ ...JSON.parse(body), client_id: "relay-test" });
    if (path === "/token") {
      const fields = new URLSearchParams(body);
      if (fields.get("code") !== "receipt" || !fields.get("code_verifier"))
        return res.writeHead(400).end();
      checks.push("exchange");
      return json({
        access_token: "fixture-only",
        token_type: "Bearer",
        expires_in: 60,
      });
    }
    if (path !== "/mcp" || req.headers.authorization !== "Bearer fixture-only")
      return res.writeHead(401).end();
    if (req.method !== "POST") return res.writeHead(405).end();
    const { method, params, id } = JSON.parse(body);
    const respond = (result: unknown) => json({ jsonrpc: "2.0", id, result });
    if (method === "initialize")
      return respond({
        protocolVersion: params.protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: "local", version: "1" },
      });
    if (method === "notifications/initialized") return res.writeHead(202).end();
    if (method === "tools/list")
      return respond({
        tools: [
          ...mutations.map((name) => ({
            name,
            inputSchema: { type: "object", properties: {} },
          })),
          {
            name: "t3_project_list",
            inputSchema: { type: "object", properties: {} },
          },
        ],
      });
    if (method === "tools/call" && mutations.includes(params.name))
      checks.push("mutation");
    if (method === "tools/call" && params.name === "t3_project_list") {
      checks.push("read");
      return respond({ content: [], structuredContent: { projects: [] } });
    }
    res.writeHead(400).end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw Error();
  origin = "http://127.0.0.1:" + address.port;
  const signal = AbortSignal.timeout(9000);
  let callback: Promise<void> | undefined;
  async function authorize(link: string) {
    const u = new URL(link);
    const target = new URL(u.searchParams.get("redirect_uri")!);
    target.searchParams.set("code", "receipt");
    target.searchParams.set("state", "wrong");
    const rejected = await fetch(target, { signal });
    if (rejected.status === 400) checks.push("reject");
    target.searchParams.set("state", u.searchParams.get("state")!);
    const accepted = await fetch(target, { signal });
    if (accepted.ok) checks.push("approve");
  }
  try {
    const session = await connectMcp(
      origin + "/mcp",
      (link) => {
        if (!t3Authorization.safeParse({ t3Authorize: link }).success)
          throw Error("Unsafe redirect");
        for (const suffix of [
          "&access_token=fixture",
          "&scope=write",
          "#fragment",
        ]) {
          expect(
            t3Authorization.safeParse({ t3Authorize: link + suffix }).success,
          ).toBe(false);
        }
        callback = authorize(link);
      },
      signal,
    );
    try {
      await callback;
      expect(session.textOnly).toBeUndefined();
      for (const op of mutations) {
        expect(session.tools.has(op)).toBe(false);
        await expect(session.call(op, {}, signal)).rejects.toThrow(
          "Unsupported",
        );
      }
      expect(await session.call("t3_project_list", {}, signal)).toEqual({
        projects: [],
      });
      expect(checks).toEqual(["reject", "approve", "exchange", "read"]);
    } finally {
      await session.close();
    }
  } finally {
    server.close();
    server.closeAllConnections();
  }
}, 12000);
