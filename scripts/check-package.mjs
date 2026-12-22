import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  accessSync,
  constants,
  readFileSync,
  readdirSync,
  mkdtempSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";

function checksum(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}
export default async function checkPackage({ artifactPaths }) {
  for (const file of artifactPaths.filter((path) =>
    path.endsWith(".AppImage"),
  )) {
    const work = mkdtempSync(join(tmpdir(), "relay-check-"));
    try {
      execFileSync(resolve(file), ["--appimage-extract"], {
        cwd: work,
        stdio: ["ignore", "ignore", "inherit"],
      });
      const root = join(work, "squashfs-root");
      const packaged = (path) => join(root, path);
      const same = (original, target) =>
        assert.equal(checksum(original), checksum(packaged(target)), target);
      for (const entry of ["AppRun", "relay"])
        accessSync(packaged(entry), constants.X_OK);
      same("build/AppRun", "AppRun");
      same("build/relay.svg", ".DirIcon");
      assert(
        !existsSync(packaged("resources/app-update.yml")),
        "Unexpected update configuration in local AppImage",
      );
      const desktop = readFileSync(packaged("org.relay.desktop"), "utf8");
      assert.match(desktop, /^Exec=AppRun %U$/m);
      assert.match(desktop, /^Icon=relay$/m);
      assert.doesNotMatch(
        desktop + readFileSync(packaged("AppRun"), "utf8"),
        /--no-sandbox|--disable-setuid-sandbox/,
      );
      for (const dir of ["migrations", "licenses"]) {
        for (const name of readdirSync(dir))
          same(join(dir, name), join("resources", dir, name));
      }
      for (const target of ["main", "preload", "renderer"])
        same(
          "out/" + target + "/dependencies.md",
          "resources/licenses/bundled/" + target + "/dependencies.md",
        );
      for (const path of [
        "LICENSE.electron.txt",
        "LICENSES.chromium.html",
        "resources/licenses/playwright-core/LICENSE",
        "resources/app.asar",
      ])
        accessSync(packaged(path));
      for (const dir of ["tests", "fixtures", "sample"])
        assert(
          !existsSync(packaged("resources/" + dir)),
          "Test data in resources",
        );
      const app = readFileSync(packaged("resources/app.asar"));
      for (const marker of [
        "OrpheTune",
        "Local fixture only",
        "Codex protocol fixture",
        "Two test notes",
        "Parser supplies integer milliseconds",
        "Local echo fixture",
        "Test supervised note creation.",
        "Prepare a test report",
        "Local protocol exercise",
        "Find the playback decisions in these notes",
        "acp.cjs",
        "codex.cjs",
        "local-echo",
      ]) {
        assert(
          !app.includes(marker),
          "Test content in packaged app: " + marker,
        );
      }
      console.log(
        "Verified AppImage launcher, icon, migration and license files. SHA-256",
        checksum(file),
      );
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  }
  return [];
}
