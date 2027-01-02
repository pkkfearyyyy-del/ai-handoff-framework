export type Level = "error" | "warning";

export interface Issue {
  level: Level;
  code: string;
  file: string;
  message: string;
}

export const SPEC_VERSION = "0.1";

export const REVERSIBLE_ACTIONS = ["read", "write", "open_pr", "review", "triage"] as const;
export const IRREVERSIBLE_ACTIONS = ["merge", "release", "external_send", "spend", "delete"] as const;
export const ALL_ACTIONS: readonly string[] = [...REVERSIBLE_ACTIONS, ...IRREVERSIBLE_ACTIONS];

export const RUNNERS = ["claude-code", "codex", "gemini-cli", "ollama", "manual"] as const;

export const TASK_STATUSES = [
  "open",
  "assigned",
  "in_progress",
  "review",
  "done",
  "blocked",
  "cancelled",
] as const;

/** What `new task` writes until somebody says what the task must achieve. */
export const PLACEHOLDER_ACCEPTANCE = "Describe a condition that can be checked";

export const hasPlaceholder = (acceptance: unknown): boolean =>
  Array.isArray(acceptance) && acceptance.some((a) => typeof a === "string" && a.trim() === PLACEHOLDER_ACCEPTANCE);

export const HANDOFF_SECTIONS = ["Goal", "Done", "Verification", "Open issues", "Next"] as const;

export interface Role {
  id: string;
  kind: string;
  runner?: string;
  title?: string;
  can: string[];
  write_paths?: string[];
  deny_paths?: string[];
}

export interface RolesFile {
  spec?: string;
  project?: string;
  roles: Role[];
  rules: { irreversible_requires: "human" | "any"; self_review: boolean };
}

export interface Doc {
  file: string;
  data: Record<string, unknown>;
  body: string;
}

// Compare the numeric suffix without losing precision for long or padded ids.
export function compareId(a: string, b: string): number {
  const x = a.slice(2).replace(/^0+/, "");
  const y = b.slice(2).replace(/^0+/, "");
  return x.length - y.length || x.localeCompare(y) || a.localeCompare(b);
}

function compareHandoff(a: Doc, b: Doc): number {
  return String(a.data.date).localeCompare(String(b.data.date)) ||
    compareId(String(a.data.id), String(b.data.id));
}

/** The newest handoff of each task. Another order can be given to compare with. */
export function latestByTask(handoffs: Doc[], compare = compareHandoff): Map<string, Doc> {
  const latest = new Map<string, Doc>();
  for (const handoff of handoffs) {
    const task = String(handoff.data.task);
    const prior = latest.get(task);
    if (!prior || compare(handoff, prior) > 0) latest.set(task, handoff);
  }
  return latest;
}

/** The handoff with the highest number, whatever its date says. */
export const lastNumbered = (handoffs: Doc[]): Map<string, Doc> =>
  latestByTask(handoffs, (a, b) => compareId(String(a.data.id), String(b.data.id)));
