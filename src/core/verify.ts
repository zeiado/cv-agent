import type { Resume } from "../schema/resume.js";
import { contentTokens, corpus, entities, metrics, stem, type CorpusEntry } from "./text.js";

export interface Finding {
  severity: "error" | "warn";
  path: string;
  message: string;
  /** Closest master-profile source for a bullet, when one was found. */
  source?: { path: string; text: string; overlap: number };
}

export interface Verification {
  ok: boolean;
  findings: Finding[];
}

const norm = (s?: string) => (s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const MIN_OVERLAP = 0.35;

function overlap(claim: string, source: string): number {
  const c = new Set(contentTokens(claim).map(stem));
  if (!c.size) return 1;
  const s = new Set(contentTokens(source).map(stem));
  let hit = 0;
  for (const t of c) if (s.has(t)) hit++;
  return hit / c.size;
}

/**
 * The "no invented experience" guard. A tailored CV may select, reorder and reword what is in the
 * master profile. It may not add employers, titles, dates, numbers, technologies or skills that the
 * master profile does not contain anywhere.
 */
export function verifyTailored(master: Resume, tailored: Resume): Verification {
  const findings: Finding[] = [];
  const err = (path: string, message: string, source?: Finding["source"]) => findings.push({ severity: "error", path, message, source });
  const warn = (path: string, message: string, source?: Finding["source"]) => findings.push({ severity: "warn", path, message, source });

  const all = corpus(master);
  const allText = all.map((c) => c.text).join("\n").toLowerCase() + "\n" + norm(master.basics.name);
  const allMetrics = new Set(all.flatMap((c) => metrics(c.text)));
  const allWords = ` ${norm(allText)} `;
  const mentioned = (s: string) => allWords.includes(` ${norm(s)} `);

  /** Check one free-text claim against a pool of candidate sources. */
  const checkClaim = (path: string, text: string, pool: CorpusEntry[], requireTrace: boolean) => {
    for (const m of metrics(text)) if (!allMetrics.has(m)) err(path, `Number "${m}" does not appear anywhere in your master profile.`);
    for (const e of entities(text)) {
      if (!mentioned(e)) err(path, `"${e}" is not mentioned anywhere in your master profile.`);
    }
    if (!requireTrace) return;
    let best: Finding["source"];
    for (const c of pool.length ? pool : all) {
      const o = overlap(text, c.text);
      if (!best || o > best.overlap) best = { path: c.path, text: c.text, overlap: Math.round(o * 100) / 100 };
    }
    if (!best || best.overlap < MIN_OVERLAP)
      warn(path, "Can't trace this bullet to anything in your master profile. Confirm it is true or remove it.", best);
  };

  // Identity must not change.
  for (const k of ["name", "email", "phone"] as const) {
    const t = tailored.basics[k];
    const m = master.basics[k];
    if (t && norm(t) !== norm(m)) err(`basics.${k}`, `Changed from master profile ("${m ?? ""}" -> "${t}").`);
  }
  if (tailored.basics.label) checkClaim("basics.label", tailored.basics.label, [], false);
  if (tailored.basics.summary) checkClaim("basics.summary", tailored.basics.summary, [], false);

  const matchEntry = <T extends Record<string, unknown>>(list: T[] | undefined, key: keyof T, value: unknown) =>
    list?.findIndex((x) => norm(x[key] as string) === norm(value as string)) ?? -1;

  const sectionPool = (section: string, idx: number) => all.filter((c) => c.path.startsWith(`${section}[${idx}].`));

  const checkDated = (section: "work" | "volunteer" | "projects" | "education", key: string, label: string) => {
    const tList = tailored[section] as Record<string, unknown>[] | undefined;
    const mList = master[section] as Record<string, unknown>[] | undefined;
    tList?.forEach((t, i) => {
      const p = `${section}[${i}]`;
      const mi = matchEntry(mList, key, t[key]);
      if (mi < 0) return err(p, `${label} "${t[key]}" is not in your master profile.`);
      const m = mList![mi]!;
      for (const f of ["startDate", "endDate"]) if (t[f] && t[f] !== m[f]) err(`${p}.${f}`, `Date changed from "${m[f] ?? ""}" to "${t[f]}".`);
      for (const f of ["position", "studyType", "area", "institution"])
        if (t[f] && m[f] && norm(t[f] as string) !== norm(m[f] as string)) warn(`${p}.${f}`, `Changed from "${m[f]}" to "${t[f]}". Titles should match what you actually held.`);
      if (t.position && !m.position) err(`${p}.position`, `Title "${t.position}" is not in your master profile.`);
      const pool = sectionPool(section, mi);
      if (typeof t.summary === "string") checkClaim(`${p}.summary`, t.summary, pool, true);
      if (typeof t.description === "string") checkClaim(`${p}.description`, t.description, pool, true);
      (t.highlights as string[] | undefined)?.forEach((h, j) => checkClaim(`${p}.highlights[${j}]`, h, pool, true));
    });
  };
  checkDated("work", "name", "Employer");
  checkDated("volunteer", "organization", "Organisation");
  checkDated("projects", "name", "Project");
  checkDated("education", "institution", "Institution");

  // Skills: every keyword must be evidenced somewhere in the master profile.
  tailored.skills?.forEach((s, i) => {
    for (const [j, k] of [s.name, ...(s.keywords ?? [])].entries()) {
      const path = j === 0 ? `skills[${i}].name` : `skills[${i}].keywords[${j - 1}]`;
      if (j === 0 && master.skills?.some((m) => norm(m.name) === norm(k))) continue;
      if (j === 0) continue; // skill group names ("Backend", "Tools") are labels, not claims
      if (!mentioned(k)) err(path, `Skill "${k}" is not evidenced anywhere in your master profile.`);
    }
  });

  for (const [section, key] of [["certificates", "name"], ["awards", "title"], ["languages", "language"]] as const) {
    (tailored[section] as Record<string, unknown>[] | undefined)?.forEach((t, i) => {
      if (matchEntry(master[section] as Record<string, unknown>[] | undefined, key, t[key]) < 0)
        err(`${section}[${i}]`, `"${t[key]}" is not in your master profile.`);
    });
  }

  return { ok: !findings.some((f) => f.severity === "error"), findings };
}

const DATE_KEY = /(^|\.)(startDate|endDate|date)$/;
const NAME_KEYS: Record<string, string> = {
  "work": "name", "volunteer": "organization", "projects": "name", "education": "institution",
  "certificates": "name", "awards": "title", "languages": "language",
};

/**
 * Import guard: when a profile is built from the user's existing CV file(s), everything in it must come from
 * that text. Numbers, names, technologies and skills must appear in the source; bullets should be near-verbatim;
 * years must match. Catches an agent "improving" the CV while converting it.
 */
export function verifyAgainstSource(profile: Resume, sourceText: string): Verification {
  const findings: Finding[] = [];
  const err = (path: string, message: string) => findings.push({ severity: "error", path, message });
  const warn = (path: string, message: string, source?: Finding["source"]) => findings.push({ severity: "warn", path, message, source });

  const words = ` ${norm(sourceText)} `;
  const mentioned = (s: string) => words.includes(` ${norm(s)} `);
  const srcMetrics = new Set(metrics(sourceText));
  const lines = sourceText.split(/\n+/).map((l) => l.trim()).filter((l) => l.length > 3);
  // Wrapped bullets: also consider each line joined with the next one.
  const candidates = lines.flatMap((l, i) => (lines[i + 1] ? [l, `${l} ${lines[i + 1]}`] : [l]));

  if (!mentioned(profile.basics.name)) err("basics.name", `"${profile.basics.name}" does not appear in your CV.`);

  for (const { path, text } of corpus(profile)) {
    if (DATE_KEY.test(path)) {
      const year = text.match(/^\d{4}/)?.[0];
      if (year && !words.includes(` ${year} `)) err(path, `Year ${year} does not appear in your CV.`);
      continue;
    }
    for (const m of metrics(text)) if (!srcMetrics.has(m)) err(path, `Number "${m}" does not appear in your CV.`);
    for (const e of entities(text)) if (!mentioned(e)) err(path, `"${e}" does not appear in your CV.`);

    const section = path.match(/^(\w+)\[\d+\]\.(\w+)/);
    if (section && NAME_KEYS[section[1]!] === section[2] && !mentioned(text))
      err(path, `"${text}" does not appear in your CV.`);
    else if (/\.position$|\.studyType$|\.area$/.test(path) && !mentioned(text))
      warn(path, `"${text}" is not written this way in your CV. Check it is accurate.`);
    else if (/^skills\[\d+\]\.keywords/.test(path) && !mentioned(text))
      err(path, `Skill "${text}" does not appear in your CV.`);
    else if (/\.(highlights\[\d+\]|summary|description)$/.test(path) || /highlights\[\d+\]$/.test(path)) {
      let best: Finding["source"];
      for (const c of candidates) {
        const o = overlap(text, c);
        if (!best || o > best.overlap) best = { path: "source", text: c, overlap: Math.round(o * 100) / 100 };
      }
      if (!best || best.overlap < 0.5)
        warn(path, "Doesn't closely match any line in your CV. Keep the original wording unless the user rewrote it.", best);
    }
  }
  return { ok: !findings.some((f) => f.severity === "error"), findings };
}
