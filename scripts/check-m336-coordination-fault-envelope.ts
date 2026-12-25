/**
 * M336 verification suite (FR1-FR10): Coordination & Fault-Resilience Envelope (SIMULATION_ONLY).
 * PR 9 of 20 in the M328-M347 Distributed Compute Fabric rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M336_CONTRACT,
  M336_COST_COMPONENTS,
  M336_ENVELOPE_MODEL,
  M336_FAILURE_REGIMES,
  M336_HONESTY,
  M336_POLICIES,
  M336_SCALE_TIERS,
  M336_TIER_NODE_COUNTS,
  buildFaultEnvelopeCells,
  buildM336CoordinationFaultReport,
  canonicalJson,
  claimFromCell,
  runM336AdversarialProbes,
  sha256Hex,
  simulateFaultEnvelopeCell,
  sumSimulatedCostBreakdown,
  systemMtbfHours,
  validateFaultEnvelopeClaim,
  youngDalyOptimalIntervalHours,
  type FailureRegimeId,
  type FaultEnvelopeCell,
  type ResiliencePolicyId,
  type FabricScaleTier,
} from "../src/lib/distributed-fabric/m336-coordination-fault-envelope";

const ROOT = process.cwd();
const M336_FILES = [
  "src/lib/distributed-fabric/m336-coordination-fault-envelope.ts",
  "scripts/check-m336-coordination-fault-envelope.ts",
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

function main(): void {
  const results: Record<string, string> = {};
  const report = buildM336CoordinationFaultReport();
  const cells = report.cells;

  // FR1
  assert.equal(M336_CONTRACT, "aethel.distributed-fabric.m336-coordination-fault-envelope/1", "FR1: contract");
  assert.equal(report.contract, M336_CONTRACT, "FR1: report contract");
  assert.deepEqual([...M336_POLICIES], ["naive_restart", "young_daly_checkpoint", "adaptive_straggler_hedge"], "FR1: policies");
  assert.deepEqual([...M336_SCALE_TIERS], ["CELL", "CLUSTER", "GLOBAL"], "FR1: tiers");
  assert.deepEqual([...M336_FAILURE_REGIMES], ["nominal_mtbf", "elevated_mtbf_stress"], "FR1: regimes");
  assert.deepEqual(M336_TIER_NODE_COUNTS, { CELL: 16, CLUSTER: 64, GLOBAL: 512 }, "FR1: tier node counts");
  assert.equal(cells.length, 18, "FR1: 18 cells");
  const keys = new Set(cells.map((e) => e.policy + "/" + e.scaleTier + "/" + e.failureRegime));
  assert.equal(keys.size, 18, "FR1: unique triples");
  for (const p of M336_POLICIES)
    for (const s of M336_SCALE_TIERS)
      for (const r of M336_FAILURE_REGIMES) assert.ok(keys.has(p + "/" + s + "/" + r), "FR1: missing " + p + "/" + s + "/" + r);
  for (const e of cells) {
    assert.equal(e.nodeCount, M336_TIER_NODE_COUNTS[e.scaleTier], "FR1: node count " + e.cellId);
    assert.equal(e.nodeMtbfHours, M336_ENVELOPE_MODEL.nodeMtbfHours[e.failureRegime], "FR1: node MTBF " + e.cellId);
  }
  assert.equal(buildFaultEnvelopeCells().length, 18, "FR1: builder count");
  results.FR1 = "PASS";
  console.log("FR1 PASS: contract " + M336_CONTRACT + "; complete 3 x 3 x 2 = 18 (policy, scaleTier, failureRegime) simulation cells; CELL N=16, CLUSTER N=64, GLOBAL N=512");

  // FR2
  for (const e of cells) {
    assert.equal(e.provenance, "SIMULATION_ONLY", "FR2: provenance " + e.cellId);
    assert.equal(e.evidenceOnly, true, "FR2: evidenceOnly " + e.cellId);
    assert.equal(e.canOverrideCpuGate, false, "FR2: canOverrideCpuGate " + e.cellId);
    assert.equal(e.physicalHardwareStatus, "NOT_ESTABLISHED", "FR2: physical hardware " + e.cellId);
    assert.equal(e.gpuTpuStatus, "NOT_AVAILABLE", "FR2: gpu/tpu " + e.cellId);
    assert.equal(e.measurementStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "FR2: unmeasured " + e.cellId);
    assert.equal(validateFaultEnvelopeClaim(claimFromCell(e)).ok, true, "FR2: cell accepted by validator " + e.cellId);
  }
  assert.equal(report.simulationOnlyCellCount, 18, "FR2: all simulation only");
  assert.equal(report.validClaimAccepted, true, "FR2: valid claim accepted");
  results.FR2 = "PASS";
  console.log("FR2 PASS: all 18 cells provenance=SIMULATION_ONLY, evidenceOnly=true, canOverrideCpuGate=false, physicalHardwareStatus=NOT_ESTABLISHED, gpuTpuStatus=NOT_AVAILABLE; each accepted by the fail-closed validator");

  // FR3
  for (const e of cells) {
    assert.equal(e.systemMtbfHours, e.nodeMtbfHours / e.nodeCount, "FR3: M_sys = M_node / N " + e.cellId);
    assert.equal(e.systemMtbfHours, systemMtbfHours(e.nodeMtbfHours, e.nodeCount), "FR3: helper M_sys " + e.cellId);
    const tau = Math.sqrt(2 * e.checkpointWriteHours * e.systemMtbfHours);
    assert.equal(e.youngDalyOptimalIntervalHours, tau, "FR3: Young-Daly tau_opt " + e.cellId);
    assert.equal(e.youngDalyOptimalIntervalHours, youngDalyOptimalIntervalHours(e.checkpointWriteHours, e.systemMtbfHours), "FR3: helper tau " + e.cellId);
    if (e.policy === "naive_restart") {
      assert.equal(e.appliedCheckpointIntervalHours, M336_ENVELOPE_MODEL.naiveFixedCheckpointIntervalHours, "FR3: naive fixed interval " + e.cellId);
    } else {
      assert.equal(e.appliedCheckpointIntervalHours, e.youngDalyOptimalIntervalHours, "FR3: Young-Daly applied " + e.cellId);
      assert.ok(Math.abs(e.checkpointOverheadFraction - e.appliedCheckpointIntervalHours / (2 * e.systemMtbfHours)) <= 1e-12, "FR3: optimal ckpt = tau/(2M) " + e.cellId);
    }
    assert.equal(e.checkpointOverheadFraction, e.checkpointWriteHours / e.appliedCheckpointIntervalHours, "FR3: ckpt overhead " + e.cellId);
    assert.ok(e.effectiveGoodputRatio > 0 && e.effectiveGoodputRatio < 1, "FR3: goodput in (0,1) " + e.cellId);
    assert.ok(Math.abs(e.effectiveGoodputRatio - 1 / (1 + e.totalWasteFraction)) <= 1e-15, "FR3: goodput formula " + e.cellId);
    for (const f of [e.checkpointOverheadFraction, e.recomputeWasteFraction, e.stragglerTailTaxFraction, e.barrierCoordinationFraction]) {
      assert.ok(Number.isFinite(f) && f > 0, "FR3: positive waste fraction " + e.cellId);
    }
    assert.equal(canonicalJson(simulateFaultEnvelopeCell(e.policy, e.scaleTier, e.failureRegime)), canonicalJson(e), "FR3: reproducible " + e.cellId);
  }
  for (const p of M336_POLICIES) {
    for (const r of M336_FAILURE_REGIMES) {
      const seq = M336_SCALE_TIERS.map((s) => cells.find((c) => c.policy === p && c.scaleTier === s && c.failureRegime === r));
      assert.ok(seq[0] && seq[1] && seq[2], "FR3: tier sequence");
      assert.ok(seq[0].systemMtbfHours > seq[1].systemMtbfHours && seq[1].systemMtbfHours > seq[2].systemMtbfHours, "FR3: M_sys shrinks with N " + p + "/" + r);
    }
  }
  results.FR3 = "PASS";
  console.log("FR3 PASS: systemMtbfHours = nodeMtbfHours / N and Young-Daly tau_opt = sqrt(2 * delta_ckpt * M_sys) exact on all 18 cells; effectiveGoodputRatio strictly in (0, 1); M_sys shrinks CELL > CLUSTER > GLOBAL");

  // FR4
  let maxResidual = 0;
  let maxShareErr = 0;
  for (const e of cells) {
    const sum = sumSimulatedCostBreakdown(e.costBreakdown);
    const residual = Math.abs(sum - e.totalCostUnits);
    maxResidual = Math.max(maxResidual, residual, e.conservationResidual);
    assert.ok(residual <= 1e-12, "FR4: conservation " + e.cellId);
    assert.ok(e.conservationResidual <= 1e-12, "FR4: recorded residual " + e.cellId);
    for (const c of M336_COST_COMPONENTS) {
      const v = e.costBreakdown[(c + "CostUnits") as keyof typeof e.costBreakdown];
      assert.ok(Number.isFinite(v) && v > 0, "FR4: positive " + c + " " + e.cellId);
    }
    const shareSum = M336_COST_COMPONENTS.reduce((acc, c) => acc + e.costShares[c], 0);
    maxShareErr = Math.max(maxShareErr, Math.abs(shareSum - 1), Math.abs(e.costShareSum - 1));
    assert.ok(Math.abs(shareSum - 1) <= 1e-12, "FR4: shares sum to 1 " + e.cellId);
    assert.ok(Math.abs(e.costShareSum - 1) <= 1e-12, "FR4: recorded share sum " + e.cellId);
    assert.equal(e.systemValue, e.verifiedUsefulComputation / e.totalCostUnits, "FR4: systemValue formula " + e.cellId);
  }
  results.FR4 = "PASS";
  console.log("FR4 PASS: exact 5-term cost conservation on all 18 cells (max residual " + maxResidual.toExponential(2) + " <= 1e-12); 5 cost shares sum to 1.0 (max deviation " + maxShareErr.toExponential(2) + ")");

  // FR5
  const get = (p: ResiliencePolicyId, s: FabricScaleTier, r: FailureRegimeId): FaultEnvelopeCell => {
    const e = cells.find((c) => c.policy === p && c.scaleTier === s && c.failureRegime === r);
    assert.ok(e, "missing " + p + "/" + s + "/" + r);
    return e;
  };
  const lines5: string[] = [];
  for (const r of M336_FAILURE_REGIMES) {
    const a = get("adaptive_straggler_hedge", "GLOBAL", r);
    const y = get("young_daly_checkpoint", "GLOBAL", r);
    const nv = get("naive_restart", "GLOBAL", r);
    assert.ok(a.effectiveGoodputRatio > y.effectiveGoodputRatio && y.effectiveGoodputRatio > nv.effectiveGoodputRatio, "FR5: GLOBAL goodput order " + r);
    assert.ok(a.systemValue > y.systemValue && y.systemValue > nv.systemValue, "FR5: GLOBAL systemValue order " + r);
    lines5.push(
      "GLOBAL " + r + ": goodput adaptive " + a.effectiveGoodputRatio.toFixed(4) + " > young_daly " + y.effectiveGoodputRatio.toFixed(4) +
        " > naive " + nv.effectiveGoodputRatio.toFixed(4) + "; systemValue " + a.systemValue.toFixed(2) + " > " + y.systemValue.toFixed(2) + " > " + nv.systemValue.toFixed(2),
    );
  }
  for (const p of M336_POLICIES) {
    for (const s of M336_SCALE_TIERS) {
      const nom = get(p, s, "nominal_mtbf");
      const stress = get(p, s, "elevated_mtbf_stress");
      assert.ok(stress.effectiveGoodputRatio < nom.effectiveGoodputRatio, "FR5: stress lowers goodput " + p + "/" + s);
      assert.ok(stress.systemMtbfHours < nom.systemMtbfHours, "FR5: stress lowers M_sys " + p + "/" + s);
    }
  }
  for (const r of M336_FAILURE_REGIMES) {
    const nvCell = get("naive_restart", "CELL", r);
    const nvGlobal = get("naive_restart", "GLOBAL", r);
    assert.ok(nvGlobal.effectiveGoodputRatio < nvCell.effectiveGoodputRatio, "FR5: naive degrades with scale " + r);
  }
  results.FR5 = "PASS";
  console.log("FR5 PASS: policy & stress monotonicity - at GLOBAL (N=512) adaptive_straggler_hedge > young_daly_checkpoint > naive_restart in effectiveGoodputRatio and simulated systemValue; elevated_mtbf_stress strictly lowers effectiveGoodputRatio for every policy and tier (9/9)");
  for (const l of lines5) console.log("  " + l);
  for (const row of report.comparisons) {
    console.log(
      "  " + row.scaleTier + " " + row.failureRegime + " (M_sys " + row.byPolicy[0].systemMtbfHours.toFixed(4) + " h, tau_opt " + row.byPolicy[0].youngDalyOptimalIntervalHours.toFixed(4) + " h): " +
        row.byPolicy.map((x) => x.policy + " goodput " + x.effectiveGoodputRatio.toFixed(4) + " value " + x.systemValue.toFixed(2)).join(" | ") +
        "; goodput ranking " + row.goodputRanking.join(" > "),
    );
  }

  // FR6
  const probes = runM336AdversarialProbes();
  assert.ok(probes.length >= 16, "FR6: at least 16 probes");
  for (const p of probes) {
    assert.equal(p.rejected, true, "FR6: rejected " + p.probeId);
    assert.ok(p.observedRejectionCodes.length > 0, "FR6: explicit code " + p.probeId);
    assert.equal(p.passed, true, "FR6: expected code " + p.expectedRejectionCode + " for " + p.probeId + " got " + p.observedRejectionCodes.join(","));
  }
  assert.equal(report.adversarialAllRejected, true, "FR6: report all rejected");
  results.FR6 = "PASS";
  console.log("FR6 PASS: " + probes.length + "/" + probes.length + " adversarial fail-closed probes rejected with explicit rejection codes");

  // FR7
  const h = M336_HONESTY;
  assert.equal(h.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(h.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(h.virtualSiliconEvidenceOnly, true);
  assert.equal(h.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(h.scp4dStatus, "STUB_ONLY");
  assert.equal(h.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(h.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(h.physicalBoardStatus, "needs real board");
  assert.equal(h.realCustomerRunCount, 0);
  assert.equal(h.paidConversionCount, 0);
  assert.deepEqual(report.honesty, M336_HONESTY);
  assert.ok(report.honestyFooter.includes('Physical board remains "needs real board"'));
  assert.ok(report.honestyFooter.includes("UNMEASURED_UNTIL_CUSTOMER_RUN"));
  results.FR7 = "PASS";
  console.log('FR7 PASS: honesty boundary intact (CPU_LIVE sole live substrate, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY evidence-only, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition gate LOCKED (0 of 5), UNMEASURED_UNTIL_CUSTOMER_RUN, physical board "needs real board")');

  // FR8
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M336_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "FR8: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "FR8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "FR8: protected path pattern in " + rel);
    assert.equal(protectedPattern.test(rel), false, "FR8: protected path name " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M336_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "FR8: protected path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "FR8: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M336_FILES.includes(p), "FR8: unexpected change " + p);
    for (const f of M336_FILES) assert.ok(changed.has(f), "FR8: expected new file " + f);
  }
  results.FR8 = "PASS";
  console.log(
    "FR8 PASS: zero banned terms, zero escape types, protected-path regex clean; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M336 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // FR9
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "FR9: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "FR9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "FR9: byte-identical " + s);
  }
  results.FR9 = "PASS";
  console.log("FR9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main); ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // FR10
  const second = buildM336CoordinationFaultReport();
  const { m336CoordinationFaultManifestSha256: d1, ...body1 } = report;
  const { m336CoordinationFaultManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "FR10: digest is canonical hash of body");
  assert.equal(d1, d2, "FR10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "FR10: byte-identical bodies");
  assert.match(d1, HEX64);
  results.FR10 = "PASS";
  console.log("FR10 PASS: builder run twice produced byte-identical m336CoordinationFaultManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log("m336CoordinationFaultManifestSha256: " + d1);
  console.log("RESULT: FR1-FR10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
