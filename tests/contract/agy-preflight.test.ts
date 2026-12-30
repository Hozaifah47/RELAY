import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import {
  AntigravityProvider,
  findAgy,
  prepareAgyStream,
  responses,
  StreamPolicyError,
} from "../../src/core/adapters/antigravity";
import { profileReady, stopGroup } from "../../src/core/adapters/isolation";

it.skipIf(process.env.RELAY_AGY_PREFLIGHT !== "1")(
  "checks dedicated account startup without submitting a turn",
  async () => {
    const home = homedir();
    const profile = join(home, ".local/share/relay-agy");
    const binary = findAgy(home);
    if (!binary || !profileReady(profile))
      throw Error("Dedicated profile required.");
    const catalog = await new AntigravityProvider(home, binary).discover(
      AbortSignal.timeout(65000),
    );
    const model =
      catalog.models.find((m) => m.role === "light") ?? catalog.models[0];
    if (!model || !catalog.profile || catalog.status !== "ready")
      throw Error("Cannot check startup. Catalog status " + catalog.status);
    const strictBuild = ["1.6.1", "1.6.3", "1.6.6"].includes(
      catalog.version ?? "",
    );
    expect(!!catalog.strictChat).toBe(strictBuild);
    for (const mode of strictBuild
      ? ([undefined, "strict-chat"] as const)
      : [undefined]) {
      const temp = mkdtempSync(join(tmpdir(), "relay-preflight-"));
      try {
        const { command, args, env } = prepareAgyStream(
          binary,
          profile,
          temp,
          model.id,
          mode,
        );
        const child = spawn(command, args, { env, cwd: temp, detached: true });
        const closed = once(child, "close").catch(() => []);
        child.stderr.resume();
        const timer = setTimeout(() => stopGroup(child), 10000);
        const accepted = new Error("Validated initialization");
        let outcome = "no valid initialization";
        try {
          // Leave stdin open and stop at the first validated initialization.
          await responses(
            child.stdout,
            model.id,
            () => {
              throw accepted;
            },
            mode,
          ).next();
        } catch (error) {
          if (error === accepted) outcome = mode ?? "empty tool list";
          else if (error instanceof StreamPolicyError) outcome = error.check;
        } finally {
          clearTimeout(timer);
          stopGroup(child);
          await closed;
        }
        expect("bytesWritten" in child.stdin && child.stdin.bytesWritten).toBe(
          0,
        );
        console.log(
          "Antigravity",
          catalog.version,
          model.id,
          outcome,
          "· 0 prompt bytes",
        );
        expect(outcome).toBe(
          mode ?? (strictBuild ? "tools-enabled" : "empty tool list"),
        );
      } finally {
        rmSync(temp, { recursive: true, force: true });
      }
    }
  },
  95000,
);
