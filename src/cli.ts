#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Resume } from "./schema/resume.js";
import { Store } from "./core/store.js";
import { importProfile } from "./core/importer.js";
import { extractAll, joinDocs } from "./core/extract.js";
import { lint, type Issue } from "./core/lint.js";
import { analyzeJob } from "./core/keywords.js";
import { planGaps } from "./core/gaps.js";
import { verifyTailored } from "./core/verify.js";
import { renderMarkdown, renderPdf } from "./render/index.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

const HELP = `cv-agent: agent-native CV builder, reviewer and tailor

Usage:
  cv-agent prompt                       Prompt for ChatGPT/Claude/Gemini to write your profile from memory
  cv-agent prompt --from-cv <cv.pdf>... Prompt + your existing CV text, ready to paste into any chatbot
  cv-agent extract <cv.pdf|docx>...     Print the plain text of existing CV files
  cv-agent import <file|-> [--source <cv.pdf>]... [--force]
                                        Save the AI's answer as your master profile. With --source it is
                                        checked against your original CV and invented content is rejected
  cv-agent lint [file]                  Review a CV (default: master profile)
  cv-agent match <job.txt> [file]       Keyword match against a job description
  cv-agent gaps <job.txt>...            Skills your target jobs want that your profile doesn't show,
                                        ranked by how many of the jobs ask for them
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
    "from-cv": { type: "boolean" },
    source: { type: "string", multiple: true },
    "allow-unsourced": { type: "boolean" },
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
      if (values["from-cv"]) {
        if (!args.length) throw new Error("Usage: cv-agent prompt --from-cv <cv.pdf> [more files...]");
        const text = joinDocs(await extractAll(args));
        process.stdout.write(readFileSync(join(ROOT, "prompts", "cv-import.md"), "utf8") + "\n" + text + "\n");
      } else process.stdout.write(readFileSync(join(ROOT, "prompts", "context-import.md"), "utf8"));
      break;

    case "extract":
      if (!args.length) throw new Error("Usage: cv-agent extract <cv.pdf|cv.docx> [more files...]");
      process.stdout.write(joinDocs(await extractAll(args)) + "\n");
      break;

    case "import": {
      if (!args[0]) throw new Error("Usage: cv-agent import <file|->");
      const r = await importProfile(store(), readInput(args[0]), {
        sourceFiles: values.source,
        overwrite: values.force,
        allowUnsourced: values["allow-unsourced"],
      });
      if (r.saved === false) {
        console.log(r.reason.replace("(overwrite)", "(--force)").replace("allowUnsourced: true", "--allow-unsourced"));
        r.findings?.forEach((f) => console.log(`  ${ICON[f.severity]} ${f.path.padEnd(28)} ${f.message}`));
        process.exitCode = 1;
        break;
      }
      console.log(`Saved master profile to ${r.saved}`);
      if (values.source?.length) {
        const errors = r.sourceCheck?.filter((f) => f.severity === "error").length ?? 0;
        console.log(errors ? `Saved with ${errors} claim(s) not in your CV (--allow-unsourced).` : "Checked against your CV: nothing invented.");
      }
      if (r.needsConfirmation.length) {
        console.log(`\n${r.needsConfirmation.length} item(s) to check before using the CV:`);
        r.needsConfirmation.forEach((x) => console.log(`  ? ${x.path.padEnd(28)} ${x.note ?? x.confidence}`));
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

    case "gaps": {
      if (!args.length) throw new Error("Usage: cv-agent gaps <job1.txt> [job2.txt ...]");
      const plan = planGaps(args.map((f) => ({ name: basename(f).replace(/\.\w+$/, ""), description: readInput(f) })), store().loadProfile());
      for (const j of plan.jobs) console.log(`  ${j.name.padEnd(24)} keyword match ${j.matchScore}%`);
      console.log(plan.gaps.length ? "\nGaps (ask yourself honestly: have I done this, or something close?):" : "\nNo skill gaps found.");
      for (const g of plan.gaps) console.log(`  ${g.leverage.toUpperCase().padEnd(7)} ${g.term.padEnd(20)} ${g.jobs.join(", ")}`);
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
