# Changelog

All notable changes are listed here. The project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Read-only `aihf status` and `aihf dispatch T-0004 --dry-run` with text and JSON output.
- A café walkthrough showing one ready task and one that is waiting for review.
- Handoff Spec v0.1 draft (`SPEC.md`, Traditional Chinese guide in `docs/`).
- `aihf init`, `aihf validate` (`--json`, `--strict`) and `aihf new task|handoff`.
- Starter template with a `write-handoff` skill, a fictional demo project, and this repository's own `.handoff/`.

### Fixed
- Reject invalid calendar dates, nested action lists and linked workspace entries before building a preview.
- Resolve CLI and fixture paths with native filesystem paths, including spaces and non-ASCII characters.
