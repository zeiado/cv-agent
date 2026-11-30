import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { Resume } from "../schema/resume.js";
import { extractText, joinDocs, extractAll } from "./extract.js";
import { importProfile } from "./importer.js";
import { Store } from "./store.js";
import { verifyAgainstSource } from "./verify.js";

const ex = (f: string) => fileURLToPath(new URL(`../../examples/${f}`, import.meta.url));
const profileJson = readFileSync(ex("profile.json"), "utf8");
const master = Resume.parse(JSON.parse(profileJson));
const clone = (): Resume => structuredClone(master);

let dirs: string[] = [];
const tmpStore = () => {
  const d = mkdtempSync(join(tmpdir(), "cv-agent-test-"));
  dirs.push(d);
  return new Store(d);
};
afterEach(() => {
  dirs.forEach((d) => rmSync(d, { recursive: true, force: true }));
  dirs = [];
});

describe("extractText", () => {
  it("reads a text-based PDF", async () => {
    const { text } = await extractText(ex("sample-cv.pdf"));
    expect(text).toContain("Alex Rivera");
    expect(text).toContain("cutting p95 latency from 900ms to 180ms");
  });
  it("reads a DOCX", async () => {
    const { text } = await extractText(ex("sample-cv.docx"));
    expect(text).toContain("Parcelly");
    expect(text).toContain("$40M monthly volume");
  });
  it("rejects unsupported and legacy formats with a helpful message", async () => {
    await expect(extractText("old-cv.doc")).rejects.toThrow(/Save it as \.docx/);
    await expect(extractText(ex("profile.json"))).rejects.toThrow(/unsupported/);
  });
});

describe("verifyAgainstSource", () => {
  it("accepts a faithful conversion", async () => {
    const src = joinDocs(await extractAll([ex("sample-cv.pdf")]));
    const v = verifyAgainstSource(master, src);
    expect(v.findings.filter((f) => f.severity === "error")).toEqual([]);
    expect(v.ok).toBe(true);
  });

  it("catches an agent 'improving' the CV during conversion", async () => {
    const src = joinDocs(await extractAll([ex("sample-cv.pdf")]));
    const p = clone();
    p.work![0]!.highlights![0] = "Redesigned the tracking API, cutting p95 latency by 80% and saving $200k a year";
    p.work![0]!.startDate = "2022-03";
    p.skills![2]!.keywords!.push("Kubernetes");
    p.work![1]!.position = "Senior Software Engineer";
    const msgs = verifyAgainstSource(p, src).findings.map((f) => `${f.severity}:${f.message}`).join("\n");
    expect(msgs).toMatch(/error:Number "80%"/);
    expect(msgs).toMatch(/error:Number "\$200k"/);
    expect(msgs).toMatch(/error:Year 2022/);
    expect(msgs).toMatch(/error:Skill "Kubernetes"/);
    expect(msgs).toMatch(/warn:"Senior Software Engineer"/);
  });

  it("catches an invented employer", async () => {
    const src = joinDocs(await extractAll([ex("sample-cv.docx")]));
    const p = clone();
    p.work!.push({ name: "Stripe", position: "Engineer", startDate: "2020-01" });
    expect(verifyAgainstSource(p, src).findings.some((f) => /"Stripe"/.test(f.message))).toBe(true);
  });
});

describe("importProfile", () => {
  it("saves a faithful conversion checked against PDF + DOCX", async () => {
    const r = await importProfile(tmpStore(), profileJson, { sourceFiles: [ex("sample-cv.pdf"), ex("sample-cv.docx")] });
    expect(r.saved).toBeTruthy();
  });

  it("refuses to save invented content unless explicitly allowed", async () => {
    const p = clone();
    p.work![0]!.highlights![0] = "Cut cloud costs by 45%";
    const store = tmpStore();
    const r = await importProfile(store, JSON.stringify(p), { sourceFiles: [ex("sample-cv.pdf")] });
    expect(r.saved).toBe(false);
    expect(store.hasProfile()).toBe(false);
    const forced = await importProfile(store, JSON.stringify(p), { sourceFiles: [ex("sample-cv.pdf")], allowUnsourced: true });
    expect(forced.saved).toBeTruthy();
  });

  it("will not overwrite an existing profile by accident", async () => {
    const store = tmpStore();
    await importProfile(store, profileJson);
    const r = await importProfile(store, profileJson);
    expect(r.saved).toBe(false);
  });
});
