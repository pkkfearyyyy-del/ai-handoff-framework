# Handoff Spec v0.1 (draft)

The Handoff Spec is a small, file-based format that lets several AI agents (and the
humans they work for) share one project like a company: who may do what, which task
belongs to whom, what was handed over, and when the work counts as accepted.

Everything lives in a `.handoff/` folder inside a Git repository. There is no server
and no database: Git history is the audit log, pull requests are the approval step.

The spec fills a gap between existing open standards and is designed to sit next to them:

| Standard | Answers | Handoff Spec relation |
| --- | --- | --- |
| `AGENTS.md` | What is this project, how do I build it? | Unchanged. Point agents to `.handoff/` from it. |
| Agent Skills (`SKILL.md`) | How do I do a specific job? | Reused as-is, plus optional version and token metadata. |
| MCP | Which tools and data can I reach? | Out of scope. |
| A2A | How do networked agents talk to each other? | Out of scope; this spec is asynchronous and file-based. |
| **Handoff Spec** | Who may do what, who owns this task, what was handed over, what counts as done? | — |

The key words MUST, SHOULD and MAY are used as in RFC 2119.

## 1. Layout

```
.handoff/
  roles.yaml            # who is on the team and what each member may do
  tasks/
    T-0001-some-title.md
  handoffs/
    H-0001.md
  skills/               # optional, Agent Skills format
    some-skill/
      SKILL.md
```

Task and handoff files are Markdown with a YAML front matter block (`---` ... `---`).

## 2. `roles.yaml`

```yaml
spec: "0.1"
project: demo-cafe-website
roles:
  - id: owner
    kind: human
    title: Project owner
    can: [read, write, open_pr, review, merge, release, external_send, spend, delete]
  - id: claude
    kind: agent
    runner: claude-code
    title: General manager and engineering
    can: [read, write, open_pr, review]
    write_paths: ["src/**", "docs/**", ".handoff/tasks/**", ".handoff/handoffs/**"]
  - id: chatgpt
    kind: agent
    runner: manual
    title: Planning (read-only)
    can: [read]
rules:
  irreversible_requires: human
  self_review: false
```

### 2.1 Role fields

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | yes | Lowercase id, `[a-z0-9][a-z0-9-]*`, unique. |
| `kind` | yes | `human` or `agent`. |
| `runner` | agents | How the agent is reached: `claude-code`, `codex`, `gemini-cli`, `ollama`, `manual`, or `x-<name>` for anything else. |
| `title` | no | Free text. |
| `can` | yes | List of actions (2.2). |
| `write_paths` | no | Glob patterns the role may change. Absent means no limit beyond `can`. |
| `deny_paths` | no | Glob patterns the role must never change. Wins over `write_paths`. |

### 2.2 Actions

Reversible: `read`, `write`, `open_pr`, `review`, `triage`.

Irreversible: `merge`, `release`, `external_send` (email, posts, messages outside the
team), `spend` (anything that costs money), `delete` (permanent deletion).

### 2.3 Rules

- `irreversible_requires` — `human` (default) or `any`. With `human`, an agent role
  MUST NOT list an irreversible action. Validators MUST report it as an error.
- `self_review` — `false` (default) or `true`. With `false`, a task's `reviewer` MUST
  differ from its `owner`. Nobody grades their own work.

## 3. Tasks — `.handoff/tasks/T-<number>-<slug>.md`

```markdown
---
id: T-0003
title: Add the opening-hours page
status: in_progress
owner: codex
reviewer: claude
depends_on: [T-0001]
skills: [static-page]
acceptance:
  - Page lists hours for all seven days
  - `npm test` passes
---

Free-form notes, context and links.
```

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | yes | `T-` followed by digits. Unique. MUST match the file name prefix. |
| `title` | yes | One line. |
| `status` | yes | `open`, `assigned`, `in_progress`, `review`, `done`, `blocked`, `cancelled`. |
| `owner` | from `assigned` on | Role id doing the work. |
| `reviewer` | from `review` on | Role id accepting the work. |
| `acceptance` | yes | Non-empty list of checkable conditions. |
| `depends_on` | no | Task ids. MUST exist; MUST NOT form a cycle. |
| `skills` | no | Skill names under `.handoff/skills/` (or installed elsewhere). |

A task MUST NOT be `done` while any task in `depends_on` is not `done` or `cancelled`.

## 4. Handoffs — `.handoff/handoffs/H-<number>.md`

A handoff is written every time work changes hands or a working session ends.
It MUST contain the five sections below, each non-empty, so that any agent or person
can continue without reading the previous conversation.

```markdown
---
id: H-0007
task: T-0003
from: codex
to: claude
date: 2026-12-18
---

## Goal
What this piece of work was meant to achieve.

## Done
What was actually changed (files, commits, PRs).

## Verification
How it was checked, with commands and results.

## Open issues
Known problems or "None".

## Next
Who acts next and what they should do.
```

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | yes | `H-` followed by digits. Unique. |
| `task` | yes | An existing task id. |
| `from`, `to` | yes | Existing role ids. |
| `date` | yes | ISO date `YYYY-MM-DD`. |

## 5. Skills — `.handoff/skills/<name>/SKILL.md`

Skills follow the [Agent Skills](https://github.com/agentskills/agentskills) format
unchanged: `name` (≤ 64 characters, lowercase letters, digits and hyphens, equal to the
folder name) and `description` (≤ 1024 characters) are required.

This spec adds two optional keys under `metadata`:

```yaml
metadata:
  version: 1.2.0          # semantic version of the skill
  token_estimate: 850     # approximate tokens to load SKILL.md
```

Unknown keys are ignored by other tools, so skills stay portable.

## 6. Validation

A conforming validator checks every rule marked MUST above and reports each problem
with the file, a stable code, and a message. Errors fail the check; warnings do not.
The reference validator is `aihf validate`.

## 7. Versioning

The spec uses `MAJOR.MINOR`. Files declare `spec` in `roles.yaml`. Until 1.0, minor
versions may change field names; validators SHOULD say which spec version they support.
