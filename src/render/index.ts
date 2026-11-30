import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeCompiler } from "@myriaddreamin/typst-ts-node-compiler";
import type { Resume } from "../schema/resume.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const TEMPLATES = ["classic"] as const;
export type Template = (typeof TEMPLATES)[number];

let compiler: NodeCompiler | undefined;

export function renderPdf(r: Resume, opts: { template?: Template; paper?: "a4" | "us-letter" } = {}): Buffer {
  const template = opts.template ?? "classic";
  const source = readFileSync(join(ROOT, "templates", `${template}.typ`), "utf8");
  compiler ??= NodeCompiler.create({ workspace: ROOT });
  const args = { mainFileContent: source, inputs: { data: JSON.stringify(r), paper: opts.paper ?? "a4" } };
  try {
    const result = compiler.compile(args);
    const doc = result.result;
    if (!doc) {
      const diags = result.takeError()?.shortDiagnostics ?? [];
      throw new Error(`Typst failed to compile the CV:\n${diags.map((d) => d.message ?? JSON.stringify(d)).join("\n")}`);
    }
    return compiler.pdf(doc);
  } finally {
    compiler.evictCache(10);
  }
}

const range = (e: { startDate?: string; endDate?: string }) =>
  e.startDate ? `${e.startDate} – ${e.endDate || "Present"}` : (e.endDate ?? "");

export function renderMarkdown(r: Resume): string {
  const b = r.basics;
  const out: string[] = [`# ${b.name}`];
  if (b.label) out.push(`**${b.label}**`);
  const contact = [b.email, b.phone, b.location?.city, b.url, ...(b.profiles ?? []).map((p) => p.url ?? p.username)].filter(Boolean);
  if (contact.length) out.push(contact.join(" · "));
  if (b.summary) out.push("", "## Summary", "", b.summary);
  if (r.work?.length) {
    out.push("", "## Experience");
    for (const w of r.work) {
      out.push("", `### ${w.position ? `${w.position}, ${w.name}` : w.name}`, `*${range(w)}${w.location ? ` · ${w.location}` : ""}*`);
      if (w.summary) out.push("", w.summary);
      if (w.highlights?.length) out.push("", ...w.highlights.map((h) => `- ${h}`));
    }
  }
  if (r.projects?.length) {
    out.push("", "## Projects");
    for (const p of r.projects) {
      out.push("", `### ${p.name}`);
      if (p.description) out.push("", p.description);
      if (p.highlights?.length) out.push("", ...p.highlights.map((h) => `- ${h}`));
    }
  }
  if (r.education?.length) {
    out.push("", "## Education");
    for (const e of r.education) out.push("", `**${e.institution}**, ${[e.studyType, e.area].filter(Boolean).join(", ")} *(${range(e)})*`);
  }
  if (r.skills?.length) out.push("", "## Skills", "", ...r.skills.map((s) => `- **${s.name}:** ${(s.keywords ?? []).join(", ")}`));
  if (r.certificates?.length) out.push("", "## Certifications", "", ...r.certificates.map((c) => `- ${[c.name, c.issuer, c.date].filter(Boolean).join(" — ")}`));
  if (r.languages?.length) out.push("", "## Languages", "", r.languages.map((l) => (l.fluency ? `${l.language} (${l.fluency})` : l.language)).join(", "));
  return out.join("\n") + "\n";
}
