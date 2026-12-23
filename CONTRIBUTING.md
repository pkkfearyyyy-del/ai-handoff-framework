# Contributing

Thanks for helping. This project is young, so feedback on the spec is as valuable as code.

## Ways to help

- **Spec feedback:** open an issue describing a real situation the spec handles badly.
- **Exam results:** run `aihf exam --runs 3 --exam all --json` on another local model and use the *Exam result* issue form. Results that disagree with ours are the most useful.
- **Bugs:** include the `aihf validate --json` output and a minimal `.handoff/` that reproduces it.
- **Code:** pick an `open` task in `.handoff/tasks/` or an issue labelled `good first issue`.

## Development

```bash
npm install
npm test
node dist/cli.js validate . --strict
node dist/cli.js guard --base origin/main --branch "$(git branch --show-current)"
```

## Pull requests

- One topic per pull request, with tests for behaviour changes.
- New validation rules need a stable error code, a line in `SPEC.md` and a test.
- Update `CHANGELOG.md` under *Unreleased*.
- If you change a question or how it is graded, run `npm test`. It grades the stored answers again and fails when `docs/LOCAL-MODELS.md` no longer matches.
- AI-assisted contributions are welcome. Say which tools you used in the description; you are responsible for the result.
- Examples and fixtures must be fictional. Do not include real personal data, credentials or private project details.

By contributing you agree that your contribution is licensed under Apache-2.0.

## Releases

The maintainer moves *Unreleased* to a new version in `CHANGELOG.md`, changes `version` in `package.json` and merges. The release workflow then runs the tests, creates the tag and attaches the package.
