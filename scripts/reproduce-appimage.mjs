import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import {
  mkdir,
  mkdtemp,
  readdir,
  rename,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import { Arch } from "electron-builder";
import { getAppImageTools } from "app-builder-lib/out/toolsets/linux.js";

if (process.platform !== "linux" || process.arch !== "x64")
  throw Error("Reproducible packaging currently requires Linux x64.");
const args = process.argv.slice(2);
if (
  args.length &&
  (args.length !== 1 || !args[0].startsWith("-c.electronDist=/"))
)
  throw Error("Only an optional absolute -c.electronDist path is supported.");
const epoch =
  process.env.SOURCE_DATE_EPOCH ??
  execFileSync("git", ["log", "-1", "--format=%ct"], {
    encoding: "utf8",
  }).trim();
if (!/^(0|[1-9]\d{0,9})$/.test(epoch) || Number(epoch) > 0xffffffff)
  throw Error("SOURCE_DATE_EPOCH must be an unsigned 32-bit Unix timestamp.");

// Keep the pinned FUSE runtime and libraries. The bundled SquashFS 4.3
// predates the flags for setting the filesystem and inode times together.
execFileSync("/usr/bin/mksquashfs", ["-version"], { stdio: "inherit" });
const tools = await getAppImageTools("0.0.0", Arch.x64);
await mkdir("release", { recursive: true });
const output = await mkdtemp(resolve("release/repro-"));
const work = join(output, "build");
const bin = join(work, "linux-x64");

async function build(pass) {
  const dir = join(work, pass);
  execFileSync(
    process.execPath,
    [
      process.env.npm_execpath,
      "run",
      "dist:linux",
      "--",
      ...args,
      "-c.directories.output=" + dir,
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        SOURCE_DATE_EPOCH: epoch,
        APPIMAGE_TOOLS_PATH: work,
      },
    },
  );
  const images = (await readdir(dir)).filter((name) =>
    name.endsWith(".AppImage"),
  );
  if (images.length !== 1) throw Error("Expected one Linux AppImage.");
  const file = join(dir, images[0]);
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return { file, name: images[0], digest: hash.digest("hex") };
}

try {
  await mkdir(bin, { recursive: true });
  await mkdir(join(work, "lib"));
  await symlink(tools.runtime, join(work, "runtime-x64"));
  await symlink(tools.runtimeLibraries, join(work, "lib/x64"));
  await symlink(tools.desktopFileValidate, join(bin, "desktop-file-validate"));
  await writeFile(
    join(bin, "mksquashfs"),
    `#!/bin/sh
set -eu
epoch="$SOURCE_DATE_EPOCH"
unset SOURCE_DATE_EPOCH
exec /usr/bin/mksquashfs "$@" -mkfs-time "$epoch" -all-time "$epoch" -processors 2
`,
    { mode: 0o700 },
  );
  console.log("Building twice with SOURCE_DATE_EPOCH=" + epoch);
  const first = await build("first");
  const second = await build("second");
  if (first.name !== second.name || first.digest !== second.digest)
    throw Error(`AppImage builds differ: ${first.digest} vs ${second.digest}`);
  const target = join(output, first.name);
  await rename(first.file, target);
  await writeFile(target + ".sha256", `${first.digest}  ${first.name}\n`);
  console.log("Both builds match.", target, first.digest);
} finally {
  await rm(work, { recursive: true, force: true });
}
