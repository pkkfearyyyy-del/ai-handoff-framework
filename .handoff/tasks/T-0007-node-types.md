---
id: T-0007
title: Restore Node type resolution for the compiler update in PR 4
status: review
owner: codex
reviewer: maintainer
acceptance:
  - Compilation has access to Node built-ins and the NodeJS namespace
  - CI passes on Node 20 and 22 with the compiler proposed in PR 4
  - The fix does not touch package versions or generated lockfiles
---

Review this change on top of the existing dependency proposal. The maintainer decides whether to accept the upgrade.
