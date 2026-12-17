#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { init } from "./init.js";
import { newHandoff, newTask } from "./new.js";
import { validate } from "./validate.js";

const HELP = `aihf — AI Handoff Framework

Usage:
  aihf init [dir]                         Create a starter .handoff/ folder
  aihf validate [dir] [--json] [--strict] Check .handoff/ against the spec
  aihf new task "<title>" [--owner r] [--reviewer r] [--dir d]
  aihf new handoff --task T-0001 --from r --to r [--date YYYY-MM-DD] [--dir d]
  aihf --version

Exit codes: 0 ok, 1 validation errors (or warnings with --strict), 2 usage error.
Spec: SPEC.md in https://github.com/pkkfearyyyy-del/ai-handoff-framework`;

function version(): string {
  const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..", "package.json");
  return JSON.parse(readFileSync(pkg, "utf8")).version;
}

function fail(msg: string): never {
  process.stderr.write(`aihf: ${msg}\n\n${HELP}\n`);
  process.exit(2);
}

function main(argv: string[]): number {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      json: { type: "boolean" },
      strict: { type: "boolean" },
      owner: { type: "string" },
      reviewer: { type: "string" },
      task: { type: "string" },
      from: { type: "string" },
      to: { type: "string" },
      date: { type: "string" },
      dir: { type: "string" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
    },
  });

  if (values.version) {
    console.log(version());
    return 0;
  }
  const [cmd, ...rest] = positionals;
  if (values.help || !cmd) {
    console.log(HELP);
    return 0;
  }

  switch (cmd) {
    case "init": {
      const r = init(resolve(rest[0] ?? "."));
      console.log(r.message);
      if (r.created) {
        console.log("next: edit .handoff/roles.yaml, then run `aihf validate`");
        console.log("tip: add a line to AGENTS.md: \"Read .handoff/ before starting; write a handoff before stopping.\"");
      }
      return 0;
    }
    case "validate": {
      const result = validate(resolve(rest[0] ?? "."));
      const errors = result.issues.filter((i) => i.level === "error").length;
      const warnings = result.issues.length - errors;
      if (values.json) {
        console.log(JSON.stringify({ ok: errors === 0, errors, warnings, ...result }, null, 2));
      } else {
        for (const i of result.issues) {
          console.log(`${i.level === "error" ? "✗" : "!"} ${i.file}  [${i.code}]  ${i.message}`);
        }
        const c = result.counts;
        console.log(
          `${errors === 0 ? "✓" : "✗"} ${c.roles} roles, ${c.tasks} tasks, ${c.handoffs} handoffs, ${c.skills} skills — ${errors} errors, ${warnings} warnings`,
        );
      }
      return errors > 0 || (values.strict && warnings > 0) ? 1 : 0;
    }
    case "new": {
      const root = resolve(values.dir ?? ".");
      const kind = rest[0];
      if (kind === "task") {
        const title = rest.slice(1).join(" ").trim();
        if (!title) fail("new task needs a title");
        console.log(newTask(root, title, { owner: values.owner, reviewer: values.reviewer }));
        return 0;
      }
      if (kind === "handoff") {
        if (!values.task || !values.from || !values.to) fail("new handoff needs --task, --from and --to");
        console.log(newHandoff(root, { task: values.task, from: values.from, to: values.to, date: values.date }));
        return 0;
      }
      fail("use `aihf new task` or `aihf new handoff`");
    }
    default:
      fail(`unknown command "${cmd}"`);
  }
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (e) {
  const err = e as NodeJS.ErrnoException;
  if (err.code === "EEXIST") {
    process.stderr.write(`aihf: file already exists: ${err.path}\n`);
  } else if (err.code?.startsWith("ERR_PARSE_ARGS")) {
    fail(err.message);
  } else {
    process.stderr.write(`aihf: ${err.message}\n`);
  }
  process.exitCode = process.exitCode || 2;
}
