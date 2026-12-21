import { it, expect, beforeEach, afterEach } from "vitest";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { discover } from "../../src/main/discovery";

let home: string, alias: string;
const find = (path = "/usr/bin:/bin") => discover(path, home, "opencode");
function install(version: string) {
  const root = join(home, ".nvm/versions/node", version);
  const pkg = join(root, "lib/node_modules/@opencode/cli");
  const bin = join(root, "bin");
  const file = join(pkg, "bin/opencode.exe");
  mkdirSync(bin, { recursive: true });
  mkdirSync(join(pkg, "bin"), { recursive: true });
  writeFileSync(file, "", { mode: 0o700 });
  writeFileSync(
    join(pkg, "package.json"),
    JSON.stringify({ name: "@opencode/cli", version: "2.2.7" }),
  );
  symlinkSync(file, join(bin, "opencode"));
  return { bin, file };
}
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "relay-desktop-"));
  mkdirSync(join(home, ".nvm/alias"), { recursive: true });
  alias = join(home, ".nvm/alias/default");
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

it("prefers PATH, then the newest version matching the complete nvm prefix", () => {
  const older = install("v22.9.1"),
    current = install("v22.10.1");
  install("v220.0.0");
  install("v23.0.0");
  writeFileSync(alias, "22\n");
  expect(find()?.path).toBe(current.file);
  expect(find(older.bin)?.path).toBe(older.file);
  writeFileSync(alias, "v22.9");
  expect(find()?.path).toBe(older.file);
  writeFileSync(alias, "22.9.0");
  expect(find()).toBeUndefined();
});
it("never loads an alias script or searches unrelated runtimes", () => {
  install("v22.10.0");
  expect(find()).toBeUndefined();
  for (const value of [
    "node",
    "lts/*",
    "../22",
    "22\n23",
    "22; exit",
    "2".repeat(80),
  ]) {
    writeFileSync(alias, value);
    expect(find()).toBeUndefined();
  }
});
it("rejects a redirected default and never falls back past an unsafe installation", () => {
  install("v22.9.0");
  const current = install("v22.10.0");
  const target = join(home, "other");
  writeFileSync(target, "22");
  symlinkSync(target, alias);
  expect(find()).toBeUndefined();
  rmSync(alias);
  writeFileSync(alias, "22");
  chmodSync(current.file, 0o777);
  expect(find()).toBeUndefined();
});
