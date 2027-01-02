import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, cpSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { validate } from "../dist/validate.js";
import { init } from "../dist/init.js";
import { newTask, newHandoff, slugify } from "../dist/new.js";

const CLI = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const tmp = () => mkdtempSync(join(tmpdir(), "aihf-"));
const codes = (r) => r.issues.map((i) => i.code).sort();

function project(files) {
  const root = tmp();
  for (const [path, content] of Object.entries(files)) {
    const full = join(root, ".handoff", path);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, content);
  }
  return root;
}

const ROLES = `spec: "0.1"
roles:
  - id: owner
    kind: human
    can: [read, write, review, merge]
  - id: a
    kind: agent
    runner: claude-code
    can: [read, write, review]
  - id: b
    kind: agent
    runner: codex
    can: [read, write, review]
`;

const task = (fm, body = "") => `---\n${fm}\n---\n${body}`;
const handoff = (fm, body) => `---\n${fm}\n---\n\n${body}`;
const FULL_BODY = "## Goal\ng\n\n## Done\nd\n\n## Verification\nv\n\n## Open issues\nNone\n\n## Next\nn\n";

test("starter template and demo example are valid", () => {
  const root = tmp();
  assert.equal(init(root).created, true);
  assert.deepEqual(validate(root).issues, []);
  const demo = fileURLToPath(new URL("../examples/demo-cafe-website", import.meta.url));
  const r = validate(demo);
  assert.deepEqual(r.issues, []);
  assert.deepEqual(r.counts, { roles: 5, tasks: 4, handoffs: 3, skills: 1 });
});

test("init never overwrites", () => {
  const root = tmp();
  init(root);
  writeFileSync(join(root, ".handoff", "roles.yaml"), "mine");
  assert.equal(init(root).created, false);
  assert.equal(readFileSync(join(root, ".handoff", "roles.yaml"), "utf8"), "mine");
});

test("missing roles.yaml is an error", () => {
  assert.deepEqual(codes(validate(tmp())), ["roles.missing"]);
});

test("agents may not hold irreversible actions", () => {
  const root = project({
    "roles.yaml": ROLES.replace("runner: codex\n    can: [read, write, review]", "runner: codex\n    can: [read, merge, spend]"),
  });
  const r = validate(root);
  assert.deepEqual(codes(r), ["role.irreversible-agent"]);
  assert.match(r.issues[0].message, /merge, spend/);
});

test("irreversible_requires: any allows it", () => {
  const roles = ROLES.replace("can: [read, write, review]\n  - id: b", "can: [read, merge]\n  - id: b") + "rules:\n  irreversible_requires: any\n";
  assert.deepEqual(validate(project({ "roles.yaml": roles })).issues, []);
});

test("role shape errors", () => {
  const roles = `spec: "0.1"
roles:
  - id: Bad_Id
    kind: human
    can: [read]
  - id: x
    kind: robot
    can: [read, fly]
  - id: y
    kind: agent
    can: [read]
  - id: z
    kind: agent
    runner: something
    can: [read]
  - id: z
    kind: human
    can: [read]
`;
  assert.deepEqual(codes(validate(project({ "roles.yaml": roles }))), [
    "role.action",
    "role.duplicate-id",
    "role.id",
    "role.kind",
    "role.runner",
    "role.runner-missing",
    "roles.no-human", // both human roles were rejected above
  ]);
});

test("x- runners are allowed", () => {
  const roles = ROLES.replace("runner: codex", "runner: x-my-bot");
  assert.deepEqual(validate(project({ "roles.yaml": roles })).issues, []);
});

test("task rules: owner, reviewer, self-review, acceptance, file name", () => {
  const root = project({
    "roles.yaml": ROLES,
    "tasks/T-0001-x.md": task("id: T-0001\ntitle: X\nstatus: review\nowner: a\nreviewer: a\nacceptance: [ok]"),
    "tasks/T-0002-y.md": task("id: T-0002\ntitle: Y\nstatus: in_progress\nacceptance: []"),
    "tasks/T-0003-z.md": task("id: T-0003\ntitle: Z\nstatus: open\nowner: ghost\nacceptance: [ok]"),
    "tasks/wrong-name.md": task("id: T-0004\ntitle: W\nstatus: open\nacceptance: [ok]"),
    "tasks/T-0005-s.md": task("id: T-0005\ntitle: S\nstatus: finished\nacceptance: [ok]"),
  });
  assert.deepEqual(codes(validate(root)), [
    "task.acceptance",
    "task.file-name",
    "task.owner-missing",
    "task.self-review",
    "task.status",
    "task.unknown-role",
  ]);
});

test("reviewer needs the review action", () => {
  const roles = ROLES.replace("runner: codex\n    can: [read, write, review]", "runner: codex\n    can: [read]");
  const root = project({
    "roles.yaml": roles,
    "tasks/T-0001-x.md": task("id: T-0001\ntitle: X\nstatus: review\nowner: a\nreviewer: b\nacceptance: [ok]"),
  });
  assert.deepEqual(codes(validate(root)), ["task.reviewer-cannot-review"]);
});

test("dependencies: unknown, cycle, done before dependency", () => {
  const root = project({
    "roles.yaml": ROLES,
    "tasks/T-0001-a.md": task("id: T-0001\ntitle: A\nstatus: open\ndepends_on: [T-0002]\nacceptance: [ok]"),
    "tasks/T-0002-b.md": task("id: T-0002\ntitle: B\nstatus: open\ndepends_on: [T-0001]\nacceptance: [ok]"),
    "tasks/T-0003-c.md": task("id: T-0003\ntitle: C\nstatus: done\nowner: a\nreviewer: b\ndepends_on: [T-0001, T-0099]\nacceptance: [ok]"),
  });
  const r = validate(root);
  assert.deepEqual(codes(r), ["task.dependency-cycle", "task.dependency-not-done", "task.unknown-dependency"]);
});

test("handoff needs five non-empty sections and known references", () => {
  const root = project({
    "roles.yaml": ROLES,
    "tasks/T-0001-a.md": task("id: T-0001\ntitle: A\nstatus: open\nacceptance: [ok]"),
    "handoffs/H-0001.md": handoff("id: H-0001\ntask: T-0001\nfrom: a\nto: b\ndate: 2026-12-18", FULL_BODY),
    "handoffs/H-0002.md": handoff(
      "id: H-0002\ntask: T-0009\nfrom: a\nto: nobody\ndate: 18/12/2026",
      "## Goal\ng\n\n## Done\n\n## Next\nn\n",
    ),
  });
  assert.deepEqual(codes(validate(root)), [
    "handoff.date",
    "handoff.section-empty",
    "handoff.section-missing",
    "handoff.section-missing",
    "handoff.unknown-role",
    "handoff.unknown-task",
  ]);
});

test("a new handoff gets the local day, not the UTC day", () => {
  const code = `import { localDate } from ${JSON.stringify(new URL("../dist/new.js", import.meta.url).href)};
    console.log(localDate(new Date("2027-01-02T23:30:00Z")))`;
  const day = (TZ) => execFileSync(process.execPath, ["--input-type=module", "-e", code], { encoding: "utf8", env: { ...process.env, TZ } }).trim();
  assert.deepEqual(["Asia/Taipei", "UTC"].map(day), ["2027-01-03", "2027-01-02"]);
});

test("a date that hides the handoff with the highest number is a warning", () => {
  const check = (status, ...dates) => validate(project({
    "roles.yaml": ROLES,
    "tasks/T-0001-a.md": task(`id: T-0001\ntitle: A\nstatus: ${status}\nowner: a\nreviewer: b\nacceptance: [ok]`),
    ...Object.fromEntries(dates.map((d, i) => [`handoffs/H-${i + 9}.md`, handoff(`id: H-${i + 9}\ntask: T-0001\nfrom: a\nto: b\ndate: ${d}`, FULL_BODY)])),
  })).issues;
  const [issue, ...more] = check("review", "2027-01-03", "2027-01-02");
  assert.deepEqual([issue.level, issue.code, more], ["warning", "handoff.date-order", []]);
  assert.match(issue.message, /H-10 \(2027-01-02\).*so H-9 counts as the latest for T-0001/);
  assert.deepEqual(check("review", "2027-01-03", "2027-01-03"), []);
  assert.deepEqual(check("review", "2027-01-03", "2027-01-02", "2027-01-04"), [], "only the latest one matters");
  assert.deepEqual(check("done", "2027-01-03", "2027-01-02"), []);
});

test("headings inside code fences are ignored", () => {
  const body = FULL_BODY.replace("## Done\nd", "## Done\n```\n## Verification\n```");
  const root = project({
    "roles.yaml": ROLES,
    "tasks/T-0001-a.md": task("id: T-0001\ntitle: A\nstatus: open\nacceptance: [ok]"),
    "handoffs/H-0001.md": handoff("id: H-0001\ntask: T-0001\nfrom: a\nto: b\ndate: 2026-12-18", body),
  });
  assert.deepEqual(validate(root).issues, []);
});

test("skills: name, folder, description, version", () => {
  const skill = (fm) => `---\n${fm}\n---\nbody\n`;
  const root = project({
    "roles.yaml": ROLES,
    "skills/good/SKILL.md": skill("name: good\ndescription: d\nmetadata:\n  version: 1.0.0\n  token_estimate: 10"),
    "skills/other/SKILL.md": skill("name: mismatch\ndescription: d"),
    "skills/BadName/SKILL.md": skill("name: BadName\ndescription: d"),
    "skills/ver/SKILL.md": skill("name: ver\ndescription: d\nmetadata:\n  version: v2\n  token_estimate: -1"),
    "skills/nodesc/SKILL.md": skill("name: nodesc"),
    "skills/empty/README.txt": "x",
  });
  assert.deepEqual(codes(validate(root)), [
    "skill.description",
    "skill.missing-file",
    "skill.name",
    "skill.name-folder",
    "skill.token-estimate",
    "skill.version",
  ]);
});

test("unknown skill on a task is a warning, not an error", () => {
  const root = project({
    "roles.yaml": ROLES,
    "tasks/T-0001-a.md": task("id: T-0001\ntitle: A\nstatus: open\nskills: [elsewhere]\nacceptance: [ok]"),
  });
  const r = validate(root);
  assert.deepEqual(r.issues.map((i) => [i.level, i.code]), [["warning", "task.unknown-skill"]]);
});

test("new task and handoff get the next ids and validate once filled", () => {
  const root = tmp();
  init(root);
  const t = newTask(root, "Add a contact page!", { owner: "claude", reviewer: "codex" });
  assert.match(t, /T-0002-add-a-contact-page\.md$/);
  assert.deepEqual(validate(root).issues.map((i) => [i.level, i.code]), [["warning", "task.acceptance-placeholder"]]);
  const text = readFileSync(t, "utf8");
  writeFileSync(t, text.replace("status: assigned", "status: cancelled"));
  assert.deepEqual(validate(root).issues, [], "a cancelled task needs no conditions");
  writeFileSync(t, text.replace("Describe a condition that can be checked", "The page shows an address"));
  const h = newHandoff(root, { task: "T-0002", from: "claude", to: "codex", date: "2026-12-18" });
  assert.match(h, /H-0001\.md$/);
  // empty sections must fail until filled
  assert.ok(codes(validate(root)).includes("handoff.section-empty"));
  writeFileSync(h, readFileSync(h, "utf8").replace(/## (\w[\w ]*)\n\n/g, "## $1\nfilled\n"));
  assert.deepEqual(validate(root).issues, []);
});

test("slugify", () => {
  assert.equal(slugify("Café Menu — v2!"), "cafe-menu-v2");
  assert.equal(slugify("新增「聯絡」頁！"), "新增-聯絡-頁");
  assert.equal(slugify("한국어 ガイド"), "한국어-ガイド");
  assert.equal(slugify("../a/b\\c:d"), "a-b-c-d");
  assert.equal(slugify("🎉"), "task");
  assert.equal([...slugify("𠮷".repeat(60))].length, 48);
});

test("new refuses roles and tasks that do not exist, and writes nothing", () => {
  const root = tmp();
  init(root);
  const run = (...a) => spawnSync(process.execPath, [CLI, "new", ...a, "--dir", root], { encoding: "utf8" });
  const before = validate(root).counts;
  for (const [args, expected] of [
    [["task", "X", "--owner", "nobody"], /--owner "nobody" is not a role.*owner, claude, codex/],
    [["task", "X", "--owner", "codex", "--reviewer", "nobody"], /--reviewer "nobody"/],
    [["handoff", "--task", "T-0001", "--from", "codex", "--to", "nobody"], /--to "nobody"/],
    [["handoff", "--task", "T-0099", "--from", "codex", "--to", "claude"], /no task T-0099.*or its file is broken/],
  ]) {
    const r = run(...args);
    assert.equal(r.status, 2);
    assert.match(r.stderr, expected);
  }
  assert.deepEqual(validate(root).counts, before);
  assert.match(run("task", "新增聯絡頁", "--owner", "codex").stdout, /T-0002-新增聯絡頁\.md/);
  assert.equal(run("handoff", "--task", "T-0002", "--from", "codex", "--to", "claude").status, 0);
});

test("CLI exit codes and JSON output", () => {
  const root = tmp();
  assert.equal(spawnSync(process.execPath, [CLI, "validate", root]).status, 1);
  execFileSync(process.execPath, [CLI, "init", root]);
  const out = JSON.parse(execFileSync(process.execPath, [CLI, "validate", root, "--json"], { encoding: "utf8" }));
  assert.equal(out.ok, true);
  assert.equal(spawnSync(process.execPath, [CLI, "bogus"]).status, 2);
  assert.equal(spawnSync(process.execPath, [CLI, "new", "handoff", "--dir", root]).status, 2);
  const roles = join(root, ".handoff", "roles.yaml");
  writeFileSync(roles, readFileSync(roles, "utf8").replace('spec: "0.1"\n', ""));
  assert.equal(spawnSync(process.execPath, [CLI, "validate", root]).status, 0);
  assert.equal(spawnSync(process.execPath, [CLI, "validate", root, "--strict"]).status, 1);
});

test("--github prints annotations that repository text cannot forge", () => {
  const root = project({
    "roles.yaml": ROLES,
    "tasks/T-0001-a.md": task('id: T-0001\ntitle: a\nstatus: open\nowner: "x\\n::error file=x::forged 100%"\nacceptance: [x]'),
  });
  const r = spawnSync(process.execPath, [CLI, "validate", "--github", root], { cwd: root, encoding: "utf8" });
  assert.equal(r.status, 1);
  const lines = r.stdout.trim().split("\n");
  assert.equal(lines.length, 2, r.stdout);
  assert.match(lines[0], /^::error file=\.handoff\/tasks\/T-0001-a\.md,title=task\.unknown-role::/);
  assert.match(lines[0], /%0A::error file=x::forged 100%25/);
  assert.equal(spawnSync(process.execPath, [CLI, "validate", "--github", "--json", root]).status, 2);
});
