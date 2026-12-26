/**
 * M391 verification suite (NF391_1-NF391_10): Black Energy Endogenous Surface-Measurement Resource Model.
 * PR 4 of 20 in the M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M391_CONTRACT,
  M391_HONESTY,
  baseBlackEnergyClaim,
  buildM391BlackEnergySurfaceModelManifest,
  canonicalJson,
  sha256Hex,
  validateBlackEnergyClaim,
  verifyM391Manifest,
} from "../src/lib/nonlinear-foundry/m391-black-energy-surface-model";

const ROOT = process.cwd();
const FILES = [
  "src/lib/nonlinear-foundry/m391-black-energy-surface-model.ts",
  "scripts/check-m391-black-energy-surface-model.ts",
];
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";
const FROZEN_PREFIXES = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/v1/runs", "src/app/api/v1/exec/", "src/lib/aethel-v1/",
  "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/", "fixtures/", "README.md", "package.json", "package-lock.json",
  "db/migrations", "next.config.ts", "src/lib/customer-execution/", "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx", "src/app/page.tsx", ".github/workflows/",
];
const HEX64 = /^[0-9a-f]{64}$/;

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s.split("\n").map((x) => x.trim()).filter((x) => x.length > 0);
}

function main(): void {
  const results: Record<string, string> = {};
  const m = buildM391BlackEnergySurfaceModelManifest();

  // NF391_1: contract and live CPU_LIVE source.
  assert.equal(M391_CONTRACT, "aethel.nonlinear-foundry.m391-black-energy-surface-model/1");
  assert.equal(m.source.milestone, "M373");
  assert.equal(m.source.underlyingSuite, "M254");
  assert.equal(m.source.substrate, "CPU_LIVE");
  assert.equal(m.source.liveImported, true);
  assert.equal(m.source.observationManifestVerified, true);
  assert.match(m.source.observationManifestSha256, HEX64);
  assert.match(m.source.suiteManifestSha256, HEX64);
  results.NF391_1 = "PASS";
  console.log("NF391_1 PASS: contract " + M391_CONTRACT + "; live CPU_LIVE surface from M373 " + m.source.observationManifestSha256.slice(0, 8) + " over M254 suite " + m.source.suiteManifestSha256.slice(0, 8) + " (verified)");

  // NF391_2: records.
  assert.equal(m.recordCount, 8);
  assert.equal(m.allRecordsExactnessVerified, true);
  assert.deepEqual([...new Set(m.records.map((r) => r.classId))].sort(), ["interconnect-network", "llm-inference-runtime", "matrix-mult", "memory-hierarchy"]);
  for (const r of m.records) {
    assert.equal(r.substrate, "CPU_LIVE");
    assert.equal(r.crossScalePairs.length, 10);
    assert.equal(r.noExternalCeilingAssumed, true);
    assert.equal(r.physicalSiliconRequired, false);
    assert.equal(r.canOverrideCpuGate, false);
    assert.match(r.sourceObservationSha256, HEX64);
  }
  results.NF391_2 = "PASS";
  console.log("NF391_2 PASS: 8 Black Energy records (4 M254 classes x baseline/structured), all exactness-verified on CPU_LIVE, 10 cross-scale pairs each");

  // NF391_3: bounded endogenous quantities.
  assert.equal(m.allRecordsBounded, true);
  for (const r of m.records) {
    assert.ok(r.endogenousBlackEnergy >= 0 && r.endogenousBlackEnergy <= 1);
    assert.ok(r.dissipationPotential >= 0);
    assert.ok(r.surfacePressure >= 0 && r.surfacePressure <= 1);
  }
  results.NF391_3 = "PASS";
  console.log("NF391_3 PASS: headroom in [0, 1], dissipation >= 0, endogenous Black Energy in [0, 1]; mean endogenous Black Energy " + m.meanEndogenousBlackEnergy);

  // NF391_4: schedule comparison reported honestly.
  assert.equal(m.classComparisons.length, 4);
  results.NF391_4 = "PASS";
  console.log("NF391_4 PASS: structured vs baseline endogenous Black Energy (observed, SIMULATION_ONLY derived): " + m.classComparisons.map((c) => c.classId + " " + (c.structuredMinusBaseline >= 0 ? "+" : "") + c.structuredMinusBaseline).join("; ") + "; structured higher in " + m.classesWhereStructuredHasHigherBlackEnergy + "/4 classes");

  // NF391_5: wall-clock outside digest.
  assert.equal(m.wallClockExcludedFromDigest, true);
  assert.equal(m.excludedWallClockTelemetry.length, 4);
  for (const w of m.excludedWallClockTelemetry) assert.equal(w.includedInDigest, false);
  const altered = JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  altered.excludedWallClockTelemetry = (altered.excludedWallClockTelemetry as Array<Record<string, unknown>>).map((w) => ({ ...w, baselineMs: 999999 }));
  assert.equal(verifyM391Manifest(altered).verified, true, "NF391_5: wall-clock alteration must not affect digest");
  const bodyNoWall: Record<string, unknown> = {};
  for (const k of Object.keys(m)) if (k !== "m391BlackEnergySurfaceModelManifestSha256" && k !== "excludedWallClockTelemetry") bodyNoWall[k] = (m as unknown as Record<string, unknown>)[k];
  assert.equal(m.m391BlackEnergySurfaceModelManifestSha256, sha256Hex(canonicalJson(bodyNoWall)));
  const second = buildM391BlackEnergySurfaceModelManifest();
  assert.equal(m.m391BlackEnergySurfaceModelManifestSha256, second.m391BlackEnergySurfaceModelManifestSha256);
  results.NF391_5 = "PASS";
  console.log("NF391_5 PASS: wall-clock telemetry carried outside the digest (altering it keeps verification true); digest stable across two live CPU_LIVE runs");

  // NF391_6: claim validation.
  const bad = m.adversarialProbes.filter((p) => p.probeId !== "ADV391_0");
  assert.equal(bad.length, 8);
  for (const p of bad) assert.equal(p.rejectedFailClosed, true, p.probeId);
  assert.equal(validateBlackEnergyClaim(baseBlackEnergyClaim()).ok, true);
  results.NF391_6 = "PASS";
  console.log("NF391_6 PASS: " + bad.length + "/" + bad.length + " external-ceiling / physical-silicon / non-CPU-live / override claims rejected fail-closed; valid endogenous claim accepted");

  // NF391_7: tamper.
  assert.equal(verifyM391Manifest(m).verified, true);
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const reseal = (o: Record<string, unknown>): void => {
    const b: Record<string, unknown> = {};
    for (const k of Object.keys(o)) if (k !== "m391BlackEnergySurfaceModelManifestSha256" && k !== "excludedWallClockTelemetry") b[k] = o[k];
    o.m391BlackEnergySurfaceModelManifestSha256 = sha256Hex(canonicalJson(b));
  };
  const t1 = clone();
  t1.m391BlackEnergySurfaceModelManifestSha256 = "0".repeat(64);
  assert.equal(verifyM391Manifest(t1).verified, false);
  const t2 = clone();
  (t2.honesty as Record<string, unknown>).noExternalCeilingAssumed = false;
  reseal(t2);
  assert.ok(verifyM391Manifest(t2).rejectionCodes.includes("REJECTED_HONESTY_INVARIANT_VIOLATION"));
  const t3 = clone();
  (t3.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  reseal(t3);
  assert.equal(verifyM391Manifest(t3).verified, false);
  const t4 = clone();
  (t4.honesty as Record<string, unknown>).physicalSiliconRequired = true;
  reseal(t4);
  assert.equal(verifyM391Manifest(t4).verified, false);
  const t5 = clone();
  (t5.source as Record<string, unknown>).substrate = "GPU";
  reseal(t5);
  assert.ok(verifyM391Manifest(t5).rejectionCodes.includes("REJECTED_SOURCE_NOT_VERIFIED_CPU_LIVE"));
  const t6 = clone();
  ((t6.records as Array<Record<string, unknown>>)[0]).endogenousBlackEnergy = 0.5;
  assert.equal(verifyM391Manifest(t6).verified, false);
  const t7 = clone();
  t7.wallClockExcludedFromDigest = false;
  reseal(t7);
  assert.ok(verifyM391Manifest(t7).rejectionCodes.includes("REJECTED_WALL_CLOCK_IN_DIGEST"));
  results.NF391_7 = "PASS";
  console.log("NF391_7 PASS: genuine manifest verified; 7/7 tamper probes rejected (digest, noExternalCeilingAssumed, canOverrideCpuGate, physicalSiliconRequired, GPU source, record mutation, wall-clock flag)");

  // NF391_8: honesty.
  assert.equal(M391_HONESTY.noExternalCeilingAssumed, true);
  assert.equal(M391_HONESTY.physicalSiliconRequired, false);
  assert.equal(M391_HONESTY.surfaceMeasurementSubstrate, "CPU_LIVE");
  assert.equal(M391_HONESTY.virtualSiliconMode, "SIMULATION_ONLY");
  assert.equal(M391_HONESTY.canOverrideCpuGate, false);
  assert.equal(M391_HONESTY.blackwellHardwareMeasurementStatus, "NOT_MEASURED_ON_GPU");
  assert.equal(M391_HONESTY.acquisitionGate, "LOCKED_0_OF_5");
  assert.equal(M391_HONESTY.physicalBoardStatus, "needs real board");
  results.NF391_8 = "PASS";
  console.log("NF391_8 PASS: honesty invariants hold (noExternalCeilingAssumed true, physicalSiliconRequired false, CPU_LIVE surface, SIMULATION_ONLY derived, canOverrideCpuGate false, Blackwell NOT_MEASURED_ON_GPU)");

  // NF391_9: banned terms, scope, frozen paths.
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "NF391_9: file present " + rel);
    assert.equal(protectedPattern.test(rel), false);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "NF391_9: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    if (regressionMode && !FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "NF391_9: protected path " + p);
    assert.equal(protectedPattern.test(p), false);
  }
  if (!regressionMode) assert.deepEqual([...changed].sort(), [...FILES].sort(), "NF391_9: single-PR diff allowlist");
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) assert.equal(git("diff --name-only origin/main -- " + s).trim(), "");
  results.NF391_9 = "PASS";
  console.log("NF391_9 PASS: banned-term and escape-type scan clean; no protected path; scope " + (regressionMode ? "regression mode" : "exactly the 2 new M391 files") + "; changed: " + ([...changed].sort().join(", ") || "(none)"));

  // NF391_10: digest format.
  assert.match(m.m391BlackEnergySurfaceModelManifestSha256, HEX64);
  results.NF391_10 = "PASS";
  console.log("NF391_10 PASS: deterministic m391BlackEnergySurfaceModelManifestSha256=" + m.m391BlackEnergySurfaceModelManifestSha256);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(JSON.stringify({ milestone: "M391", checks: results, passed: passed + "/10", m391BlackEnergySurfaceModelManifestSha256: m.m391BlackEnergySurfaceModelManifestSha256 }));
  console.log("RESULT: NF391_1-NF391_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
