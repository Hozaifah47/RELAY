import { execFile } from "node:child_process";
import { join } from "node:path";
import { realpathSync, statSync } from "node:fs";
import { z } from "zod";
import { localMcp, type Capability } from "../../shared/execution.ts";

export type Cli = (
  args: string[],
  signal: AbortSignal,
  stdin?: string,
) => Promise<string>;
export function installedCli(home: string): Cli | undefined {
  if (!home || !home.startsWith("/")) return;
  for (const folder of [
    join(home, ".local/bin"),
    "/usr/local/bin",
    "/usr/bin",
  ]) {
    const file = join(folder, "t3");
    try {
      const stat = statSync(file);
      if (
        realpathSync(file) !== file ||
        !stat.isFile() ||
        stat.mode & 0o022 ||
        !(stat.mode & 0o111) ||
        ![0, process.getuid?.()].includes(stat.uid)
      )
        continue;
      return (args, signal, stdin) =>
        new Promise<string>((resolve, reject) => {
          const current = statSync(file);
          if (
            realpathSync(file) !== file ||
            current.dev !== stat.dev ||
            current.ino !== stat.ino ||
            current.ctimeMs !== stat.ctimeMs
          )
            throw Error("T3 installation changed.");
          const child = execFile(
            file,
            args,
            {
              cwd: home,
              timeout: 7000,
              maxBuffer: 512 * 1024,
              signal,
              env: {
                HOME: home,
                PATH: "/usr/local/bin:/usr/bin:/bin",
                LANG: "C.UTF-8",
                DO_NOT_TRACK: "1",
              },
            },
            (error, out) =>
              error ? reject(Error("T3 CLI unavailable.")) : resolve(out),
          );
          child.stdin?.on("error", () => {}).end(stdin);
        });
    } catch {
      continue;
    }
  }
}
export async function inspectCli(cli: Cli, signal: AbortSignal) {
  const help = await cli(["--help"], signal);
  const has = (name: string) =>
    new RegExp("^\\s*" + name + "\\s+", "m").test(help);
  const version = /^(?:t3\s+)?v?(\d+\.\d+\.\d+(?:-[\w.-]+)?)\s*$/i.exec(
    await cli(["--version"], signal),
  )?.[1];
  if (!version) throw Error("Unrecognized T3 CLI.");
  const sub = async (name: string) =>
    has(name) ? cli([name, "--help"], signal) : "";
  const thread = await sub("thread"),
    environment = await sub("environment"),
    workflow = await sub("workflow"),
    mcp = await sub("mcp"),
    status = await sub("status"),
    usage = await sub("usage");
  const capabilities: Capability[] = [];
  if (
    /\blist\s/.test(environment) &&
    (await cli(["environment", "list", "--help"], signal)).includes("--json")
  )
    capabilities.push("environments");
  if (/\bstart\s/.test(thread) && /\bshow\s/.test(thread)) {
    const flags = await cli(["thread", "start", "--help"], signal);
    if (flags.includes("--json")) capabilities.push("threads");
    if (flags.includes("stdin")) capabilities.push("stdin");
    if (flags.includes("--worktree")) capabilities.push("worktrees");
  }
  if (/\blist\s/.test(workflow)) capabilities.push("workflows");
  if (/\blimits\s/.test(usage)) capabilities.push("usage");
  let service: boolean | undefined;
  if (status.includes("--json")) {
    const result = z
      .object({ service: z.object({ installed: z.boolean() }) })
      .safeParse(JSON.parse(await cli(["status", "--json"], signal)));
    service = result.data?.service.installed;
  }
  let remote = false;
  let endpoint: string | undefined;
  if (
    /\burl\s/.test(mcp) &&
    (await cli(["mcp", "url", "--help"], signal)).includes("--json")
  ) {
    capabilities.push("mcp");
    const raw = await cli(["mcp", "url", "--json"], signal).catch(
      () => undefined,
    );
    if (raw) {
      const info = z
        .object({ url: z.string(), connect: z.boolean() })
        .parse(JSON.parse(raw));
      remote = info.connect;
      if (!remote) endpoint = localMcp(info.url).href;
    }
  }
  signal.throwIfAborted();
  return { version, capabilities, service, endpoint, remote };
}

// Cached account windows cannot establish a provider identity or grant a send.
export async function cachedLimits(cli: Cli, signal: AbortSignal) {
  const raw = JSON.parse(await cli(["usage", "limits"], signal));
  const result = z
    .object({
      accounts: z
        .array(
          z
            .object({
              driver: z.enum([
                "codex",
                "antigravity",
                "claudeAgent",
                "opencode",
              ]),
              limits: z.object({
                checkedAt: z.iso.datetime({ offset: true }),
                windows: z
                  .array(
                    z.object({ remainingPercent: z.number().min(0).max(100) }),
                  )
                  .min(1)
                  .max(32),
              }),
            })
            .nullable()
            .catch(null),
        )
        .max(32),
    })
    .parse(raw);
  return result.accounts.flatMap((a) =>
    a
      ? [
          {
            driver: a.driver,
            checked: a.limits.checkedAt,
            remaining: Math.min(
              ...a.limits.windows.map((w) => w.remainingPercent),
            ),
          },
        ]
      : [],
  );
}
