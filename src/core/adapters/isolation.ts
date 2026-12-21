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

// A private loopback lets the OpenCode ACP process talk to its own server.
// No project, home, host sockets, network interfaces or CLI configuration mounted.
export function cliSandbox(binary: string, name: "codex" | "opencode" | "agy") {
  if (
    process.platform !== "linux" ||
    process.arch !== "x64" ||
    realpathSync(binary) !== binary ||
    !statSync(binary).isFile()
  )
    throw Error("CLI isolation unavailable.");
  const libraries = [
    "libc.so.6",
    "ld-linux-x86-64.so.2",
    "libpthread.so.0",
    "libdl.so.2",
    "libm.so.6",
    ...(name === "agy" ? ["libresolv.so.2", "librt.so.1"] : []),
  ];
  const program = "/bin/" + name;
  return {
    command: "/usr/bin/bwrap",
    args: [
      "--unshare-all",
      "--unshare-user",
      "--disable-userns",
      "--die-with-parent",
      "--new-session",
      "--proc",
      "/proc",
      "--dev",
      "/dev",
      "--tmpfs",
      "/tmp",
      "--dir",
      "/tmp/work",
      "--chdir",
      "/tmp/work",
      ...(name !== "codex"
        ? [
            ...libraries.flatMap((lib) => [
              "--ro-bind",
              "/usr/lib/x86_64-linux-gnu/" + lib,
              "/lib/x86_64-linux-gnu/" + lib,
            ]),
            "--symlink",
            "lib/x86_64-linux-gnu",
            "/lib64",
          ]
        : []),
      "--ro-bind",
      binary,
      program,
    ],
    env: {
      HOME: "/tmp",
      PATH: "/bin",
      TMPDIR: "/tmp",
      ...(name === "codex"
        ? { CODEX_HOME: "/tmp" }
        : name === "opencode"
          ? {
              OPENCODE_DISABLE_AUTOUPDATE: "true",
              OPENCODE_DISABLE_MODELS_FETCH: "true",
            }
          : {}),
    },
  };
}

export function isolatedCli(
  binary: string,
  name: "codex" | "opencode" | "agy",
) {
  const spec = cliSandbox(binary, name);
  const program = "/bin/" + name;
  return {
    ...spec,
    args: [
      ...spec.args,
      program,
      ...(name === "codex"
        ? ["app-server", "-c", "analytics.enabled=false"]
        : name === "agy"
          ? ["acp", "--stdio", "--disable-telemetry", "--sandbox"]
          : ["acp"]),
    ],
  };
}
