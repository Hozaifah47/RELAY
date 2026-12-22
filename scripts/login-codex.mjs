import { setup } from "./login-cli.mjs";
import { discover } from "../src/main/discovery.ts";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { codexLogin, codexAccountVersion } from "../src/shared/connections.ts";
import {
  stopGroup,
  codexAccountSandbox,
} from "../src/core/adapters/isolation.ts";
// Verify without host networking. The CLI's exit status alone can accept an empty JSON object.
async function verify(spec) {
  const child = spawn(spec.command, spec.args, {
    cwd: "/tmp",
    env: spec.env,
    detached: true,
    stdio: ["pipe", "pipe", "ignore"],
  });
  const done = once(child, "close").catch(() => {});
  const timer = setTimeout(() => stopGroup(child), 15000);
  const send = (method, params, id) =>
    child.stdin.write(JSON.stringify({ method, params, id }) + "\n");
  child.stdin.on("error", () => stopGroup(child));
  try {
    send(
      "initialize",
      {
        clientInfo: { name: "relay", version: "0.1.0" },
        capabilities: { experimentalApi: true },
      },
      1,
    );
    let pending = "",
      initialized = false;
    for await (const chunk of child.stdout.setEncoding("utf8")) {
      pending += chunk;
      if (pending.length > 1048576) return false;
      let i;
      while ((i = pending.indexOf("\n")) !== -1) {
        const { id, error, result, method } = JSON.parse(pending.slice(0, i));
        pending = pending.slice(i + 1);
        if (error || (method && id !== undefined)) return false;
        if (
          id === 1 &&
          !initialized &&
          result?.userAgent?.includes("/" + codexAccountVersion + " ")
        ) {
          initialized = true;
          send("initialized");
          send("account/read", { refreshToken: false }, 2);
        } else if (id === 2 && initialized)
          return codexLogin.safeParse(result).success;
        else if (id !== undefined) return false;
      }
    }
    return false;
  } finally {
    clearTimeout(timer);
    stopGroup(child);
    await done;
  }
}
await setup({
  verify,
  name: "Codex",
  folder: "relay-codex",
  find: () => {
    const cli = discover();
    return cli?.version === codexAccountVersion ? cli.path : undefined;
  },
  help: "docs/RELAY-CORE.md",
  instruction:
    "Use a ChatGPT account with paid overages disabled. Complete the CLI device login privately. Never share the code.",
  launch: (binary, profile, option) =>
    codexAccountSandbox(
      binary,
      profile,
      option === "login" ? "login" : "status",
    ),
});
