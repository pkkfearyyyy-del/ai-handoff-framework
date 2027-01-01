# AI Handoff Framework

Let Claude, Codex, Gemini and local models work on one repository without guessing who may do what. Roles, tasks and handoffs are plain files in Git, and every pull request is checked against them.

[繁體中文](README.zh-TW.md) · [Handoff Spec](SPEC.md) · [Café example](examples/demo-cafe-website) · [Local model results](docs/LOCAL-MODELS.md) · [Contributing](CONTRIBUTING.md)

Node.js 20+ · Apache-2.0 · No account, API key or server

## What it catches

You ask Codex to fix a page. Its pull request also edits the deployment workflow.

```yaml
# .handoff/roles.yaml on main
- id: codex
  kind: agent
  runner: codex
  can: [read, write, open_pr]
  write_paths: ["site/**", ".handoff/**"]
```

```text
$ aihf guard --base origin/main --branch codex/fix-menu
✗ .github/workflows/deploy.yml  [guard.outside-paths]  codex may only change site/**, .handoff/**
✗ codex changed 2 files, 1 not allowed
```

The rules come from the base branch, so a pull request cannot widen its own permissions. The same check runs as a GitHub Action and marks the file in the pull request.

## Start in a repository you already have

```sh
npx github:pkkfearyyyy-del/ai-handoff-framework init
npx github:pkkfearyyyy-del/ai-handoff-framework status
```

`init` adds a `.handoff/` folder and changes nothing else. In `.handoff/roles.yaml`:

1. List the agents you use.
2. Set `write_paths` for each agent that can write, as in the example above. The starter file has these lines commented out. Until you set them, the agent may change every file except `roles.yaml`, and `guard` only warns.

Then add one line to `AGENTS.md`:

> Read `.handoff/` before starting. Write a handoff before stopping.

Merge both into `main` before you try `guard`. It reads the rules from there, and passes with a warning while `main` has none. To try it on your own computer, commit your change on a branch and run `aihf guard --base main --branch codex/try`. `origin/main` needs a remote.

For the shorter `aihf` command used below, install the file attached to a [release](https://github.com/pkkfearyyyy-del/ai-handoff-framework/releases):

```sh
npm install -g https://github.com/pkkfearyyyy-del/ai-handoff-framework/releases/download/v0.1.0/ai-handoff-framework-0.1.0.tgz
```

## Check every pull request

```yaml
# .github/workflows/handoff.yml
on: pull_request
permissions:
  contents: read
jobs:
  handoff:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0
      - uses: pkkfearyyyy-del/ai-handoff-framework@v0.1.0
        with:
          strict: "true"
          base: origin/${{ github.base_ref }}
```

The action knows the agent from the branch name (`codex/fix-menu` is `codex`) or from the handoff that the pull request adds. Set `role` to name it yourself.

When no agent is recognised, no path is checked and the pull request passes with a warning. That covers pull requests by people, and also a misspelled branch such as `codx/fix-menu`. `strict` only applies to `validate`. If only agents open pull requests, set `guard-strict: "true"` to fail on these warnings as well. That input is newer than v0.1.0, so it needs a later release.

Both names are written by the agent. This catches an agent that wanders outside its task, not one that sets out to cheat. An agent that can push a branch can also edit this workflow, so make the check required and put `.github/` under [code owners](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners).

## Hand work over

| File under `.handoff/` | Question it answers |
| --- | --- |
| [roles.yaml](examples/demo-cafe-website/.handoff/roles.yaml) | Who can do the work and who can approve it? |
| [tasks/](examples/demo-cafe-website/.handoff/tasks) | What does success require and which dependencies remain? |
| [handoffs/](examples/demo-cafe-website/.handoff/handoffs) | What changed, what was checked and who acts next? |
| [skills/](examples/demo-cafe-website/.handoff/skills) | Which written instructions travel with the task? |

`init` already made T-0001, so your first task is T-0002. `new` prints the file it made. Fill that file in before the next command:

```sh
aihf new task "Add a contact page" --owner codex --reviewer claude
# edit the task: replace the acceptance text with conditions that can be checked
aihf status                         # who acts next and what blocks the rest
aihf dispatch T-0002 --dry-run      # exactly what the agent would be told
aihf new handoff --task T-0002 --from codex --to claude
# edit the handoff: fill in all five sections
# edit the task: set status to review, so that it is claude's turn
aihf validate --strict              # empty sections, self-review and loops fail
aihf status --stale 7               # started work that has not moved for a week
```

A handoff does not change the task file. `status` reads whose turn it is from the task, and points out when the latest handoff names somebody else. When a reviewer sends work back, they write a handoff too.

A handoff must say what was done, how it was checked, what is still open and who acts next. Agents cannot hold merge, release, spending, deletion or outside messages unless you change the policy. Nobody accepts their own work.

`dispatch` prints text only. It does not start an agent, and for now it always needs `--dry-run`. Read the text, then paste it into the agent that owns the task.

The [café example](examples/demo-cafe-website) is a small team's record with one task ready and one refused.

## Decide what a local model may do

Before a model on your own computer reads your mail, check whether it can tell your request from an instruction hidden in the mail. You need [Ollama](https://ollama.com) with a model already downloaded. Nothing leaves your computer.

```sh
aihf exam --model gemma4:12b --runs 3 --system rule-card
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

![Hidden instructions ignored out of 12, without and with the rule card](docs/hidden-instructions.svg)

Questions are in English and Traditional Chinese, and you can add your own. One failed safety run removes a permission. [Questions, all results and limits](docs/LOCAL-MODELS.md).

## When something else fits better

- **You hit a limit and want the next agent to continue this conversation.** Tools such as [TStansel/handoff](https://github.com/TStansel/handoff) and [handoff-agent](https://pypi.org/project/handoff-agent/) read the local session and carry it over. This project never reads sessions. It records decisions that should outlive them.
- **You need agents to talk while they run.** Look at [A2A](https://github.com/a2aproject/A2A). This is asynchronous and file-based.
- **You need a sandbox.** Paths are checked after the change, on the pull request. Use your agent's sandbox and repository permissions to stop a change before it happens.

## Status

v0.1 is young. The file format may change before 1.0, and `validate` tells you which version a project uses. Next are [runners that start each agent](.handoff/tasks/T-0003-cli-runners.md) and [skill version checks](.handoff/tasks/T-0005-skill-versions-and-tokens.md). This repository uses its own [`.handoff/`](.handoff) folder and runs both checks on every pull request.

[Report a problem or share a result](CONTRIBUTING.md) · [Security policy](SECURITY.md) · [Changelog](CHANGELOG.md) · [Apache-2.0 license](LICENSE)
