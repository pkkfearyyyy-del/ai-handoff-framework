import { hasPlaceholder, type Doc } from "./model.js";
import type { Workspace } from "./validate.js";

export interface Blocker {
  code: string;
  message: string;
}

export interface Row {
  id: string;
  title: string;
  status: string;
  owner: string | null;
  reviewer: string | null;
  next: string | null;
  ready: boolean;
  blockers: Blocker[];
  latest: string | null;
  /** Who the latest handoff names, when the task file still says somebody else acts next. */
  handed_to: string | null;
}

// Compare the numeric suffix without losing precision for long or padded ids.
function compareId(a: string, b: string): number {
  const x = a.slice(2).replace(/^0+/, "");
  const y = b.slice(2).replace(/^0+/, "");
  return x.length - y.length || x.localeCompare(y) || a.localeCompare(b);
}

function compareHandoff(a: Doc, b: Doc): number {
  return String(a.data.date).localeCompare(String(b.data.date)) ||
    compareId(String(a.data.id), String(b.data.id));
}

function latestByTask(handoffs: Doc[]): Map<string, Doc> {
  const latest = new Map<string, Doc>();
  for (const handoff of handoffs) {
    const task = String(handoff.data.task);
    const prior = latest.get(task);
    if (!prior || compareHandoff(handoff, prior) > 0) latest.set(task, handoff);
  }
  return latest;
}

function names(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set<string>(value)] : [];
}

function readiness(ws: Workspace, task: Doc, last?: Doc): Row {
  const d = task.data;
  const id = String(d.id);
  const status = String(d.status);
  const owner = typeof d.owner === "string" ? d.owner : null;
  const reviewer = typeof d.reviewer === "string" ? d.reviewer : null;
  const blockers: Blocker[] = [];
  const stop = (code: string, message: string) => blockers.push({ code, message });

  if (!["assigned", "in_progress"].includes(status)) {
    stop("dispatch.status", `${id} is ${status}. Only assigned or in_progress tasks can start or resume.`);
  }
  if (!owner) stop("dispatch.owner", `Assign an owner to ${id}.`);
  else if (!ws.roles.get(owner)?.can.includes("write")) {
    stop("dispatch.write", `${owner} lacks write permission.`);
  }
  if (hasPlaceholder(d.acceptance)) {
    stop("dispatch.acceptance", `Replace the placeholder acceptance in ${id} with conditions that can be checked.`);
  }
  for (const dep of names(d.depends_on)) {
    const state = ws.tasks.get(dep)?.data.status;
    if (state !== "done") stop("dispatch.dependency", `${dep} is ${state}. Dispatch requires done.`);
  }
  for (const skill of names(d.skills)) {
    if (!ws.skills.has(skill)) stop("dispatch.skill", `Missing local skill "${skill}".`);
  }
  const next = status === "review" ? reviewer : ["done", "cancelled"].includes(status) ? null : owner;
  const to = last ? String(last.data.to) : null;
  return {
    id, title: String(d.title), status, owner, reviewer, next,
    ready: blockers.length === 0, blockers, latest: last ? String(last.data.id) : null,
    handed_to: ["done", "cancelled"].includes(status) || to === next ? null : to,
  };
}

function valid(ws: Workspace): boolean {
  return !ws.result.issues.some((i) => i.level === "error");
}

/** A summary never contains task bodies, skill instructions or handoff text. */
export function statusRows(ws: Workspace): Row[] {
  if (!valid(ws)) return [];
  const latest = latestByTask(ws.handoffs);
  return [...ws.tasks.keys()].sort(compareId).map((id) => readiness(ws, ws.tasks.get(id)!, latest.get(id)));
}

export type Preview =
  | { ok: false; blockers: Blocker[] }
  | { ok: true; task: string; owner: string; runner: string; latest: string | null; prompt: string };

export function preview(ws: Workspace, id: string): Preview {
  if (!valid(ws)) {
    return { ok: false, blockers: [{ code: "dispatch.invalid", message: "Run aihf validate and fix errors first." }] };
  }
  const task = ws.tasks.get(id);
  if (!task) return { ok: false, blockers: [{ code: "dispatch.unknown", message: `Unknown task ${id}.` }] };
  const last = latestByTask(ws.handoffs).get(id);
  const row = readiness(ws, task, last);
  if (!row.ready || !row.owner) return { ok: false, blockers: row.blockers };
  const role = ws.roles.get(row.owner)!;
  const lines = [
    `# ${row.id} · ${row.title}`,
    `Owner: ${row.owner} | Reviewer: ${row.reviewer ?? "unassigned"} | Status: ${row.status}`,
    `Allowed actions: ${role.can.join(", ")}`,
  ];
  if (role.write_paths) lines.push(`Write paths: ${JSON.stringify(role.write_paths)}`);
  if (role.deny_paths) lines.push(`Denied paths: ${JSON.stringify(role.deny_paths)}`);
  lines.push("", "## Acceptance", ...(task.data.acceptance as string[]).map((s) => `- ${s}`));
  if (task.body.trim()) lines.push("", "## Task context", task.body.trim());
  for (const name of names(task.data.skills)) {
    const skill = ws.skills.get(name)!;
    lines.push("", `## Skill: ${name}`, String(skill.data.description), skill.body.trim());
  }
  if (last) {
    const { from, to, date } = last.data;
    lines.push("", `## Latest handoff: ${row.latest} (${date}, ${from} to ${to})`, last.body.trim());
  }
  return {
    ok: true, task: id, owner: row.owner,
    runner: role.runner ?? "manual", latest: row.latest, prompt: lines.join("\n"),
  };
}
