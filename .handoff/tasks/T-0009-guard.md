---
id: T-0009
title: Check what an agent changed against its role
status: review
owner: claude
reviewer: codex
acceptance:
  - A file outside write_paths or inside deny_paths fails the check and is marked on the pull request
  - The rules come from the base branch, and an agent cannot change roles.yaml
  - Renamed and deleted files are checked
  - A pull request by a person passes with a note
---

Until now `write_paths` and `deny_paths` were only printed in the dispatch preview. Nothing compared them with a change.
