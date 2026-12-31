import { homedir } from "node:os";
import { installedCli, inspectCli } from "../src/core/adapters/t3-cli.ts";

// Never connect or request a grant. Print only bounded, local capability facts.
const cli = installedCli(homedir());
if (!cli) {
  console.log(JSON.stringify({ installed: false, dispatch: "unverified" }));
  process.exitCode = 1;
} else {
  try {
    const signal = AbortSignal.timeout(30000);
    const { version, capabilities, service, remote, endpoint } =
      await inspectCli(cli, signal);
    const report = {
      installed: true,
      version,
      serviceInstalled: service ?? null,
      capabilities,
      endpoint: remote
        ? "remote blocked"
        : endpoint
          ? "loopback"
          : "unavailable",
      dispatch: "unverified",
      desktopGrant: "read-only",
    };
    console.log(JSON.stringify(report, null, 2));
  } catch {
    console.error(
      "Unable to verify the local T3 CLI. No connection was opened.",
    );
    process.exitCode = 1;
  }
}
