#!/usr/bin/env node
// Runs on `npm version`: copies package.json's version into server.json (MCP Registry metadata).
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const { version } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
const path = join(ROOT, "server.json");
const server = JSON.parse(readFileSync(path, "utf8"));
server.version = version;
for (const p of server.packages) p.version = version;
writeFileSync(path, JSON.stringify(server, null, 2) + "\n");
console.log(`server.json -> ${version}`);
