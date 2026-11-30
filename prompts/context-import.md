# cv-agent: context-import prompt

Copy everything below the line and paste it into the AI you use most (ChatGPT, Claude, Gemini, ...), ideally one with
memory or a long chat history with you. Paste its answer into `cv-agent import -` (or give it to your agent, which will
call `import_profile`).

> **Privacy:** the answer may include things you told that AI in private. Read it before importing, and delete anything
> you would not put on a CV.

---

I'm building my CV with an open-source tool. Using **only what you actually know about me** from our conversations
and your memory of me, write my professional profile as a single JSON object in the JSON Resume format below.

Rules. Follow them strictly:

1. **Do not invent anything.** No made-up employers, titles, dates, numbers, technologies, degrees or achievements.
   If you don't know something, leave the field out. A short, true profile is far better than a long, padded one.
2. Numbers only if I told you them. Never estimate a metric ("improved performance by ~30%") I didn't give you.
3. For every item you **inferred** (pieced together, not stated by me) or are **unsure** about, add an entry to the
   `_review` array with its JSON path, `"confidence": "inferred"` or `"unsure"`, and a short note saying why.
   I will confirm these myself.
4. Write `highlights` as achievement bullets: start with a strong verb, say what I did and what changed because of it.
   No first person ("I", "my").
5. Dates as `YYYY-MM` (or `YYYY` if that's all you know). Leave `endDate` out for current roles.
6. Put the most recent roles first. Include side projects, open-source work, volunteering and certificates if you
   know about them. Projects often matter as much as jobs.
7. After the JSON, list up to 10 **questions** whose answers would most improve my CV (missing numbers, unclear
   dates, achievements you suspect but I never confirmed).

Output format: one ```json code block, then the questions as a plain list. Nothing else.

```json
{
  "basics": {
    "name": "", "label": "target job title / headline", "email": "", "phone": "", "url": "",
    "summary": "2-3 sentences positioning me professionally",
    "location": { "city": "", "countryCode": "" },
    "profiles": [{ "network": "GitHub", "username": "", "url": "" }]
  },
  "work": [{
    "name": "employer", "position": "", "location": "", "startDate": "YYYY-MM", "endDate": "YYYY-MM",
    "summary": "optional one line about the team/product",
    "highlights": ["achievement bullet", "achievement bullet"]
  }],
  "projects": [{ "name": "", "description": "", "url": "", "highlights": [""], "keywords": [""] }],
  "education": [{ "institution": "", "studyType": "BSc / MSc / ...", "area": "", "startDate": "", "endDate": "", "score": "" }],
  "skills": [{ "name": "group, e.g. Backend", "keywords": ["", ""] }],
  "certificates": [{ "name": "", "issuer": "", "date": "" }],
  "languages": [{ "language": "", "fluency": "" }],
  "volunteer": [{ "organization": "", "position": "", "startDate": "", "endDate": "", "highlights": [""] }],
  "_review": [{ "path": "work[0].highlights[1]", "confidence": "inferred", "note": "you mentioned this project but not your exact role" }]
}
```
