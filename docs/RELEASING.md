# Releasing

Releases are published to npm by `.github/workflows/release.yml` using npm trusted publishing. Nobody needs an npm
token or a 2FA prompt.

## One-time setup (already done if the Trusted Publisher section on npm is filled in)

On https://www.npmjs.com/package/cv-agent-mcp/access → **Trusted Publisher** → **GitHub Actions**:

| Field | Value |
| --- | --- |
| Organization or user | `zeiado` |
| Repository | `cv-agent` |
| Workflow filename | `release.yml` |
| Environment | `npm` |

## Cutting a release

```bash
npm version patch          # or minor / major: bumps package.json and creates tag vX.Y.Z
git push --follow-tags
gh release create "v$(node -p "require('./package.json').version")" --generate-notes
```

Publishing the GitHub release triggers the workflow, which checks that the tag matches `package.json`, builds, tests,
renders the example CV and runs `npm publish`, with provenance attached automatically.
