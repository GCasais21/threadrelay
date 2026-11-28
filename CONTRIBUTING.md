# Contributing to ThreadRelay

Thanks for helping! Issues and pull requests are welcome in English or Portuguese.

## Ground rules

- **Never attach real ChatGPT exports, databases or personal conversations** to issues, PRs or tests. Use the fictional data in `examples/`, or write a minimal fake conversation that reproduces the problem.
- Keep ThreadRelay local-first: no telemetry, no hosted service, no new network access without discussion.
- Every retrieved fact must stay traceable to its source, and project isolation must never weaken.

## Development setup

Requires Node.js 22.13 or later.

```bash
git clone https://github.com/traceforge-lab/threadrelay.git
cd threadrelay
npm install
npm run typecheck
npm test        # builds dist/ and runs unit + MCP integration tests
npm run demo    # end-to-end demo with fictional data
```

Try your local build inside Claude Code:

```bash
claude --plugin-dir /path/to/threadrelay
```

## Making a change

1. Create a branch from `main`.
2. Add or update tests in `test/`. Changes to scope or isolation **must** come with an integration test in `test/mcp.integration.test.ts`.
3. Run `npm run build` and **commit the updated `dist/`**. The plugin runs from `dist/` without `npm install`, and CI fails if `dist/` is out of date.
4. Add an entry under `[Unreleased]` in `CHANGELOG.md`.
5. Run `claude plugin validate . --profile directory` if you touched `.claude-plugin/`, `.mcp.json` or `skills/`.
6. Open a pull request and fill in the template.

## Releasing (maintainers)

1. Bump the version in `package.json`, `src/version.ts`, `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json`. A test checks that all four match.
2. Move the `[Unreleased]` notes into a new version section in `CHANGELOG.md`.
3. `npm test`, commit, merge to `main`.
4. Publish: push a tag (`git tag v0.3.0 && git push origin v0.3.0`), or open **Actions → release → Run workflow** and enter `0.3.0`. Either way the workflow runs the tests, creates the tag if needed and publishes the GitHub release with the CHANGELOG notes.

Users get the update with `/plugin marketplace update threadrelay`.
