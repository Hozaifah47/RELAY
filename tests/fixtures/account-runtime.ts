import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
export function accountRuntime(home: string) {
  const root = join(home, ".local/lib/node_modules/@openai/codex");
  const path = join(
    root,
    "node_modules/@openai/codex-linux-x64/vendor/x86_64-unknown-linux-musl/bin/codex",
  );
  const entry = join(root, "bin/codex.js");
  const bin = join(home, ".local/bin");
  mkdirSync(dirname(path), { recursive: true });
  mkdirSync(dirname(entry), { recursive: true });
  mkdirSync(bin, { recursive: true });
  writeFileSync(entry, "");
  symlinkSync(entry, join(bin, "codex"));
  const version = "0.180.0";
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({ name: "@openai/codex", version }),
  );
  execFileSync("cc", ["-static", "tests/fixtures/codex-account.c", "-o", path]);
  chmodSync(path, 0o700);
  return { path, version };
}
export function accountProfile(home: string, scenario = "ok") {
  const dir = join(home, ".local/share/relay-codex");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  writeFileSync(join(dir, "config.toml"), "hidden");
  const file = join(dir, "auth.json");
  writeFileSync(file, scenario, { mode: 0o600 });
  return file;
}
