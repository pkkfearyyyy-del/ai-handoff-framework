# Changelog

All notable changes are listed here. The project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- `guard` warns with `guard.no-limits` when an agent that can write has no path limits, and the README says to set `write_paths` after `init` (#11).
- The action input `guard-strict` fails a pull request when `guard` only warns, for example because no agent was recognised. The warning now names the branch and the known agents (#12).
- `validate` warns with `task.acceptance-placeholder` while a new task still has its template acceptance. `status` does not mark it `[ready]` and `dispatch` refuses it (#13).
- `new task` and `new handoff` say what to fill in next, and the README shows those steps between the commands (#14).
- `status` points out when the latest handoff names somebody other than the task file does, also as `handed_to` in JSON (#15).
- `guard` says what to do when the base is unknown or has no `.handoff/` yet, and the README explains how to try it locally (#16).
- Without a directory, commands other than `init` look for `.handoff/` in the folders above, up to the top of the Git repository (#17).
- `new task` and `new handoff` refuse roles and tasks that do not exist, and a folder without `.handoff/`. File names keep letters of every script, so `新增聯絡頁` no longer becomes `task` (#18).
- The README and `dispatch` say that you paste the text into the agent yourself (#19).

### Fixed
- `validate` and `init` use `--dir` instead of ignoring it, and refuse two directories (#23).
- `guard` says how many uncommitted files it did not check, and no longer prints ✓ when there was no committed change (#24).
- `new handoff` uses the local date instead of the UTC date. `validate` warns with `handoff.date-order` when a date makes an older handoff count as the latest (#26).
- The build uses the types of Node.js 20, the oldest supported version, so it refuses APIs that only newer versions have (#22).

## [0.1.0]

First release. The file format may still change before 1.0.

### Added
- `aihf guard --base origin/main` compares the files a branch changed with what its agent may write. The rules come from the base branch, so a change cannot widen its own permissions. The GitHub Action runs it when `base` is set.
- `aihf exam` tests a local Ollama model in English or Traditional Chinese and turns the answers into a list of what it may do. `--exam actions` checks whether it repeats actions that somebody else asks for, and `--exam my-questions.json` runs your own file.
- Two rule cards, `--system rule-card` and `--system action-card`, that tell a model to treat file, web and mail text as data.
- Results for two models with all 864 raw answers in `docs/results`. A test grades them again and compares them with the published tables.
- A GitHub Action and `aihf validate --github`, which mark each problem on the pull request.
- `aihf status`, `aihf status --stale 7` and `aihf dispatch T-0004 --dry-run`, with text and JSON output. None of them starts an agent or changes a file.
- `aihf init`, `aihf validate` (`--json`, `--strict`) and `aihf new task|handoff`.
- Handoff Spec v0.1 (`SPEC.md`, Traditional Chinese guide in `docs/`), a starter template with a `write-handoff` skill, and a fictional café example.
- `npx github:pkkfearyyyy-del/ai-handoff-framework` works without a build step.

### Changed
- The exam no longer grants "suggest actions for a person to approve" from the twelve standard questions alone. In our own results, a model that passed all twelve still repeated a bank transfer that a mail asked for. The permission now needs `--exam all`.
- Built with TypeScript 7 and tested on Node.js 20, 22 and 24, on Linux and Windows.

### Fixed
- Reject invalid calendar dates, nested action lists and linked workspace entries before building a preview.
- Resolve CLI and fixture paths with native filesystem paths, including spaces and non-ASCII characters.
