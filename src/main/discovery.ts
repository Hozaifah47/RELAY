import { join } from "node:path";
import { homedir } from "node:os";
import { readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { installation } from "../shared/connections.ts";

// Desktop launchers may not inherit nvm's shell initialization. Read only a
// numeric default and consider the newest matching installation, never a script.
function* binFolders(path: string, home: string) {
  const folders = path.split(":");
  yield* folders;
  try {
    const alias = join(home, ".nvm/alias/default");
    if (realpathSync(alias) !== alias) return;
    const stat = statSync(alias);
    if (!stat.isFile() || stat.size > 64 || stat.mode & 0o002) return;
    const value = readFileSync(alias, "utf8").trim();
    if (!/^v?\d+(?:\.\d+){0,2}$/.test(value)) return;
    const prefix = "v" + value.replace(/^v/, "") + ".";
    const root = join(home, ".nvm/versions/node");
    if (realpathSync(root) !== root) return;
    const versions = readdirSync(root, { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isDirectory() &&
          /^v\d+\.\d+\.\d+$/.test(entry.name) &&
          (entry.name + ".").startsWith(prefix),
      )
      .map((entry) => entry.name)
      .sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
    if (versions.length) {
      const bin = join(root, versions[0], "bin");
      if (!folders.includes(bin) && realpathSync(bin) === bin) yield bin;
    }
  } catch {
    // Missing or unreadable default. No additional search locations.
  }
}

export function discover(
  path = process.env.PATH ?? "",
  home = homedir(),
  cli: "codex" | "opencode" = "codex",
) {
  const nvm = join(home, ".nvm/versions/node") + "/";
  for (const folder of binFolders(path, home)) {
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
