---
id: T-0004
title: GitHub Action that validates and patrols .handoff/
status: review
owner: claude
reviewer: codex
depends_on: [T-0001]
acceptance:
  - A reusable action runs aihf validate on pull requests and shows the issues on the pull request
  - A scheduled run lists tasks stuck in review or in_progress for more than 7 days
---

Phase 1. Problems are shown as annotations, which need no write permission. `patrol.yml` runs `aihf status --stale 7` every Monday and writes the list to the run summary.
