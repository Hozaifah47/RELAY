import { copyFile, mkdir, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { discover } from "../../src/main/discovery";
import type { CliName } from "../../src/shared/connections";

export async function installClis(
  home: string,
  desktop = false,
  names: readonly CliName[] = ["codex", "opencode"],
) {
  // Only the executables and minimal package metadata enter the disposable profile.
  const local = join(home, desktop ? ".nvm/versions/node/v22.10.0" : ".local");
  if (desktop) {
    await mkdir(join(home, ".nvm/alias"), { recursive: true });
    await writeFile(join(home, ".nvm/alias/default"), "22\n");
  }
  await mkdir(join(local, "bin"), { recursive: true });
  for (const name of names) {
    const runtime = discover(undefined, undefined, name);
    if (!runtime) throw Error("Missing " + name);
    const pkg = name === "codex" ? "@openai/codex" : "@opencode/cli";
    const root = join(local, "lib/node_modules", pkg);
    const entry = join(
      root,
      "bin",
      name === "codex" ? "codex.js" : "opencode.exe",
    );
    const binary =
      name === "codex"
        ? join(
            root,
            "node_modules/@openai/codex-linux-x64/vendor/x86_64-unknown-linux-musl/bin/codex",
          )
        : entry;
    await mkdir(dirname(entry), { recursive: true });
    await mkdir(dirname(binary), { recursive: true });
    if (entry !== binary) await writeFile(entry, "");
    await copyFile(runtime.path, binary);
    await writeFile(
      join(root, "package.json"),
      JSON.stringify({ name: pkg, version: runtime.version }),
    );
    await symlink(entry, join(local, "bin", name));
  }
}
