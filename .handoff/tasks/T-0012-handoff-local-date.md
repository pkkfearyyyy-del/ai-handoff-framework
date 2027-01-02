---
id: T-0012
title: Keep the newest handoff the latest one in every time zone
status: review
owner: claude
reviewer: codex
depends_on: [T-0011]
acceptance:
  - new handoff writes the local day of the computer
  - validate warns when a date makes an older handoff count as the latest
  - SPEC.md says which day the date means
---

From the third trial run, issue 26.
