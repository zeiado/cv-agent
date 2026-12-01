import { Resume, type Resume as ResumeT } from "../schema/resume.js";
import { analyzeJob, isKnownSkill } from "./keywords.js";
import type { EvidenceEntry, Store } from "./store.js";

export interface JobInput {
  name: string;
  description: string;
}

export interface Gap {
  term: string;
  /** Jobs that ask for it. */
  jobs: string[];
  leverage: "high" | "medium" | "low";
  weight: number;
}

export interface GapPlan {
  jobs: { name: string; matchScore: number; matched: string[] }[];
  gaps: Gap[];
}

/**
 * Missing skills across one or more job descriptions, de-duplicated and ranked by how many applications
 * each gap affects. Ask about high-leverage gaps first: one honest answer can help several applications.
 */
export function planGaps(jobs: JobInput[], profile: ResumeT): GapPlan {
  const byTerm = new Map<string, Gap>();
  const perJob = jobs.map((j) => {
    const a = analyzeJob(j.description, profile);
    for (const k of a.keywords) {
      // Only real skills or strongly repeated requirements; skip incidental words ("platform", "design").
      if (k.inProfile || (!isKnownSkill(k.term) && k.weight < 4)) continue;
      const g = byTerm.get(k.term) ?? { term: k.term, jobs: [], leverage: "low" as const, weight: 0 };
      g.jobs.push(j.name);
      g.weight += k.weight;
      byTerm.set(k.term, g);
    }
    return { name: j.name, matchScore: a.matchScore, matched: a.matched };
  });
  const gaps = [...byTerm.values()]
    .map((g) => ({ ...g, leverage: (g.jobs.length >= 3 ? "high" : g.jobs.length === 2 ? "medium" : "low") as Gap["leverage"] }))
    .sort((a, b) => b.jobs.length - a.jobs.length || b.weight - a.weight);
  return { jobs: perJob, gaps };
}

const SECTIONS = ["work", "projects", "volunteer", "education", "skills", "certificates", "awards", "languages"] as const;
type Section = (typeof SECTIONS)[number];
const ADDABLE_LISTS = ["highlights", "keywords", "courses"] as const;

/**
 * Add one fact the user explicitly confirmed. `target` is either a section ("projects") to append a new entry,
 * or a list inside an entry ("work[0].highlights", "skills[1].keywords") to append a string.
 */
export function addConfirmedFact(store: Store, target: string, value: unknown, confirmation: string) {
  if (!confirmation.trim()) throw new Error("Quote the user's confirmation. Facts are only added after the user says they are true.");
  const profile = store.loadProfile() as Record<string, unknown>;
  let path: string;

  const listMatch = target.match(/^(\w+)\[(\d+)\]\.(\w+)$/);
  if (listMatch) {
    const [, section, idx, list] = listMatch as unknown as [string, Section, string, (typeof ADDABLE_LISTS)[number]];
    if (!SECTIONS.includes(section) || !ADDABLE_LISTS.includes(list)) throw new Error(`Can't add to "${target}".`);
    if (typeof value !== "string" || !value.trim()) throw new Error(`"${target}" takes a single string.`);
    const entry = (profile[section] as Record<string, unknown>[] | undefined)?.[Number(idx)];
    if (!entry) throw new Error(`${section}[${idx}] does not exist in the profile.`);
    const arr = ((entry[list] as string[] | undefined) ??= []);
    arr.push(value.trim());
    path = `${target}[${arr.length - 1}]`;
  } else if ((SECTIONS as readonly string[]).includes(target)) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(`"${target}" takes one entry object.`);
    const arr = ((profile[target] as unknown[] | undefined) ??= []);
    arr.push(value);
    path = `${target}[${arr.length - 1}]`;
  } else {
    throw new Error(`Unknown target "${target}". Use a section (e.g. "projects") or a list (e.g. "work[0].highlights").`);
  }

  const parsed = Resume.safeParse(profile);
  if (!parsed.success) throw new Error(`That entry doesn't fit the profile schema: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  store.saveProfile(parsed.data);
  const entry: EvidenceEntry = { path, value, source: "user-confirmed", confirmation: confirmation.trim(), at: new Date().toISOString() };
  store.addEvidence(entry);
  return { added: path, value, profile: store.profilePath };
}
