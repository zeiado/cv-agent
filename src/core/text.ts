import type { Resume } from "../schema/resume.js";

export const STOPWORDS = new Set(
  ("a an and are as at be been being but by can could did do does for from had has have having he her his i if in into is it its " +
    "me my of on or our ours she so than that the their them then there these they this those to too us was we were what when where which " +
    "while who whom why will with would you your yours about above after again against all also am any because before below between both " +
    "during each few further here how just more most no nor not now only other out over own same should some such through under until up " +
    "very within without etc per via across including well able strong excellent good great new using use used work working experience " +
    "years year role team teams candidate ideal plus must nice required requirements responsibilities preferred skills ability knowledge " +
    "understanding familiarity looking join help across ensure based within day like make making want").split(/\s+/),
);

/** Lower-case word tokens, keeping tech-ish characters (c++, c#, node.js, ci/cd). */
export function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9][a-z0-9+#./-]*[a-z0-9+#]|[a-z0-9]/g) ?? []).map((t) => t.replace(/[./-]+$/, ""));
}

export function contentTokens(text: string): string[] {
  return tokens(text).filter((t) => !STOPWORDS.has(t) && t.length > 1);
}

/** Light stemming so "led/leading", "built/builds" etc. still overlap a bit. */
export function stem(t: string): string {
  return t.replace(/(ing|ed|es|s)$/, "") || t;
}

/** Numbers / metrics as they appear in claims: 40%, $2.5m, 3x, 10k, 2019, 1,200. Normalised for comparison. */
export function metrics(text: string): string[] {
  // Unit suffix only when it ends the word, so "900ms" is 900 (not 900 million) and "2M" is 2m.
  const found = text.match(/[$€£]?\d[\d,.]*(?:%|\+|\s?(?:x|k|m|bn|b)(?![a-z]))?/gi) ?? [];
  return found
    .map((m) => m.toLowerCase().replace(/[\s,]/g, "").replace(/\.$/, ""))
    .filter((m) => m.length > 0 && !/^(1|2)$/.test(m)); // ignore trivial "1"/"2" (e.g. "2 teams" is fine to restate)
}

/** Tokens that look like proper nouns / technologies: capitalised mid-sentence, or containing +#. etc. */
export function entities(text: string): string[] {
  const out = new Set<string>();
  const words = text.split(/\s+/);
  words.forEach((raw, i) => {
    const w = raw.replace(/^[("'“]+|[)"'”,;:.!?]+$/g, "");
    if (!w || w.length < 2) return;
    const techy = /[+#]|\.[a-z]/i.test(w) || /[a-z][A-Z]/.test(w) || /^[A-Z0-9]{2,}$/.test(w);
    const capitalisedMid = i > 0 && /^[A-Z][a-z]/.test(w) && !/[.!?:]$/.test(words[i - 1] ?? "");
    if (techy || capitalisedMid) out.add(w.toLowerCase());
  });
  return [...out];
}

export interface CorpusEntry {
  path: string;
  text: string;
}

/** Every fact-bearing string in a resume, with its JSON path. */
export function corpus(r: Resume): CorpusEntry[] {
  const out: CorpusEntry[] = [];
  const push = (path: string, text?: string) => text && out.push({ path, text });
  push("basics.label", r.basics.label);
  push("basics.summary", r.basics.summary);
  const sections = ["work", "volunteer", "projects", "education", "awards", "certificates"] as const;
  for (const s of sections) {
    (r[s] as Record<string, unknown>[] | undefined)?.forEach((e, i) => {
      for (const [k, v] of Object.entries(e)) {
        if (typeof v === "string") push(`${s}[${i}].${k}`, v);
        else if (Array.isArray(v)) v.forEach((x, j) => typeof x === "string" && push(`${s}[${i}].${k}[${j}]`, x));
      }
    });
  }
  r.skills?.forEach((s, i) => {
    push(`skills[${i}].name`, s.name);
    s.keywords?.forEach((k, j) => push(`skills[${i}].keywords[${j}]`, k));
  });
  r.languages?.forEach((l, i) => push(`languages[${i}].language`, l.language));
  return out;
}

export function corpusText(r: Resume): string {
  return corpus(r).map((c) => c.text).join("\n");
}

export function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "cv";
}
