import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { Resume } from "../schema/resume.js";
import { addConfirmedFact, planGaps } from "./gaps.js";
import { Store } from "./store.js";
import { verifyTailored } from "./verify.js";

const ex = (f: string) => readFileSync(fileURLToPath(new URL(`../../examples/${f}`, import.meta.url)), "utf8");
const master = Resume.parse(JSON.parse(ex("profile.json")));
const jobs = [
  { name: "backend", description: ex("job-backend.txt") },
  { name: "platform", description: ex("job-platform.txt") },
];

let dirs: string[] = [];
const freshStore = () => {
  const d = mkdtempSync(join(tmpdir(), "cv-agent-gaps-"));
  dirs.push(d);
  const s = new Store(d);
  s.saveProfile(structuredClone(master));
  return s;
};
afterEach(() => {
  dirs.forEach((d) => rmSync(d, { recursive: true, force: true }));
  dirs = [];
});

describe("planGaps", () => {
  it("ranks gaps shared by several jobs first and skips what the profile has", () => {
    const plan = planGaps(jobs, master);
    const terms = plan.gaps.map((g) => g.term);
    expect(plan.gaps[0]!.jobs).toEqual(["backend", "platform"]);
    expect(plan.gaps[0]!.leverage).toBe("medium");
    expect(terms).toEqual(expect.arrayContaining(["kubernetes", "terraform"]));
    expect(terms.indexOf("kubernetes")).toBeLessThan(terms.indexOf("terraform"));
    expect(terms).not.toContain("kafka");
    expect(terms).not.toContain("aws");
    expect(plan.jobs.map((j) => j.name)).toEqual(["backend", "platform"]);
  });
});

describe("addConfirmedFact", () => {
  it("requires the user's confirmation", () => {
    expect(() => addConfirmedFact(freshStore(), "work[0].highlights", "Ran Kubernetes", " ")).toThrow(/confirmation/);
  });

  it("appends a bullet, logs where it came from, and makes tailoring accept it", () => {
    const store = freshStore();
    const bullet = "Migrated the tracking services from Docker Compose to Kubernetes on AWS";
    const tailored = structuredClone(master);
    tailored.work![0]!.highlights = [bullet];
    expect(verifyTailored(store.loadProfile(), tailored).ok).toBe(false); // not in the profile yet

    const r = addConfirmedFact(store, "work[0].highlights", bullet, "yes, that's accurate");
    expect(r.added).toBe("work[0].highlights[4]");
    expect(store.loadEvidence()[0]).toMatchObject({ path: "work[0].highlights[4]", source: "user-confirmed", confirmation: "yes, that's accurate" });
    expect(verifyTailored(store.loadProfile(), tailored).ok).toBe(true);
  });

  it("adds whole entries to a section and validates them", () => {
    const store = freshStore();
    const r = addConfirmedFact(store, "certificates", { name: "CKA: Certified Kubernetes Administrator", date: "2024-05" }, "yes");
    expect(r.added).toBe("certificates[0]");
    expect(() => addConfirmedFact(store, "projects", { description: "no name" }, "yes")).toThrow(/schema/);
    expect(() => addConfirmedFact(store, "work[9].highlights", "x", "yes")).toThrow(/does not exist/);
    expect(() => addConfirmedFact(store, "basics.name", "x", "yes")).toThrow(/Unknown target/);
  });
});
