import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parse } from "yaml";
import { parseFrontMatter, sections } from "./frontmatter.js";
import {
  ALL_ACTIONS,
  Doc,
  HANDOFF_SECTIONS,
  hasPlaceholder,
  IRREVERSIBLE_ACTIONS,
  Issue,
  lastNumbered,
  latestByTask,
  Role,
  RUNNERS,
  SPEC_VERSION,
  TASK_STATUSES,
} from "./model.js";

const ROLE_ID = /^[a-z0-9][a-z0-9-]*$/;
const TASK_ID = /^T-\d+$/;
const HANDOFF_ID = /^H-\d+$/;
const SKILL_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const STATUSES_NEEDING_OWNER = new Set(["assigned", "in_progress", "review", "done"]);
const STATUSES_NEEDING_REVIEWER = new Set(["review", "done"]);

export interface Result {
  root: string;
  issues: Issue[];
  counts: { roles: number; tasks: number; handoffs: number; skills: number };
}

/** Validate the .handoff/ folder of a project. `root` may be the project or the .handoff folder itself. */
export function validate(root: string): Result {
  return inspect(root).result;
}

/** Dispatch uses exactly the documents that were validated. */
export interface Workspace {
  result: Result;
  roles: Map<string, Role>;
  tasks: Map<string, Doc>;
  skills: Map<string, Doc>;
  handoffs: Doc[];
}

export function inspect(root: string): Workspace {
  const dir = lstatSync(join(root, ".handoff"), { throwIfNoEntry: false }) ? join(root, ".handoff") : root;
  const issues: Issue[] = [];
  const rel = (p: string) => relative(root, p) || p;
  const add = (level: Issue["level"], code: string, file: string, message: string) =>
    issues.push({ level, code, file: rel(file), message });

  const counts = { roles: 0, tasks: 0, handoffs: 0, skills: 0 };

  const tasks = new Map<string, Doc>();
  const roles = new Map<string, Role>();
  const skills = new Map<string, Doc>();
  const handoffs: Doc[] = [];
  const workspace = { result: { root, issues, counts }, roles, tasks, skills, handoffs };

  // Read only ordinary entries below the checkout, including for dry runs.
  function safe(path: string, kind: "file" | "directory"): boolean {
    const entry = lstatSync(path, { throwIfNoEntry: false });
    if (!entry) return false;
    if (kind === "directory" ? entry.isDirectory() : entry.isFile()) return true;
    add("error", "workspace.entry", path, `expected a regular ${kind} without symlinks`);
    return false;
  }

  function listMarkdown(folder: string): string[] {
    if (!safe(folder, "directory")) return [];
    return readdirSync(folder)
      .filter((f) => f.endsWith(".md") && !f.startsWith("_") && f.toLowerCase() !== "readme.md")
      .sort()
      .map((f) => join(folder, f))
      .filter((p) => safe(p, "file"));
  }

  if (!safe(dir, "directory") && issues.length) return workspace;

  // ---------- roles ----------
  const rolesPath = join(dir, "roles.yaml");
  let irreversibleRequires = "human";
  let selfReview = false;

  if (!safe(rolesPath, "file")) {
    add("error", "roles.missing", rolesPath, "roles.yaml not found. Run this in your project's folder, or run `aihf init` there to start");
  } else {
    let raw: unknown;
    try {
      raw = parse(readFileSync(rolesPath, "utf8"));
    } catch (e) {
      add("error", "roles.yaml-invalid", rolesPath, (e as Error).message.split("\n")[0]);
    }
    if (raw !== undefined) {
      const doc = (raw ?? {}) as Record<string, unknown>;
      if (doc.spec === undefined) {
        add("warning", "roles.spec-missing", rolesPath, `add \`spec: "${SPEC_VERSION}"\``);
      } else if (String(doc.spec) !== SPEC_VERSION) {
        add("warning", "roles.spec-version", rolesPath, `spec ${doc.spec} declared; this validator supports ${SPEC_VERSION}`);
      }
      const rules = (doc.rules ?? {}) as Record<string, unknown>;
      if (rules.irreversible_requires !== undefined) {
        if (rules.irreversible_requires === "human" || rules.irreversible_requires === "any") {
          irreversibleRequires = rules.irreversible_requires;
        } else {
          add("error", "rules.irreversible-requires", rolesPath, "rules.irreversible_requires must be `human` or `any`");
        }
      }
      if (rules.self_review !== undefined) {
        if (typeof rules.self_review === "boolean") selfReview = rules.self_review;
        else add("error", "rules.self-review", rolesPath, "rules.self_review must be true or false");
      }

      if (!Array.isArray(doc.roles) || doc.roles.length === 0) {
        add("error", "roles.empty", rolesPath, "`roles` must be a non-empty list");
      } else {
        doc.roles.forEach((r: unknown, i: number) => {
          const where = `roles[${i}]`;
          if (!r || typeof r !== "object") {
            add("error", "role.invalid", rolesPath, `${where} must be a mapping`);
            return;
          }
          const role = r as Record<string, unknown>;
          const id = typeof role.id === "string" ? role.id : "";
          if (!ROLE_ID.test(id)) {
            add("error", "role.id", rolesPath, `${where}: id must match ${ROLE_ID}`);
            return;
          }
          if (roles.has(id)) {
            add("error", "role.duplicate-id", rolesPath, `role "${id}" is defined twice`);
            return;
          }
          if (role.kind !== "human" && role.kind !== "agent") {
            add("error", "role.kind", rolesPath, `role "${id}": kind must be \`human\` or \`agent\``);
          }
          if (role.kind === "agent") {
            const runner = role.runner;
            if (typeof runner !== "string") {
              add("error", "role.runner-missing", rolesPath, `agent "${id}" needs a runner (${RUNNERS.join(", ")} or x-<name>)`);
            } else if (!(RUNNERS as readonly string[]).includes(runner) && !/^x-[a-z0-9-]+$/.test(runner)) {
              add("error", "role.runner", rolesPath, `agent "${id}": unknown runner "${runner}"`);
            }
          }
          const can = Array.isArray(role.can) && role.can.every((a) => typeof a === "string") ? role.can : null;
          if (!can) {
            add("error", "role.can", rolesPath, `role "${id}": \`can\` must be a list of actions`);
          } else {
            for (const a of can) {
              if (!ALL_ACTIONS.includes(a)) add("error", "role.action", rolesPath, `role "${id}": unknown action "${a}"`);
            }
          }
          for (const key of ["write_paths", "deny_paths"]) {
            const v = role[key];
            if (v !== undefined && !(Array.isArray(v) && v.every((x) => typeof x === "string"))) {
              add("error", "role.paths", rolesPath, `role "${id}": ${key} must be a list of glob strings`);
            }
          }
          roles.set(id, {
            id,
            kind: String(role.kind),
            runner: typeof role.runner === "string" ? role.runner : undefined,
            can: can ?? [],
            write_paths: role.write_paths as string[] | undefined,
            deny_paths: role.deny_paths as string[] | undefined,
          });
        });
      }
      counts.roles = roles.size;

      for (const role of roles.values()) {
        if (role.kind === "agent" && irreversibleRequires === "human") {
          const bad = role.can.filter((a) => (IRREVERSIBLE_ACTIONS as readonly string[]).includes(a));
          if (bad.length) {
            add(
              "error",
              "role.irreversible-agent",
              rolesPath,
              `agent "${role.id}" may not hold irreversible actions (${bad.join(", ")}) while rules.irreversible_requires is human`,
            );
          }
        }
      }
      if (irreversibleRequires === "human" && roles.size && ![...roles.values()].some((r) => r.kind === "human")) {
        add("warning", "roles.no-human", rolesPath, "no human role: nobody can merge, release, send or spend");
      }
    }
  }

  // ---------- tasks ----------
  const tasksDir = join(dir, "tasks");
  for (const file of listMarkdown(tasksDir)) {
    const parsed = parseFrontMatter(readFileSync(file, "utf8"));
    if (!parsed.data) {
      add("error", "task.front-matter", file, parsed.error ?? "invalid front matter");
      continue;
    }
    const d = parsed.data;
    const id = typeof d.id === "string" ? d.id : "";
    if (!TASK_ID.test(id)) {
      add("error", "task.id", file, "id must look like T-0001");
      continue;
    }
    const base = file.split(/[\\/]/).pop()!;
    if (!(base === `${id}.md` || base.startsWith(`${id}-`))) {
      add("error", "task.file-name", file, `file name must start with "${id}"`);
    }
    if (tasks.has(id)) {
      add("error", "task.duplicate-id", file, `task ${id} is defined more than once`);
      continue;
    }
    tasks.set(id, { file, data: d, body: parsed.body });
  }
  counts.tasks = tasks.size;

  const roleExists = (id: unknown) => typeof id === "string" && roles.has(id);

  for (const [id, t] of tasks) {
    const d = t.data;
    if (typeof d.title !== "string" || !d.title.trim()) add("error", "task.title", t.file, `${id}: title is required`);
    const status = typeof d.status === "string" ? d.status : "";
    if (!(TASK_STATUSES as readonly string[]).includes(status)) {
      add("error", "task.status", t.file, `${id}: status must be one of ${TASK_STATUSES.join(", ")}`);
    }
    if (d.owner !== undefined && !roleExists(d.owner)) add("error", "task.unknown-role", t.file, `${id}: owner "${d.owner}" is not a role`);
    if (d.reviewer !== undefined && !roleExists(d.reviewer)) add("error", "task.unknown-role", t.file, `${id}: reviewer "${d.reviewer}" is not a role`);
    if (STATUSES_NEEDING_OWNER.has(status) && d.owner === undefined) add("error", "task.owner-missing", t.file, `${id}: status ${status} needs an owner`);
    if (STATUSES_NEEDING_REVIEWER.has(status) && d.reviewer === undefined) add("error", "task.reviewer-missing", t.file, `${id}: status ${status} needs a reviewer`);
    if (!selfReview && d.owner !== undefined && d.owner === d.reviewer) {
      add("error", "task.self-review", t.file, `${id}: reviewer must differ from owner (rules.self_review is false)`);
    }
    if (roleExists(d.reviewer) && !roles.get(String(d.reviewer))!.can.includes("review")) {
      add("error", "task.reviewer-cannot-review", t.file, `${id}: role "${d.reviewer}" lacks the review action`);
    }
    if (roleExists(d.owner) && !roles.get(String(d.owner))!.can.includes("write")) {
      add("warning", "task.owner-cannot-write", t.file, `${id}: role "${d.owner}" lacks the write action`);
    }
    if (!Array.isArray(d.acceptance) || d.acceptance.length === 0 || d.acceptance.some((a) => typeof a !== "string" || !a.trim())) {
      add("error", "task.acceptance", t.file, `${id}: acceptance must be a non-empty list of conditions`);
    } else if (status !== "cancelled" && hasPlaceholder(d.acceptance)) {
      add("warning", "task.acceptance-placeholder", t.file, `${id}: acceptance still has the text from \`aihf new task\`. Replace it with conditions that can be checked`);
    }
    if (d.depends_on !== undefined) {
      if (!Array.isArray(d.depends_on) || !d.depends_on.every((dep) => typeof dep === "string")) {
        add("error", "task.depends-on", t.file, `${id}: depends_on must be a list of task ids`);
      } else {
        for (const dep of d.depends_on) {
          const depTask = tasks.get(String(dep));
          if (!depTask) add("error", "task.unknown-dependency", t.file, `${id}: depends on unknown task ${dep}`);
          else if (status === "done" && !["done", "cancelled"].includes(String(depTask.data.status))) {
            add("error", "task.dependency-not-done", t.file, `${id} is done but ${dep} is ${depTask.data.status}`);
          }
        }
      }
    }
    if (d.skills !== undefined &&
        (!Array.isArray(d.skills) || !d.skills.every((s) => typeof s === "string" && SKILL_NAME.test(s)))) {
      add("error", "task.skills", t.file, `${id}: skills must be a list of skill names`);
    }
  }

  // dependency cycles
  const state = new Map<string, number>(); // 1 visiting, 2 done
  const reported = new Set<string>();
  const visit = (id: string, path: string[]) => {
    if (state.get(id) === 2) return;
    if (state.get(id) === 1) {
      const cycle = [...path.slice(path.indexOf(id)), id];
      const key = [...cycle].sort().join(",");
      if (!reported.has(key)) {
        reported.add(key);
        add("error", "task.dependency-cycle", tasks.get(id)!.file, `dependency cycle: ${cycle.join(" -> ")}`);
      }
      return;
    }
    state.set(id, 1);
    const deps = tasks.get(id)!.data.depends_on;
    if (Array.isArray(deps)) for (const dep of deps) if (tasks.has(String(dep))) visit(String(dep), [...path, id]);
    state.set(id, 2);
  };
  for (const id of tasks.keys()) visit(id, []);

  // ---------- skills ----------
  const skillsDir = join(dir, "skills");
  if (safe(skillsDir, "directory")) {
    for (const name of readdirSync(skillsDir).sort()) {
      const folder = join(skillsDir, name);
      if (lstatSync(folder).isFile() || !safe(folder, "directory")) continue;
      const file = join(folder, "SKILL.md");
      if (!safe(file, "file")) {
        add("error", "skill.missing-file", folder, "skill folder has no SKILL.md");
        continue;
      }
      counts.skills++;
      const parsed = parseFrontMatter(readFileSync(file, "utf8"));
      if (!parsed.data) {
        add("error", "skill.front-matter", file, parsed.error ?? "invalid front matter");
        continue;
      }
      const d = parsed.data;
      skills.set(name, { file, data: d, body: parsed.body });
      if (typeof d.name !== "string" || d.name.length > 64 || !SKILL_NAME.test(d.name)) {
        add("error", "skill.name", file, "name must be 1-64 lowercase letters, digits and single hyphens");
      } else if (d.name !== name) {
        add("error", "skill.name-folder", file, `name "${d.name}" must equal folder name "${name}"`);
      }
      if (typeof d.description !== "string" || !d.description.trim() || d.description.length > 1024) {
        add("error", "skill.description", file, "description is required and at most 1024 characters");
      }
      const meta = (d.metadata ?? {}) as Record<string, unknown>;
      if (meta.version !== undefined && !SEMVER.test(String(meta.version))) {
        add("error", "skill.version", file, `metadata.version "${meta.version}" is not a semantic version`);
      }
      if (meta.token_estimate !== undefined && !(Number.isInteger(meta.token_estimate) && (meta.token_estimate as number) >= 0)) {
        add("error", "skill.token-estimate", file, "metadata.token_estimate must be a non-negative integer");
      }
    }
  }
  for (const [id, t] of tasks) {
    if (Array.isArray(t.data.skills)) {
      for (const s of t.data.skills) {
        if (!skills.has(String(s))) {
          add("warning", "task.unknown-skill", t.file, `${id}: skill "${s}" is not in .handoff/skills (fine if installed elsewhere)`);
        }
      }
    }
  }

  // ---------- handoffs ----------
  const handoffIds = new Set<string>();
  for (const file of listMarkdown(join(dir, "handoffs"))) {
    const parsed = parseFrontMatter(readFileSync(file, "utf8"));
    if (!parsed.data) {
      add("error", "handoff.front-matter", file, parsed.error ?? "invalid front matter");
      continue;
    }
    counts.handoffs++;
    const d = parsed.data;
    const id = typeof d.id === "string" ? d.id : "";
    handoffs.push({ file, data: d, body: parsed.body });
    if (!HANDOFF_ID.test(id)) add("error", "handoff.id", file, "id must look like H-0001");
    else if (handoffIds.has(id)) add("error", "handoff.duplicate-id", file, `handoff ${id} is defined more than once`);
    handoffIds.add(id);
    const label = id || file;
    if (typeof d.task !== "string" || !tasks.has(d.task)) add("error", "handoff.unknown-task", file, `${label}: task "${d.task ?? ""}" does not exist`);
    for (const k of ["from", "to"]) {
      if (!roleExists(d[k])) add("error", "handoff.unknown-role", file, `${label}: ${k} "${d[k] ?? ""}" is not a role`);
    }
    if (typeof d.date !== "string" || !ISO_DATE.test(d.date) || Number.isNaN(Date.parse(d.date)) ||
        new Date(d.date).toISOString().slice(0, 10) !== d.date) {
      add("error", "handoff.date", file, `${label}: date must be YYYY-MM-DD`);
    }
    const secs = sections(parsed.body);
    for (const name of HANDOFF_SECTIONS) {
      const found = [...secs.entries()].find(([k]) => k.toLowerCase() === name.toLowerCase());
      if (!found) add("error", "handoff.section-missing", file, `${label}: missing "## ${name}" section`);
      else if (!found[1]) add("error", "handoff.section-empty", file, `${label}: "## ${name}" is empty`);
    }
  }

  // Dates come before numbers, so a date that is a day off makes dispatch show an older handoff.
  const newest = latestByTask(handoffs);
  for (const [id, last] of lastNumbered(handoffs)) {
    const used = newest.get(id)!;
    if (used === last || !tasks.has(id) || ["done", "cancelled"].includes(String(tasks.get(id)!.data.status))) continue;
    add("warning", "handoff.date-order", last.file,
      `${last.data.id} (${last.data.date}) has a higher number but an earlier date than ${used.data.id} (${used.data.date}), so ${used.data.id} counts as the latest for ${id}. Correct the date that is wrong`);
  }

  issues.sort((a, b) => (a.level === b.level ? a.file.localeCompare(b.file) : a.level === "error" ? -1 : 1));
  return workspace;
}
