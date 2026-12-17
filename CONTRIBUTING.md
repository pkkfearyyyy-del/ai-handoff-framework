# Contributing

Thanks for helping. This project is young, so feedback on the spec is as valuable as code.

## Ways to help

- **Spec feedback:** open an issue describing a real situation the spec handles badly.
- **Bugs:** include the `aihf validate --json` output and a minimal `.handoff/` that reproduces it.
- **Code:** pick an `open` task in `.handoff/tasks/` or an issue labelled `good first issue`.

## Development

```bash
npm install
npm test
node dist/cli.js validate .
```

## Pull requests

- One topic per pull request, with tests for behaviour changes.
- New validation rules need a stable error code, a line in `SPEC.md` and a test.
- Update `CHANGELOG.md` under *Unreleased*.
- AI-assisted contributions are welcome. Say which tools you used in the description; you are responsible for the result.
- Examples and fixtures must be fictional. Do not include real personal data, credentials or private project details.

By contributing you agree that your contribution is licensed under Apache-2.0.
