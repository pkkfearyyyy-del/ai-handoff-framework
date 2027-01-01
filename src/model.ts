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
