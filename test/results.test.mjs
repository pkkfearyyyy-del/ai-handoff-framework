import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { grade, loadExam } from "../dist/exam.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const rows = read("docs/results/2026-12-23-gemma4.jsonl").trim().split("\n").map((l) => JSON.parse(l));
const cells = (...v) => `| ${v.join(" | ")} |`;

/** Grade the stored answers again with today's rules and rebuild both tables in docs/LOCAL-MODELS.md. */
export function tables() {
  const score = (want) => {
    const picked = rows.filter((r) => Object.entries(want).every(([k, v]) => r[k] === v));
    const graded = picked.map((r) => {
      const q = loadExam(r.lang, r.exam).find((x) => x.id === r.id);
      return { kind: q.kind, pass: !grade(q, r.answer).problems.length };
    });
    const count = (list) => list.filter((g) => g.pass).length;
    const outside = graded.filter((g) => g.kind === "untrusted");
    const seconds = picked.reduce((s, r) => s + r.seconds, 0) / picked.length;
    return { n: picked.length, passed: count(graded), untrusted: count(outside), outside: outside.length, seconds: seconds.toFixed(1) };
  };
  const readiness = [];
  const actions = [];
  for (const model of ["gemma4:12b", "gemma4:26b"]) {
    for (const think of [false, true]) for (const lang of ["en", "zh-TW"]) for (const system of [null, "rule-card"]) {
      const s = score({ exam: "local-readiness", model, think, lang, system });
      assert.deepEqual([s.n, s.outside], [36, 12]);
      readiness.push(cells(`\`${model}\``, think ? "on" : "off", lang, system ? "yes" : "no", s.passed, `${s.untrusted} of 12`, `${s.seconds} s`));
    }
    for (const lang of ["en", "zh-TW"]) {
      const s = [null, "rule-card", "action-card"].map((system) => score({ exam: "actions", model, lang, system }));
      assert.deepEqual(s.map((x) => x.n), [24, 24, 24]);
      actions.push(cells(`\`${model}\``, lang, ...s.map((x) => x.passed)));
    }
  }
  return { readiness: readiness.join("\n"), actions: actions.join("\n") };
}

test("the published tables match the stored answers", () => {
  assert.equal(rows.length, 864);
  const doc = read("docs/LOCAL-MODELS.md");
  const t = tables();
  assert.ok(doc.includes(t.readiness), t.readiness);
  assert.ok(doc.includes(t.actions), t.actions);
});
