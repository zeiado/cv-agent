import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { Resume } from "../schema/resume.js";
import { Store } from "../core/store.js";
import { importProfile } from "../core/importer.js";
import { extractAll, joinDocs } from "../core/extract.js";
import { lint } from "../core/lint.js";
import { analyzeJob } from "../core/keywords.js";
import { verifyTailored } from "../core/verify.js";
import { renderMarkdown, renderPdf, TEMPLATES } from "../render/index.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const readPrompt = (name: string) => readFileSync(join(ROOT, "prompts", name), "utf8");
const VERSION: string = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version;

const json = (v: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(v, null, 2) }] });
const fail = (e: unknown) => ({ isError: true, content: [{ type: "text" as const, text: e instanceof Error ? e.message : String(e) }] });
const safe = <A,>(fn: (a: A) => unknown) => async (a: A) => { try { return json(await fn(a)); } catch (e) { return fail(e); } };

export async function startServer(dir?: string) {
  const store = new Store(dir);
  const server = new McpServer(
    { name: "cv-agent", version: VERSION },
    {
      instructions:
        "cv-agent stores the user's master CV profile and produces tailored CVs. Workflow: build the profile (read_cv_files if the " +
        "user has an existing CV, otherwise get_context_prompt) -> " +
        "import_profile -> review_cv -> analyze_job -> tailor_cv -> render_cv. Never invent experience, numbers, " +
        "employers or skills; tailor_cv rejects them. If you already know the user well from this conversation or memory, " +
        "you may draft the profile yourself following get_context_prompt, but confirm uncertain items with the user.",
    },
  );

  server.registerTool(
    "get_context_prompt",
    {
      title: "Get context-import prompt",
      description: "Returns the prompt the user pastes into their main AI (ChatGPT, Claude, Gemini) to export a factual profile, or that you follow yourself if you already know the user.",
      inputSchema: {},
    },
    async () => ({ content: [{ type: "text", text: readPrompt("context-import.md") }] }),
  );

  server.registerTool(
    "read_cv_files",
    {
      title: "Read existing CV files",
      description:
        "Extract the text of the user's existing CV(s): PDF, DOCX, TXT or MD. Several files are fine (e.g. older versions); they get merged. " +
        "Returns the text plus conversion instructions. Convert it to a profile following the instructions exactly, then call " +
        "import_profile with the same paths as sourceFiles so the result is checked against the originals.",
      inputSchema: { paths: z.array(z.string()).min(1).describe("Absolute paths to the CV files") },
    },
    safe(async ({ paths }: { paths: string[] }) => {
      const docs = await extractAll(paths);
      return {
        files: docs.map((d) => ({ file: d.file, characters: d.text.length })),
        instructions: readPrompt("cv-import.md"),
        text: joinDocs(docs),
      };
    }),
  );

  server.registerTool(
    "import_profile",
    {
      title: "Import master profile",
      description:
        "Validate and save the master profile. Accepts JSON Resume text (optionally inside ```json fences, with a _review array). " +
        "If it was converted from CV files, pass them as sourceFiles: everything is checked against the original text and invented " +
        "content is rejected. Returns items to confirm with the user.",
      inputSchema: {
        text: z.string().describe("A JSON Resume object, optionally with a _review array"),
        sourceFiles: z.array(z.string()).optional().describe("The CV files this profile was converted from (same paths as read_cv_files)"),
        overwrite: z.boolean().default(false),
        allowUnsourced: z.boolean().default(false).describe("Only after the user confirmed the flagged claims are true"),
      },
    },
    safe(({ text, sourceFiles, overwrite, allowUnsourced }: { text: string; sourceFiles?: string[]; overwrite: boolean; allowUnsourced: boolean }) =>
      importProfile(store, text, { sourceFiles, overwrite, allowUnsourced }),
    ),
  );

  server.registerTool(
    "get_profile",
    { title: "Get master profile", description: "Read the saved master profile and any still-unconfirmed items.", inputSchema: {} },
    safe(() => ({ profile: store.loadProfile(), unconfirmed: store.loadReview() })),
  );

  server.registerTool(
    "update_profile",
    {
      title: "Update master profile",
      description: "Replace the master profile with an edited version (full JSON Resume object). Use after the user confirms or corrects facts. Pass the paths the user confirmed to clear them from the review list.",
      inputSchema: { profile: z.record(z.string(), z.unknown()), confirmedPaths: z.array(z.string()).default([]) },
    },
    safe(({ profile, confirmedPaths }: { profile: Record<string, unknown>; confirmedPaths: string[] }) => {
      const parsed = Resume.parse(profile);
      store.saveProfile(parsed);
      const remaining = store.loadReview().filter((r) => !confirmedPaths.includes(r.path));
      store.saveReview(remaining);
      return { saved: store.profilePath, unconfirmed: remaining, lint: lint(parsed) };
    }),
  );

  server.registerTool(
    "review_cv",
    {
      title: "Review CV",
      description: "Run deterministic checks (contact info, weak verbs, missing metrics, dates, length, ATS-hostile formatting) on the master profile or a tailored CV, and return a review rubric for your own qualitative critique.",
      inputSchema: { tailoredName: z.string().optional().describe("Review a saved tailored CV instead of the master profile") },
    },
    safe(({ tailoredName }: { tailoredName?: string }) => {
      const r = tailoredName ? store.loadTailored(tailoredName) : store.loadProfile();
      return { ...lint(r), rubric: readPrompt("review-rubric.md") };
    }),
  );

  server.registerTool(
    "analyze_job",
    {
      title: "Analyze job description",
      description: "Extract keywords and requirement lines from a job description and match them against the master profile. Returns a keyword match score, matched and missing terms. Missing terms are gaps, not things to add unless the user confirms they have them.",
      inputSchema: { jobDescription: z.string() },
    },
    safe(({ jobDescription }: { jobDescription: string }) => analyzeJob(jobDescription, store.loadProfile())),
  );

  server.registerTool(
    "tailor_cv",
    {
      title: "Save tailored CV",
      description:
        "Submit a tailored CV (full JSON Resume object) you derived from the master profile for one job. You may select, reorder and reword. " +
        "It is checked against the master profile: new employers, titles, dates, numbers, technologies or skills are rejected. " +
        "Saved only if there are no errors; warnings mean a bullet could not be traced and should be confirmed with the user.",
      inputSchema: { name: z.string().describe('Short name for this application, e.g. "acme-backend"'), cv: z.record(z.string(), z.unknown()) },
    },
    safe(({ name, cv }: { name: string; cv: Record<string, unknown> }) => {
      const tailored = Resume.parse(cv);
      const v = verifyTailored(store.loadProfile(), tailored);
      if (!v.ok) return { saved: false, ...v, hint: "Fix the errors (remove or restate using only facts from the master profile) and resubmit. If the user confirms a missing fact is true, add it to the master profile first with update_profile." };
      return { saved: store.saveTailored(name, tailored), ...v, lint: lint(tailored) };
    }),
  );

  server.registerTool(
    "render_cv",
    {
      title: "Render CV",
      description: "Render the master profile or a saved tailored CV to an ATS-friendly PDF and Markdown file. Returns the file paths.",
      inputSchema: {
        tailoredName: z.string().optional(),
        template: z.enum(TEMPLATES).default("classic"),
        paper: z.enum(["a4", "us-letter"]).default("a4"),
      },
    },
    safe(({ tailoredName, template, paper }: { tailoredName?: string; template: (typeof TEMPLATES)[number]; paper: "a4" | "us-letter" }) => {
      const name = tailoredName ?? "master";
      const r = tailoredName ? store.loadTailored(tailoredName) : store.loadProfile();
      const pdf = store.outPath(name, "pdf");
      const md = store.outPath(name, "md");
      writeFileSync(pdf, renderPdf(r, { template, paper }));
      writeFileSync(md, renderMarkdown(r), "utf8");
      return { pdf, markdown: md };
    }),
  );

  server.registerTool(
    "list_tailored",
    { title: "List tailored CVs", description: "List saved tailored CVs.", inputSchema: {} },
    safe(() => store.listTailored()),
  );

  await server.connect(new StdioServerTransport());
}
