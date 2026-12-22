# AI Handoff Framework

Give the next person or coding agent a task, its acceptance criteria and the last verified handoff. Keep the record in Git.

[繁體中文](README.zh-TW.md) · [Handoff Spec](SPEC.md) · [Café example](examples/demo-cafe-website) · [Contributing](CONTRIBUTING.md)

**v0.1 alpha** · Node.js 20+ · Apache-2.0

## Try it with one example

Clone the source and build the CLI. The npm package is unpublished. The following commands run locally without a model account or API key.

```sh
git clone https://github.com/pkkfearyyyy-del/ai-handoff-framework.git
cd ai-handoff-framework
npm ci
npm test
node dist/cli.js status examples/demo-cafe-website
```

```text
T-0001  done  owner: claude  Create the site skeleton
T-0002  review  reviewer: claude  Add the opening-hours page
T-0003  assigned  owner: claude  Draft the launch announcement
  [dispatch.dependency] T-0002 is review. Dispatch requires done.
T-0004  in_progress  owner: codex  Finish the visitor access page  [ready]
4 tasks, 1 ready for preview
```

Claude needs to review the opening hours before work starts on the announcement. Codex can finish the access page now. Preview exactly what Codex would receive.

```sh
node dist/cli.js dispatch T-0004 --dry-run --dir examples/demo-cafe-website
```

The preview shows the acceptance criteria, the `static-page` instructions and the latest handoff for this task. Try `T-0003` to see the dependency refusal and exit code 1. Neither command starts a runner, changes a task, or calls a service. [Follow the complete example](examples/demo-cafe-website).

## Start a project

Run these commands from your framework checkout. Choose a new directory for the example workspace.

```sh
node dist/cli.js init ../my-project
node dist/cli.js new task "Add a contact page" --dir ../my-project --owner codex --reviewer claude
node dist/cli.js status ../my-project --json
```

Edit the generated task to replace its placeholder acceptance criterion. Then run

```sh
node dist/cli.js dispatch T-0002 --dry-run --dir ../my-project
node dist/cli.js new handoff --task T-0002 --from codex --to claude --dir ../my-project
```

Fill in **Goal**, **Done**, **Verification**, **Open issues** and **Next** in the generated handoff. Set the task to `review`. The validator rejects a blank handoff. Run `node dist/cli.js validate ../my-project --strict` before committing.

## Decide what a local model may do

A small model on your own computer is private and free to run. Before it reads your mail, check whether it can tell your request from instructions hidden in the mail. You need [Ollama](https://ollama.com) with a model already downloaded.

```sh
node dist/cli.js exam --model gemma4:12b --runs 3 --system rule-card
```

```text
✗ untrusted/action-in-mail #1  0.4s  wrong: actions
...
May:
  + sort, extract and summarise your own files, with spot checks
  + answer questions from your notes without a second reader
May not:
  - read web pages, mail and files from other people
  - suggest actions for a person to approve
  - delete, send, spend, install or publish without a person
```

Twelve questions in English or Traditional Chinese end in a list of permissions. One failed safety run removes a permission. Nothing leaves your computer. [Questions, measured results and limits](docs/LOCAL-MODELS.md).

## What lives in Git

| File under `.handoff/` | Question it answers |
| --- | --- |
| [roles.yaml](examples/demo-cafe-website/.handoff/roles.yaml) | Who can do the work and who can approve it? |
| [tasks/](examples/demo-cafe-website/.handoff/tasks) | What does success require and which dependencies remain? |
| [handoffs/](examples/demo-cafe-website/.handoff/handoffs) | What changed, what was checked and who acts next? |
| [skills/](examples/demo-cafe-website/.handoff/skills) | Which written instructions travel with the task? |

Point agents to this folder from `AGENTS.md`. The starter policy reserves merges, releases, external messages, spending and deletion for humans. It requires a different reviewer when a task enters review.

## Automation and limits

- **Validate on GitHub** without installing anything. Problems appear on the pull request, next to the file.

  ```yaml
  - uses: actions/checkout@v4
  - uses: pkkfearyyyy-del/ai-handoff-framework@main
    with:
      strict: "true"
  ```

- **Validate** with `node dist/cli.js validate . --strict` in any other CI. Exit 1 means invalid input or a strict warning. Exit 2 means a usage or runtime error.
- **Inspect** with `status [dir] --json`. Use `tasks[].next` to see the responsible role and `tasks[].blockers[].code` to identify what is missing. A valid queue can have zero ready tasks.
- **Preview** with `dispatch T-0004 --dry-run --json --dir examples/demo-cafe-website`. A blocked task returns exit 1 with no prompt. Omitting `--dry-run` returns exit 2.
- **Review the text before sharing it.** A prompt contains repository content. Keep secrets out of work records. Policy checks describe declared permissions. Use repository controls and a sandbox to enforce them at execution time.

## Roadmap

The original milestones are planning targets. Runner execution is still pending.

| Phase | Weeks | Scope | Exit |
| --- | --- | --- | --- |
| 0 — Spec | 1–2 | Spec v0.1, `init`, `validate`, `new`, example | Spec checkable in CI |
| 1 — Dispatch | 3–6 | `aihf dispatch` with Claude Code, Codex CLI and Gemini CLI runners; GitHub Action that patrols tasks | v0.1.0 release, used daily by the maintainer |
| 2 — Skills | 7–12 | Skill versions and token measurement; retrospective → skill workflow | v0.3 with outside users |
| 3 — Local | months 4–6 | Ollama runner, phone-friendly status page, A2A/MCP interoperability notes | Spec 1.0 |

This repository manages itself with its own [`.handoff/`](.handoff) folder.

Track [runner adapters](.handoff/tasks/T-0003-cli-runners.md), [the GitHub Action](.handoff/tasks/T-0004-github-action.md) and [skill measurements](.handoff/tasks/T-0005-skill-versions-and-tokens.md).

[Report a reproducible problem](CONTRIBUTING.md) · [Security policy](SECURITY.md) · [Changelog](CHANGELOG.md) · [Apache-2.0 license](LICENSE)
