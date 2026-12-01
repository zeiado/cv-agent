# Tailoring guide (for the agent)

A tailored CV is the master profile, **selected, ordered and phrased for one job**. The facts never change.
`tailor_cv` rejects new numbers, technologies, employers, titles, dates and skills. These rules cover the judgement
the checker can't make.

## Allowed: same fact, better fit

- **Select:** keep the roles, projects and bullets that matter for this job. Drop the rest. One page for under
  ~5 years of experience.
- **Order:** most relevant bullet first within each role; relevant projects above irrelevant jobs if that helps.
- **Use the job's words for the same thing:** if the job says "event streaming" and the bullet says "Kafka pipeline",
  "Kafka event-streaming pipeline" is fine. Only when it is genuinely the same thing.
- **Shift emphasis:** lead with the outcome the job cares about (reliability, cost, users, speed) when that outcome is
  already in the bullet.
- **Adjust detail:** name the technologies for technical roles; for non-technical roles, keep the outcome and drop
  the stack.
- **Headline and summary:** rewrite them for the role, built only from facts in the profile.

## Not allowed, even though some may pass the checker

- **Inflating scale or scope:** "3 stakeholders" → "3 organizational units"; "a team" → "the organization".
- **Upgrading your role:** helped → led, contributed → owned, supported → drove.
- **Relabelling adjacent experience** as the requested skill (Docker ≠ Kubernetes).
- **Implying a time span** you can't support ("years of experience with X").
- **Changing job titles**, even to "what it really was". Titles must match what you held. The summary can describe
  the work instead.

When the job needs something the profile doesn't have, don't stretch. Run the gap interview (`plan_gap_interview`)
and add only what the user confirms.
