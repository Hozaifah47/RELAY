import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";

import { type OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";

import type {
  OAuthClientInformationMixed,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import { localMcp, t3Authorization } from "../../shared/execution.ts";

// The live OAuth grant is read-only even if the server lists additional tools.
const readTools = new Set([
  "orchestrator_capabilities",
  "t3_provider_list",
  "t3_providers_list",
  "t3_project_list",
]);
export type ToolSchema = {
  properties?: Record<string, unknown>;
  required?: string[];
};
export interface T3Session {
  readonly textOnly?: true;
  tools: Map<string, ToolSchema>;
  call(
    name: string,
    args: Record<string, unknown>,
    signal: AbortSignal,
  ): Promise<unknown>;
  close(): Promise<void>;
}

// OAuth never crosses preload. A short-lived loopback callback accepts a single
// state-bound code. Registration, verifier and tokens die with this session.
export async function connectMcp(
  endpoint: string,
  open: (url: string) => void,
  signal: AbortSignal,
): Promise<T3Session> {
  signal.throwIfAborted();
  const url = localMcp(endpoint);
  const scopedFetch: typeof fetch = async (input, init) => {
    const target = new URL(
      input instanceof Request ? input.url : input.toString(),
    );
    if (target.origin !== url.origin || target.username || target.password)
      throw Error("Unexpected T3 origin.");
    return fetch(input, {
      ...init,
      redirect: "error",
      credentials: "omit",
      signal: AbortSignal.any([signal, ...(init?.signal ? [init.signal] : [])]),
    });
  };
  const [{ Client }, { auth }, { StreamableHTTPClientTransport }] =
    await Promise.all([
      import("@modelcontextprotocol/sdk/client/index.js"),
      import("@modelcontextprotocol/sdk/client/auth.js"),
      import("@modelcontextprotocol/sdk/client/streamableHttp.js"),
    ]);
  signal.throwIfAborted();
  const state = randomUUID();
  const callback = createServer();
  callback.listen(0, "127.0.0.1");
  await once(callback, "listening");
  const address = callback.address();
  if (!address || typeof address === "string") {
    callback.close();
    throw Error("No loopback callback.");
  }
  const redirectUrl = "http://127.0.0.1:" + address.port + "/callback";
  let clientInfo: OAuthClientInformationMixed | undefined,
    tokens: OAuthTokens | undefined,
    verifier = "";
  let accept!: (value: string) => void;
  const code = new Promise<string>((resolve) => {
    accept = resolve;
  });
  callback.on("request", (req, res) => {
    let path: URL;
    try {
      path = new URL(req.url ?? "/", redirectUrl);
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (
      path.origin !== new URL(redirectUrl).origin ||
      path.searchParams.get("state") !== state
    ) {
      res.writeHead(400).end();
      return;
    }
    if (path.searchParams.has("error")) {
      res.writeHead(400).end("Authorization declined.");
      accept("");
      return;
    }
    const value = path.searchParams.get("code");
    if (
      req.method !== "GET" ||
      req.headers.host !== "127.0.0.1:" + address.port ||
      path.pathname !== "/callback" ||
      path.searchParams.get("state") !== state ||
      !value ||
      value.length > 4096
    ) {
      res.writeHead(400).end("Invalid RELAY callback.");
      return;
    }
    res
      .writeHead(200, {
        "Cache-Control": "no-store",
        "Content-Type": "text/plain",
        "Referrer-Policy": "no-referrer",
      })
      .end("Return to RELAY to check the connection.");
    accept(value);
  });
  const scope = "orchestration:read";
  const provider: OAuthClientProvider = {
    redirectUrl,
    state: () => state,
    clientMetadata: {
      client_name: "RELAY",
      redirect_uris: [redirectUrl],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      scope,
    },
    clientInformation: () => clientInfo,
    saveClientInformation: (v) => {
      clientInfo = v;
    },
    tokens: () => tokens,
    saveTokens: (v) => {
      tokens = v;
    },
    saveCodeVerifier: (v) => {
      verifier = v;
    },
    codeVerifier: () => verifier,
    redirectToAuthorization(u) {
      if (
        u.origin !== url.origin ||
        u.pathname !== "/oauth/mcp/authorize" ||
        u.searchParams.get("state") !== state ||
        u.searchParams.get("redirect_uri") !== redirectUrl
      )
        throw Error("Invalid T3 authorization.");
      signal.throwIfAborted();
      t3Authorization.parse({ t3Authorize: u.href });
      open(u.href);
    },
  };
  const client = new Client(
    { name: "RELAY", version: "1.0.0" },
    { capabilities: {} },
  );
  try {
    const options = { serverUrl: url, scope, fetchFn: scopedFetch };
    if ((await auth(provider, options)) === "REDIRECT") {
      signal.throwIfAborted();
      const authorizationCode = await Promise.race([
        code,
        new Promise<void>((resolve) =>
          signal.addEventListener("abort", () => resolve(), { once: true }),
        ).then(() => {
          throw Error("Sign-in cancelled.");
        }),
      ]);
      if (!authorizationCode) throw Error("Authorization declined.");
      if (
        (await auth(provider, { ...options, authorizationCode })) !==
        "AUTHORIZED"
      )
        throw Error("Authorization failed.");
    }
    if (!tokens || (tokens.scope !== undefined && tokens.scope !== scope))
      throw Error("Invalid authorization.");
    const transport = new StreamableHTTPClientTransport(url, {
      fetch: scopedFetch,
      requestInit: {
        headers: { Authorization: "Bearer " + tokens.access_token },
      },
      reconnectionOptions: {
        maxRetries: 0,
        maxReconnectionDelay: 1000,
        initialReconnectionDelay: 500,
        reconnectionDelayGrowFactor: 1,
      },
    });
    await client.connect(transport, { timeout: 10000 });
    const tools = new Map<string, ToolSchema>();
    let cursor: string | undefined,
      pages = 0;
    do {
      if (++pages > 8) throw Error("Too many T3 tools.");
      const page = await client.listTools({ cursor }, { timeout: 10000 });
      for (const t of page.tools) {
        if (tools.has(t.name) || tools.size >= 256)
          throw Error("Invalid tool list.");
        if (readTools.has(t.name)) tools.set(t.name, t.inputSchema);
      }
      cursor = page.nextCursor;
    } while (cursor);
    signal.throwIfAborted();
    return {
      tools,
      async call(name, args, signal) {
        if (
          !readTools.has(name) ||
          !tools.has(name) ||
          Object.keys(args).length
        )
          throw Error("Unsupported T3 operation.");
        const result = await client.callTool(
          { name, arguments: args },
          undefined,
          { signal, timeout: 15000 },
        );
        if (result.isError) throw Error("T3 declined this operation.");
        if (result.structuredContent) return result.structuredContent;
        if (
          Array.isArray(result.content) &&
          result.content.length === 1 &&
          result.content[0].type === "text" &&
          result.content[0].text.length <= 1048576
        )
          return JSON.parse(result.content[0].text);
        throw Error("Expected a structured T3 response.");
      },
      async close() {
        tokens = undefined;
        clientInfo = undefined;
        verifier = "";
        await client.close();
      },
    };
  } catch {
    await client.close().catch(() => {});
    throw Error("T3 sign-in failed.");
  } finally {
    callback.close();
    callback.closeAllConnections();
  }
}
