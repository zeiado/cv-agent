#!/usr/bin/env node
// Builds per-platform Claude Desktop bundles (.mcpb) into build/.
// Each bundle carries only its own native Typst binary (~50 MB each), so we don't ship 200 MB to everyone.
//
//   node scripts/build-mcpb.mjs                 # all targets, staging only
//   node scripts/build-mcpb.mjs --pack          # also zip each target with `mcpb pack` (used in CI)
//   node scripts/build-mcpb.mjs --target windows-x64
import { execSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, readdirSync, renameSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const BUILD = join(ROOT, "build");
const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
const typstVersion = JSON.parse(
  readFileSync(join(ROOT, "node_modules/@myriaddreamin/typst-ts-node-compiler/package.json"), "utf8"),
).version;

export const TARGETS = {
  "windows-x64": { platform: "win32", native: "typst-ts-node-compiler-win32-x64-msvc" },
  "macos-arm64": { platform: "darwin", native: "typst-ts-node-compiler-darwin-arm64" },
  "macos-x64": { platform: "darwin", native: "typst-ts-node-compiler-darwin-x64" },
  "linux-x64": { platform: "linux", native: "typst-ts-node-compiler-linux-x64-gnu" },
};

const args = process.argv.slice(2);
const pack = args.includes("--pack");
const only = args.includes("--target") ? [args[args.indexOf("--target") + 1]] : Object.keys(TARGETS);

const run = (cmd, cwd = ROOT) => execSync(cmd, { cwd, stdio: ["ignore", "inherit", "inherit"] });

function manifest(platform) {
  return {
    manifest_version: "0.3",
    name: "cv-agent",
    display_name: "cv-agent: honest CV builder",
    version: pkg.version,
    description: "Build, review and tailor your CV inside Claude, without inventing experience.",
    long_description:
      "cv-agent keeps one truthful master profile of your career and lets Claude review it, match it to job " +
      "descriptions and tailor it per application. Every tailored CV is checked against your profile: invented " +
      "numbers, employers, titles, dates, technologies and skills are rejected. Renders ATS-safe PDFs locally. " +
      "Your data never leaves your computer.",
    author: { name: "zeiado", url: "https://github.com/zeiado" },
    homepage: pkg.homepage,
    repository: { type: "git", url: "https://github.com/zeiado/cv-agent" },
    support: pkg.bugs.url,
    license: pkg.license,
    keywords: ["cv", "resume", "ats", "job", "career"],
    icon: "icon.png",
    server: {
      type: "node",
      entry_point: "dist/cli.js",
      mcp_config: {
        command: "node",
        args: ["${__dirname}/dist/cli.js", "serve", "--dir", "${user_config.data_dir}"],
        env: {},
      },
    },
    user_config: {
      data_dir: {
        type: "directory",
        title: "CV data folder",
        description: "Where your master profile, tailored CVs and PDFs are saved.",
        required: false,
        default: "${HOME}/cv-agent",
      },
    },
    tools: [
      { name: "read_cv_files", description: "Read your existing CV files (PDF, DOCX, TXT, MD)" },
      { name: "get_context_prompt", description: "Prompt for exporting your profile from another AI" },
      { name: "import_profile", description: "Save your master profile, checked against your original CV" },
      { name: "get_profile", description: "Read your master profile" },
      { name: "update_profile", description: "Edit your master profile" },
      { name: "review_cv", description: "Check a CV and return a review rubric" },
      { name: "analyze_job", description: "Keyword match and gaps for a job description" },
      { name: "plan_gap_interview", description: "Find gaps across your target jobs and plan an honest interview" },
      { name: "add_confirmed_fact", description: "Add a fact you confirmed to your profile" },
      { name: "tailor_cv", description: "Save a tailored CV, only if it invents nothing" },
      { name: "render_cv", description: "Render an ATS-safe PDF and Markdown" },
      { name: "list_tailored", description: "List saved tailored CVs" },
    ],
    compatibility: { platforms: [platform], runtimes: { node: ">=22.0.0" } },
  };
}

rmSync(BUILD, { recursive: true, force: true });
mkdirSync(BUILD, { recursive: true });
const tarballs = join(BUILD, ".tarballs");
mkdirSync(tarballs);

for (const name of only) {
  const t = TARGETS[name];
  if (!t) throw new Error(`Unknown target ${name}. Known: ${Object.keys(TARGETS).join(", ")}`);
  const stage = join(BUILD, `cv-agent-${name}`);
  console.log(`\n== ${name} ==`);
  mkdirSync(stage);
  for (const f of ["dist", "prompts", "templates", "package.json", "package-lock.json", "LICENSE", "README.md"])
    cpSync(join(ROOT, f), join(stage, f), { recursive: true });
  cpSync(join(ROOT, "docs/icon.png"), join(stage, "icon.png"));
  writeFileSync(join(stage, "manifest.json"), JSON.stringify(manifest(t.platform), null, 2) + "\n");

  // Production deps without any native optional packages, then add exactly this platform's binary.
  run("npm ci --omit=dev --omit=optional --ignore-scripts --no-audit --no-fund", stage);
  run(`npm pack @myriaddreamin/${t.native}@${typstVersion} --pack-destination "${tarballs}" --silent`);
  const tgz = readdirSync(tarballs).find((f) => f.includes(t.native));
  const dest = join(stage, "node_modules/@myriaddreamin", t.native);
  mkdirSync(dest, { recursive: true });
  // Relative paths: GNU tar on Windows reads "D:\..." as a remote host.
  run(`tar -xzf "${relative(dest, join(tarballs, tgz))}" --strip-components=1`, dest);
  rmSync(join(stage, "package-lock.json"));

  if (pack) {
    run(`npx -y @anthropic-ai/mcpb validate "${join(stage, "manifest.json")}"`);
    run(`npx -y @anthropic-ai/mcpb pack "${stage}" "${join(BUILD, `cv-agent-${name}.mcpb`)}"`);
  }
}
rmSync(tarballs, { recursive: true, force: true });
console.log(`\nDone. Output in ${BUILD}`);
