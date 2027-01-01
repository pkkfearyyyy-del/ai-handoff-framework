import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { inspect, validate } from "../dist/validate.js";
import { preview, statusRows } from "../dist/dispatch.js";

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const demo = fileURLToPath(new URL("../examples/demo-cafe-website", import.meta.url));
const ready = "T-0004";
const work = "tasks/T-0004-access.md";
const handoff = "handoffs/H-0003.md";
const file = (root, name) => join(root, ".handoff", name);
const run = (root, ...args) => spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: "utf8" });

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "café workspace "));
  cpSync(join(demo, ".handoff"), file(root, ""), { recursive: true });
  return root;
}

function update(root, name, before, after, output = name) {
  const body = readFileSync(file(root, name), "utf8");
  assert.ok(body.includes(before));
  writeFileSync(file(root, output), body.replace(before, after));
}

test("status lists work in task order, sends review to reviewer and never prints bodies", () => {
  const result = run(demo, "status", "--json");
  assert.equal(result.status, 0, result.stderr);
  const { ok, tasks, ready } = JSON.parse(result.stdout);
  assert.equal(ok, true);
  assert.equal(ready, 1);
  assert.deepEqual(tasks.map((t) => [t.id, t.next, t.ready]), [
    ["T-0001", null, false], ["T-0002", "claude", false],
    ["T-0003", "claude", false], ["T-0004", "codex", true],
  ]);
  assert.equal(tasks[2].blockers[0].code, "dispatch.dependency");
  assert.doesNotMatch(result.stdout, /courtyard|static-page|Holiday hours/);
  assert.match(run(demo, "status").stdout, /reviewer: claude/);
});

test("dry run includes only the requested task, its skill, constraints and latest handoff", () => {
  const root = fixture();
  update(root, "roles.yaml", 'write_paths: ["site/**", ".handoff/tasks/**", ".handoff/handoffs/**"]', 'write_paths: ["pages/**"]\n    deny_paths: ["private/**"]');
  const before = inspect(root);
  const out = run(root, "dispatch", ready, "--dry-run", "--json");
  assert.equal(out.status, 0, out.stderr);
  const data = JSON.parse(out.stdout);
  assert.equal(data.owner, "codex");
  assert.equal(data.runner, "codex");
  assert.equal(data.latest, "H-0003");
  for (const expected of ["bicycle parking", "phone", "Copy the", "courtyard", "pages/**", "private/**"]) {
    assert.ok(data.prompt.includes(expected), expected);
  }
  assert.doesNotMatch(data.prompt, /Holiday hours|Draft the launch announcement|site skeleton/);
  assert.deepEqual(inspect(root), before);
});

test("same-day handoffs use numeric id, not filename order or file timestamps", () => {
  const root = fixture();
  for (const [id, date] of [["H-9", "2026-12-13"], ["H-10", "2026-12-13"], ["H-99", "2026-12-10"]]) {
    const body = readFileSync(file(root, handoff), "utf8")
      .replace("H-0003", id).replace("2026-12-12", date).replace("courtyard", "marker-" + id);
    writeFileSync(file(root, "handoffs/" + id + ".md"), body);
  }
  const ws = inspect(root);
  const out = preview(ws, ready);
  assert.equal(out.latest, "H-10");
  assert.equal(statusRows(ws).at(-1).latest, out.latest);
  assert.match(out.prompt, /marker-H-10/);
  assert.doesNotMatch(out.prompt, /marker-H-9|courtyard/);
});

test("status says when the latest handoff names somebody the task file does not", () => {
  const root = fixture();
  const row = () => statusRows(inspect(root)).at(-1);
  assert.equal(row().handed_to, null);
  update(root, handoff, "to: codex", "to: claude");
  assert.deepEqual([row().next, row().handed_to], ["codex", "claude"]);
  assert.match(run(root, "status").stdout, /H-0003 hands this to claude, but the task file still names codex.*or write a new handoff if it was sent back/);
  assert.equal(run(root, "status").status, 0);
  update(root, work, "status: in_progress", "status: review");
  assert.deepEqual([row().next, row().handed_to], ["claude", null]);
  update(root, handoff, "to: claude", "to: codex");
  update(root, work, "status: review", "status: cancelled");
  assert.equal(row().handed_to, null);
});

test("write permission, missing skills and incomplete dependencies block together without disclosing the prompt", () => {
  const root = fixture();
  update(root, work, "owner: codex", "owner: chatgpt");
  update(root, work, "[static-page]", "[missing]");
  update(root, work, "[T-0001]", "[T-0002]");
  const ws = inspect(root);
  const blocked = preview(ws, ready);
  assert.equal(blocked.ok, false);
  assert.deepEqual(blocked.blockers.map((b) => b.code), ["dispatch.write", "dispatch.dependency", "dispatch.skill"]);
  assert.deepEqual(blocked.blockers, statusRows(ws).at(-1).blockers);
  const out = run(root, "dispatch", ready, "--dry-run", "--json");
  assert.equal(out.status, 1);
  assert.deepEqual(JSON.parse(out.stdout), blocked);
  assert.doesNotMatch(out.stdout + out.stderr, /courtyard|bicycle parking/);
});

test("only assigned and in_progress may run, and cancelled dependencies require a decision", () => {
  for (const s of ["open", "done", "review", "blocked", "cancelled", "assigned", "in_progress"]) {
    const root = fixture();
    update(root, work, "status: in_progress", "status: " + s);
    const out = preview(inspect(root), ready);
    assert.equal(out.ok, ["assigned", "in_progress"].includes(s), s);
    if (!out.ok) assert.equal(out.blockers[0].code, "dispatch.status");
  }
  const root = fixture();
  update(root, "tasks/T-0001-site-skeleton.md", "status: done", "status: cancelled");
  assert.equal(preview(inspect(root), ready).blockers[0].code, "dispatch.dependency");
});

test("unknown and unassigned work has no preview", () => {
  const root = fixture();
  update(root, work, "status: in_progress", "status: open");
  update(root, work, "owner: codex", "");
  assert.ok(preview(inspect(root), ready).blockers.some((b) => b.code === "dispatch.owner"));
  assert.equal(preview(inspect(root), "T-9999").blockers[0].code, "dispatch.unknown");
});

test("invalid dates and nested arrays never coerce into valid fields", () => {
  const root = fixture();
  update(root, handoff, "2026-12-12", "2026-02-30");
  update(root, work, "[T-0001]", "[[T-0001]]");
  update(root, work, "[static-page]", "[[static-page]]");
  update(root, "roles.yaml", "read, write, open_pr", "read, [write], open_pr");
  const codes = validate(root).issues.map((issue) => issue.code);
  for (const code of ["handoff.date", "task.depends-on", "task.skills", "role.can"]) assert.ok(codes.includes(code), code);
  assert.equal(preview(inspect(root), ready).blockers[0].code, "dispatch.invalid");
  const status = run(root, "status", "--json");
  assert.equal(status.status, 1);
  assert.deepEqual(JSON.parse(status.stdout).tasks, []);
});

test("a linked skill directory outside the checkout is rejected", () => {
  const root = fixture();
  symlinkSync(join(demo, ".handoff", "skills", "static-page"), file(root, "skills/other"), "junction");
  assert.ok(validate(root).issues.some((i) => i.code === "workspace.entry"));
  assert.equal(preview(inspect(root), ready).ok, false);
});

test("the CLI requires explicit dry run, validates ids and works across directories", () => {
  const root = fixture();
  for (const args of [[ready], ["--dry-run", "../T-0004"], [ready, ready, "--dry-run"]]) {
    const out = run(root, "dispatch", ...args);
    assert.equal(out.status, 2);
    assert.equal(out.stdout, "");
  }
  const text = execFileSync(process.execPath, [cli, "dispatch", ready, "--dry-run", "--dir", root], { encoding: "utf8" });
  assert.match(text, /# T-0004/);
  const blocked = run(root, "dispatch", "T-0003", "--dry-run");
  assert.equal(blocked.status, 1);
  assert.equal(blocked.stdout, "");
  assert.match(blocked.stderr, /dispatch.dependency/);
});

test("dry-run cannot silently turn into a write on another command", () => {
  const root = fixture();
  const before = inspect(root);
  assert.equal(run(root, "new", "task", "Do not create", "--dry-run").status, 2);
  assert.deepEqual(inspect(root), before);
});

test("the README workflow works in a new workspace and rejects the empty handoff", () => {
  const root = mkdtempSync(join(tmpdir(), "new café "));
  assert.equal(run(root, "init").status, 0);
  assert.equal(run(root, "new", "task", "新增聯絡頁", "--owner", "codex", "--reviewer", "claude").status, 0);
  assert.equal(run(root, "validate", "--strict").status, 1);
  assert.doesNotMatch(run(root, "status").stdout, /\[ready\]/);
  assert.match(run(root, "dispatch", "T-0002", "--dry-run").stderr, /dispatch\.acceptance/);
  const name = "tasks/" + readdirSync(file(root, "tasks")).find((f) => f.startsWith("T-0002"));
  update(root, name, "Describe a condition that can be checked", "The page shows an address");
  assert.equal(run(root, "validate", "--strict").status, 0);
  assert.equal(run(root, "dispatch", "T-0002", "--dry-run").status, 0);
  const made = run(root, "new", "handoff", "--task", "T-0002", "--from", "codex", "--to", "claude");
  assert.equal(made.status, 0);
  assert.match(made.stdout, /H-0001\.md\r?\n$/, "stdout holds only the path");
  assert.match(made.stderr, /fill in the five sections/);
  assert.equal(run(root, "validate", ".", "--strict").status, 1);
  const body = readFileSync(file(root, "handoffs/H-0001.md"), "utf8");
  writeFileSync(file(root, "handoffs/H-0001.md"), body.replace(/^(## .*)$/gm, "$1\nfilled"));
  assert.equal(run(root, "validate", ".", "--strict").status, 0);
  assert.equal(run(root, "status").status, 0);
});
