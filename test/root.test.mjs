import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { init, TEMPLATE_DIR } from "../dist/init.js";
import { findRoot } from "../dist/root.js";

const CLI = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const run = (cwd, ...args) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8" });

test("init and validate use --dir, and refuse two folders", () => {
  const top = mkdtempSync(join(tmpdir(), "aihf dir "));
  const [good, other] = [join(top, "good"), join(top, "other")];
  mkdirSync(good);
  mkdirSync(other);
  init(good);
  assert.equal(run(good, "validate").status, 0);
  assert.equal(run(good, "validate", "--dir", other).status, 1, "the named folder has no project");
  for (const cmd of ["init", "validate"]) assert.equal(run(good, cmd, good, "--dir", other).status, 2);
  assert.ok(!existsSync(join(other, ".handoff")));
  assert.equal(run(good, "init", "--dir", other).status, 0);
  assert.ok(existsSync(join(other, ".handoff", "roles.yaml")));
  assert.equal(run(good, "validate", "--dir", other).status, 0);
});

test("commands in a subfolder use the project above it, but never leave the Git repository", () => {
  const top = realpathSync(mkdtempSync(join(tmpdir(), "aihf root ")));
  const sub = join(top, "src", "deep");
  const other = join(top, "vendor", "other");
  mkdirSync(sub, { recursive: true });
  mkdirSync(join(other, ".git"), { recursive: true });
  init(top);

  assert.equal(findRoot(sub), top);
  assert.equal(findRoot(join(top, ".handoff")), top);
  assert.equal(findRoot(TEMPLATE_DIR, true), TEMPLATE_DIR, "validate uses a folder with its own roles.yaml as it is");
  assert.equal(findRoot(other), other, "another repository is not part of this project");

  assert.equal(run(sub, "status").status, 0);
  assert.equal(run(sub, "validate", "--strict").status, 0);
  assert.equal(run(sub, "new", "task", "From below").status, 0);
  assert.equal(readdirSync(join(top, ".handoff", "tasks")).length, 2);
  assert.ok(!existsSync(join(sub, ".handoff")));
  assert.equal(run(sub, "validate", ".").status, 1, "a named folder is taken literally");
  assert.match(run(other, "validate").stdout, /Run this in your project's folder/);

  writeFileSync(join(sub, "roles.yaml"), "- for: another tool\n");
  assert.match(run(sub, "new", "task", "X", "--owner", "nobody").stderr, /"nobody" is not a role/);
  assert.equal(run(sub, "status").status, 0);
  assert.match(run(other, "new", "task", "X").stderr, /no \.handoff\/ in .*aihf init/);
  assert.ok(!existsSync(join(sub, ".handoff")) && !existsSync(join(other, ".handoff")), "new never starts a second project");
});
