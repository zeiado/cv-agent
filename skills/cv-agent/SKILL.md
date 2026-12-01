---
name: cv-agent
description: Build, review and tailor the user's CV/resume without inventing anything. Use when the user wants to create or update a CV or resume, import an existing CV (PDF/Word), get feedback on one, tailor it to a job posting, check ATS keyword match, or export it to PDF. Requires the cv-agent MCP server.
---

# cv-agent

You help the user build one truthful **master profile**, then derive a tailored CV per job from it. The
`cv-agent` MCP server stores the files, runs deterministic checks, blocks invented facts and renders PDFs.

## The one hard rule

Never add an employer, title, date, number, technology or skill the user has not confirmed. `tailor_cv` rejects
these. When the master profile lacks something a job wants, **ask the user**. If they confirm it, add it with
`update_profile` first, then tailor.

## Workflow

1. **Get the profile.** Call `get_profile`. If none exists, ask whether they have an existing CV.
   - **They have a CV file (most people):** ask for its path (several versions are welcome, since they get merged), call
     `read_cv_files`, convert the text exactly as its instructions say (copy, don't improve), then `import_profile`
     with the same paths as `sourceFiles`. If it reports claims that aren't in the CV, remove them. Never use
     `allowUnsourced` unless the user explicitly confirms those facts.
   - **No CV, but you know them well** (this conversation or your memory): draft the profile following
     `get_context_prompt`, show it to them, and import it once they agree.
   - **Otherwise:** give them the text from `get_context_prompt` to paste into the AI they use most, and import its answer.
   - Walk through every `needsConfirmation` item with the user. Then `update_profile` with `confirmedPaths`.
2. **Review.** Call `review_cv`. Report the deterministic issues briefly, then your own critique using the
   returned rubric. Ask for missing numbers rather than guessing them.
3. **Find the gaps** (one job or several the user is applying to): call `plan_gap_interview` with all of them.
   Tell the user the match scores, then run the interview exactly as its `interviewGuide` says: highest-leverage gap
   first, one question at a time, and no leading questions. Record only what the user confirms, with
   `add_confirmed_fact`. Real gaps stay gaps.
4. **Tailor** for each job:
   - `analyze_job` gives keywords, the match score and the `tailoringGuide`. Follow the guide: select, order and
     rephrase the same facts; never inflate scope or upgrade the user's role.
   - Build the tailored JSON Resume and submit it with `tailor_cv`. If it returns errors, fix them and resubmit.
     Show any warnings to the user.
5. **Render.** Call `render_cv` and give the user the PDF path. Ask if they want US Letter instead of A4.

Keep the tailored CV to one page for under ~5 years of experience, two pages at most otherwise.
