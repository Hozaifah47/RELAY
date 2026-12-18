import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseObjectGraph as parse } from "../../src/core/memory/parser";
import { GraphError } from "../../src/core/memory/model";
const fixture = readFileSync(
  "Relay-Codex-Kit/relay-briefs/playback.og",
  "utf8",
);

describe("ObjectGraph grammar", () => {
  it("parses the unmodified playback source and preserves order and lines", () => {
    const d = parse(fixture);
    expect(d.original).toBe(fixture);
    expect(d.nodes.map((n) => n.id)).toEqual([
      "timing-contract",
      "audio-clock",
      "seek-behavior",
      "theme",
      "review-note",
    ]);
    expect(d.nodes[2].blocks.map((b) => b.kind)).toEqual([
      "dense",
      "full",
      "warning",
      "edges",
    ]);
    expect(d.nodes[2].edges.map((e) => e.to)).toEqual([
      "audio-clock",
      "timing-contract",
      "theme",
    ]);
    expect(d.nodes[0]).toMatchObject({
      first: 1,
      last: 6,
      title: "Timing contract",
    });
    expect(d.nodes[0].blocks[0]).toMatchObject({ first: 2, last: 4 });
    expect(d.index[0].keywords).toEqual(["timing", "lyrics", "milliseconds"]);
    expect(d.diagnostics).toEqual([]);
  });
  it("uses only top-level ATX sections and deduplicates slugs", () => {
    const d = parse("Intro\r\n# Same\r\n### nested\r\nbody\r\n## Same\r\ntext");
    expect(d.nodes.map((n) => n.id)).toEqual(["_preamble", "same", "same-2"]);
    expect(d.nodes[1].blocks[0].text).toBe("# Same\n### nested\nbody");
    expect(d.explicit).toBe(false);
  });
  it("parses quoted, unknown and boolean attributes and escaped directives", () => {
    const d = parse(
      '   ::node[id=n flag x-data="a ] b" title="A \\"heading\\"" scope=reviewer,worker] # comment\n\\::node[id=no]\n\\\\::end\n::unreserved\n::end # n',
    );
    expect(d.nodes[0].attrs).toMatchObject({
      flag: true,
      "x-data": "a ] b",
      title: 'A "heading"',
    });
    expect(d.nodes[0].blocks[0].text).toBe(
      "::node[id=no]\n\\::end\n::unreserved",
    );
  });
  it("recognizes list fences, indented examples, literal tags and raw blocks", () => {
    const text = [
      "# Example",
      "  1. ~~~md",
      "::node[id=example]",
      "## hidden",
      "::end",
      "     ~~~",
      "    ::node[id=ordinary]",
      "::node[id=x]",
      "::full[raw]",
      "~~~",
      "::node[id=example]",
      "::end",
      "::end",
    ].join("\n");
    const d = parse(text);
    expect(d.nodes.map((n) => n.id)).toEqual(["example", "x"]);
    expect(d.nodes[1].blocks[0].text).toBe("~~~\n::node[id=example]");
  });
  it("regenerates stale index rows without trusting cached scope or keywords", () => {
    const d = parse(
      "::index\nx|concept|all|1|HIDDEN\n::end\n::node[id=x scope=worker title=Shown]\n::end",
    );
    expect(d.index).toEqual([
      { id: "x", type: "concept", keywords: ["Shown"] },
    ]);
    expect(d.diagnostics[0]).toMatchObject({ line: 2, code: "stale-index" });
    expect(
      parse(
        "::index\nx|concept|worker|1.00|Shown\n::end\n::node[id=x scope=worker title=Shown]\n::end",
      ).diagnostics,
    ).toHaveLength(0);
  });
  it("allows only disjoint variants and disables unsupported access constraints", () => {
    const source =
      "::node[id=x scope=worker]\n::end\n::node[id=x scope=reviewer]\n::end";
    expect(parse(source).nodes).toHaveLength(2);
    expect(() => parse(source + "\n::node[id=x]\n::end")).toThrow(/disjoint/);
    expect(() =>
      parse(source + "\n::node[id=x scope=worker,lead]\n::end"),
    ).toThrow(/disjoint/);
    expect(
      parse('::node[id=a when="os=private"]\n::end').nodes[0].unavailable,
    ).toBe(true);
  });
  it.each([
    "::node[id=a]\n::steps",
    "::node[title=oops]\n::end",
    "::end",
    "::node[id=one]\n::node[id=two]",
    "::node[id=one id=two]",
    '::node[id="unclosed]',
    "::warning\n::end",
    "::node[id=a]\n::edges\nbroken\n::end\n::end",
  ])("diagnoses input at a location (%s)", (s) => {
    expect(() => parse(s)).toThrow(GraphError);
    expect(() => parse(s)).toThrow(/Line \d+, column \d+/);
  });
});
