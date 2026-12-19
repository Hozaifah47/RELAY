// Shared by import, prompt preview, provider frames and digest export.
export const sensitive =
  /(?:-----BEGIN [^\n]*PRIVATE KEY|(?:password|passwd|api[_-]?key|token|secret|authorization)["']?\s*[:=]\s*\S|\bbearer\s+[a-z0-9._~+/-]{8,}|\b(?:sk-|gh[pousr]_|github_pat_|xox[baprs]-)[\w-]{12,}|\b(?:AKIA|ASIA)[A-Z0-9]{16}\b)/i;
export function redact(text: string) {
  return sensitive.test(text) ? "[Sensitive content withheld]" : text;
}
export function containsSecret(value: unknown): boolean {
  if (typeof value === "string") return sensitive.test(value);
  return (
    !!value &&
    typeof value === "object" &&
    Object.values(value).some(containsSecret)
  );
}
