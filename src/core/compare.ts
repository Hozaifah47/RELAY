import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { z } from "zod";
import type { Relay } from "./relay";
import type { Args } from "../shared/protocol";
export async function compare(
  core: Relay,
  { project, a, b, left, right }: Args<"compare">,
  signal: AbortSignal,
  expires = Infinity,
) {
  if (!core.active || core.active.id !== project || a === b)
    throw Error("Select two different notes in the current folder.");
  core.authority.guard("compare", "read", project);
  await core.sync(core.active, signal);
  const sources = core.sources(project);
  const lines = [a, b].map((id, i) => {
    const source = sources.find((s) => s.id === id);
    if (!source) throw Error("Source unavailable.");
    if ([left, right][i] !== source.revision)
      throw Error("Source changed. Review both notes again.");
    return core
      .rows("SELECT body FROM chunks WHERE source=? ORDER BY first", id)
      .flatMap((r) => String(r.body).split("\n"));
  });
  signal.throwIfAborted();
  if (Date.now() >= expires) throw Error("Comparison approval expired.");
  core.authority.guard("compare", "read", project);
  const server = new McpServer({ name: "relay-documents", version: "1.0.0" });
  server.registerTool(
    "compare_lines",
    {
      description: "Compare the two selected note excerpts by line",
      inputSchema: { left: z.literal(a), right: z.literal(b) },
    },
    async () => {
      signal.throwIfAborted();
      if (Date.now() >= expires) throw Error("Comparison approval expired.");
      core.authority.guard("compare", "read", project);
      const out: string[] = [];
      for (let n = 0; n < Math.max(lines[0].length, lines[1].length); n++) {
        if (lines[0][n] !== lines[1][n])
          out.push(
            "L" +
              (n + 1) +
              "\n− " +
              (lines[0][n] ?? "") +
              "\n+ " +
              (lines[1][n] ?? ""),
          );
        if (out.length === 100) {
          out.push("Stopped after 100 changes.");
          break;
        }
      }
      return { content: [{ type: "text", text: JSON.stringify(out) }] };
    },
  );
  const client = new Client({ name: "relay", version: "1.0.0" });
  const [c, s] = InMemoryTransport.createLinkedPair();
  try {
    await server.connect(s);
    await client.connect(c);
    const registration = await client.listTools({}, { signal, timeout: 3000 });
    if (
      registration.tools.length !== 1 ||
      registration.tools[0].name !== "compare_lines"
    )
      throw Error("Unexpected MCP registration.");
    core.authority.reviewed(
      {
        project,
        worker: "owner",
        tool: "compare",
        action: "read",
        destination: "in-memory",
        task: "comparison",
        revision: JSON.stringify([
          a,
          b,
          sources
            .filter((s) => s.id === a || s.id === b)
            .map((s) => s.revision),
        ]),
      },
      signal,
    );
    const result = await client.callTool(
      { name: "compare_lines", arguments: { left: a, right: b } },
      undefined,
      { signal, timeout: 3000 },
    );
    const item = z
      .object({
        content: z.array(
          z.object({ type: z.literal("text"), text: z.string() }),
        ),
      })
      .parse(result);
    return z.array(z.string()).parse(JSON.parse(item.content[0].text));
  } finally {
    await client.close();
    await server.close();
  }
}
