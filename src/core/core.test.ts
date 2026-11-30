import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Resume } from "../schema/resume.js";
import { parseImport, extractJson } from "./store.js";
import { lint } from "./lint.js";
import { analyzeJob } from "./keywords.js";
import { verifyTailored } from "./verify.js";
import { entities, metrics } from "./text.js";

const master = Resume.parse(JSON.parse(readFileSync(new URL("../../examples/profile.json", import.meta.url), "utf8")));
const job = readFileSync(new URL("../../examples/job-backend.txt", import.meta.url), "utf8");
const clone = (): Resume => structuredClone(master);

describe("import", () => {
  it("extracts JSON from a chat answer with fences and chatter", () => {
    const text = 'Sure! Here you go:\n```json\n{"basics":{"name":"A"}}\n```\nQuestions:\n- What was {x}?';
    expect(extractJson(text)).toEqual({ basics: { name: "A" } });
  });

  it("splits _review out of the profile and drops 'known' items", () => {
    const { profile, review } = parseImport({
      basics: { name: "A" },
      _review: [
        { path: "basics.label", confidence: "inferred" },
        { path: "basics.name", confidence: "known" },
      ],
    });
    expect(profile).not.toHaveProperty("_review");
    expect(review.map((r) => r.path)).toEqual(["basics.label"]);
  });

  it("reports schema errors with paths", () => {
    expect(() => parseImport({ basics: {} })).toThrow(/basics\.name/);
  });
});

describe("text helpers", () => {
  it("finds metrics", () => {
    expect(metrics("cut p95 from 900ms to 180ms, saving $40M and 35% in 2023")).toEqual(
      expect.arrayContaining(["900", "180", "$40m", "35%", "2023"]),
    );
  });
  it("finds tech and proper-noun entities", () => {
    expect(entities("Built services in Node.js and Go on Kubernetes at Google")).toEqual(
      expect.arrayContaining(["node.js", "go", "kubernetes", "google"]),
    );
  });
});

describe("lint", () => {
  it("passes the example profile", () => {
    expect(lint(master).issues.filter((i) => i.severity !== "info")).toEqual([]);
  });
  it("flags weak verbs, missing email and bad dates", () => {
    const r = clone();
    delete r.basics.email;
    r.work![0]!.highlights = ["Responsible for the API and various backend tasks"];
    r.work![1]!.startDate = "Jan 2021";
    const rules = lint(r).issues.map((i) => i.rule);
    expect(rules).toEqual(expect.arrayContaining(["contact", "weak-verb", "date-format"]));
  });
});

describe("analyzeJob", () => {
  it("matches profile skills and surfaces real gaps", () => {
    const a = analyzeJob(job, master);
    expect(a.matched).toEqual(expect.arrayContaining(["node.js", "postgresql", "kafka", "aws"]));
    expect(a.missing).toEqual(expect.arrayContaining(["kubernetes"]));
    expect(a.missing).not.toContain("kafka");
    expect(a.matchScore).toBeGreaterThan(30);
    expect(a.requirementLines.length).toBeGreaterThan(2);
  });
});

describe("verifyTailored: the no-invention guard", () => {
  it("accepts a reworded, reordered, trimmed CV", () => {
    const t = clone();
    t.basics.label = "Backend Engineer, Logistics";
    t.work![0]!.highlights = [
      "Built a Kafka event pipeline processing 2M tracking updates per day",
      "Cut p95 latency of the shipment-tracking API from 900ms to 180ms by redesigning it in Node.js and PostgreSQL",
    ];
    t.work = [t.work![0]!];
    delete t.projects;
    const v = verifyTailored(master, t);
    expect(v.findings).toEqual([]);
    expect(v.ok).toBe(true);
  });

  it("rejects an invented metric", () => {
    const t = clone();
    t.work![0]!.highlights![0] = "Redesigned the shipment-tracking API in Node.js, cutting p95 latency by 70%";
    const v = verifyTailored(master, t);
    expect(v.ok).toBe(false);
    expect(v.findings[0]!.message).toMatch(/70%/);
  });

  it("rejects an invented technology", () => {
    const t = clone();
    t.work![0]!.highlights![2] = "Built a Kafka-based event pipeline on Kubernetes processing 2M tracking updates per day";
    expect(verifyTailored(master, t).findings.map((f) => f.message).join()).toMatch(/kubernetes/i);
  });

  it("rejects an invented employer, changed dates and unevidenced skills", () => {
    const t = clone();
    t.work!.push({ name: "Google", position: "SRE", startDate: "2020-01", highlights: [] });
    t.work![1]!.startDate = "2020-01";
    t.skills![0]!.keywords!.push("Go");
    const msgs = verifyTailored(master, t).findings.map((f) => f.message).join("\n");
    expect(msgs).toMatch(/Employer "Google"/);
    expect(msgs).toMatch(/Date changed/);
    expect(msgs).toMatch(/Skill "Go"/);
  });

  it("warns when a bullet can't be traced to the profile", () => {
    const t = clone();
    t.work![1]!.highlights = ["Drove adoption of trunk-based development and feature flags across the organisation"];
    const v = verifyTailored(master, t);
    expect(v.findings.some((f) => f.severity === "warn" && /trace/.test(f.message))).toBe(true);
  });
});
