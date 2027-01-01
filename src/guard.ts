import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { parse } from "yaml";
import { parseFrontMatter } from "./frontmatter.js";
import type { Issue, Role } from "./model.js";

export interface GuardResult {
  ok: boolean;
  /** Roles the change was checked against. Empty when nothing identified an agent. */
  roles: string[];
  files: number;
  /** Files in the working tree that differ from the last commit. They are not checked. */
  uncommitted: number;
  issues: Issue[];
}

/** Supports `**`, `*` and `?`. A trailing slash means everything below that folder. */
export function globToRegExp(glob: string): RegExp {
  const g = glob.replace(/^\.?\//, "").replace(/\/$/, "/**");
  let out = "";
  for (let i = 0; i < g.length; i++) {
    if (g.startsWith("**/", i) && (i === 0 || g[i - 1] === "/")) {
      out += "(?:[^/]+/)*";
      i += 2;
    } else if (g.startsWith("**", i)) {
      out += ".*";
      i++;
    } else if (g[i] === "*") out += "[^/]*";
    else if (g[i] === "?") out += "[^/]";
    else out += g[i].replace(/[\\^$.*+?()[\]{}|]/, "\\$&");
  }
  return new RegExp(`^${out}$`, "s");
}

/** Why this role may not change this path, or null when it may. Paths are relative to the project folder. */
export function refusal(role: Role, path: string): { code: string; message: string } | null {
  const hit = (globs: string[]) => globs.find((g) => globToRegExp(g).test(path));
  if (!role.can.includes("write")) return { code: "guard.write", message: `${role.id} lacks the write action` };
  if (role.kind === "agent" && path === ".handoff/roles.yaml") {
    return { code: "guard.policy", message: `${role.id} is an agent and may not change who may do what` };
  }
  const denied = hit(role.deny_paths ?? []);
  if (denied) return { code: "guard.denied-path", message: `${role.id} must not change ${denied}` };
  if (role.write_paths && !hit(role.write_paths)) {
    return { code: "guard.outside-paths", message: `${role.id} may only change ${role.write_paths.join(", ") || "nothing"}` };
  }
  return null;
}

function git(cwd: string, args: string[]): string {
  try {
    return execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 });
  } catch (e) {
    const err = e as NodeJS.ErrnoException & { stderr?: string };
    if (err.code === "ENOENT") throw new Error("git is not installed");
    throw new Error(`git ${args[0]}: ${String(err.stderr ?? err.message).trim().split("\n")[0]}`);
  }
}

function policy(text: string): Map<string, Role> {
  const strings = (v: unknown): string[] | undefined => {
    // Skipping a broken limit would silently allow everything.
    if (v !== undefined && !(Array.isArray(v) && v.every((x) => typeof x === "string"))) throw new Error("a list in roles.yaml on the base branch is invalid. Run aihf validate there");
    return v as string[] | undefined;
  };
  const doc = parse(text) as { roles?: unknown } | null;
  const roles = new Map<string, Role>();
  for (const r of Array.isArray(doc?.roles) ? doc.roles : []) {
    if (!r || typeof r.id !== "string") continue;
    roles.set(r.id, {
      id: r.id, kind: String(r.kind), can: strings(r.can) ?? [],
      write_paths: strings(r.write_paths), deny_paths: strings(r.deny_paths),
    });
  }
  return roles;
}

/**
 * Compare a branch with what its author's role may change. The policy comes from the base branch, so a
 * change cannot widen its own permissions.
 */
export function guard(dir: string, o: { base: string; role?: string; branch?: string }): GuardResult {
  const root = resolve(dir);
  const top = git(root, ["rev-parse", "--show-toplevel"]).trim();
  // Git works this out itself, because Windows short names and links make two spellings of one folder.
  const prefix = git(root, ["rev-parse", "--show-prefix"]).trim().replace(/\/$/, "");
  const inRepo = (p: string) => (prefix ? `${prefix}/${p}` : p);
  const commit = (ref: string) => git(top, ["rev-parse", "--verify", "--quiet", "--end-of-options", `${ref}^{commit}`]).trim();
  let base: string;
  try {
    base = commit(o.base);
  } catch {
    throw new Error(`unknown base "${o.base}". On your computer, --base main works without a remote. In GitHub Actions, check out with fetch-depth: 0`);
  }
  const rolesFile = ".handoff/roles.yaml";
  const issues: Issue[] = [];
  const note = (level: Issue["level"], code: string, file: string, message: string) => issues.push({ level, code, file, message });
  const uncommitted = git(root, ["status", "--porcelain", "--no-renames", "--untracked-files=all", "-z", "--", "."]).split("\0").filter(Boolean).length;
  const done = (roles: string[], files: number): GuardResult => ({ ok: !issues.some((i) => i.level === "error"), roles, files, uncommitted, issues });

  if (!git(top, ["ls-tree", "--name-only", base, "--", inRepo(rolesFile)]).trim()) {
    note("warning", "guard.no-policy", rolesFile, `${o.base} has no ${rolesFile}, so no path was checked. Merge .handoff/ into that branch first`);
    return done([], 0);
  }
  const roles = policy(git(top, ["show", `${base}:${inRepo(rolesFile)}`]));

  // Renames count as one removal and one addition, so moving a file out of a protected folder is seen.
  let from: string;
  try {
    from = git(top, ["merge-base", base, "HEAD"]).trim();
  } catch {
    throw new Error(`${o.base} and HEAD share no history here. In GitHub Actions, check out with fetch-depth: 0`);
  }
  const raw = git(top, ["diff", "--name-status", "--no-renames", "-z", from, "HEAD"]).split("\0");
  const changed: { added: boolean; path: string }[] = [];
  for (let i = 0; i + 1 < raw.length; i += 2) {
    if (prefix && !raw[i + 1].startsWith(`${prefix}/`)) continue;
    changed.push({ added: raw[i] === "A", path: prefix ? raw[i + 1].slice(prefix.length + 1) : raw[i + 1] });
  }

  let who: string[] = [];
  if (o.role) {
    if (!roles.has(o.role)) throw new Error(`"${o.role}" is not a role in ${rolesFile} on ${o.base}`);
    who = [o.role];
  } else {
    const named = o.branch?.includes("/") ? o.branch.split("/")[0] : "";
    if (roles.get(named)?.kind === "agent") who = [named];
    else {
      for (const c of changed) {
        if (!c.added || !/^\.handoff\/handoffs\/[^/_][^/]*\.md$/.test(c.path)) continue;
        const author = parseFrontMatter(git(top, ["show", `HEAD:${inRepo(c.path)}`])).data?.from;
        // Anyone can write "from: owner", so a handoff never proves that a person made the change.
        if (typeof author === "string" && roles.get(author)?.kind === "agent" && !who.includes(author)) who.push(author);
      }
    }
  }
  if (!who.length) {
    const agents = [...roles.values()].filter((r) => r.kind === "agent").map((r) => r.id).join(", ");
    const start = o.branch ? ` Branch "${o.branch}" does not start with an agent name and a slash.` : "";
    note("warning", "guard.no-role", rolesFile, `no agent identified from --role, the branch name or a new handoff, so no path was checked.${start} Agents: ${agents || "none"}`);
    return done([], changed.length);
  }

  for (const id of who) {
    const r = roles.get(id)!;
    if (r.kind === "agent" && r.can.includes("write") && !r.write_paths && !r.deny_paths?.length) {
      note("warning", "guard.no-limits", rolesFile, `${id} has no write_paths or deny_paths on ${o.base}, so it may change everything except ${rolesFile}. If that is intended, set write_paths: ["**"]`);
    }
  }
  for (const c of changed) {
    const no = who.map((id) => refusal(roles.get(id)!, c.path));
    if (no.every(Boolean)) note("error", no[0]!.code, c.path, no.map((n) => n!.message).join("; "));
  }
  return done(who, changed.length);
}

/** Days since a file last changed in Git, or null when it was never committed. */
export function ageInDays(file: string, now = Date.now()): number | null {
  try {
    const at = Number(git(resolve(file, ".."), ["log", "-1", "--format=%ct", "--", file]).trim());
    return at ? Math.floor((now / 1000 - at) / 86400) : null;
  } catch {
    return null;
  }
}
