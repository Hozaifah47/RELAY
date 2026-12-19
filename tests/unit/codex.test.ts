import { it, expect } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Codex } from "../../src/core/adapters/codex";
import { template } from "../../src/shared/agent";
import { Connections } from "../../src/core/connections";
import { Store } from "../../src/core/store";
import { discover } from "../../src/main/discovery";

it("probes both catalog pages, rejects hidden models and keeps a validated choice", async () => {
  expect(discover("/tmp:/tmp/bin", "/tmp/untrusted")).toBeUndefined();
  const dir = await mkdtemp(join(tmpdir(), "relay-probe-"));
  const db = new Store(dir, "migrations");
  const fixture = resolve("tests/fixtures/codex.cjs");
  try {
    const probe = new Connections(db, undefined, fixture);
    await probe.test(new AbortController().signal);
    expect(probe.state.authentication).toBe("not required");
    expect(probe.state.models.map((m) => m.model)).toEqual([
      "fixture",
      "fixture-compact",
    ]);
    expect(() => probe.select("hidden")).toThrow();
    probe.select("fixture-compact");
    expect(new Connections(db, undefined, fixture).state.selected).toBe(
      "fixture-compact",
    );
    expect(new Connections(db, undefined).state.models).toEqual([]);
    const controller = new AbortController();
    controller.abort();
    await probe.test(controller.signal);
    expect(probe.state.status).toBe("failed");
    expect(probe.state.models).toEqual([]);
  } finally {
    db.db.close();
    await rm(dir, { recursive: true, force: true });
  }
});

it("preserves original and locked constraints through manual goal edits", () => {
  const b = template(
    "Add offline lyrics and leave the layout alone",
    "Stop after testing",
  );
  expect(b.locked).toEqual(["offline", "unchanged layout"]);
  expect(b.checks).toContain("Layout comparison");
  expect(b.original).toContain("lyrics");
  expect(b.tools).not.toContain("apply");
});
it("rejects malformed frames and exits without hanging", async () => {
  const dir = await mkdtemp(join(tmpdir(), "relay-stub-"));
  try {
    for (const input of ["console.log('malformed')", "process.exit(7)"]) {
      const fixture = join(dir, "runtime.cjs");
      await writeFile(fixture, input);
      const c = new Codex(dir, { executable: process.execPath, fixture });
      try {
        await expect(c.open()).rejects.toThrow();
      } finally {
        c.close();
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
it("withholds credentials split across streamed message frames", async () => {
  const dir = await mkdtemp(join(tmpdir(), "relay-stream-"));
  const fixture = join(dir, "stream.cjs");
  const client = new Codex(dir, { executable: process.execPath, fixture });
  try {
    await writeFile(
      fixture,
      `
     const input=require("node:readline").createInterface({input:process.stdin});
     const send=x=>console.log(JSON.stringify(x));
     input.on("line",line=>{
       const {id,method}=JSON.parse(line);
       if(!id)return;
       send({id,result:{userAgent:"fixture",thread:{id:"x"},turn:{id:"y"}}});
       if(method==="turn/start"){
        for(const delta of ["pass","word=sampleMarker"])send({method:"item/agentMessage/delta",params:{threadId:"x",turnId:"y",itemId:"one",delta}});
       }
     });`,
    );
    await client.open();
    await expect(client.runTurn("test").next()).rejects.toThrow(
      "Unsafe provider message",
    );
  } finally {
    client.close();
    await rm(dir, { recursive: true, force: true });
  }
});
it("parses a fragmented handshake, deduplicates requests and interrupts", async () => {
  const c = new Codex(tmpdir(), {
    executable: process.execPath,
    fixture: resolve("tests/fixtures/codex.cjs"),
  });
  try {
    await c.open();
    const ids = [];
    for await (const e of c.runTurn("test")) {
      if (e.kind === "approval") {
        ids.push(e.request);
        c.respondToApproval(e.request, false);
        expect(() => c.respondToApproval(e.request, true)).toThrow();
        if (ids.length === 2) await c.interrupt();
      }
      if (e.kind === "end") expect(e.status).toBe("interrupted");
    }
    expect(ids).toEqual([501, 502]);
  } finally {
    c.close();
  }
});
