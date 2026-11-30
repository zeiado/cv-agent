# Releasing

Publishing a GitHub release runs `.github/workflows/release.yml`, which:

1. **npm**: checks that the tag matches `package.json` and `server.json`, then builds, tests and publishes
   `cv-agent-mcp` using npm trusted publishing (no token, no 2FA prompt, provenance attached).
2. **registry**: publishes `server.json` to the official MCP Registry as `io.github.zeiado/cv-agent`.
3. **bundles**: builds `.mcpb` Claude Desktop bundles (Windows x64, macOS arm64/x64, Linux x64) and attaches them
   to the release. The README links to `releases/latest/download/...`, so it always points at the newest bundles.

## Cutting a release

```bash
npm version minor          # or patch / major: bumps package.json, syncs server.json, commits and tags vX.Y.Z
git push --follow-tags
gh release create "v$(node -p "require('./package.json').version")" --generate-notes
```

## One-time npm setup

https://www.npmjs.com/package/cv-agent-mcp/access → **Trusted Publisher** → **GitHub Actions**:
owner `zeiado`, repository `cv-agent`, workflow `release.yml`, environment `npm`.

## Building bundles locally

```bash
npm run build:mcpb                          # staging folders for all targets in build/
node scripts/build-mcpb.mjs --target windows-x64
```
