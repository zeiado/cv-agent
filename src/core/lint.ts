import type { Resume } from "../schema/resume.js";
import { metrics } from "./text.js";

export type Severity = "error" | "warn" | "info";
export interface Issue {
  severity: Severity;
  path: string;
  rule: string;
  message: string;
}

const WEAK_OPENERS = [
  "responsible for", "worked on", "helped", "assisted", "participated in", "involved in", "duties included",
  "tasked with", "in charge of", "was part of", "contributed to",
];
const DATE_RE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

/** Deterministic CV checks. The agent layers judgement on top using prompts/review-rubric.md. */
export function lint(r: Resume): { score: number; issues: Issue[]; stats: Record<string, number> } {
  const issues: Issue[] = [];
  const add = (severity: Severity, path: string, rule: string, message: string) =>
    issues.push({ severity, path, rule, message });

  const b = r.basics;
  if (!b.email) add("error", "basics.email", "contact", "No email address. Recruiters and ATS need one.");
  if (!b.phone) add("info", "basics.phone", "contact", "No phone number. Many recruiters still call first.");
  if (!b.label) add("info", "basics.label", "headline", 'Add a headline (e.g. "Backend Engineer") so the target role is obvious.');
  if (!b.summary) add("warn", "basics.summary", "summary", "No summary. Two or three lines that position you for the role help a lot.");
  else if (b.summary.split(/\s+/).length > 80) add("warn", "basics.summary", "summary", "Summary is over 80 words; keep it to 2-3 tight lines.");

  if (!r.work?.length && !r.projects?.length) add("error", "work", "content", "No work experience or projects.");

  let bullets = 0;
  let withMetric = 0;
  let words = 0;
  const seen = new Map<string, string>();

  const checkBullets = (section: string, list?: { highlights?: string[] }[]) =>
    list?.forEach((e, i) => {
      const hs = e.highlights ?? [];
      if (section === "work" && hs.length === 0) add("warn", `${section}[${i}].highlights`, "bullets", "Role has no achievement bullets.");
      if (hs.length > 6) add("warn", `${section}[${i}].highlights`, "bullets", `${hs.length} bullets; keep the 3-6 strongest per entry.`);
      hs.forEach((h, j) => {
        const p = `${section}[${i}].highlights[${j}]`;
        const lower = h.toLowerCase();
        bullets++;
        words += h.split(/\s+/).length;
        if (metrics(h).length) withMetric++;
        const weak = WEAK_OPENERS.find((w) => lower.startsWith(w));
        if (weak) add("warn", p, "weak-verb", `Starts with "${weak}". Lead with a strong action verb and the outcome.`);
        if (/\b(i|my|me)\b/i.test(h)) add("info", p, "pronoun", "Drop first-person pronouns in bullets.");
        if (h.length > 220) add("warn", p, "length", "Bullet is over 220 characters; split it or cut it down.");
        if (h.length < 25) add("info", p, "length", "Very short bullet; say what you did and what changed because of it.");
        if (EMOJI_RE.test(h)) add("warn", p, "ats-format", "Emoji/symbols can break ATS parsing.");
        const key = lower.replace(/[^a-z0-9]/g, "");
        if (seen.has(key)) add("warn", p, "duplicate", `Duplicate of ${seen.get(key)}.`);
        else seen.set(key, p);
      });
    });
  checkBullets("work", r.work);
  checkBullets("projects", r.projects);
  checkBullets("volunteer", r.volunteer);

  if (bullets >= 4 && withMetric / bullets < 0.3)
    add("warn", "work", "metrics", `Only ${withMetric}/${bullets} bullets have a number. Quantify impact where you honestly can.`);

  const datedSections = ["work", "education", "projects", "volunteer"] as const;
  for (const s of datedSections) {
    (r[s] as { startDate?: string; endDate?: string }[] | undefined)?.forEach((e, i) => {
      for (const k of ["startDate", "endDate"] as const) {
        const v = e[k];
        if (v && !DATE_RE.test(v)) add("warn", `${s}[${i}].${k}`, "date-format", `"${v}" is not YYYY-MM. Use one consistent date format.`);
      }
      if (s === "work" && !e.startDate) add("warn", `${s}[${i}].startDate`, "dates", "Missing start date.");
      if (e.startDate && e.endDate && e.endDate < e.startDate) add("error", `${s}[${i}]`, "dates", "End date is before start date.");
    });
  }
  r.work?.forEach((w, i) => {
    const prev = r.work![i - 1];
    if (prev?.startDate && w.startDate && w.startDate > prev.startDate)
      add("info", `work[${i}]`, "order", "Work is not in reverse-chronological order.");
  });

  if (!r.skills?.length) add("warn", "skills", "skills", "No skills section. ATS keyword matching relies on it.");
  if (!r.education?.length) add("info", "education", "education", "No education listed.");

  const totalWords = words + (b.summary?.split(/\s+/).length ?? 0);
  if (totalWords > 900) add("warn", "(document)", "length", `~${totalWords} words, probably over 2 pages. Cut older or weaker items.`);

  const penalty = issues.reduce((s, i) => s + (i.severity === "error" ? 15 : i.severity === "warn" ? 4 : 1), 0);
  return {
    score: Math.max(0, 100 - penalty),
    issues,
    stats: { bullets, bulletsWithMetric: withMetric, approxWords: totalWords },
  };
}
