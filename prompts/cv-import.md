Convert the CV text below into my professional profile: a single JSON object in the JSON Resume format shown at the
end. If there are several CVs, merge them into ONE profile (they are versions of the same person's CV).

Rules. Follow them strictly. The result is checked against the original text, and invented content is rejected:

1. **Copy, don't improve.** Keep the original wording of every bullet. Only fix obvious typos and remove first-person
   pronouns. Do not add numbers, technologies, outcomes or adjectives that are not in the text.
2. **Merge duplicates.** The same role in two CVs becomes one entry. Keep every distinct bullet; drop exact or
   near-exact repeats. If two versions disagree (dates, titles), use the most recent CV and list the conflict in
   `_review` with `"confidence": "unsure"`.
3. **Dates** as `YYYY-MM` when the month is given, otherwise `YYYY`. Leave `endDate` out for current roles
   ("Present", "Now", "Current").
4. **Skills:** only skills written in the CV. Group them sensibly (e.g. "Languages", "Backend", "Tools").
5. If a field is ambiguous (e.g. you can't tell the employer from the title), make your best reading and add it to
   `_review` with `"confidence": "inferred"` and a short note.
6. Put the most recent roles first.
7. After the JSON, list up to 10 **questions** that would most improve this CV: bullets with no measurable result,
   vague responsibilities, missing dates. These are for me to answer later. Do not answer them yourself.

Output format: one ```json code block, then the questions as a plain list. Nothing else.

```json
{
  "basics": {
    "name": "", "label": "", "email": "", "phone": "", "url": "", "summary": "",
    "location": { "city": "", "countryCode": "" },
    "profiles": [{ "network": "", "username": "", "url": "" }]
  },
  "work": [{ "name": "employer", "position": "", "location": "", "startDate": "", "endDate": "", "summary": "", "highlights": [""] }],
  "projects": [{ "name": "", "description": "", "url": "", "highlights": [""], "keywords": [""] }],
  "education": [{ "institution": "", "studyType": "", "area": "", "startDate": "", "endDate": "", "score": "" }],
  "skills": [{ "name": "", "keywords": [""] }],
  "certificates": [{ "name": "", "issuer": "", "date": "" }],
  "languages": [{ "language": "", "fluency": "" }],
  "volunteer": [{ "organization": "", "position": "", "startDate": "", "endDate": "", "highlights": [""] }],
  "awards": [{ "title": "", "awarder": "", "date": "" }],
  "_review": [{ "path": "work[1].startDate", "confidence": "unsure", "note": "2019 in one CV, 2020 in the other" }]
}
```

CV text:
