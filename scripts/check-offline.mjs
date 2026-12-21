// Run only on the disposable display provided by test-ember-x11.sh.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import {
  mkdtempSync,
  readFileSync,
  readlinkSync,
  readdirSync,
  rmSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { DatabaseSync } from "node:sqlite";

const {
  RELAY_BINARY,
  RELAY_TEST_X11,
  RELAY_TEST_UNSANDBOXED,
  RELAY_TEST_MOUNTED,
  DISPLAY,
  XAUTHORITY,
  XDG_RUNTIME_DIR,
} = process.env;
const mounted = RELAY_TEST_MOUNTED === "1";
if (mounted) {
  assert.notEqual(
    RELAY_TEST_UNSANDBOXED,
    "1",
    "Mounted checks require the sandbox",
  );
  assert.notEqual(process.getuid(), 0, "Launch as a regular desktop user");
}
assert(
  RELAY_BINARY?.startsWith("/") &&
    RELAY_TEST_X11 === "1" &&
    XAUTHORITY &&
    DISPLAY,
);
const home = mkdtempSync(join(tmpdir(), "relay-standalone-"));
const profile = join(home, "profile");
const child = spawn(
  RELAY_BINARY,
  [
    "--user-data-dir=" + profile,
    "--disable-gpu",
    "--log-net-log=" + join(home, "net.json"),
    "--force-device-scale-factor=1.25",
    ...(RELAY_TEST_UNSANDBOXED === "1" ? ["--no-sandbox"] : []),
  ],
  {
    env: {
      DISPLAY,
      XAUTHORITY,
      XDG_RUNTIME_DIR,
      HOME: home,
      PATH: "/usr/bin:/bin",
      XDG_SESSION_TYPE: "x11",
    },
    stdio: "ignore",
  },
);
const exited = once(child, "exit");
function owned() {
  const pids = new Set([child.pid]);
  for (const pid of pids) {
    const dir = "/proc/" + pid + "/task";
    try {
      for (const task of readdirSync(dir)) {
        try {
          for (const id of readFileSync(join(dir, task, "children"), "utf8")
            .trim()
            .split(/\s+/))
            if (id) pids.add(Number(id));
        } catch {
          /* short-lived thread */
        }
      }
    } catch {
      /* process exited */
    }
  }
  return pids;
}
function checkMount() {
  const dir = dirname(readlinkSync("/proc/" + child.pid + "/exe"));
  const mounts = readFileSync("/proc/self/mounts", "utf8").split("\n");
  assert(
    mounts.some((row) => {
      const [, path, fs, flags] = row.split(" ");
      return (
        path === dir &&
        fs.startsWith("fuse.") &&
        flags.split(",").includes("ro")
      );
    }),
    "Expected a read-only FUSE mount containing the running application",
  );
}

function checkRenderers() {
  let count = 0;
  for (const pid of owned()) {
    const base = "/proc/" + pid + "/";
    let args, status;
    try {
      // Chromium rewrites some process titles as a single space-separated string.
      args = readFileSync(base + "cmdline", "utf8")
        .replaceAll("\0", " ")
        .split(" ");
      if (!args.includes("--type=renderer")) continue;
      status = readFileSync(base + "status", "utf8");
    } catch (error) {
      if (error.code === "ENOENT") continue;
      throw error;
    }
    assert(!args.includes("--no-sandbox"));
    assert.match(status, /^NoNewPrivs:\s+1$/m);
    assert.match(status, /^Seccomp:\s+2$/m);
    count++;
  }
  assert(count > 0, "Expected a sandboxed renderer");
}

try {
  let win;
  const file = join(profile, "relay.sqlite");
  for (let i = 0; i < 80; i++) {
    assert.equal(child.exitCode, null, "Relay exited before startup");
    await delay(125);
    if (!existsSync(file)) continue;
    const windows = execFileSync("wmctrl", ["-lp"], { encoding: "utf8" }).split(
      "\n",
    );
    win = windows
      .map((row) => row.trim().split(/\s+/))
      .find(
        (cols) => Number(cols[2]) === child.pid && cols.at(-1) === "Relay",
      )?.[0];
    if (win) break;
  }
  assert(win, "Expected a visible Relay window");
  if (mounted) checkMount();
  for (let i = 0; i < 10; i++) {
    await delay(200);
    const pids = owned();
    assert(pids.size >= 3, "Expected the running desktop process tree");
    const sockets = execFileSync("ss", ["-H", "-ntupa"], {
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
    });
    for (const row of sockets.split("\n")) {
      for (const match of row.matchAll(/pid=(\d+),/g)) {
        if (!pids.has(Number(match[1]))) continue;
        const args = readFileSync(
          "/proc/" + match[1] + "/cmdline",
          "utf8",
        ).split("\0");
        const role =
          args.find((a) => a.startsWith("--utility-sub-type=")) ??
          args.find((a) => a.startsWith("--type=")) ??
          "main";
        const [type, state, , , local, peer] = row.trim().split(/\s+/);
        assert.fail(
          [
            role,
            type,
            state,
            local.split(":").at(-1),
            peer.split(":").at(-1),
          ].join(" "),
        );
      }
    }
  }
  if (mounted) checkRenderers();
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    assert.equal(
      db.prepare("PRAGMA integrity_check").get().integrity_check,
      "ok",
    );
    assert.deepEqual(
      db.prepare("SELECT rowid FROM chunks WHERE chunks MATCH 'offline'").all(),
      [],
    );
  } finally {
    db.close();
  }
  execFileSync("wmctrl", ["-ic", win]);
  const code = await Promise.race([exited, delay(5000, [], { ref: false })]);
  assert.equal(code[0], 0, "Relay did not close normally");
  const log = JSON.parse(readFileSync(join(home, "net.json"), "utf8"));
  assert(log.events.length > 0, "Missing Chromium network events");
  assert(
    !log.events.some((event) =>
      /(?:https?|wss?):\/\//i.test(JSON.stringify(event.params)),
    ),
    "Unexpected network request on a fresh desktop profile",
  );
  if (mounted)
    console.log("Read-only FUSE mount and renderer sandbox checks passed.");
  console.log(
    "Standalone 125% launch, SQLite, FTS5 and clean exit passed. No Chromium web requests or owned TCP or UDP sockets in ten samples.",
  );
} finally {
  if (child.exitCode === null && child.signalCode === null) {
    child.kill();
    await exited;
  }
  rmSync(home, { recursive: true, force: true });
}
