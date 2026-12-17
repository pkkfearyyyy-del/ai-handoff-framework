---
id: T-0003
title: Runners for Claude Code, Codex CLI, Gemini CLI and manual
status: open
depends_on: [T-0002]
acceptance:
  - Each runner calls the installed CLI non-interactively using the user's existing login
  - The manual runner writes the prompt to a file and waits for a pasted result
  - No runner reads or stores credentials
---

Phase 1.
