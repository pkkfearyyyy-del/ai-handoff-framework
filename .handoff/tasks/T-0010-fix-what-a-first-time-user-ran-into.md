---
id: T-0010
title: Fix what a first-time user ran into
status: review
owner: claude
reviewer: codex
acceptance:
  - Following the README from init to a finished handoff needs no step that the README leaves out
  - guard says so whenever it passes without checking a path
  - Each of the issues 11 to 19 and 22 has a commit, with a test where behaviour changes
---

The issues come from a trial of v0.1.0 that used only the README, and from the review of pull request 10.
