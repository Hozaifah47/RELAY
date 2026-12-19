import type { Packet } from "./protocol";
import { sensitive } from "./privacy";

export function render(p: Pick<Packet, "items">) {
  const blocks = p.items.map(({ path, first, last, body }) => {
    if (sensitive.test(path) || sensitive.test(body))
      throw Error("Sensitive content cannot be exported.");
    const link = path
      .split("/")
      .map((part) =>
        encodeURIComponent(part).replaceAll("(", "%28").replaceAll(")", "%29"),
      )
      .join("/");
    const label = path.replace(/[^\p{L}\p{N} ._/-]/gu, "_");
    const heading =
      "## [" +
      label +
      " · L" +
      first +
      "–" +
      last +
      "](./" +
      link +
      "#L" +
      first +
      "-L" +
      last +
      ")";
    return (
      heading +
      "\n\n" +
      body
        .split("\n")
        .map((line) => "    " + line)
        .join("\n")
    );
  });
  return (
    "# Notes digest\n\nDeterministic, extractive mode\n\n" +
    blocks.join("\n\n") +
    "\n"
  );
}
