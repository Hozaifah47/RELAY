import { spawnSync, type ChildProcess } from "node:child_process";
import { join } from "node:path";
import { realpathSync, statSync } from "node:fs";

// Pass only a reviewed static binary and a disposable home to the metadata probe.
// Both filters must load before exec. There is no unconfined fallback.
export function restrictedArgs(binary: string, dir: string) {
  if (
    process.platform !== "linux" ||
    process.arch !== "x64" ||
    realpathSync(binary) !== binary ||
    realpathSync(dir) !== dir ||
    !statSync(binary).isFile() ||
    binary.includes(":") ||
    dir.includes(":")
  )
    throw Error("Runtime isolation unavailable.");
  const filter = join(dir, "probe.bpf");
  const result = spawnSync(
    "/usr/bin/enosys",
    [
      ...[
        "socket",
        "connect",
        "bind",
        "sendto",
        "sendmsg",
        "sendmmsg",
        "io_uring_setup",
        "ptrace",
        "process_vm_writev",
        "process_vm_readv",
        "pidfd_getfd",
        "setsid",
        "setpgid",
      ].flatMap((s) => ["-s", s + ":EPERM"]),
      "--dump=" + filter,
    ],
    { shell: false, stdio: "ignore", env: {}, timeout: 2000 },
  );
  if (result.status !== 0 || !statSync(filter).size)
    throw Error("Network restrictions unavailable.");
  return [
    "--no-new-privs",
    "--pdeathsig",
    "KILL",
    "--seccomp-filter",
    filter,
    "--landlock-access",
    "fs",
    "--landlock-rule",
    "path-beneath:execute,read-file:" + binary,
    "--landlock-rule",
    "path-beneath:read-file,write-file,read-dir,make-reg,make-dir,remove-dir,remove-file,truncate,refer:" +
      dir,
    binary,
    "app-server",
    "-c",
    "analytics.enabled=false",
  ];
}
export function stopGroup(child?: ChildProcess) {
  if (!child?.pid) return;
  try {
    process.kill(-child.pid, "SIGKILL");
  } catch {
    if (child.exitCode === null) child.kill("SIGKILL");
  }
}
