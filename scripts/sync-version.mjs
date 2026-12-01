#!/usr/bin/env node
// Runs on `npm version`: copies package.json's version into the MCP Registry metadata (server.json),
// the Claude Code plugin manifest, and the plugin's pinned npm version in .mcp.json.
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const read = (f) => JSON.parse(readFileSync(join(ROOT, f), "utf8"));
const write = (f, v) => writeFileSync(join(ROOT, f), JSON.stringify(v, null, 2) + "\n");
const { version } = read("package.json");

const server = read("server.json");
server.version = version;
for (const p of server.packages) p.version = version;
write("server.json", server);

const plugin = read(".claude-plugin/plugin.json");
plugin.version = version;
write(".claude-plugin/plugin.json", plugin);

const mcp = read(".mcp.json");
mcp.mcpServers["cv-agent"].args = mcp.mcpServers["cv-agent"].args.map((a) =>
  a.startsWith("cv-agent-mcp") ? `cv-agent-mcp@${version}` : a,
);
write(".mcp.json", mcp);

console.log(`server.json, plugin.json, .mcp.json -> ${version}`);
