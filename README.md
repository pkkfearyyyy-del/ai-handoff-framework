# ai-handoff-framework

**Run your AI agents like a small company: clear roles, written handoffs, and work that someone else accepts.**

[繁體中文說明](README.zh-TW.md) · [Spec](SPEC.md) · [Example](examples/demo-cafe-website)

> Status: **v0.1 alpha.** The spec and the `init` / `validate` / `new` commands work today.
> Dispatching work to agents is next — see the [roadmap](#roadmap).

## Why

Many people now use several AI tools on the same project: Claude Code writes code, Codex
reviews it, Gemini researches, ChatGPT helps plan. Each tool keeps its own memory, so every
switch means re-explaining the project, and nothing records who was allowed to do what or
whether anyone actually checked the result.

Existing open standards cover part of this:

- **`AGENTS.md`** says what the project is.
- **Agent Skills (`SKILL.md`)** say how to do a job.
- **MCP** connects agents to tools.

None of them say **who may do what, who owns a task, what was handed over, and when the
work counts as done.** This project adds that missing piece as a small, open,
file-based spec — and a CLI that checks it.

## What it looks like

```
.handoff/
  roles.yaml       # owner (human), claude, codex, gemini, chatgpt — and what each may do
  tasks/           # T-0002-opening-hours.md: owner codex, reviewer claude, acceptance list
  handoffs/        # H-0002.md: Goal · Done · Verification · Open issues · Next
  skills/          # Agent Skills, plus version and token cost
```

Everything is plain Markdown and YAML in your Git repository. Git history is the audit
log; pull requests are the approval step. No server, no database, **no API keys** — agents
run through the subscriptions you already have.

Built-in rules (each can be relaxed in `roles.yaml`):

- **Agents never hold irreversible actions** — merge, release, external messages, spending
  and deletion belong to a human.
- **Nobody accepts their own work** — a task's reviewer must differ from its owner.
- **Every handoff has five filled sections**, so the next agent or person can continue
  without the previous chat.

## Quick start

Requires Node.js 20 or newer.

```bash
npx ai-handoff-framework init          # creates .handoff/ with a starter team
npx ai-handoff-framework validate      # checks it against the spec
npx ai-handoff-framework new task "Add a contact page" --owner codex --reviewer claude
npx ai-handoff-framework new handoff --task T-0002 --from codex --to claude
```

> The npm package is not published yet. Until it is, clone this repository and run
> `npm install && npm run build && node dist/cli.js <command>`.

Then add one line to your `AGENTS.md`:

```markdown
Read .handoff/ before starting work, and write a handoff (see the write-handoff skill) before stopping.
```

Put `aihf validate` in CI so a pull request with a broken handoff or an agent granting
itself merge rights fails the check. Example output:

```
✗ .handoff/roles.yaml  [role.irreversible-agent]  agent "codex" may not hold irreversible actions (merge) while rules.irreversible_requires is human
✗ .handoff/tasks/T-0002-opening-hours.md  [task.self-review]  T-0002: reviewer must differ from owner (rules.self_review is false)
✗ 5 roles, 3 tasks, 2 handoffs, 1 skills — 2 errors, 0 warnings
```

## How it compares

| | ai-handoff-framework | Agent frameworks (LangGraph, CrewAI, …) | Cross-CLI tools (handoff relays, orchestrators) |
| --- | --- | --- | --- |
| Main idea | Open spec for roles, tasks, handoffs, acceptance | Build agents in code | Let CLIs call or read each other |
| Needs API keys | No | Usually | Varies |
| Where state lives | Your Git repo, human-readable | Framework runtime | Tool-specific files |
| Permissions and review rules | Yes, checked in CI | Up to you | Rarely |

It is meant to be used **with** those tools, not instead of them.

## Roadmap

| Phase | Weeks | Scope | Exit |
| --- | --- | --- | --- |
| 0 — Spec | 1–2 | Spec v0.1, `init`, `validate`, `new`, example | Spec checkable in CI |
| 1 — Dispatch | 3–6 | `aihf dispatch` with Claude Code, Codex CLI and Gemini CLI runners; GitHub Action that patrols tasks | v0.1.0 release, used daily by the maintainer |
| 2 — Skills | 7–12 | Skill versions and token measurement; retrospective → skill workflow | v0.3 with outside users |
| 3 — Local | months 4–6 | Ollama runner, phone-friendly status page, A2A/MCP interoperability notes | Spec 1.0 |

This repository manages itself with its own [`.handoff/`](.handoff) folder.

## Contributing

Issues and pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).
Feedback on the spec is especially useful at this stage.

## License

[Apache-2.0](LICENSE)
