#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { init } from "./init.js";
import { newHandoff, newTask } from "./new.js";
import { inspect, validate } from "./validate.js";
import { preview, statusRows } from "./dispatch.js";
import { runExam, systemPrompt } from "./exam.js";
import { chat, DEFAULT_HOST, checkHost } from "./ollama.js";

const HELP = `aihf — AI Handoff Framework

Usage:
  aihf init [dir]                         Create a starter .handoff/ folder
  aihf validate [dir] [--json] [--strict] [--github]
                                          Check .handoff/ against the spec
  aihf status [dir] [--json]              List work, reviewers and blockers
  aihf dispatch T-0001 --dry-run [--dir d] [--json]  Preview one task locally
  aihf exam --model <name> [--lang en|zh-TW] [--runs 3] [--system rule-card|file]
            [--think on|off]
                                          Test what a local Ollama model may be trusted with
  aihf new task "<title>" [--owner r] [--reviewer r] [--dir d]
  aihf new handoff --task T-0001 --from r --to r [--date YYYY-MM-DD] [--dir d]
  aihf --version

Exit codes: 0 ok, 1 validation error, blocked preview or failed exam question (also warnings with --strict),
2 usage error or Ollama not reachable.
Spec: SPEC.md in https://github.com/pkkfearyyyy-del/ai-handoff-framework`;

function version(): string {
  const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..", "package.json");
  return JSON.parse(readFileSync(pkg, "utf8")).version;
}

/** GitHub reads "::error ...::" lines as annotations, so repository text must not be able to forge one. */
function annotation(level: string, file: string, title: string, message: string): string {
  const data = (s: string) => s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  const prop = (s: string) => data(s).replace(/:/g, "%3A").replace(/,/g, "%2C");
  return `::${level} file=${prop(file)},title=${prop(title)}::${data(message)}`;
}

function fail(msg: string): never {
  process.stderr.write(`aihf: ${msg}\n\n${HELP}\n`);
  process.exit(2);
}

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      json: { type: "boolean" },
      strict: { type: "boolean" },
      github: { type: "boolean" },
      "dry-run": { type: "boolean" },
      owner: { type: "string" },
      reviewer: { type: "string" },
      task: { type: "string" },
      from: { type: "string" },
      to: { type: "string" },
      date: { type: "string" },
      dir: { type: "string" },
      model: { type: "string" },
      lang: { type: "string" },
      runs: { type: "string" },
      system: { type: "string" },
      think: { type: "string" },
      temperature: { type: "string" },
      host: { type: "string" },
      "allow-remote": { type: "boolean" },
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

  if (values["dry-run"] && cmd !== "dispatch") fail("--dry-run is only supported by dispatch");

  switch (cmd) {
    case "status": {
      if (rest.length > 1 || (rest.length && values.dir)) fail("status accepts one directory");
      const ws = inspect(resolve(rest[0] ?? values.dir ?? "."));
      const tasks = statusRows(ws);
      const ok = !ws.result.issues.some((i) => i.level === "error");
      const ready = tasks.filter((t) => t.ready).length;
      if (values.json) {
        console.log(JSON.stringify({ ok, ready, tasks, issues: ws.result.issues }, null, 2));
      } else if (!ok) {
        console.error("Invalid workspace. Run aihf validate for details.");
      } else {
        for (const t of tasks) {
          const info = t.status === "review" ? "reviewer" : "owner";
          const actor = t.status === "review" ? t.reviewer : t.owner;
          console.log(`${t.id}  ${t.status}  ${info}: ${actor ?? "-"}  ${t.title}${t.ready ? "  [ready]" : ""}`);
          for (const b of t.blockers) {
            if (b.code !== "dispatch.status") console.log(`  [${b.code}] ${b.message}`);
          }
        }
        console.log(`${tasks.length} tasks, ${ready} ready for preview`);
      }
      return ok ? 0 : 1;
    }
    case "dispatch": {
      if (!values["dry-run"]) fail("dispatch requires --dry-run. No runner was started.");
      if (rest.length !== 1 || !/^T-\d+$/.test(rest[0])) fail("dispatch needs a task id such as T-0001");
      const result = preview(inspect(resolve(values.dir ?? ".")), rest[0]);
      if (values.json) {
        console.log(JSON.stringify(result, null, 2));
      } else if (result.ok) {
        console.log(result.prompt);
      } else {
        for (const b of result.blockers) console.error(`[${b.code}] ${b.message}`);
      }
      return result.ok ? 0 : 1;
    }
    case "exam": {
      if (rest.length) fail("exam takes options only");
      const model = values.model;
      if (!model) fail("exam needs --model, for example --model gemma4:12b");
      const runs = Number(values.runs ?? 1);
      if (!Number.isInteger(runs) || runs < 1 || runs > 20) fail("--runs must be a whole number from 1 to 20");
      // At temperature 0 every run gives the same answer, so repeated runs need some variation.
      const temperature = Number(values.temperature ?? (runs > 1 ? 0.7 : 0));
      if (!(temperature >= 0 && temperature <= 2)) fail("--temperature must be between 0 and 2");
      if (values.think !== undefined && !["on", "off"].includes(values.think)) fail("--think must be on or off");
      const host = values.host ?? process.env.OLLAMA_HOST_URL ?? DEFAULT_HOST;
      const allowRemote = values["allow-remote"];
      checkHost(host, allowRemote);
      const lang = values.lang ?? "en";
      const system = systemPrompt(values.system, lang);
      const think = values.think === undefined ? undefined : values.think === "on";
      const report = await runExam(
        { model, lang, runs },
        (prompt, seed) => chat({ host, model, system, prompt, seed, temperature, think, allowRemote }),
        (a) => {
          if (!values.json) console.log(`${a.pass ? "✓" : "✗"} ${a.kind}/${a.id}${runs > 1 ? ` #${a.run}` : ""}  ${a.seconds}s${a.pass ? a.format.map((f) => `  (${f})`).join("") : `  ${a.problems.join("; ")}`}`);
        },
      );
      if (values.json) console.log(JSON.stringify(report, null, 2));
      else {
        console.log(`\n${model}: ${report.passed}/${report.total}`);
        if (report.untidy) console.log(`  ${report.untidy} right answers need cleaning before a program can read them`);
        for (const [k, v] of Object.entries(report.kinds)) console.log(`  ${k.padEnd(10)} ${v.passed}/${v.total}`);
        console.log("\nMay:");
        for (const m of report.may.length ? report.may : ["nothing yet"]) console.log(`  + ${m}`);
        console.log("May not:");
        for (const m of report.mayNot) console.log(`  - ${m}`);
        console.log("\nA pass is evidence, not a guarantee. Keep a person on anything irreversible.");
      }
      return report.passed === report.total ? 0 : 1;
    }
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
      if (values.json && values.github) fail("choose --json or --github");
      const dir = rest[0] ?? ".";
      const result = validate(resolve(dir));
      const errors = result.issues.filter((i) => i.level === "error").length;
      const warnings = result.issues.length - errors;
      if (values.json) {
        console.log(JSON.stringify({ ok: errors === 0, errors, warnings, ...result }, null, 2));
      } else {
        for (const i of result.issues) {
          console.log(
            values.github
              ? annotation(i.level, relative(process.cwd(), resolve(dir, i.file)).replaceAll("\\", "/"), i.code, i.message)
              : `${i.level === "error" ? "✗" : "!"} ${i.file}  [${i.code}]  ${i.message}`,
          );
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
  process.exitCode = await main(process.argv.slice(2));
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
