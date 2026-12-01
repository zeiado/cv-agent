import type { Resume } from "../schema/resume.js";
import { STOPWORDS, contentTokens, corpusText, stem, tokens } from "./text.js";

/** Common technologies and skills, matched case-insensitively. Multi-word terms use "-". */
const LEXICON = (
  "python java javascript typescript go golang rust c++ c# .net kotlin swift scala ruby php sql nosql matlab dart flutter " +
  "react angular vue svelte next.js node.js express django flask fastapi spring rails laravel graphql rest grpc html css tailwind " +
  "aws azure gcp docker kubernetes terraform ansible linux git ci/cd jenkins github-actions kafka rabbitmq redis postgresql postgres " +
  "mysql mongodb elasticsearch snowflake spark hadoop airflow dbt pandas numpy pytorch tensorflow scikit-learn llm nlp rag " +
  "machine-learning deep-learning computer-vision mlops microservices serverless agile scrum jira figma excel power-bi tableau " +
  "salesforce sap seo sem crm b2b saas etl api apis testing tdd unity unreal ios android security oauth devops sre observability " +
  "prometheus grafana leadership mentoring stakeholder communication"
).split(/\s+/);

/** True for well-known technologies/skills (as opposed to frequent words picked up from the job text). */
export const isKnownSkill = (term: string) => LEXICON.includes(term);

export interface KeywordHit {
  term: string;
  weight: number;
  inProfile: boolean;
}

export interface JobAnalysis {
  keywords: KeywordHit[];
  matched: string[];
  missing: string[];
  requirementLines: string[];
  matchScore: number;
}

const REQUIREMENT_RE =
  /\b(must|require|required|experience (with|in)|proficien|knowledge of|familiar|you have|you'll|degree|years)\b/i;

function countOccurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

/** Deterministic keyword extraction from a job description, matched against a resume. */
export function analyzeJob(jobText: string, r: Resume): JobAnalysis {
  const jdTokens = tokens(jobText);
  const jdJoined = " " + jdTokens.join(" ") + " ";
  const weights = new Map<string, number>();
  const bump = (t: string, w: number) => weights.set(t, (weights.get(t) ?? 0) + w);

  for (const term of LEXICON) {
    let n = countOccurrences(jdJoined, ` ${term} `);
    if (term.includes("-")) n += countOccurrences(jdJoined, ` ${term.replace(/-/g, " ")} `);
    if (n) bump(term, 2 + n);
  }

  // Frequent content words and bigrams not already covered by the lexicon.
  const counts = new Map<string, number>();
  for (const t of contentTokens(jobText)) if (!/^\d+$/.test(t)) counts.set(t, (counts.get(t) ?? 0) + 1);
  for (let i = 0; i < jdTokens.length - 1; i++) {
    const a = jdTokens[i]!;
    const b = jdTokens[i + 1]!;
    if (STOPWORDS.has(a) || STOPWORDS.has(b) || a.length < 3 || b.length < 3) continue;
    const bg = `${a}-${b}`;
    counts.set(bg, (counts.get(bg) ?? 0) + 1);
  }
  for (const [t, n] of counts) if (n >= 2 && !weights.has(t)) bump(t, n);

  // Requirement-looking lines boost the terms they mention.
  const requirementLines = jobText
    .split(/\r?\n/)
    .map((l) => l.replace(/^[\s*•\-–·\d.)]+/, "").trim())
    .filter((l) => l.length > 15 && REQUIREMENT_RE.test(l));
  for (const line of requirementLines) {
    const lt = new Set(tokens(line));
    for (const t of weights.keys()) if (t.split("-").every((p) => lt.has(p))) bump(t, 1);
  }

  const profileText = corpusText(r).toLowerCase();
  const profileTokens = " " + tokens(profileText).join(" ") + " ";
  const profileStems = new Set(contentTokens(profileText).map(stem));
  const inProfile = (term: string) => {
    if (profileTokens.includes(` ${term} `) || profileTokens.includes(` ${term.replace(/-/g, " ")} `)) return true;
    return !LEXICON.includes(term) && term.split("-").every((p) => profileStems.has(stem(p)));
  };

  const keywords = [...weights.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 30)
    .map(([term, weight]) => ({ term, weight, inProfile: inProfile(term) }));
  const total = keywords.reduce((s, k) => s + k.weight, 0) || 1;
  const hit = keywords.filter((k) => k.inProfile).reduce((s, k) => s + k.weight, 0);
  return {
    keywords,
    matched: keywords.filter((k) => k.inProfile).map((k) => k.term),
    missing: keywords.filter((k) => !k.inProfile).map((k) => k.term),
    requirementLines: requirementLines.slice(0, 25),
    matchScore: Math.round((hit / total) * 100),
  };
}
