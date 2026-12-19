import {
  bad,
  contentNames,
  type Attributes,
  type ContentName,
  type FileName,
  type Diagnostic,
  type Edge,
} from "./model";
export type TagName = ContentName | FileName | "node" | "end";
const reserved = new Set<string>([
  ...contentNames,
  "meta",
  "schema",
  "index",
  "node",
  "end",
]);
export const isName = (s: string) =>
  /^[\p{L}\p{N}_][\p{L}\p{N}_.:-]{0,190}$/u.test(s);
export function attrs(input: string, line: number, offset = 1) {
  const out: Attributes = Object.create(null);
  let i = 0;
  const problem = (message: string) =>
    bad(line, "attributes", message, i + offset);
  while (i < input.length) {
    while (/[ \t]/.test(input.charAt(i))) i++;
    if (i >= input.length) break;
    const key = input.slice(i).match(/^[a-zA-Z_][a-zA-Z0-9_-]*/)?.[0];
    if (!key) return problem("Use a name or name=value in the attribute list.");
    if (Object.hasOwn(out, key))
      return problem("Remove the duplicate attribute.");
    i += key.length;
    let value: true | string = true;
    if (input[i] === "=") {
      i++;
      const q = input[i];
      if (q === '"' || q === "'") {
        i++;
        value = "";
        while (i < input.length && input[i] !== q) {
          if (
            q === '"' &&
            input[i] === "\\" &&
            ["\\", '"'].includes(input[i + 1])
          )
            i++;
          value += input[i++];
        }
        if (input[i] !== q) return problem("Close the quoted value.");
        i++;
      } else {
        const start = i;
        while (i < input.length && !/[\s"'\]]/.test(input[i])) i++;
        if (i === start) return problem("Supply an attribute value.");
        value = input.slice(start, i);
      }
    }
    if (i < input.length && !/[ \t]/.test(input[i]))
      return problem("Separate attributes with a space.");
    out[key] = value;
  }
  return out;
}
export function tag(line: string, n: number) {
  const open = /^ {0,3}::([a-zA-Z][\w-]*)(?=$|[\[ \t])/.exec(line);
  if (!open || !reserved.has(open[1])) return;
  const name = open[1] as TagName;
  const tail = line.slice(open[0].length);
  if (/^(?:[ \t]+#.*|[ \t]*)$/.test(tail))
    return { name, attrs: {} as Attributes };
  if (!tail.startsWith("[")) return;
  let quote = "",
    end = -1;
  for (let i = 1; i < tail.length; i++) {
    const c = tail[i];
    if (quote) {
      if (quote === '"' && c === "\\" && ["\\", '"'].includes(tail[i + 1])) {
        i++;
        continue;
      }
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "]") {
      end = i;
      break;
    }
  }
  if (end < 0 || !/^(?:[ \t]+#.*|[ \t]*)$/.test(tail.slice(end + 1)))
    bad(
      n,
      "closing-bracket",
      "Close the directive with ] and put comments after a space.",
    );
  if (!contentNames.includes(name as ContentName) && name !== "node")
    bad(n, "unexpected-attributes", "Remove attributes from this directive.");
  return { name, attrs: attrs(tail.slice(1, end), n, open[0].length + 2) };
}
export function roles(scope: string | true | undefined, n: number) {
  if (scope === undefined) return ["all"];
  if (typeof scope !== "string")
    return bad(n, "scope", "Specify a role or scope=all.");
  const values = scope.split(/[,|]/).map((v) => v.trim());
  if (values.some((v) => !isName(v)))
    bad(n, "scope", "Use comma-separated role names.");
  return Array.from(new Set(values));
}
export function unavailable(a: Attributes, block = false) {
  return Object.keys(a).some(
    (k) =>
      /(?:^|[-_])(when|conditions?|roles?|access|permissions?|visibility|acl|unless|if|allow|deny|restricted|private|visible|audience|auth|scopes|expires|expiry)(?:$|[-_])/i.test(
        k,
      ) ||
      (/^scope$/i.test(k) && (k !== "scope" || block)),
  );
}
export function arcs(
  node: string,
  s: string,
  line: number,
  diagnostics: Diagnostic[],
): Edge[] {
  const input = s.trim();
  if (!input || input.startsWith("#")) return [];
  const m =
    /^(->|<-|<>)\[:([a-zA-Z_][\w-]*)(?:[ \t]+(.+))?\][ \t]+([^ \t]+)$/.exec(
      input,
    );
  if (!m) bad(line, "edge", "Use an arrow, a bracketed label and a node ID.");
  const [, arrow, label, tail, target] = m;
  const reject = (message: string) => {
    diagnostics.push({ line, column: 1, code: "inactive-edge", message });
    return [];
  };
  if (!isName(target))
    return reject(
      "External or invalid edge target disabled. Use a local node ID.",
    );
  let contains: string | undefined;
  if (tail) {
    if (!/^condition=["']/.test(tail))
      return reject(
        "Unsupported edge condition. Only quoted query contains conditions are active.",
      );
    const a = attrs(tail, line);
    if (typeof a.condition !== "string" || Object.keys(a).length !== 1)
      return reject("Unsupported edge attributes disabled.");
    contains = /^query contains (.+)$/.exec(a.condition)?.[1]?.trim();
    if (!contains)
      return reject(
        "Unsupported edge condition. Use query contains followed by a phrase.",
      );
  }
  const edge = { label, line, contains };
  const result = [];
  if (arrow !== "<-") result.push({ ...edge, from: node, to: target });
  if (arrow !== "->") result.push({ ...edge, from: target, to: node });
  return result;
}
export function slug(text: string) {
  return (
    text
      .toLowerCase()
      .normalize("NFC")
      .replace(/[^\p{L}\p{N}_-]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 170) || "section"
  );
}
export function fence(line: string, current?: string) {
  if (current) {
    const body = line.trim();
    return body.length >= current.length &&
      /^(?:\x60+|~+)$/.test(body) &&
      body.startsWith(current)
      ? undefined
      : current;
  }
  return /^\s*(?:(?:[-+*]|\d+[.)])\s+)?(\x60{3,}|~{3,})/.exec(line)?.[1];
}
