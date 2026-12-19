import { it, expect } from "vitest";
import { discover } from "../../src/main/discovery";
import { Codex } from "../../src/core/adapters/codex";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
it("inspects the installed runtime with an empty home, Landlock and network syscalls blocked", async () => {
  const runtime = discover();
  expect(runtime).toBeDefined();
  const dir = mkdtempSync(join(tmpdir(), "relay-probe-"));
  const client = new Codex(dir, { binary: runtime!.path });
  try {
    await expect(client.open()).rejects.toThrow("discovery only");
    const { authentication, models } = await client.inspect(runtime!.version);
    expect(authentication).toBe("signed out");
    console.log(
      "Codex",
      runtime!.version,
      authentication,
      "visible models",
      models.length,
    );
    expect(models.length).toBeGreaterThan(0);
  } finally {
    client.close();
    rmSync(dir, { recursive: true, force: true });
  }
}, 30000);
