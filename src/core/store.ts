import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { ImportPayload, Resume, ReviewItem } from "../schema/resume.js";
import { slug } from "./text.js";

/** Where profiles live. Override with --dir or CV_AGENT_HOME. */
export function dataDir(override?: string): string {
  const dir = override ?? process.env.CV_AGENT_HOME ?? join(homedir(), ".cv-agent");
  mkdirSync(join(dir, "tailored"), { recursive: true });
  mkdirSync(join(dir, "out"), { recursive: true });
  return dir;
}

const readJson = (p: string) => JSON.parse(readFileSync(p, "utf8"));
const writeJson = (p: string, v: unknown) => writeFileSync(p, JSON.stringify(v, null, 2) + "\n", "utf8");

/** Pull the first JSON object out of text an AI chat returned (handles ```json fences and chatter). */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced?.[1] ?? text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON object found in the pasted text.");
  return JSON.parse(body.slice(start, end + 1));
}

export interface ImportResult {
  profile: Resume;
  review: ReviewItem[];
}

export function parseImport(raw: string | unknown): ImportResult {
  const data = typeof raw === "string" ? extractJson(raw) : raw;
  const parsed = ImportPayload.safeParse(data);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("\n");
    throw new Error(`Profile does not match the schema:\n${msg}`);
  }
  const { _review = [], ...profile } = parsed.data;
  return { profile: profile as Resume, review: _review.filter((r) => r.confidence !== "known") };
}

export interface EvidenceEntry {
  path: string;
  value: unknown;
  source: "user-confirmed";
  /** The user's own words confirming the fact. */
  confirmation: string;
  at: string;
}

export class Store {
  readonly dir: string;
  constructor(dir?: string) {
    this.dir = dataDir(dir);
  }
  get profilePath() { return join(this.dir, "profile.json"); }
  get reviewPath() { return join(this.dir, "profile.review.json"); }

  hasProfile() { return existsSync(this.profilePath); }

  loadProfile(): Resume {
    if (!this.hasProfile()) throw new Error(`No profile yet at ${this.profilePath}. Import one first.`);
    return Resume.parse(readJson(this.profilePath));
  }
  saveProfile(p: Resume) { writeJson(this.profilePath, Resume.parse(p)); }

  loadReview(): ReviewItem[] { return existsSync(this.reviewPath) ? readJson(this.reviewPath) : []; }
  saveReview(items: ReviewItem[]) { writeJson(this.reviewPath, items); }

  /** Append-only log of facts the user confirmed in conversation (where each addition came from). */
  get evidencePath() { return join(this.dir, "profile.evidence.json"); }
  loadEvidence(): EvidenceEntry[] { return existsSync(this.evidencePath) ? readJson(this.evidencePath) : []; }
  addEvidence(e: EvidenceEntry) { writeJson(this.evidencePath, [...this.loadEvidence(), e]); }

  saveTailored(name: string, r: Resume): string {
    const p = join(this.dir, "tailored", `${slug(name)}.json`);
    writeJson(p, Resume.parse(r));
    return p;
  }
  loadTailored(name: string): Resume { return Resume.parse(readJson(join(this.dir, "tailored", `${slug(name)}.json`))); }
  listTailored(): string[] { return readdirSync(join(this.dir, "tailored")).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)); }
  outPath(name: string, ext: string) { return join(this.dir, "out", `${slug(name)}.${ext}`); }
}
