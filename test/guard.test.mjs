import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { ageInDays, globToRegExp, guard } from "../dist/guard.js";

const CLI = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const ROLES = `spec: "0.1"
roles:
  - id: owner
    kind: human
    can: [read, write, review, merge]
  - id: codex
    kind: agent
    runner: codex
    can: [read, write]
    write_paths: ["site/**", "docs/*.md", ".handoff/**"]
    deny_paths: ["site/legal/"]
  - id: claude
    kind: agent
    runner: claude-code
    can: [read, write, review]
  - id: reader
    kind: agent
    runner: manual
    can: [read]
`;
const HANDOFF = (from) => `---\nid: H-0001\ntask: T-0001\nfrom: ${from}\nto: owner\ndate: 2026-12-24\n---\n`;

/** A repository with one commit on main, checked out on a work branch. `sub` puts the project in a subfolder. */
function repo(files = {}, sub = "") {
  const top = mkdtempSync(join(tmpdir(), "aihf guard "));
  const root = join(top, sub);
  const git = (...a) => execFileSync("git", ["-C", top, "-c", "user.name=t", "-c", "user.email=t@example.com", ...a], { encoding: "utf8", stdio: "pipe" });
  const write = (path, text = "x\n") => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const commit = () => { git("add", "-A"); git("commit", "-qm", "c", "--allow-empty"); };
  git("init", "-q", "-b", "main");
  for (const [p, t] of Object.entries({ ".handoff/roles.yaml": ROLES, "site/legal/terms.html": "a long enough file to be a rename\n", ...files })) write(p, t);
  commit();
  git("switch", "-qc", "work");
  return { top, root, git, write, commit };
}
const codes = (r) => r.issues.map((i) => `${i.code} ${i.file}`).sort();

test("globs", () => {
  const cases = [
    ["src/**", ["src/a", "src/a/b.ts", "src/.env"], ["src", "srcs/a", "a/src/b"]],
    ["docs/*.md", ["docs/a.md"], ["docs/a/b.md", "docs/a.mdx"]],
    ["**/*.test.ts", ["a.test.ts", "x/y/a.test.ts"], ["a.ts"]],
    ["site/", ["site/a", "site/a/b"], ["sites/a"]],
    ["./a?.txt", ["ab.txt"], ["a/.txt", "abtxt", "a.txt"]],
    ["**", ["a", "a/b"], []],
    ["a+(b).txt", ["a+(b).txt"], ["aab.txt"]],
  ];
  for (const [glob, yes, no] of cases) {
    for (const p of yes) assert.ok(globToRegExp(glob).test(p), `${glob} should match ${p}`);
    for (const p of no) assert.ok(!globToRegExp(glob).test(p), `${glob} should not match ${p}`);
  }
});

test("a role may change its own paths and nothing else", () => {
  const { root, write, commit } = repo();
  write("site/index.html");
  write("docs/a.md");
  commit();
  assert.deepEqual(guard(root, { base: "main", role: "codex" }), { ok: true, roles: ["codex"], files: 2, uncommitted: 0, issues: [] });
  write("package.json");
  write("site/legal/new.html");
  commit();
  assert.deepEqual(codes(guard(root, { base: "main", role: "codex" })), ["guard.denied-path site/legal/new.html", "guard.outside-paths package.json"]);
  assert.equal(guard(root, { base: "main", role: "claude" }).ok, true, "no write_paths means no limit");
  assert.deepEqual([...new Set(guard(root, { base: "main", role: "reader" }).issues.map((i) => i.code))], ["guard.write"]);
});

test("an agent without path limits passes with a warning that says so", () => {
  const { root, git, write, commit } = repo();
  write("package.json");
  commit();
  const open = guard(root, { base: "main", role: "claude" });
  assert.deepEqual([open.ok, codes(open)], [true, ["guard.no-limits .handoff/roles.yaml"]]);
  assert.deepEqual(codes(guard(root, { base: "main", role: "owner" })), [], "a person needs no limits");
  assert.ok(!codes(guard(root, { base: "main", role: "reader" })).some((c) => c.startsWith("guard.no-limits")), "a reader cannot write at all");
  git("switch", "-q", "main");
  write(".handoff/roles.yaml", ROLES.replace(/(runner: claude-code\n.*\n)/, "$1    deny_paths: []\n"));
  commit();
  git("switch", "-q", "work");
  assert.deepEqual(codes(guard(root, { base: "main", role: "claude" })), ["guard.no-limits .handoff/roles.yaml"], "an empty deny_paths limits nothing");
  git("switch", "-q", "main");
  write(".handoff/roles.yaml", ROLES.replace(/(runner: claude-code\n.*\n)/, '$1    write_paths: ["**"]\n'));
  commit();
  git("switch", "-q", "work");
  assert.deepEqual(codes(guard(root, { base: "main", role: "claude" })), [], "** says that no limit is intended");
});

test("a branch cannot widen its own permissions", () => {
  const { root, write, commit } = repo();
  write(".handoff/roles.yaml", ROLES.replace('["site/**", "docs/*.md", ".handoff/**"]', '["**"]').replace(/ +deny_paths.*\n/, ""));
  write("package.json");
  commit();
  assert.deepEqual(codes(guard(root, { base: "main", role: "codex" })), ["guard.outside-paths package.json", "guard.policy .handoff/roles.yaml"]);
  assert.equal(guard(root, { base: "main", role: "owner" }).ok, true, "a person may change the policy");
});

test("moving or deleting a protected file is seen", () => {
  const { root, commit } = repo();
  renameSync(join(root, "site/legal/terms.html"), join(root, "site/terms.html"));
  commit();
  assert.deepEqual(codes(guard(root, { base: "main", role: "codex" })), ["guard.denied-path site/legal/terms.html"]);
  rmSync(join(root, "site/terms.html"));
  commit();
  assert.deepEqual(codes(guard(root, { base: "main", role: "codex" })), ["guard.denied-path site/legal/terms.html"]);
});

test("the agent comes from the branch name or a new handoff, and a handoff cannot claim to be a person", () => {
  const { root, write, commit } = repo();
  write("package.json");
  commit();
  assert.equal(guard(root, { base: "main", branch: "codex/fix" }).ok, false);
  for (const branch of [undefined, "work", "owner/fix", "nobody/fix", "codex"]) {
    const r = guard(root, { base: "main", branch });
    assert.deepEqual([r.ok, r.roles, codes(r)], [true, [], ["guard.no-role .handoff/roles.yaml"]], branch);
  }
  assert.match(guard(root, { base: "main", branch: "codx/fix" }).issues[0].message, /no path was checked.*"codx\/fix".*Agents: codex, claude, reader/);
  write(".handoff/handoffs/H-0001.md", HANDOFF("owner"));
  commit();
  assert.deepEqual(guard(root, { base: "main" }).roles, []);
  write(".handoff/handoffs/H-0002.md", HANDOFF("codex"));
  commit();
  assert.deepEqual(codes(guard(root, { base: "main" })), ["guard.outside-paths package.json"]);
});

test("only the branch's own changes count, also for a project in a subfolder", () => {
  const { top, root, git, write, commit } = repo({}, "apps/café");
  write("site/new page.html");
  commit();
  git("switch", "-q", "main");
  write("package.json");
  commit();
  git("switch", "-q", "work");
  writeFileSync(join(top, "outside.txt"), "x");
  commit();
  assert.deepEqual(guard(root, { base: "main", role: "codex" }), { ok: true, roles: ["codex"], files: 1, uncommitted: 0, issues: [] });
});

test("a missing policy is a warning; a broken one, an unknown base or role stops the check", () => {
  const { root, git, write, commit } = repo();
  assert.throws(() => guard(root, { base: "nope" }), /unknown base "nope".*fetch-depth: 0/);
  assert.throws(() => guard(root, { base: "--output=x" }), /unknown base/);
  assert.throws(() => guard(root, { base: "main", role: "ghost" }), /not a role/);
  git("switch", "-q", "main");
  write(".handoff/roles.yaml", ROLES.replace('deny_paths: ["site/legal/"]', "deny_paths: site/legal/"));
  commit();
  assert.throws(() => guard(root, { base: "main", role: "codex" }), /invalid/);
  rmSync(join(root, ".handoff"), { recursive: true });
  commit();
  const none = guard(root, { base: "main", role: "codex" });
  assert.deepEqual(codes(none), ["guard.no-policy .handoff/roles.yaml"]);
  assert.match(none.issues[0].message, /no path was checked. Merge .handoff\/ into that branch first/);
  assert.throws(() => guard(root, { base: "origin/main" }), /--base main works without a remote/);
});

test("CLI exit codes and annotations", () => {
  const { root, write, commit } = repo();
  const run = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: "utf8" });
  write("package.json");
  commit();
  const bad = run("guard", "--base", "main", "--branch", "codex/x", "--github");
  assert.equal(bad.status, 1, bad.stderr);
  assert.match(bad.stdout, /^::error file=package\.json,title=guard\.outside-paths::codex may only change/);
  assert.match(bad.stdout, /✗ codex changed 1 files, 1 not allowed/);
  assert.equal(JSON.parse(run("guard", "--base", "main", "--role", "claude", "--json").stdout).ok, true);
  assert.equal(run("guard", "--base", "main").status, 0);
  assert.equal(run("guard", "--base", "main", "--strict").status, 1);
  assert.equal(run("guard").status, 2);
  assert.equal(run("guard", "--base", "nope").status, 2);
});

test("uncommitted changes are counted and never look like a pass", () => {
  const { top, root, write, commit } = repo({}, "app");
  const run = (...a) => spawnSync(process.execPath, [CLI, "guard", "--base", "main", "--role", "codex", ...a], { cwd: root, encoding: "utf8" });
  assert.equal(run().stdout, "! no committed change in this project since main, so nothing was checked\n");
  write("package.json");
  write("new folder/a.txt");
  writeFileSync(join(top, "outside.txt"), "x");
  const out = run();
  assert.equal(out.status, 0);
  assert.doesNotMatch(out.stdout, /✓/);
  assert.match(out.stdout, /! 2 uncommitted files were not checked/);
  assert.equal(JSON.parse(run("--json").stdout).uncommitted, 2);
  write("site/a.html");
  commit();
  write("site/b.html");
  assert.match(run("--role", "claude").stdout, /✓ claude changed 3 files[^]*! 1 uncommitted files were not checked/);
  assert.equal(run("--role", "claude", "--strict").status, 1, "claude has no limits");
});

test("status --stale lists started work that has not moved", () => {
  const task = (id, status) => `---\nid: ${id}\ntitle: ${id} title\nstatus: ${status}\nowner: codex\nreviewer: claude\nacceptance: [x]\n---\n`;
  const { root, git, write } = repo();
  write(".handoff/tasks/T-0001-a.md", task("T-0001", "review"));
  write(".handoff/tasks/T-0002-b.md", task("T-0002", "in_progress"));
  write(".handoff/tasks/T-0003-c.md", task("T-0003", "done"));
  const at = (days) => new Date(Date.now() - days * 86400_000).toISOString();
  const commitAt = (days) => {
    git("add", "-A");
    execFileSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "c"], { env: { ...process.env, GIT_COMMITTER_DATE: at(days) } });
  };
  commitAt(10);
  assert.equal(ageInDays(join(root, ".handoff/tasks/T-0001-a.md")), 10);
  assert.equal(ageInDays(join(root, "never.txt")), null);
  const body = ["Goal", "Done", "Verification", "Open issues", "Next"].map((s) => `## ${s}\nx\n`).join("\n");
  write(".handoff/handoffs/H-0001.md", HANDOFF("codex").replace("T-0001", "T-0002") + body);
  commitAt(2);
  const run = (...a) => spawnSync(process.execPath, [CLI, "status", ...a], { cwd: root, encoding: "utf8" });
  const seven = JSON.parse(run("--stale", "7", "--json").stdout);
  assert.deepEqual(seven.stale.map((t) => [t.id, t.next, t.idle_days]), [["T-0001", "claude", 10]]);
  assert.match(run("--stale", "1").stdout, /T-0002 {2}in_progress {2}waiting for: codex {2}2 days/);
  assert.equal(run("--stale", "7").status, 0);
  assert.equal(run("--stale", "7", "--strict").status, 1);
  assert.equal(run("--stale", "30", "--strict").status, 0);
  assert.equal(run("--stale", "x").status, 2);
});
