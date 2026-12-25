// Simulate Console and selected verification faults outside production.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { setup } from "../../scripts/login-cli.mjs";
import { openCodeSetup } from "../../scripts/login-opencode.mjs";

await setup({
  ...openCodeSetup,
  verify(spec) {
    if (process.env.TEST_FAULT === "needs_auth") {
      // A successful command can still report a connection that needs sign-in.
      const connection = {
        type: "credential",
        id: "cred_private",
        method: "oauth",
        status: {
          status: "needs_auth",
          message: "private provider message",
          url: "https://example.invalid/private",
        },
      };
      return openCodeSetup.verify({
        ...spec,
        command: "/usr/bin/printf",
        args: [
          "%s",
          JSON.stringify([{ id: "opencode", connections: [connection] }]),
        ],
      });
    }
    const verified = openCodeSetup.verify(spec);
    if (process.env.TEST_FAULT === "pending")
      mkdirSync(join(dirname(spec.profile), "relay-opencode.pending"));
    return verified;
  },
  launch(binary, profile, option) {
    const spec = openCodeSetup.launch(binary, profile, option);
    if (option !== "login") return spec;
    const { args } = spec;
    const share = args.indexOf("--share-net");
    const mount = args.indexOf("--bind");
    const start = args.lastIndexOf("/bin/opencode");
    assert(share > 0 && mount > share && start > mount);
    assert.deepEqual(args.slice(start + 1), [
      "auth",
      "login",
      "opencode",
      "--method",
      "device",
      "--answer",
      "server=https://opencode.ai/console",
      "--standalone",
    ]);
    const python = realpathSync("/usr/bin/python3");
    const lib = python.replace("/bin/", "/lib/");
    const libs = [
      "libz.so.1",
      "libexpat.so.1",
      "libssl.so.3",
      "libcrypto.so.3",
    ];
    const offline = [
      ...args.slice(0, share),
      ...args.slice(mount, start),
      ...libs.flatMap((name) => [
        "--ro-bind",
        "/usr/lib/x86_64-linux-gnu/" + name,
        "/lib/x86_64-linux-gnu/" + name,
      ]),
      "--ro-bind",
      python,
      python,
      "--ro-bind",
      lib,
      lib,
      python,
      "-I",
      "-B",
      "-S",
      "-c",
      readFileSync("tests/fixtures/opencode-device.py", "utf8"),
      ...args.slice(start, -2),
      "server=http://127.0.0.1:8532/console",
      "--standalone",
    ];
    assert(!offline.includes("--share-net"));
    return { ...spec, args: offline };
  },
});
