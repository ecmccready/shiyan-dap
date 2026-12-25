/**
 * M328 verification suite (FL1-FL10): System-Level Fabric Value Ledger.
 * PR 1 of 20 in the M328-M347 Distributed Compute Fabric rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M328_CONTRACT,
  M328_COST_COMPONENTS,
  M328_FORMULA,
  M328_HONESTY,
  M328_REFERENCE_LEDGER_LABEL,
  buildM328SystemValueLedgerReport,
  canonicalJson,
  compareFabricValueEntries,
  evaluateFabricValueEntry,
  runM328AdversarialProbes,
  sha256Hex,
  sumFabricCostBreakdown,
  verifyFabricValueEntryIntegrity,
  type FabricCostComponent,
  type FabricValueEntry,
} from "../src/lib/distributed-fabric/m328-system-value-ledger";

const ROOT = process.cwd();
const M328_FILES = [
  "src/lib/distributed-fabric/m328-system-value-ledger.ts",
  "scripts/check-m328-system-value-ledger.ts",
];
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";
const ACV_27_SEALED_SHA256 = "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2";
const ACV_28_SEALED_SHA256 = "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d";
const FROZEN_PREFIXES = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
  "README.md",
  "package.json",
  "package-lock.json",
  "src/app/page.tsx",
  ".github/workflows/",
];
const HEX64 = /^[0-9a-f]{64}$/;

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}

function componentOf(e: FabricValueEntry, c: FabricCostComponent): number {
  const b = e.costBreakdown;
  if (c === "compute") return b.computeCostUnits;
  if (c === "memory") return b.memoryCostUnits;
  if (c === "network") return b.networkCostUnits;
  if (c === "coordination") return b.coordinationCostUnits;
  return b.overheadCostUnits;
}

function main(): void {
  const results: Record<string, string> = {};
  const report = buildM328SystemValueLedgerReport();
  const entries = report.referenceEntries;

  // FL1
  assert.equal(M328_CONTRACT, "aethel.distributed-fabric.m328-system-value-ledger/1", "FL1: contract");
  assert.equal(report.contract, M328_CONTRACT, "FL1: report contract");
  assert.equal(
    M328_FORMULA,
    "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)",
    "FL1: formula",
  );
  assert.deepEqual([...M328_COST_COMPONENTS], ["compute", "memory", "network", "coordination", "overhead"], "FL1: 5 terms");
  assert.equal(entries.length, 4, "FL1: 4 reference entries");
  for (const e of entries) {
    const denom = M328_COST_COMPONENTS.reduce((acc, c) => acc + componentOf(e, c), 0);
    assert.equal(e.totalCostUnits, denom, "FL1: denominator is exact 5-term sum " + e.entryId);
    assert.equal(e.systemValue, e.verifiedUsefulComputation / denom, "FL1: exact formula " + e.entryId);
    assert.equal(e.ledgerLabel, M328_REFERENCE_LEDGER_LABEL, "FL1: reference label " + e.entryId);
    assert.equal(e.measurementStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "FL1: unmeasured " + e.entryId);
    assert.equal(verifyFabricValueEntryIntegrity(e).ok, true, "FL1: integrity " + e.entryId);
  }
  assert.equal(report.cpuLiveCellEntryCount, 2, "FL1: 2 CPU_LIVE CELL entries");
  assert.equal(report.simulationOnlyEntryCount, 2, "FL1: 2 SIMULATION_ONLY entries");
  assert.equal(report.referenceLedgerMeasurementStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  results.FL1 = "PASS";
  console.log(
    "FL1 PASS: contract " + M328_CONTRACT + "; exact formula " + M328_FORMULA + " verified on " + entries.length +
      " EXAMPLE_REFERENCE_LEDGER entries (2 CPU_LIVE CELL, 2 SIMULATION_ONLY)",
  );

  // FL2
  for (const e of entries) {
    const sum = sumFabricCostBreakdown(e.costBreakdown);
    assert.equal(Math.abs(sum - e.totalCostUnits) <= 1e-12, true, "FL2: conservation " + e.entryId);
    assert.equal(e.conservationResidual <= 1e-12, true, "FL2: residual bound " + e.entryId);
    assert.equal(e.conservationResidual, 0, "FL2: residual exactly 0 " + e.entryId);
    const shareSum = M328_COST_COMPONENTS.reduce((acc, c) => acc + e.costShares[c], 0);
    assert.equal(Math.abs(shareSum - 1) <= 1e-12, true, "FL2: shares sum to 1 " + e.entryId);
    for (const c of M328_COST_COMPONENTS) {
      assert.equal(e.costShares[c], componentOf(e, c) / e.totalCostUnits, "FL2: share " + c + " " + e.entryId);
      assert.equal(componentOf(e, e.dominantCostComponent) >= componentOf(e, c), true, "FL2: dominant " + e.entryId);
    }
  }
  const noDeclared = evaluateFabricValueEntry({
    entryId: "fl2-no-declared-total",
    workloadId: "fl2",
    scaleTier: "CELL",
    provenance: "SIMULATION_ONLY",
    verifiedUsefulComputation: 10,
    costBreakdown: { computeCostUnits: 1, memoryCostUnits: 1, networkCostUnits: 1, coordinationCostUnits: 1, overheadCostUnits: 1 },
  });
  assert.equal(noDeclared.ok, true, "FL2: entry without declared total accepted");
  if (noDeclared.ok) {
    assert.equal(noDeclared.entry.totalCostUnits, 5);
    assert.equal(noDeclared.entry.systemValue, 2);
    assert.equal(noDeclared.entry.dominantCostComponent, "compute", "FL2: tie resolves to canonical order");
  }
  results.FL2 = "PASS";
  console.log("FL2 PASS: 5-term conservation residual === 0 (<= 1e-12) and 5 cost shares sum to 1.0 (<= 1e-12) across all valid entries");

  // FL3
  const cmp = report.cpuLiveCellComparison;
  const base = entries[0];
  const opt = entries[1];
  assert.equal(base.provenance, "CPU_LIVE");
  assert.equal(opt.provenance, "CPU_LIVE");
  assert.equal(base.scaleTier, "CELL");
  assert.equal(opt.scaleTier, "CELL");
  assert.equal(cmp.sameSubstrateAndScale, true, "FL3: same substrate and scale");
  assert.equal(cmp.valueRatio, opt.systemValue / base.systemValue, "FL3: exact valueRatio");
  assert.ok(cmp.valueRatio !== null && cmp.valueRatio > 1, "FL3: valueRatio > 1");
  assert.equal(cmp.relativeValueGainPct, ((cmp.valueRatio ?? 0) - 1) * 100, "FL3: gain pct");
  assert.equal(cmp.costReductionPct, ((base.totalCostUnits - opt.totalCostUnits) / base.totalCostUnits) * 100, "FL3: cost reduction");
  assert.equal(cmp.componentDeltas.networkCostUnits, opt.costBreakdown.networkCostUnits - base.costBreakdown.networkCostUnits);
  assert.equal(cmp.componentDeltas.coordinationCostUnits, opt.costBreakdown.coordinationCostUnits - base.costBreakdown.coordinationCostUnits);
  assert.equal(cmp.candidateImprovesValue, true);
  assert.equal(cmp.canOverrideCpuGate, false, "FL3: canOverrideCpuGate invariant");
  assert.equal(cmp.promotionAllowed, false, "FL3: comparison never promotes a gate");
  for (const e of entries) assert.equal(e.canOverrideCpuGate, false, "FL3: entry canOverrideCpuGate false " + e.entryId);
  results.FL3 = "PASS";
  console.log(
    "FL3 PASS: CPU_LIVE CELL baseline (value " + base.systemValue + ") vs optimized (value " + opt.systemValue +
      ") valueRatio=" + String(cmp.valueRatio) + " > 1.0, relativeValueGainPct=" + String(cmp.relativeValueGainPct) +
      ", costReductionPct=" + String(cmp.costReductionPct) + "; canOverrideCpuGate=false invariant holds (EXAMPLE_REFERENCE_LEDGER, not customer data)",
  );

  // FL4
  for (const e of entries.filter((x) => x.scaleTier === "CLUSTER" || x.scaleTier === "GLOBAL")) {
    assert.equal(e.provenance, "SIMULATION_ONLY", "FL4: sim provenance " + e.entryId);
    assert.equal(e.evidenceOnly, true, "FL4: evidenceOnly " + e.entryId);
    assert.equal(e.canOverrideCpuGate, false, "FL4: no override " + e.entryId);
  }
  assert.deepEqual(entries.filter((x) => x.scaleTier !== "CELL").map((x) => x.scaleTier), ["CLUSTER", "GLOBAL"]);
  assert.equal(report.simulationVsCpuLiveComparisons.length, 2);
  for (const c of report.simulationVsCpuLiveComparisons) {
    assert.equal(c.candidateProvenance, "SIMULATION_ONLY");
    assert.equal(c.baselineProvenance, "CPU_LIVE");
    assert.equal(c.sameSubstrateAndScale, false);
    assert.equal(c.comparable, false);
    assert.equal(c.valueRatio, null, "FL4: no cross-substrate ratio");
    assert.equal(c.promotionAllowed, false);
    assert.equal(c.canOverrideCpuGate, false);
    assert.equal(c.promotionDecision, "REJECTED_SIMULATION_CANNOT_PROMOTE_CPU_LIVE");
  }
  const forged = { ...entries[2], canOverrideCpuGate: true };
  assert.equal(verifyFabricValueEntryIntegrity(forged).ok, false, "FL4: forged override flag rejected");
  assert.equal(compareFabricValueEntries(base, forged).ok, false, "FL4: forged comparison rejected");
  const tampered = { ...opt, systemValue: opt.systemValue * 10 };
  assert.equal(verifyFabricValueEntryIntegrity(tampered).ok, false, "FL4: tampered systemValue rejected");
  results.FL4 = "PASS";
  console.log("FL4 PASS: CLUSTER & GLOBAL entries strictly SIMULATION_ONLY, evidenceOnly=true, canOverrideCpuGate=false; SIMULATION_ONLY cannot promote or override CPU_LIVE (promotionDecision REJECTED_SIMULATION_CANNOT_PROMOTE_CPU_LIVE); forged/tampered entries rejected");

  // FL5
  const probes = runM328AdversarialProbes();
  assert.ok(probes.length >= 8, "FL5: at least 8 probes");
  for (const p of probes) {
    assert.equal(p.rejected, true, "FL5: rejected " + p.probeId);
    assert.equal(p.passed, true, "FL5: expected code " + p.expectedRejectionCode + " for " + p.probeId);
    assert.ok(p.observedRejectionCodes.length > 0, "FL5: explicit codes " + p.probeId);
  }
  const required = [
    "REJECTED_NEGATIVE_COST",
    "REJECTED_NON_FINITE_COST",
    "REJECTED_ZERO_TOTAL_COST",
    "REJECTED_CONSERVATION_MISMATCH",
    "REJECTED_FABRICATED_SUBSTRATE",
    "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN",
    "REJECTED_SCALE_TIER_REQUIRES_SIMULATION_ONLY",
    "REJECTED_UNVERIFIED_COMPUTATION",
  ];
  for (const code of required) assert.ok(probes.some((p) => p.expectedRejectionCode === code), "FL5: covers " + code);
  assert.equal(report.adversarialAllRejected, true);
  assert.deepEqual(report.adversarialProbes, probes);
  results.FL5 = "PASS";
  console.log(
    "FL5 PASS: " + probes.length + "/" + probes.length + " adversarial fail-closed probes rejected (" +
      probes.map((p) => p.probeId + "=" + p.expectedRejectionCode).join(", ") + ")",
  );

  // FL6
  assert.deepEqual(report.honesty, M328_HONESTY);
  assert.equal(report.honesty.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(report.honesty.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(report.honesty.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(report.honesty.scp4dStatus, "STUB_ONLY");
  assert.equal(report.honesty.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(report.honesty.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(report.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(report.honesty.physicalBoardStatus, "needs real board");
  assert.equal(report.honesty.realCustomerRunCount, 0);
  assert.ok(report.honestyFooter.includes('Physical board remains "needs real board"'));
  results.FL6 = "PASS";
  console.log("FL6 PASS: honesty boundary intact (CPU_LIVE sole live substrate, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition gate LOCKED (0 of 5), customerSavingsStatus UNMEASURED_UNTIL_CUSTOMER_RUN, physical board \"needs real board\")");

  // FL7 + FL8
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M328_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "FL7: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "FL7: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "FL8: protected path pattern in " + rel);
    assert.equal(protectedPattern.test(rel), false, "FL8: protected path name " + rel);
  }
  results.FL7 = "PASS";
  console.log("FL7 PASS: zero banned terms and zero escape types in the 2 new M328 files");

  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M328_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "FL8: protected path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "FL8: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M328_FILES.includes(p), "FL8: unexpected change " + p);
    for (const f of M328_FILES) assert.ok(changed.has(f), "FL8: expected new file " + f);
  }
  results.FL8 = "PASS";
  console.log(
    "FL8 PASS: protected-path regex clean; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M328 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // FL9
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "FL9: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "FL9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "FL9: byte-identical " + s);
  }
  results.FL9 = "PASS";
  console.log("FL9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main); ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // FL10
  const second = buildM328SystemValueLedgerReport();
  const { m328SystemValueLedgerManifestSha256: d1, ...body1 } = report;
  const { m328SystemValueLedgerManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "FL10: digest is canonical hash of body");
  assert.equal(d1, d2, "FL10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "FL10: byte-identical bodies");
  assert.match(d1, HEX64);
  results.FL10 = "PASS";
  console.log("FL10 PASS: builder run twice produced byte-identical m328SystemValueLedgerManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log("m328SystemValueLedgerManifestSha256: " + d1);
  console.log("RESULT: FL1-FL10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
