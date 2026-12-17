---
name: write-handoff
description: Write a handoff record in .handoff/handoffs/ whenever you finish a working session or pass a task to another agent or person. Use before ending any session that changed files.
metadata:
  version: 1.0.0
  token_estimate: 300
---

# Write a handoff

1. Run `aihf new handoff --task <task id> --from <your role> --to <next role>`.
2. Fill all five sections. Be specific: name files, commands and results.
   - **Goal**: one or two sentences.
   - **Done**: what changed, with commit or PR links.
   - **Verification**: the exact commands you ran and what they printed. "Looks good" is not verification.
   - **Open issues**: anything unfinished or uncertain. Write "None" only if that is true.
   - **Next**: the role that acts next and the first thing they should do.
3. Update the task's `status` (for example `review`) and set `reviewer` to a role other than yourself.
4. Run `aihf validate` and fix every error before you stop.
