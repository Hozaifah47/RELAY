import { randomUUID } from "node:crypto";
import {
  taskGraph,
  taskNode,
  type ExecutionMode,
  type ExecutionPreference,
  type HighImpactAction,
  type TaskGraph,
  type TaskNode,
} from "../../shared/orchestrator";

export function detectHighImpactActions(text: string): HighImpactAction[] {
  const hits: HighImpactAction[] = [];
  const rules: [HighImpactAction, RegExp][] = [
    [
      "destructive-file-op",
      /\b(?:rm\s+-rf|delete\s+all\s+files|wipe|format\s+disk|drop\s+table)\b/i,
    ],
    [
      "delete-unique-branch",
      /\b(?:delete|remove)\s+(?:the\s+)?(?:branch|unmerged\s+branch)\b/i,
    ],
    [
      "publish-repo",
      /\b(?:publish|push\s+public|open\s+source\s+release|npm\s+publish)\b/i,
    ],
    [
      "deploy-app",
      /\b(?:deploy|release\s+to\s+prod|ship\s+to\s+production)\b/i,
    ],
    [
      "external-communication",
      /\b(?:send\s+email|post\s+to\s+slack|tweet|message\s+externally)\b/i,
    ],
    [
      "change-permissions",
      /\b(?:change\s+(?:account\s+)?permissions|grant\s+admin|sudoers|chmod\s+777)\b/i,
    ],
    [
      "sensitive-access",
      /\b(?:read\s+(?:ssh|credentials|tokens|passwords?)|access\s+secrets?)\b/i,
    ],
    [
      "financial-transaction",
      /\b(?:purchase|buy|charge\s+card|pay\s+invoice|billing|upgrade\s+plan)\b/i,
    ],
  ];
  for (const [action, pattern] of rules) {
    if (pattern.test(text)) hits.push(action);
  }
  return hits;
}

export function validateDag(tasks: TaskNode[]): string[] {
  const ids = new Set(tasks.map((t) => t.id));
  if (ids.size !== tasks.length) throw Error("Duplicate task ID in graph.");
  for (const t of tasks) {
    for (const dep of t.dependencies) {
      if (!ids.has(dep))
        throw Error(`Task "${t.id}" depends on unknown task "${dep}".`);
      if (dep === t.id) throw Error(`Task "${t.id}" cannot depend on itself.`);
    }
  }
  const visited = new Set<string>();
  const active = new Set<string>();
  const ordered: string[] = [];
  const byId = new Map(tasks.map((t) => [t.id, t]));
  function visit(id: string) {
    if (visited.has(id)) return;
    if (active.has(id)) throw Error(`Dependency cycle involving "${id}".`);
    active.add(id);
    for (const dep of byId.get(id)?.dependencies ?? []) visit(dep);
    active.delete(id);
    visited.add(id);
    ordered.push(id);
  }
  for (const t of tasks) visit(t.id);
  return ordered;
}

function isSimpleRequest(text: string) {
  const words = text.trim().split(/\s+/).length;
  const multiArea =
    /\b(?:and|then|plus|also|complete|full|end-to-end|system|frontend|backend|security|tests?)\b/i.test(
      text,
    );
  return words <= 14 && !multiArea;
}

export function decomposeRequest(
  objective: string,
  options: {
    id?: string;
    projectId?: string;
    preference?: ExecutionPreference;
    mode?: ExecutionMode;
    customTasks?: TaskNode[];
    now?: number;
  } = {},
): TaskGraph {
  const now = options.now ?? Date.now();
  const id = options.id ?? randomUUID();
  const projectId = options.projectId ?? "local";
  const preference = options.preference ?? "balanced";
  const mode = options.mode ?? "balanced";
  const highImpact = detectHighImpactActions(objective);

  if (options.customTasks?.length) {
    const validated = options.customTasks.map((t) => taskNode.parse(t));
    validateDag(validated);
    return taskGraph.parse({
      id,
      objective,
      projectId,
      preference,
      mode,
      tasks: validated,
      createdAt: now,
      updatedAt: now,
      status: "draft",
    });
  }

  const trimmed = objective.trim();
  const tasks: TaskNode[] = [];

  if (isSimpleRequest(trimmed)) {
    tasks.push(
      taskNode.parse({
        id: "TaskA",
        title: "Handle request",
        objective: trimmed,
        kind: /\b(review|audit)\b/i.test(trimmed)
          ? "review"
          : /\b(research|compare)\b/i.test(trimmed)
            ? "research"
            : "general",
        dependencies: [],
        requiredCapabilities: ["text"],
        deliverables: ["Direct response"],
        validation: ["Confirm response addresses the objective"],
        complexity: "low",
        priority: 5,
        estimatedMemoryMB: 64,
        requiresWorktree: false,
        highImpactActions: highImpact,
      }),
    );
  } else {
    const hasBackend = /\b(backend|api|server|auth\w*|database|schema)\b/i.test(
      trimmed,
    );
    const hasFrontend =
      /\b(frontend|ui|interface|screen|page|form|component)\b/i.test(trimmed);
    const hasTests =
      /\b(test|tests|verify|validation|e2e|integration|complete|full|system)\b/i.test(
        trimmed,
      );
    const hasSecurity = /\b(security|auth\w*|permission|audit|review)\b/i.test(
      trimmed,
    );

    tasks.push(
      taskNode.parse({
        id: "Inspect",
        title: "Inspect existing architecture",
        objective: `Inspect existing architecture and contracts relevant to: ${trimmed}`,
        kind: "inspect",
        dependencies: [],
        requiredCapabilities: ["code", "research"],
        deliverables: ["Architecture findings and affected paths"],
        validation: ["Identify existing reusable modules and risks"],
        complexity: "medium",
        priority: 9,
        estimatedMemoryMB: 96,
        requiresWorktree: false,
        highImpactActions: highImpact.filter((a) => a === "sensitive-access"),
      }),
    );

    const implDeps: string[] = [];
    if (hasBackend || (!hasFrontend && !hasTests)) {
      tasks.push(
        taskNode.parse({
          id: "Backend",
          title: "Implement core/backend changes",
          objective: `Implement core or backend changes for: ${trimmed}`,
          kind: "implement",
          dependencies: ["Inspect"],
          requiredCapabilities: ["code", "worktree"],
          deliverables: ["Core/backend implementation diff"],
          validation: ["Typecheck and unit checks for changed backend files"],
          touchedPaths: ["src/core"],
          potentialConflicts: ["Shared types or protocol definitions"],
          complexity: "high",
          priority: 8,
          estimatedMemoryMB: 256,
          requiresWorktree: true,
          highImpactActions: highImpact,
        }),
      );
      implDeps.push("Backend");
    }

    if (hasFrontend) {
      tasks.push(
        taskNode.parse({
          id: "Frontend",
          title: "Implement interface changes",
          objective: `Implement user interface changes for: ${trimmed}`,
          kind: "implement",
          dependencies: ["Inspect"],
          requiredCapabilities: ["code", "worktree"],
          deliverables: ["Frontend implementation diff"],
          validation: ["Typecheck and keyboard/responsive layout verification"],
          touchedPaths: ["src/renderer"],
          potentialConflicts: ["Shared component styles or state types"],
          complexity: "medium",
          priority: 7,
          estimatedMemoryMB: 256,
          requiresWorktree: true,
          highImpactActions: highImpact,
        }),
      );
      implDeps.push("Frontend");
    }

    if (hasTests) {
      tasks.push(
        taskNode.parse({
          id: "Tests",
          title: "Create and verify tests",
          objective: `Create integration/unit tests covering: ${trimmed}`,
          kind: "test",
          dependencies: ["Inspect"],
          requiredCapabilities: ["code", "test", "worktree"],
          deliverables: ["Automated test suite covering key flows"],
          validation: ["Tests execute cleanly against integrated code"],
          touchedPaths: ["tests"],
          complexity: "medium",
          priority: 6,
          estimatedMemoryMB: 256,
          requiresWorktree: true,
        }),
      );
      implDeps.push("Tests");
    }

    if (hasSecurity) {
      tasks.push(
        taskNode.parse({
          id: "Review",
          title: "Perform security and quality review",
          objective: `Perform independent review of changes and boundaries for: ${trimmed}`,
          kind: "review",
          dependencies: implDeps.length ? implDeps : ["Inspect"],
          requiredCapabilities: ["review"],
          deliverables: ["Findings ordered by severity"],
          validation: ["Zero unresolved blocker or high-severity issues"],
          complexity: "medium",
          priority: 7,
          estimatedMemoryMB: 96,
          requiresWorktree: false,
        }),
      );
      implDeps.push("Review");
    }

    tasks.push(
      taskNode.parse({
        id: "Integrate",
        title: "Integrate and validate deliverables",
        objective: `Integrate completed subtasks and run deterministic validation for: ${trimmed}`,
        kind: "integrate",
        dependencies: implDeps.length ? implDeps : ["Inspect"],
        requiredCapabilities: ["code", "test"],
        deliverables: ["Validated integrated result and summary"],
        validation: ["No unresolved file conflicts; deterministic checks pass"],
        complexity: "medium",
        priority: 10,
        estimatedMemoryMB: 256,
        requiresWorktree: false,
      }),
    );
  }

  validateDag(tasks);
  return taskGraph.parse({
    id,
    objective: trimmed,
    projectId,
    preference,
    mode,
    tasks,
    createdAt: now,
    updatedAt: now,
    status: "draft",
  });
}
