// Run: npx tsx scripts/check-domain-rank.ts
// Checks the Domains dropdown join/rank and the ?reuse= hand-off against fixture records (no network, no writes).
// The live menu starts with Compute / Silicon, then Robotics, Governance, Medicare, then the rest.
// Rank behavior that depends on a small fixed sample is still checked on that sample.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { DOMAIN_GROUPS } from "../src/lib/domains/groups";
import { rankDomainGroups, hrefFor, phiSuffix, type DomainGroup } from "../src/lib/domains/experience-rank";
import { chooseDurableSource } from "../src/lib/level4/reuse-handoff";
import { REUSE_SEQUENCE, measureActions, coldBaseline } from "../src/lib/level4/measured";
import type { ExperienceEntry } from "../src/lib/level4/experience-client";

const SEQ = REUSE_SEQUENCE as string[];
const e = measureActions(REUSE_SEQUENCE).e;
const cold = coldBaseline(SEQ.length);
const phi = Number((cold - e).toFixed(3));
const mk = (run: string, i: number, extra: Partial<ExperienceEntry> = {}): ExperienceEntry => ({
  run_id: run,
  iteration: i + 1,
  e: i === SEQ.length - 1 ? e : 0.5,
  verified_at: `2026-10-28T00:0${i}:00.000Z`,
  eligible: i === SEQ.length - 1,
  state: i === SEQ.length - 1 ? "COMPLETE" : "CONTINUE",
  y: SEQ[i],
  phi: i === SEQ.length - 1 ? phi : -0.1,
  tensor_distance: 0,
  ...extra,
});
const run = (id: string, extra: Partial<ExperienceEntry> = {}) => SEQ.map((_, i) => mk(id, i, extra));
const items = (g: ReturnType<typeof rankDomainGroups>) => g.flatMap((x) => x.items);
const find = (g: ReturnType<typeof rankDomainGroups>, label: string) => items(g).find((i) => i.label === label)!;

const siliconMenu = [
  { label: "Semiconductor / FPGA (Core)", href: "/" },
  { label: "Workload assessment · Discover", href: "/assess" },
  { label: "Characterize", href: "/journey/characterize" },
  { label: "Optimize", href: "/journey/optimize" },
  { label: "Prove", href: "/journey/prove" },
  { label: "Deploy or hand off", href: "/journey/deploy" },
  { label: "Offer", href: "/workbench/offer" },
  { label: "Pilot", href: "/workbench/pilot" },
  { label: "Acquisition agent", href: "/workbench/acquisition" },
  { label: "Computational Improvement Proof", href: "/workbench/compute-proof" },
  { label: "Reference Data Ledger", href: "/workbench/reference-ledger" },
  { label: "Capability & Evidence Standard", href: "/workbench/capability-standard" },
  { label: "Universal Improvement Engine", href: "/workbench/universal-improvement" },
];
const restoredHrefs = [
  "/workbench/robotics",
  "/workbench/robotics/benchmark",
  "/workbench/robotics/value",
  "/workbench/robotics/experiment",
  "/workbench/robotics/policies",
  "/workbench/autonomous",
  "/workbench/status",
  "/workbench/offer",
  "/workbench/pilot",
  "/workbench/journey",
  "/workbench/medicare",
  "/workbench/diagnostic",
  "/workbench/safety",
  "/workbench/global",
  "/workbench",
  "/workbench/marketplace",
  "/loop",
  "/workbench/loop",
  "/workbench/engine",
  "/workbench/opportunity",
  "/workbench/execute",
  "/workbench/review",
  "/workbench/convert",
  "/workbench/flywheel",
  "/workbench/home#guided-run",
  "/workbench/acquisition",
  "/workbench/proof",
  "/workbench/result",
  "/workbench/history",
  "/workbench/conditions",
  "/workbench/contract",
  "/workbench/evidence",
];

// 1. Live menu: Compute / Silicon first and unchanged, then Robotics, Governance, Medicare, then the rest.
const empty = rankDomainGroups(DOMAIN_GROUPS, []);
const liveLabels = empty.map((g) => g.label);
assert.deepEqual(liveLabels.slice(0, 4), [
  "Compute / Silicon",
  "Physical AI / Robotics",
  "Telematics / Governance",
  "Medicare intelligence",
]);
assert.ok(liveLabels.indexOf("Global Health Evidence") > 3);
assert.ok(liveLabels.indexOf("AI / Computational workloads") > liveLabels.indexOf("Global Health Evidence"));
assert.deepEqual(empty[0]!.items.map((i) => ({ label: i.label, href: i.href })), siliconMenu);
assert.deepEqual(empty.map((g) => g.items.map((i) => i.href)), DOMAIN_GROUPS.map((g) => g.items.map((i) => i.href)));
assert.ok(items(empty).every((i) => i.phi === null));
const liveLabelSet = new Set(DOMAIN_GROUPS.map((g) => g.label).concat(items(empty).map((i) => i.label)));
const liveHrefs = new Set(items(empty).map((i) => i.href));
for (const label of ["Physical AI / Robotics", "Telematics / Governance", "Medicare intelligence", "Global Health Evidence", "AI / Computational workloads"]) {
  assert.equal(liveLabelSet.has(label), true, label);
}
for (const href of restoredHrefs) assert.equal(liveHrefs.has(href), true, href);
for (const href of restoredHrefs) {
  const path = href.split("?")[0]!.split("#")[0]!;
  assert.equal(existsSync(join(__dirname, `../src/app${path}/page.tsx`)), true, `${href} page deleted`);
}
for (const href of ["/api/v1/telemetry", "/api/v1/proof"]) {
  assert.equal(existsSync(join(__dirname, `../src/app${href}/route.ts`)), true, href);
  assert.equal(liveHrefs.has(href), false, `${href} is not a page`);
}
assert.equal(DOMAIN_GROUPS.some((g) => g.label === "International healthcare"), false);
assert.equal(DOMAIN_GROUPS.some((g) => g.label === "ACA reference"), false);
assert.equal(DOMAIN_GROUPS.some((g) => g.items.some((i) => i.planned === true)), false);
console.log("no records     -> Compute / Silicon first, then Robotics, Governance, Medicare, then the rest; no annotation");

/** Items that left the menu. The ranker is unchanged; this sample keeps the old join assertions. */
const rankSample: DomainGroup[] = [
  {
    label: "Telemetry / Governance",
    items: [
      { label: "Reference Data Ledger", href: "/workbench/reference-ledger" },
      { label: "Level 4 run", href: "/workbench/autonomous", experience: { reuse: true } },
    ],
  },
  {
    label: "Global Misdiagnosis",
    items: [
      { label: "Diagnostics", href: "/workbench/diagnostic" },
      { label: "Safety", href: "/workbench/safety" },
      { label: "Global · misdiagnosis", href: "/workbench/global" },
    ],
  },
  {
    label: "AI / Computational workloads",
    items: [
      { label: "Workbench", href: "/workbench" },
      { label: "Marketplace", href: "/workbench/marketplace", experience: { reuse: true } },
      { label: "ROE · Reciprocal Optimization Engine", href: "/workbench/autonomous?roe_drive=1" },
    ],
  },
  {
    label: "Medicare intelligence",
    items: [
      { label: "Medicare · Public Data Intelligence", href: "/workbench/medicare" },
    ],
  },
];

// 2. Eligible run: annotated and ranked first inside its group; ROE (needs selector records) stays unannotated.
const list = [...run("run_a")];
const ranked = rankDomainGroups(rankSample, list);
assert.equal(find(ranked, "Level 4 run").phi, phi);
const gov = ranked.find((g) => g.label === "Telemetry / Governance")!;
assert.equal(gov.items[0].label, "Level 4 run");
assert.equal(gov.items[1].label, "Reference Data Ledger");
const ai = ranked.find((g) => g.label === "AI / Computational workloads")!;
assert.equal(ai.items[0].label, "Marketplace");
assert.equal(ai.items[1].label, "Workbench");
const tie = rankDomainGroups(
  [{
    label: "AI / Computational workloads",
    items: [
      { label: "Level 4 run", href: "/workbench/autonomous", experience: { reuse: true } },
      { label: "Marketplace", href: "/workbench/marketplace", experience: { reuse: true } },
    ],
  }],
  list,
);
assert.equal(tie[0]?.items[0]?.label, "Level 4 run");
assert.equal(tie[0]?.items[1]?.label, "Marketplace");
assert.equal(find(ranked, "ROE · Reciprocal Optimization Engine").phi, null);
const globalGroup = ranked.find((g) => g.label === "Global Misdiagnosis")!;
assert.deepEqual(globalGroup.items.slice(0, 2).map((i) => i.label), ["Diagnostics", "Safety"]);
assert.equal(phiSuffix(find(ranked, "Level 4 run")), ` · Φ ${phi.toFixed(3)}`);
console.log(`eligible run   -> Level 4 run first with Φ ${phi}; ROE unannotated`);

// 3. Ineligible / non-positive / tensor-failing records never annotate.
for (const bad of [{ eligible: false }, { state: "CONTINUE" }, { phi: 0 }, { phi: -0.1 }, { tensor_distance: 99 }]) {
  const r = rankDomainGroups(rankSample, run("run_bad", bad as Partial<ExperienceEntry>));
  assert.ok(items(r).every((i) => i.phi === null), JSON.stringify(bad));
  const live = rankDomainGroups(DOMAIN_GROUPS, run("run_bad", bad as Partial<ExperienceEntry>));
  assert.ok(items(live).every((i) => i.phi === null), JSON.stringify(bad));
}
console.log("ineligible     -> never annotated (eligible=false, not COMPLETE, Φ<=0, tensor over ε)");

// 4. ROE item uses only selector records; highest Φ wins with a tie going to the later run.
const roe = rankDomainGroups(rankSample, [...run("run_a"), ...run("run_roe", { selector: "roe_step_aware" })]);
assert.equal(find(roe, "ROE · Reciprocal Optimization Engine").phi, null, "ROE has no experience join");
assert.equal(find(roe, "Level 4 run").sourceRunId, "run_roe");
console.log("tie            -> later record wins; ROE stays unjoined");

// 5. Reuse hand-off href: only the Level 4 run item carries ?reuse=.
assert.equal(hrefFor(find(ranked, "Level 4 run")), "/workbench/autonomous?reuse=run_a");
assert.equal(hrefFor(find(ranked, "Diagnostics")), "/workbench/diagnostic");
assert.equal(hrefFor(find(rankDomainGroups(rankSample, []), "Level 4 run")), "/workbench/autonomous");
console.log("reuse href     -> /workbench/autonomous?reuse=run_a (others unchanged)");

// 6. Hand-off resolution.
const permitted = [...SEQ, "hold"];
const thr = 0.16;
const ok = chooseDurableSource(list, permitted, "run_new", thr, "run_a");
assert.equal(ok.reuse?.status, "applied");
assert.equal(ok.plan?.run_id, "run_a");
assert.deepEqual(ok.plan?.sequence, SEQ);
const none = chooseDurableSource(list, permitted, "run_new", thr, null);
assert.equal(none.reuse, null);
assert.equal(none.plan?.run_id, "run_a");
const missing = chooseDurableSource(list, permitted, "run_new", thr, "run_missing");
assert.equal(missing.reuse?.status, "fallback");
assert.equal(missing.plan?.run_id, "run_a"); // falls back to the best durable plan
const self = chooseDurableSource(list, permitted, "run_a", thr, "run_a");
assert.equal(self.reuse?.status, "fallback");
const badId = chooseDurableSource(list, permitted, "run_new", thr, "../etc");
assert.equal(badId.reuse?.status, "fallback");
const notPermitted = chooseDurableSource(list, ["hold"], "run_new", thr, "run_a");
assert.equal(notPermitted.reuse?.status, "fallback");
assert.equal(notPermitted.plan, null); // nothing usable: caller keeps the built-in sequence
const strict = chooseDurableSource(list, permitted, "run_new", 0.0001, "run_a");
assert.equal(strict.reuse?.status, "fallback"); // fails the replay vet against a tighter goal
console.log("hand-off       -> applied; missing / self / bad id / not permitted / vet failure all fall back with a reason");

// 7. Marketplace is in the live AI group. On the rank sample it is annotated and hands off ?reuse=.
assert.equal(liveHrefs.has("/workbench/marketplace"), true);
assert.equal(items(empty).filter((i) => i.href === "/workbench/marketplace").length, 1);
const sampleEmpty = rankDomainGroups(rankSample, []);
assert.equal(find(sampleEmpty, "Marketplace").phi, null);
assert.equal(hrefFor(find(sampleEmpty, "Marketplace")), "/workbench/marketplace"); // no data: plain navigation
const mk2 = rankDomainGroups(rankSample, list);
assert.equal(find(mk2, "Marketplace").phi, phi);
assert.equal(phiSuffix(find(mk2, "Marketplace")), ` · Φ ${phi.toFixed(3)}`);
assert.equal(hrefFor(find(mk2, "Marketplace")), "/workbench/marketplace?reuse=run_a");
assert.equal(hrefFor(find(mk2, "Level 4 run")), "/workbench/autonomous?reuse=run_a", "Level 4 run unchanged");
const bad2 = rankDomainGroups(rankSample, run("run_bad", { eligible: false }));
assert.equal(find(bad2, "Marketplace").phi, null, "ineligible never annotates Marketplace");
console.log("marketplace    -> AI group, href /workbench/marketplace?reuse=run_a when annotated; plain path with no data");
// 8. Global · misdiagnosis: its own domain, plain navigation, no experience join, no ?reuse=.
assert.equal(find(sampleEmpty, "Global · misdiagnosis").phi, null);
assert.equal(hrefFor(find(sampleEmpty, "Global · misdiagnosis")), "/workbench/global");
assert.equal(find(mk2, "Global · misdiagnosis").phi, null);
assert.equal(hrefFor(find(mk2, "Global · misdiagnosis")), "/workbench/global", "no reuse hand-off");
assert.equal(liveHrefs.has("/workbench/global"), true);
assert.equal(rankSample.find((g) => g.items.some((i) => i.href === "/workbench/global"))?.label, "Global Misdiagnosis");
assert.equal(find(bad2, "Global · misdiagnosis").phi, null, "ineligible never annotates Global");
console.log("global         -> Global Misdiagnosis domain, href /workbench/global, no Φ, no ?reuse=");
// 9. Medicare is in the live menu. On the rank sample it has no experience join.
assert.equal(liveHrefs.has("/workbench/medicare"), true);
const medGroup = rankSample.find((g) => g.label === "Medicare intelligence")!;
assert.equal(medGroup.items.length, 1);
const med = medGroup.items.find((i) => i.href === "/workbench/medicare");
assert.ok(med); assert.equal(med!.experience, undefined, "no experience field");
assert.equal(find(mk2, "Medicare · Public Data Intelligence").phi, null, "never annotated");
assert.equal(hrefFor(find(mk2, "Medicare · Public Data Intelligence")), "/workbench/medicare");
assert.equal(items(empty).filter((i) => i.href === "/workbench/medicare").length, 1);
console.log("medicare       -> in the live menu; rank sample keeps href /workbench/medicare, no Φ");
for (const href of ["/workbench/compute-proof", "/assess", "/workbench/reference-ledger", "/", "/workbench/global", "/workbench/medicare", "/workbench/offer"]) {
  assert.equal(liveHrefs.has(href), true, href);
}
console.log("OK");
