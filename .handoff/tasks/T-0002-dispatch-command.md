---
id: T-0002
title: Prepare a local dispatch preview for the owner's runner
status: review
owner: codex
reviewer: maintainer
depends_on: [T-0001]
acceptance:
  - aihf dispatch T-xxxx builds a prompt from the task, its skills and the latest handoff only
  - Refuses tasks whose owner lacks write, or whose dependencies are not done
  - Prints the prompt with --dry-run without calling any agent
---

Phase 1. The preview stops before any runner starts. T-0003 covers execution.
The status list and dry run must agree on readiness. Keep unrelated work out of the prompt.
