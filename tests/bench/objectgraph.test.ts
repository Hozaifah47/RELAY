import {
  mkdtempSync,
  readFileSync,
  mkdirSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { Relay } from "../../src/core/relay";
import { GraphService } from "../../src/core/memory/service";
import { localReader, tokenizer } from "../../src/core/memory/packet";
import { renderNode } from "../../src/core/memory/resolve";
import { estimate } from "../../src/core/files";

const shared = readFileSync(
  "Relay-Codex-Kit/relay-briefs/playback.og",
  "utf8",
).split("::node[id=review-note")[0];
const examples = [
  {
    name: "tiny",
    body: "::node[id=units]\nUse milliseconds for timestamps.\n::end\n",
    ids: ["units"],
    facts: ["Use milliseconds"],
  },
  {
    name: "large",
    body:
      shared +
      Array.from(
        { length: 1200 },
        (_, i) =>
          "::node[id=entry-" +
          i +
          ' title="Field recording ' +
          i +
          '"]\nThis separate field recording uses an independent annotation and its own display settings.\n::end\n',
      ).join(""),
    ids: ["timing-contract", "audio-clock", "seek-behavior"],
    facts: [
      "Use milliseconds",
      "Convert to milliseconds once",
      "A backwards seek can invalidate",
    ],
  },
];
const ms = (value: number) => Number(value.toFixed(2));

it.each(examples)(
  "measures authorized $name document delivery",
  async ({ name, body, ids, facts }) => {
    const count = await tokenizer();
    const home = mkdtempSync(join(tmpdir(), "relay-bench-"));
    const root = join(home, "input");
    mkdirSync(root);
    writeFileSync(join(root, "evidence.og"), body);
    const core = new Relay(home, "migrations");
    let received = "";
    Object.assign(core, {
      memory: new GraphService(core, async (wire) => {
        received = wire;
        return localReader(wire);
      }),
    });
    try {
      const start = performance.now();
      const result = await core.handle({ op: "pick", args: {} }, root);
      const imported = performance.now();
      const { documentId, revision } = result.graphs![0];
      const query = ids.at(-1)!;
      const index = await core.handle({
        op: "search_index",
        args: { documentId, query },
      });
      const searched = performance.now();
      expect(index.graph!.rows.some((r) => r.id === query)).toBe(true);
      const samples: number[] = [];
      let hits = 0;
      for (let i = 0; i < 11; i++) {
        const begin = performance.now();
        const preview = await core.handle({
          op: "resolve_context",
          args: { documentId, revision, query, ids: [query] },
        });
        samples.push(performance.now() - begin);
        hits += Number(preview.graph!.turns[0].cacheHit);
        expect(preview.graph!.preview!.nodes.map((n) => n.id)).toEqual(ids);
      }
      const turn = core.rows(
        "SELECT turn FROM graph_receipts ORDER BY stamp DESC,rowid DESC LIMIT 1",
      )[0].turn as string;
      const sending = performance.now();
      const delivery = await core.handle({
        op: "dispatchContext",
        args: { documentId, revision, turn },
      });
      const sent = performance.now();
      const record = delivery.graph!.turns[0];
      expect(record.events.at(-1)?.stage).toBe("confirmed");
      expect(record.meter.tokens).toBe(count(received));
      expect(record.meter.representation).toBe(
        name === "tiny" ? "whole" : "selective",
      );
      expect(hits).toBe(10);
      const recall = facts.filter((f) => received.includes(f)).length;
      expect(recall).toBe(facts.length);
      const { view } = core.graphs.open(result.project!, documentId, revision);
      const all = [...view.nodes.values()].map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        text: renderNode(n, view.links.get(n.id) ?? [], "full"),
        reason: "direct",
        distance: 0,
        level: "full",
      }));
      const frame = received.split("\n")[0] + "\n";
      const whole = frame + JSON.stringify({ document: all });
      const indexed =
        frame +
        JSON.stringify({
          index: index.graph!.rows.filter((r) => r.id === query),
          resolve_context: all.filter((n) => ids.includes(n.id)),
        });
      const warm = samples.slice(1).sort((a, b) => a - b);
      console.log(
        JSON.stringify({
          name,
          nodes: view.nodes.size,
          sourceTokens: count(body),
          wholeTokens: count(whole),
          wholeEstimate: estimate(whole),
          ...(name === "tiny" ? { selectiveTokens: count(indexed) } : {}),
          ...record.meter,
          recall: recall + "/" + facts.length,
          hits,
          reads: samples.length,
          importMs: ms(imported - start),
          searchMs: ms(searched - imported),
          coldMs: ms(samples[0]),
          warmMedianMs: ms((warm[4] + warm[5]) / 2),
          dispatchMs: ms(sent - sending),
        }),
      );
    } finally {
      core.db.close();
      rmSync(home, { recursive: true, force: true });
    }
  },
  30000,
);
