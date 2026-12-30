import { prompt } from "./gateway";

// An empty command still opens local review. Only undefined belongs in chat.
export function refinementRequest(text: string): string | undefined {
  const command =
    /^\s*(?:\/refine|refine(?=[ \t]*:)|(?:(?:can|could|would) you )?(?:please )?(?:refine|improve|rewrite) (?:this |my |the )?prompt)(?=\s|:|$)(?:[ \t]*:(?!:))?[ \t]*\r?\n?/i;
  const match = command.exec(text);
  return match ? text.slice(match[0].length) : undefined;
}

export type RequestMode = "CHAT" | "PLAN" | "RESEARCH" | "EXECUTE" | "MONITOR";

type Steps = [string, string];
function intent(text: string) {
  if (
    /^\s*(?:\/monitor|(?:please )?(?:monitor|show|check) (?:my |the )?(?:active |running |background )?(?:missions|mission status|agent progress))\b/i.test(
      text,
    ) &&
    !/\b(?:delete|remove|fix|implement|edit|update|create|run|stop|cancel|kill|send|apply|refactor|build|change|write|restart|retry|pause|resume|approve|reject|deploy|merge|push)\b/i.test(
      text,
    )
  )
    return "monitor";
  if (/\b(plan|roadmap|brainstorm|outline)\b/i.test(text)) return "plan";
  if (/\b(research|compare|investigate|sources?|evidence)\b/i.test(text))
    return "research";
  if (
    /\b(architect|design|fix|implement|debug|refactor|code|tests?|bug|build|add|migration|api)\b/i.test(
      text,
    )
  )
    return "development";
  return "general";
}
function modeFor(kind: ReturnType<typeof intent>): RequestMode {
  if (kind === "monitor") return "MONITOR";
  if (kind === "plan") return "PLAN";
  if (kind === "research") return "RESEARCH";
  if (kind === "development") return "EXECUTE";
  return "CHAT";
}
function missingDetails(text: string, kind: ReturnType<typeof intent>) {
  const gaps: string[] = [];
  if (
    kind === "development" &&
    !/[./\\]|\b(?:file|module|function|class|component|route|endpoint|test|spec|table|schema|package|script|config|dialog|modal|button|page|view|api)\b/i.test(
      text,
    )
  )
    gaps.push("Specify which file, module or screen to change.");
  if (
    kind === "research" &&
    !/\b(?:local|repo|repository|docs?|files?|web|official|version|date|since|after|before|between|from)\b/i.test(
      text,
    )
  )
    gaps.push("Clarify which sources or date range to rely on.");
  if (
    kind === "plan" &&
    !/\b(?:constraint|limit|budget|deadline|goal|milestone|without|keep|avoid|only|must)\b/i.test(
      text,
    )
  )
    gaps.push("Note any key constraints, deadline or success criteria.");
  if (
    /\b(?:fix|update|change|remove|check|review|improve)\s+(?:it|this|that)\b/i.test(
      text,
    ) &&
    text.trim().split(/\s+/).length <= 8
  )
    gaps.push("Name what “it” or “that” refers to.");
  return gaps;
}
function guidance(kind: ReturnType<typeof intent>, alternate: boolean): Steps {
  if (kind === "monitor")
    return alternate
      ? [
          "Summarize active status, blockers and pending reviews.",
          "Do not start or retry any task.",
        ]
      : [
          "Report current mission and agent status only.",
          "Highlight failures or pending approvals clearly.",
        ];
  if (kind === "plan")
    return alternate
      ? [
          "Identify blockers and dependencies.",
          "Give a proposed sequence without taking action.",
        ]
      : [
          "Break the goal into ordered steps.",
          "Explain how to check each step before proceeding.",
        ];
  if (kind === "research")
    return alternate
      ? [
          "Compare the available evidence.",
          "Identify gaps and conflicting claims.",
        ]
      : [
          "Use only authorized sources.",
          "Cite the evidence for each finding and flag uncertainty.",
        ];
  if (kind === "development")
    return alternate
      ? [
          "Identify the smallest change that meets the request.",
          "Describe a regression check and any untested behavior.",
        ]
      : [
          "Keep unrelated behavior unchanged.",
          "Check the requested behavior and report what remains unverified.",
        ];
  return alternate
    ? [
        "Keep the requested tone and format.",
        "Check the answer against each requirement.",
      ]
    : [
        "Address the main request first.",
        "Preserve the stated constraints and flag missing information.",
      ];
}

// IDs are local to this document and stay stable when its wording changes.
// One JSON string inside a raw block keeps even literal ::end lines inert.
function handoff(original: string, steps: Steps) {
  const ids = ["request", "approach", "verify"];
  return [original, ...steps]
    .map((text, i) => {
      return [
        `::node[id=${ids[i]} type=${i ? "step" : "goal"}]`,
        "::summary[raw]",
        JSON.stringify(text),
        "::end",
        ...(i ? ["::edges", `->[:requires] ${ids[i - 1]}`, "::end"] : []),
        "::end",
      ].join("\n");
    })
    .join("\n");
}

export function refinePrompt(original: string, variant = 0) {
  if (original.length > 1600 || !prompt.safeParse(original).success)
    throw Error(
      "Enter a request of up to 1,600 characters without secrets or unsafe characters.",
    );

  const kind = intent(original);
  const mode = modeFor(kind);
  const missing = missingDetails(original, kind);
  const steps = guidance(kind, variant % 2 !== 0);
  const role: "reasoning" | "light" =
    (kind === "general" || kind === "monitor") && original.length <= 800
      ? "light"
      : "reasoning";
  const assumptions = [
    "Ask for clarification if a missing detail would change the result.",
  ];
  const proposed = [original, "", ...steps, ...assumptions].join("\n");
  const refined = proposed.length <= 1600 ? proposed : original;
  if (!prompt.safeParse(refined).success)
    throw Error("Review the request for sensitive information.");
  return {
    original,
    refined,
    mode,
    missing,
    changes:
      refined === original
        ? [
            "Kept the request intact. The suggested steps would exceed the character limit.",
          ]
        : [
            "Kept the original request and added guidance for the response and its review.",
          ],
    assumptions,
    steps,
    estimate: Math.ceil(new TextEncoder().encode(refined).length / 4),
    graph: handoff(original, steps),
    role,
  };
}
