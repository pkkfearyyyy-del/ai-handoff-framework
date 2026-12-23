# A café website changes hands

This fictional team maintains a small HTML site. The fixture holds its work records, so you can try the entire handoff without any model account.

After `npm ci` and `npm test`, run these commands from the repository root.

```sh
node dist/cli.js validate examples/demo-cafe-website --strict
node dist/cli.js status examples/demo-cafe-website
node dist/cli.js dispatch T-0004 --dry-run --dir examples/demo-cafe-website
```

The site skeleton is complete. [T-0004](.handoff/tasks/T-0004-access.md) needs that skeleton, the [static-page skill](.handoff/skills/static-page/SKILL.md) and [H-0003](.handoff/handoffs/H-0003.md). The preview should mention the courtyard ramp. The conversation about holiday hours belongs to a different task and stays out.

## Try a refusal

```sh
node dist/cli.js dispatch T-0003 --dry-run --dir examples/demo-cafe-website --json
```

The expected exit code is 1. The announcement depends on [T-0002](.handoff/tasks/T-0002-opening-hours.md), which is awaiting review. The response contains `dispatch.dependency` and no prompt. In a **copy** of this fixture, change T-0002 to `done` to simulate a reviewer accepting the work. Repeat the command. The announcement is now ready for drafting. Posting it still belongs to the owner.

## Who may change what

`roles.yaml` limits Codex to `site/` and its own work records. On a real pull request, `aihf guard --base origin/main --branch codex/access-page` would refuse a change to any other file.
