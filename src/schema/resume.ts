import { z } from "zod";

/**
 * A pragmatic subset of the JSON Resume schema (https://jsonresume.org/schema).
 * Objects are "loose" so unknown JSON Resume fields survive a round trip.
 */
const str = z.string().trim();
const date = str.describe("ISO-ish date: YYYY, YYYY-MM or YYYY-MM-DD; empty endDate means present");

export const Profile = z.looseObject({ network: str.optional(), username: str.optional(), url: str.optional() });

export const Basics = z.looseObject({
  name: str.min(1),
  label: str.optional(),
  email: str.optional(),
  phone: str.optional(),
  url: str.optional(),
  summary: str.optional(),
  location: z
    .looseObject({ city: str.optional(), region: str.optional(), countryCode: str.optional() })
    .optional(),
  profiles: z.array(Profile).optional(),
});

export const Work = z.looseObject({
  name: str.min(1).describe("Employer / organisation"),
  position: str.optional(),
  url: str.optional(),
  location: str.optional(),
  startDate: date.optional(),
  endDate: date.optional(),
  summary: str.optional(),
  highlights: z.array(str).optional(),
});

export const Education = z.looseObject({
  institution: str.min(1),
  area: str.optional(),
  studyType: str.optional(),
  startDate: date.optional(),
  endDate: date.optional(),
  score: str.optional(),
  courses: z.array(str).optional(),
});

export const Project = z.looseObject({
  name: str.min(1),
  description: str.optional(),
  url: str.optional(),
  startDate: date.optional(),
  endDate: date.optional(),
  highlights: z.array(str).optional(),
  keywords: z.array(str).optional(),
});

export const Skill = z.looseObject({ name: str.min(1), level: str.optional(), keywords: z.array(str).optional() });
export const Language = z.looseObject({ language: str.min(1), fluency: str.optional() });
export const Certificate = z.looseObject({ name: str.min(1), issuer: str.optional(), date: date.optional(), url: str.optional() });
export const Award = z.looseObject({ title: str.min(1), awarder: str.optional(), date: date.optional(), summary: str.optional() });
export const Volunteer = z.looseObject({
  organization: str.min(1),
  position: str.optional(),
  startDate: date.optional(),
  endDate: date.optional(),
  summary: str.optional(),
  highlights: z.array(str).optional(),
});

export const Resume = z.looseObject({
  basics: Basics,
  work: z.array(Work).optional(),
  volunteer: z.array(Volunteer).optional(),
  education: z.array(Education).optional(),
  projects: z.array(Project).optional(),
  skills: z.array(Skill).optional(),
  languages: z.array(Language).optional(),
  certificates: z.array(Certificate).optional(),
  awards: z.array(Award).optional(),
});
export type Resume = z.infer<typeof Resume>;

/** Items the source AI was not sure about. Kept outside the resume so profile.json stays valid JSON Resume. */
export const ReviewItem = z.object({
  path: str.describe('JSON path into the resume, e.g. "work[0].highlights[2]"'),
  confidence: z.enum(["known", "inferred", "unsure"]),
  note: str.optional(),
});
export type ReviewItem = z.infer<typeof ReviewItem>;

/** What the context-import prompt asks the user's AI to produce. */
export const ImportPayload = Resume.extend({ _review: z.array(ReviewItem).optional() });
