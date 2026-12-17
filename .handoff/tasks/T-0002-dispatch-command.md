---
id: T-0002
title: aihf dispatch sends a task to the owner's runner
status: open
depends_on: [T-0001]
acceptance:
  - aihf dispatch T-xxxx builds a prompt from the task, its skills and the latest handoff only
  - Refuses tasks whose owner lacks write, or whose dependencies are not done
  - Prints the prompt with --dry-run without calling any agent
---

Phase 1. Keep prompts small: no chat history, only the task, skills and last handoff.
