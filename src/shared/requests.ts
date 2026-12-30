import type { Tool } from "./permissions";

type PermissionRequest =
  | { action: "block"; tool: Tool; label: string }
  | { action: "withdraw"; label: string }
  | { action: "review"; label: string }
  | { action: "observe"; label: string };

const targets = new Map<string, Tool>([
  ["browsing", "research"],
  ["web research", "research"],
  ["model requests", "model"],
  ["context sharing", "context"],
  ["agent files", "agent_file"],
  ["file edits", "agent_file"],
  ["scripts", "script"],
  ["codex", "codex"],
  ["opencode", "opencode"],
  ["routines", "routine"],
  ["scheduled tasks", "routine"],
  ["notes", "relay_note"],
  ["memory notes", "relay_note"],
  ["digest", "digest"],
  ["app launches", "launch"],
  ["comparisons", "compare"],
  ["documents", "document"],
  ["teams", "team"],
  ["team runs", "team"],
]);

export function permissionRequest(text: string): PermissionRequest | undefined {
  const line = text
    .trim()
    .toLowerCase()
    .replace(/^please\s+/, "")
    .replace(/[.!]$/, "");
  if (/^(?:revoke|withdraw) all (?:permissions|grants)$/.test(line))
    return { action: "withdraw", label: "Revoke all tool grants" };
  if (/^(?:switch to|use|enable) observe mode$/.test(line))
    return { action: "observe", label: "Switch to Observe" };
  const key =
    /^(?:block|deny|disable) (.+?)(?: (?:in|for) this (?:workspace|project))?$/.exec(
      line,
    )?.[1];
  const tool = key && targets.get(key);
  if (tool) return { action: "block", tool, label: "Block " + key };
  if (
    /^(?:show (?:my )?permissions|(?:allow|unblock|automatically approve|grant|revoke|block|deny) .+)$/.test(
      line,
    ) &&
    !line.includes("?")
  )
    return { action: "review", label: "Review permissions" };
}

export function monitorRequest(text: string) {
  return /^(?:\/monitor|(?:please )?(?:monitor|show|check) (?:my |the )?(?:active |running |background )?(?:missions|mission status|agent progress))[.!]?$/i.test(
    text.trim(),
  );
}
