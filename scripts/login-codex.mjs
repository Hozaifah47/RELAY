import { setup } from "./login-cli.mjs";
import { discover } from "../src/main/discovery.ts";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { codexLogin, supportsCodexAccount } from "../src/shared/connections.ts";
import {
  stopGroup,
  codexAccountSandbox,
  codexAccountRevision,
} from "../src/core/adapters/isolation.ts";
const cli = discover();
// CLI exit status alone can accept an empty JSON object. Require an App Server account.
async function verify(spec, online) {
  const child = spawn(spec.command, spec.args, {
    cwd: "/tmp",
    env: spec.env,
    detached: true,
    stdio: ["pipe", "pipe", "ignore"],
  });
  const done = once(child, "close").catch(() => {});
  let stage = "App Server startup";
  const timer = setTimeout(() => stopGroup(child), 45000);
  const failed = () => {
    console.error(
      "Cannot verify " +
        stage +
        (online
          ? " with OpenAI."
          : " offline. Add --online to allow a workspace check with OpenAI."),
    );
    return false;
  };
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
      if (pending.length > 1048576) return failed();
      let i;
      while ((i = pending.indexOf("\n")) !== -1) {
        const { id, error, result, method } = JSON.parse(pending.slice(0, i));
        pending = pending.slice(i + 1);
        if (error || (method && id !== undefined)) return failed();
        if (
          id === 1 &&
          !initialized &&
          typeof result?.userAgent === "string" &&
          result.userAgent.includes("/" + cli.version + " ")
        ) {
          initialized = true;
          stage = "ChatGPT account status";
          send("initialized");
          send("account/read", { refreshToken: false }, 2);
        } else if (id === 2 && initialized)
          return codexLogin.safeParse(result).success || failed();
        else if (id !== undefined) return failed();
      }
    }
    return failed();
  } catch {
    return failed();
  } finally {
    clearTimeout(timer);
    stopGroup(child);
    await done;
  }
}
await setup({
  verify,
  revision: codexAccountRevision,
  onlineHelp: "For a workspace check that contacts OpenAI, add --online.",
  name: "Codex",
  folder: "relay-codex",
  find: () => (cli && supportsCodexAccount(cli.version) ? cli.path : undefined),
  help: "docs/RELAY-CORE.md",
  instruction:
    "Use a ChatGPT account with paid overages disabled. Complete the CLI device login privately. Never share the code.",
  launch: (binary, profile, option) =>
    codexAccountSandbox(
      binary,
      profile,
      option === "login"
        ? "login"
        : option === "--online"
          ? "app-server"
          : "status",
    ),
});
