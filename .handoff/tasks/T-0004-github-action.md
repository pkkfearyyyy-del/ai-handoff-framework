---
id: T-0004
title: GitHub Action that validates and patrols .handoff/
status: in_progress
owner: claude
reviewer: codex
depends_on: [T-0001]
acceptance:
  - A reusable action runs aihf validate on pull requests and shows the issues on the pull request
  - A scheduled run lists tasks stuck in review or in_progress for more than 7 days
---

Phase 1. The first condition is done with annotations, which need no write permission. The scheduled run is still open.
