---
id: T-0011
title: Stop checks from passing when they did not look
status: review
owner: claude
reviewer: codex
depends_on: [T-0010]
acceptance:
  - validate and init use the folder given with --dir
  - guard says how many uncommitted files it did not check
  - guard does not print a check mark when no change was committed
---

From the second trial run, issues 23 and 24.
