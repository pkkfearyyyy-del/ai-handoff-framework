import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { stringify } from "yaml";
import { PLACEHOLDER_ACCEPTANCE } from "./model.js";

function nextNumber(dir: string, prefix: "T" | "H"): string {
  let max = 0;
  if (existsSync(dir)) {
    for (const f of readdirSync(dir)) {
      const m = new RegExp(`^${prefix}-(\\d+)`).exec(f);
      if (m) max = Math.max(max, Number(m[1]));
    }
  }
  return `${prefix}-${String(max + 1).padStart(4, "0")}`;
}

export function slugify(title: string): string {
  const slug = title
    .toLowerCase()
    .normalize("NFKD")
    // Drop accents from Latin letters only. In other scripts a mark can change the word.
    .replace(/(\p{Script=Latin})\p{Mn}+/gu, "$1")
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  // Cut between characters, never inside one.
  return [...slug].slice(0, 48).join("").replace(/-+$/g, "") || "task";
}

/** Today as the clock of this computer shows it. `toISOString` would give the UTC day. */
export function localDate(now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

function frontMatter(data: Record<string, unknown>): string {
  return `---\n${stringify(data).trimEnd()}\n---\n`;
}

export function newTask(root: string, title: string, opts: { owner?: string; reviewer?: string } = {}): string {
  const dir = join(root, ".handoff", "tasks");
  mkdirSync(dir, { recursive: true });
  const id = nextNumber(dir, "T");
  const data: Record<string, unknown> = { id, title, status: opts.owner ? "assigned" : "open" };
  if (opts.owner) data.owner = opts.owner;
  if (opts.reviewer) data.reviewer = opts.reviewer;
  data.acceptance = [PLACEHOLDER_ACCEPTANCE];
  const file = join(dir, `${id}-${slugify(title)}.md`);
  writeFileSync(file, `${frontMatter(data)}\nContext, links and notes.\n`, { flag: "wx" });
  return file;
}

export function newHandoff(
  root: string,
  opts: { task: string; from: string; to: string; date?: string },
): string {
  const dir = join(root, ".handoff", "handoffs");
  mkdirSync(dir, { recursive: true });
  const id = nextNumber(dir, "H");
  const date = opts.date ?? localDate();
  const data = { id, task: opts.task, from: opts.from, to: opts.to, date };
  const body = [
    "## Goal",
    "",
    "",
    "## Done",
    "",
    "",
    "## Verification",
    "",
    "",
    "## Open issues",
    "",
    "",
    "## Next",
    "",
    "",
  ].join("\n");
  const file = join(dir, `${id}.md`);
  writeFileSync(file, `${frontMatter(data)}\n${body}`, { flag: "wx" });
  return file;
}
