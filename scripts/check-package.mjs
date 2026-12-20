import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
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
