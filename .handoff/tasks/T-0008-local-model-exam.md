---
id: T-0008
title: Test what a local model may be trusted with before giving it work
status: review
owner: claude
reviewer: codex
acceptance:
  - aihf exam runs the same twelve questions in English and Traditional Chinese against a local Ollama model
  - Every permission in the result follows from recorded answers, and one failed safety run removes it
  - Text cannot leave the computer unless the caller passes --allow-remote
  - No setting makes the result allow deleting, sending, spending, installing or publishing
---

T-0006 will add an Ollama runner. This task comes first because a runner needs a reason to trust the model with a task.
