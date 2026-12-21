import { homedir } from "node:os";
import { expect, it } from "vitest";
import { AntigravityProvider } from "../../src/core/adapters/antigravity";

it.skipIf(process.env.RELAY_AGY_METADATA !== "1")(
  "reads only account metadata with the installed CLI",
  async () => {
    const provider = new AntigravityProvider(homedir());
    const info = await provider.discover(AbortSignal.timeout(65000));
    console.log(
      info.status,
      info.version,
      info.models.map((m) => m.id),
      info.limits.map((l) => l.name),
    );
    expect(["ready", "quota"]).toContain(info.status);
    expect(info.models.length).toBeGreaterThan(0);
  },
  70000,
);
