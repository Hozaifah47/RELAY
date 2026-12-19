import { join } from "node:path";
import { homedir } from "node:os";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { installation } from "../shared/connections";

export function discover(
  path = process.env.PATH ?? "",
  home = homedir(),
  cli: "codex" | "opencode" = "codex",
) {
  const nvm = join(home, ".nvm/versions/node") + "/";
  for (const folder of path.split(":")) {
    if (
      !["/usr/local/bin", "/usr/bin", join(home, ".local/bin")].includes(
        folder,
      ) &&
      !(
        folder.startsWith(nvm) &&
        /^v\d+\.\d+\.\d+\/bin$/.test(folder.slice(nvm.length))
      )
    )
      continue;
    try {
      const file = realpathSync(join(folder, cli));
      const codex = cli === "codex";
      const name = codex ? "@openai/codex" : "@opencode/cli";
      if (
        !file.endsWith(
          "/" + name + "/bin/" + (codex ? "codex.js" : "opencode.exe"),
        ) ||
        !file.startsWith(join(folder, "..") + "/")
      )
        continue;
      const root = join(file, "../..");
      const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
      if (pkg.name !== name) continue;
      const binary = codex
        ? join(
            root,
            "node_modules/@openai/codex-linux-x64/vendor/x86_64-unknown-linux-musl/bin/codex",
          )
        : file;
      const stat = statSync(binary);
      if (
        realpathSync(binary) !== binary ||
        !stat.isFile() ||
        stat.mode & 0o002 ||
        !(stat.mode & 0o111) ||
        ![0, process.getuid!()].includes(stat.uid)
      )
        continue;
      return installation.parse({ path: binary, version: pkg.version });
    } catch {
      continue;
    }
  }
}
