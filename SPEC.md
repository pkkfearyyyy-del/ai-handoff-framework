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

### 2.4 Paths

`write_paths` and `deny_paths` are relative to the folder that contains `.handoff/`. `*` matches within one folder, `**` matches any depth, `?` matches one character, and a trailing `/` means everything below that folder. Names starting with a dot are matched like any other.

A checker that compares a change with a role (6.3) MUST read `roles.yaml` from the base of the change, not from the change itself. An agent role MUST NOT change `.handoff/roles.yaml`.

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
| `acceptance` | yes | Non-empty list of checkable conditions. The reference CLI warns while the text from `aihf new task` is still there (`task.acceptance-placeholder`). |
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
| `date` | yes | ISO date `YYYY-MM-DD`, the local day of whoever writes the handoff. |

The latest handoff of a task is the one with the latest date, then the highest number (6.2). People in different time zones can disagree about the day, so the reference CLI warns when the highest number of an unfinished task has an earlier date than another handoff (`handoff.date-order`).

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

### 6.1 Reading a workspace

The reference CLI accepts a project root or the `.handoff` directory. It rejects linked or non-regular workspace entries (`workspace.entry`). Actions, dependencies and skill references MUST be lists of strings (`role.can`, `task.depends-on`, `task.skills`). Each date MUST be a real calendar day (`handoff.date`).

### 6.2 Local previews

`status` and `dispatch --dry-run` use the same eligibility check. A valid workspace may have no eligible tasks. The CLI returns 0 on success, 1 for validation errors or a refused preview and 2 for usage or runtime errors. A preview without `--dry-run` is a usage error. Neither command invokes a runner.

| Code | Reason to withhold the prompt |
| --- | --- |
| `dispatch.invalid` | The workspace contains validation errors. |
| `dispatch.unknown` | No task has the requested id. |
| `dispatch.status` | Only `assigned` and `in_progress` tasks are eligible. |
| `dispatch.owner` | The task has no owner. |
| `dispatch.write` | The owner lacks the write action. |
| `dispatch.acceptance` | The acceptance still has the text from `aihf new task`. |
| `dispatch.dependency` | A direct dependency has a status other than `done`. Even a cancelled prerequisite needs a decision before starting new work. |
| `dispatch.skill` | A listed skill is unavailable locally. External skills may still pass validation with a warning. |

The preview contains the task, the owner's declared action and path constraints, each requested skill once in task order, and the latest handoff for that task. Compare dates first, then the numeric part of the handoff id. An equal number uses the id string to break the tie. Status summaries omit bodies. The task file decides who acts next. When the latest handoff of an unfinished task names somebody else, `status` says so (`handed_to` in JSON). The CLI treats the checkout as stable while reading. Preview text is untrusted input for a human to inspect before use.

### 6.3 Checking a change

`guard --base <ref>` compares the files changed since the branch left `<ref>` with one role. The role is `--role`, else the part of `--branch` before the first `/` when that is an agent, else the agent in `from` of each handoff the change adds. A handoff that says `from` a person does not count, because anyone can write that. With several agents, each file needs one that may change it. A renamed file counts as one removed and one added.

| Code | Level | Meaning |
| --- | --- | --- |
| `guard.write` | error | The role lacks the write action. |
| `guard.policy` | error | An agent changes `.handoff/roles.yaml`. |
| `guard.denied-path` | error | The file matches `deny_paths`. |
| `guard.outside-paths` | error | The role has `write_paths` and none matches. |
| `guard.no-limits` | warning | The agent can write and has no `write_paths`, and `deny_paths` is absent or empty. `write_paths: ["**"]` says that this is intended. |
| `guard.no-role` | warning | No agent was identified, so no path was checked. |
| `guard.no-policy` | warning | The base has no `roles.yaml`. |

Files outside the folder that contains `.handoff/` are not checked. Uncommitted files are not checked either. The CLI prints how many there are (`uncommitted` in JSON), without changing the exit code. The branch name and the handoff are written by the agent, so the role is a claim, not a proof. The check runs after the change was made. It does not replace a sandbox.

### 6.4 Work that stopped

`status --stale <days>` lists tasks in `in_progress` or `review` when neither the task file nor its latest handoff has a commit in that many days.

## 7. Versioning

The spec uses `MAJOR.MINOR`. Files declare `spec` in `roles.yaml`. Until 1.0, minor
versions may change field names; validators SHOULD say which spec version they support.
