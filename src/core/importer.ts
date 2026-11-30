import type { ReviewItem } from "../schema/resume.js";
import { extractAll, joinDocs } from "./extract.js";
import { lint } from "./lint.js";
import { Store, parseImport } from "./store.js";
import { verifyAgainstSource, type Finding } from "./verify.js";

export interface ImportOptions {
  /** Original CV file(s) the profile was converted from. Enables the source check. */
  sourceFiles?: string[];
  overwrite?: boolean;
  /** Save even if the source check finds claims not in the CV (only after the user confirmed them). */
  allowUnsourced?: boolean;
}

export type ImportOutcome =
  | { saved: false; reason: string; findings?: Finding[] }
  | { saved: string; needsConfirmation: ReviewItem[]; sourceCheck?: Finding[]; lint: ReturnType<typeof lint> };

export async function importProfile(store: Store, text: string, opts: ImportOptions = {}): Promise<ImportOutcome> {
  if (store.hasProfile() && !opts.overwrite)
    return { saved: false, reason: "A profile already exists. Ask the user before replacing it (overwrite), or edit it with update_profile." };

  const { profile, review } = parseImport(text);
  let sourceCheck: Finding[] | undefined;

  if (opts.sourceFiles?.length) {
    const source = joinDocs(await extractAll(opts.sourceFiles));
    const v = verifyAgainstSource(profile, source);
    sourceCheck = v.findings;
    if (!v.ok && !opts.allowUnsourced)
      return {
        saved: false,
        reason:
          "The profile contains things that are not in the CV file(s). Remove them, or if the user confirms they are true, " +
          "call again with allowUnsourced: true.",
        findings: v.findings,
      };
    // Bullets that drifted from the original wording go on the confirmation list.
    for (const f of v.findings)
      if (f.severity === "warn" && !review.some((r) => r.path === f.path))
        review.push({ path: f.path, confidence: "inferred", note: f.message });
  }

  store.saveProfile(profile);
  store.saveReview(review);
  return { saved: store.profilePath, needsConfirmation: review, sourceCheck, lint: lint(profile) };
}
