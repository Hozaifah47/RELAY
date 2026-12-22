import { setup } from "./login-cli.mjs";
import { agySandbox, findAgy } from "../src/core/adapters/isolation.ts";
await setup({
  name: "Antigravity",
  folder: "relay-agy",
  find: findAgy,
  help: "docs/ANTIGRAVITY.md",
  instruction:
    "Use a billing-disabled account. Paste the code only in this terminal.",
  launch: (binary, profile, option) =>
    agySandbox(binary, profile, [
      "login",
      option === "login" ? "--no-browser" : "--status",
    ]),
});
