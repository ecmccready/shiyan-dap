/**
 * M379 verification suite (ND379_1-ND379_10): Agent-Acquired Workload -> Nonlinear Dynamics Bridge.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M379_HONESTY,
  M379_NEW_FILES,
  M379_PUBLISHED_UPSTREAM_SEALS,
  bindInitialState,
  buildM379AgentWorkloadDynamicsBridgeManifest,
  buildM379AgentWorkloadDynamicsBridgeManifestUncached,
  canonicalSha256,
  verifyM379Manifest,
} from "../src/lib/nonlinear-compute-dynamics/m379-agent-workload-dynamics-bridge";

const ROOT = process.cwd();
const NEW_FILES = [...M379_NEW_FILES];
const FROZEN_PREFIXES = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/v1/runs", "src/app/api/v1/exec/",
  "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/", "fixtures/",
  "README.md", "package.json", "package-lock.json", "db/migrations", "next.config.ts", ".github/",
  "src/lib/customer-execution/", "src/lib/agent-workload-loop/", "src/lib/production-execution/",
];

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" }).split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
}

async function run(): Promise<void> {
  const m = await buildM379AgentWorkloadDynamicsBridgeManifest();

  // ND379_1: contract and honesty
  assert.equal(m.milestone, "M379");
  assert.equal(m.contract, "aethel.nonlinear-compute-dynamics.m379-agent-workload-dynamics-bridge/1");
  assert.deepEqual([...m.newFiles], NEW_FILES);
  assert.equal(M379_HONESTY.canOverrideCpuGate, false);
  assert.equal(M379_HONESTY.evidenceOnly, true);
  assert.equal(M379_HONESTY.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(M379_HONESTY.physicalBoardStatus, "needs real board");
  console.log("ND379_1 PASS: contract and honesty boundary intact");

  // ND379_2: live upstream links
  assert.deepEqual(m.upstreamLinks.map((u) => u.milestone), ["M348", "M350", "M358", "M367"]);
  for (const u of m.upstreamLinks) {
    if (u.milestone !== "M367") assert.match(String(u.liveManifestSha256), /^[0-9a-f]{64}$/);
    else assert.equal(u.liveManifestSha256, null);
    if (u.milestone !== "M367") assert.equal(u.matchesPublishedSeal, true, u.milestone + " seal");
  }
  assert.equal(m.upstreamLinks[0].liveManifestSha256, M379_PUBLISHED_UPSTREAM_SEALS.M348);
  assert.equal(m.allPublishedUpstreamSealsMatch, true);
  const libSrc = readFileSync(path.join(ROOT, NEW_FILES[0]), "utf8");
  for (const src of ["m348-agent-workload-intake", "m350-constraint-graph-classifier", "m358-recursive-strategy-improver"]) {
    assert.ok(libSrc.includes("../agent-workload-loop/" + src), "imports " + src);
  }
  assert.ok(libSrc.includes("src/lib/agent-workload-loop/m367-workload-loop-convergence-gate.ts"), "references M367 module path");
  assert.equal(/from\s+"\.\.\/agent-workload-loop\/m367-/.test(libSrc), false, "does not import the heavy M367 gate");
  console.log("ND379_2 PASS: live-imported M348/M350/M358; M348, M350, M358 live seals match published seals; M367 referenced by path only");

  // ND379_3: M367 status recorded honestly (gate not invoked, no verdict claimed)
  const s = m.m367LiveSummary;
  assert.equal(s.recordedHonestly, true);
  assert.equal(s.invoked, false);
  assert.equal(s.manifestSha256, null);
  assert.equal(s.convergenceVerdict, "NOT_RECOMPUTED_BY_M379");
  assert.equal(m.upstreamLinks[3].liveVerdict, s.convergenceVerdict);
  assert.notEqual(s.convergenceVerdict, "CONVERGED_ZERO_DRIFT");
  console.log("ND379_3 PASS: M367 convergence gate not invoked by M379; status recorded honestly as " + s.convergenceVerdict + " (no verdict claimed)");

  // ND379_4: bindings
  assert.equal(m.bindingCount, 4);
  assert.equal(m.allBindingsBound, true);
  for (const b of m.bindings) {
    assert.equal(b.m348Admitted, true);
    assert.equal(b.m348ReceiptVerified, true);
    assert.equal(b.tenantIsolation, "TENANT_SCOPED");
    assert.equal(b.executesWorkload, false);
    assert.equal(b.canOverrideCpuGate, false);
    const { bindingSha256, ...body } = b;
    assert.equal(canonicalSha256(body), bindingSha256);
  }
  console.log("ND379_4 PASS: 4/4 agent-acquired reference workloads admitted by M348 and bound with verified receipts and binding seals");

  // ND379_5: initial states
  assert.equal(m.allInitialStatesNormalized, true);
  assert.equal(m.distinctDominantComponents, 4);
  assert.deepEqual(m.bindings.map((b) => b.dominantStateComponent), ["C", "M", "L", "B"]);
  const x = bindInitialState([{ termId: "compute", costShare: 0.5 }, { termId: "memory", costShare: 0.5 }]);
  assert.deepEqual([...x], [0.5, 0.5, 0, 0, 0]);
  for (const b of m.bindings) for (const v of b.initialState) assert.ok(v >= 0 && v <= 1);
  console.log("ND379_5 PASS: X(0) = [C,M,B,L,P] normalized to sum 1 for all bindings; dominant components " + m.bindings.map((b) => b.dominantStateComponent).join(","));

  // ND379_6: control bounds
  assert.equal(m.allControlBoundsNonEmpty, true);
  for (const b of m.bindings) {
    const cb = b.controlBounds;
    assert.ok(cb.workerCountMin >= cb.declaredMinWorkers);
    assert.ok(cb.workerCountMax <= cb.declaredMaxWorkers);
    assert.ok(cb.workerCountMax <= cb.availableCpuLiveWorkers);
    assert.equal(cb.admissibleWorkerCounts.length, cb.workerCountMax - cb.workerCountMin + 1);
    assert.ok(cb.tileElementsMin <= cb.tileElementsMax);
    assert.ok(cb.maxComputeMs > 0 && cb.maxTotalCostUnits > 0);
  }
  console.log("ND379_6 PASS: admissible control bounds U respect M348 declared partition bounds, available CPU_LIVE workers and cost budgets");

  // ND379_7: M358 frontier link
  const linked = m.bindings.filter((b) => b.m358FrontierLink !== null);
  assert.equal(linked.length, 1);
  const f = linked[0].m358FrontierLink;
  assert.ok(f);
  assert.equal(f.frontierStateId, "S_5");
  assert.ok(f.frontierVerifiedValue > f.baselineVerifiedValue);
  assert.equal(f.noExternalCeilingAssumed, true);
  assert.equal(m.allAdmissionProbesRejectedFailClosed, true);
  console.log("ND379_7 PASS: M358 frontier S_5 linked to " + f.workloadId + " (Value " + f.baselineVerifiedValue + " -> " + f.frontierVerifiedValue + "); unknown/blank workload probes not bound");

  // ND379_8: tamper probes
  assert.equal((await verifyM379Manifest(m)).accepted, true);
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const mutations: ((c: Record<string, unknown>) => void)[] = [
    (c) => { c.milestone = "M378"; },
    (c) => { (c.honesty as Record<string, unknown>).canOverrideCpuGate = true; },
    (c) => { (c.honesty as Record<string, unknown>).acquisitionGateStatus = "UNLOCKED"; },
    (c) => { (c.bindings as Record<string, unknown>[])[0].initialState = [1, 0, 0, 0, 0]; },
    (c) => { (c.bindings as Record<string, unknown>[])[1].bindingStatus = "REJECTED_FAIL_CLOSED"; },
    (c) => { (c.m367LiveSummary as Record<string, unknown>).convergenceVerdict = "CONVERGED_ZERO_DRIFT"; },
    (c) => { (c.upstreamLinks as Record<string, unknown>[])[0].liveManifestSha256 = "0".repeat(64); },
    (c) => { ((c.bindings as Record<string, unknown>[])[2].controlBounds as Record<string, unknown>).workerCountMax = 64; },
    (c) => { c.boundCount = 3; },
    (c) => { c.m379AgentWorkloadDynamicsBridgeManifestSha256 = "f".repeat(64); },
  ];
  let rejected = 0;
  for (const mut of mutations) {
    const c = clone();
    mut(c);
    assert.equal((await verifyM379Manifest(c)).accepted, false);
    rejected++;
  }
  for (const bad of [null, 7, "x", []]) {
    assert.equal((await verifyM379Manifest(bad)).accepted, false);
    rejected++;
  }
  const resealed = clone();
  (resealed.m367LiveSummary as Record<string, unknown>).convergenceVerdict = "CONVERGED_ZERO_DRIFT";
  const { m379AgentWorkloadDynamicsBridgeManifestSha256: droppedSeal, ...rb } = resealed;
  assert.equal(typeof droppedSeal, "string");
  resealed.m379AgentWorkloadDynamicsBridgeManifestSha256 = canonicalSha256(rb);
  const rv = await verifyM379Manifest(resealed);
  assert.equal(rv.accepted, false);
  assert.ok(rv.rejectionCodes.includes("REJECTED_LIVE_RECOMPUTATION_MISMATCH"));
  rejected++;
  console.log("ND379_8 PASS: " + rejected + "/" + rejected + " adversarial manifest probes rejected fail-closed (including a resealed forged M367 verdict)");

  // ND379_9: hygiene and scope
  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y" + ">") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "ND379_9: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(rel), false);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "ND379_9: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0);
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "ND379_9: unexpected change " + p);
    assert.equal(changed.size, NEW_FILES.length);
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "ND379_9: " + f + " blob unchanged");
  }
  console.log("ND379_9 PASS: banned-term, escape-type and protected-path scans clean; sealed ACV scripts unchanged; scope " + (regressionMode ? "allowlist skipped" : "exactly the 2 new M379 files"));

  // ND379_10: determinism
  const m2 = await buildM379AgentWorkloadDynamicsBridgeManifestUncached();
  assert.equal(m2.m379AgentWorkloadDynamicsBridgeManifestSha256, m.m379AgentWorkloadDynamicsBridgeManifestSha256);
  const { m379AgentWorkloadDynamicsBridgeManifestSha256, ...body } = m;
  assert.equal(canonicalSha256(body), m379AgentWorkloadDynamicsBridgeManifestSha256);
  console.log("ND379_10 PASS: double-run deterministic");
  console.log("m379AgentWorkloadDynamicsBridgeManifestSha256: " + m.m379AgentWorkloadDynamicsBridgeManifestSha256);
  console.log("RESULT: ND379_1-ND379_10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
