# AGENTS.md

This repository contains the Handoff Spec (`SPEC.md`) and its reference CLI `aihf` (TypeScript, `src/`).

## Build and test

```bash
npm install
npm test            # builds with tsc, then runs node --test
node dist/cli.js validate .
```

## Working rules

- Read `.handoff/` before starting: your role is in `roles.yaml`, your task in `tasks/`.
- Work on a branch and open a pull request; only the maintainer merges or releases.
- Before you stop, write a handoff with the `write-handoff` skill and run `node dist/cli.js validate .`.
- Every new validation rule needs a stable error code, a line in SPEC.md and a test.
- Examples must be fictional. Never add real names, accounts, school or company data.
