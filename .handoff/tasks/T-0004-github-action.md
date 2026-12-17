---
id: T-0004
title: GitHub Action that validates and patrols .handoff/
status: open
depends_on: [T-0001]
acceptance:
  - A reusable action runs aihf validate on pull requests and comments with the issues
  - A scheduled run lists tasks stuck in review or in_progress for more than 7 days
---

Phase 1.
