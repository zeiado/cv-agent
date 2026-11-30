#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Resume } from "./schema/resume.js";
import { Store, parseImport } from "./core/store.js";
import { lint, type Issue } from "./core/lint.js";
import { analyzeJob } from "./core/keywords.js";
import { verifyTailored } from "./core/verify.js";
import { renderMarkdown, renderPdf } from "./render/index.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

const HELP = `cv-agent: agent-native CV builder, reviewer and tailor

Usage:
  cv-agent prompt                       Print the prompt to paste into ChatGPT/Claude/Gemini
  cv-agent import <file|->  [--force]   Save that AI's answer as your master profile
  cv-agent lint [file]                  Review a CV (default: master profile)
  cv-agent match <job.txt> [file]       Keyword match against a job description
  cv-agent verify <tailored.json>       Check a tailored CV for invented facts
  cv-agent render [file] [-o out.pdf] [--md] [--letter]
  cv-agent serve                        Run the MCP server (stdio)

Options:
  --dir <path>   Data directory (default: $CV_AGENT_HOME or ~/.cv-agent)
`;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    dir: { type: "string" },
    out: { type: "string", short: "o" },
    force: { type: "boolean" },
    md: { type: "boolean" },
    letter: { type: "boolean" },
    help: { type: "boolean", short: "h" },
  },
});
const [cmd, ...args] = positionals;

const readInput = (p: string) => (p === "-" ? readFileSync(0, "utf8") : readFileSync(p, "utf8"));
const store = () => new Store(values.dir);
const loadCv = (file?: string) => (file ? Resume.parse(JSON.parse(readInput(file))) : store().loadProfile());

const ICON = { error: "✖", warn: "▲", info: "·" } as const;
const printIssues = (issues: Issue[]) =>
  issues.forEach((i) => console.log(`  ${ICON[i.severity]} ${i.path.padEnd(28)} ${i.message}`));

async function main() {
  switch (cmd) {
    case "prompt":
      process.stdout.write(readFileSync(join(ROOT, "prompts", "context-import.md"), "utf8"));
      break;

    case "import": {
      if (!args[0]) throw new Error("Usage: cv-agent import <file|->");
      const s = store();
      if (s.hasProfile() && !values.force) throw new Error(`A profile already exists at ${s.profilePath}. Use --force to replace it.`);
      const { profile, review } = parseImport(readInput(args[0]));
      s.saveProfile(profile);
      s.saveReview(review);
      console.log(`Saved master profile to ${s.profilePath}`);
      if (review.length) {
        console.log(`\n${review.length} item(s) the AI was not sure about. Check these before using the CV:`);
        review.forEach((r) => console.log(`  ? ${r.path.padEnd(28)} ${r.confidence}${r.note ? `: ${r.note}` : ""}`));
      }
      break;
    }

    case "lint": {
      const { score, issues, stats } = lint(loadCv(args[0]));
      console.log(`Score ${score}/100 · ${stats.bullets} bullets, ${stats.bulletsWithMetric} with numbers, ~${stats.approxWords} words\n`);
      printIssues(issues);
      if (!issues.length) console.log("  No issues found.");
      break;
    }

    case "match": {
      if (!args[0]) throw new Error("Usage: cv-agent match <job.txt> [cv.json]");
      const a = analyzeJob(readInput(args[0]), loadCv(args[1]));
      console.log(`Keyword match ${a.matchScore}%\n`);
      console.log(`  Matched: ${a.matched.join(", ") || "(none)"}`);
      console.log(`  Missing: ${a.missing.join(", ") || "(none)"}`);
      break;
    }

    case "verify": {
      if (!args[0]) throw new Error("Usage: cv-agent verify <tailored.json>");
      const v = verifyTailored(store().loadProfile(), loadCv(args[0]));
      console.log(v.ok ? "No invented facts found." : "Found claims that are not in your master profile:");
      v.findings.forEach((f) => console.log(`  ${ICON[f.severity]} ${f.path.padEnd(28)} ${f.message}`));
      process.exitCode = v.ok ? 0 : 1;
      break;
    }

    case "render": {
      const cv = loadCv(args[0]);
      const out = resolve(values.out ?? (args[0] ? args[0].replace(/\.json$/i, "") + ".pdf" : store().outPath("master", "pdf")));
      writeFileSync(out, renderPdf(cv, { paper: values.letter ? "us-letter" : "a4" }));
      console.log(`Wrote ${out}`);
      if (values.md) {
        const md = out.replace(/\.pdf$/i, ".md");
        writeFileSync(md, renderMarkdown(cv), "utf8");
        console.log(`Wrote ${md}`);
      }
      break;
    }

    case "serve": {
      const { startServer } = await import("./mcp/server.js");
      await startServer(values.dir);
      break;
    }

    default:
      process.stdout.write(HELP);
      if (cmd && cmd !== "help" && !values.help) process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
