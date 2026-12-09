# Contributing

Issues and pull requests are welcome.

## Reporting a problem

Please include:

- the n8n version and the version of this package;
- your Clockodo plan and whether you use an API key or OAuth2;
- the resource and operation (or trigger event) you used;
- the error message, with any IDs, tokens and personal data removed.

## Making changes

```bash
npm ci
npm run lint
npm test
```

- Keep the n8n community node lint rules green (`npm run lint`).
- Add unit tests in `test/unit/` for logic that does not need a Clockodo account.
- If you change how the node talks to the Clockodo API, test it against a Clockodo trial or test account, never against production data.
- Endpoints, fields and enum values follow the [Clockodo API reference](https://docs.clockodo.com). Document verified API behaviour as a short comment next to the code that relies on it.
- Add an entry to `CHANGELOG.md`.
