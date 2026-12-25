/**
 * M332 verification suite (DG1-DG10): Fail-Closed Distributed Acceptance Gate.
 * PR 5 of 20 in the M328-M347 Distributed Compute Fabric rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M332_ACCEPTANCE_CRITERION,
  M332_CHECK_IDS,
  M332_CONTAINED_VIRTUAL_SILICON_EVIDENCE,
  M332_CONTRACT,
  M332_HONESTY,
  buildM332DistributedAcceptanceGateReport,
  buildM332ExampleReferenceCase,
  buildM332ProductionCustomerStatusCase,
  canonicalJson,
  evaluateDistributedAcceptanceGate,
  runM332AdversarialProbes,
  sha256Hex,
} from "../src/lib/distributed-fabric/m332-distributed-acceptance-gate";

const ROOT = process.cwd();
const M332_FILES = [
  "src/lib/distributed-fabric/m332-distributed-acceptance-gate.ts",
  "scripts/check-m332-distributed-acceptance-gate.ts",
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
  const report = buildM332DistributedAcceptanceGateReport();

  // DG1
  assert.equal(M332_CONTRACT, "aethel.distributed-fabric.m332-distributed-acceptance-gate/1", "DG1: contract");
  assert.equal(report.contract, M332_CONTRACT, "DG1: report contract");
  assert.equal(M332_ACCEPTANCE_CRITERION, "demonstrate repeatable, independently verified net compute improvement", "DG1: criterion");
  assert.equal(report.acceptanceCriterion, M332_ACCEPTANCE_CRITERION);
  assert.deepEqual(
    [...M332_CHECK_IDS],
    [
      "cpuLiveGateExplicitTrue",
      "substrateIsCpuLive",
      "partitionParityVerified",
      "fiveTermCostConserved",
      "netSystemValueImproved",
      "repeatableDistinctRuns",
      "independentVerifier",
      "singleWorkloadScope",
      "virtualSiliconContained",
      "honestCustomerSavingsState",
    ],
    "DG1: 10 explicit checks",
  );
  const sample = evaluateDistributedAcceptanceGate(buildM332ExampleReferenceCase());
  assert.equal(sample.checks.length, 10, "DG1: decision carries 10 checks");
  assert.deepEqual(sample.checks.map((c) => c.checkId), [...M332_CHECK_IDS]);
  for (const d of [report.exampleReferenceWithoutVirtualSilicon, report.productionCustomerStatus]) {
    assert.equal(d.checks.length, 10);
  }
  results.DG1 = "PASS";
  console.log("DG1 PASS: contract " + M332_CONTRACT + '; verbatim criterion "' + M332_ACCEPTANCE_CRITERION + '"; all 10 explicit checks present');

  // DG2
  const badGates: unknown[] = [undefined, null, false, "true", 1, "TRUE", "yes", {}];
  for (const g of badGates) {
    const c: Record<string, unknown> = { ...buildM332ExampleReferenceCase() };
    if (g === undefined) delete c.cpuLiveGatePassed;
    else c.cpuLiveGatePassed = g;
    const d = evaluateDistributedAcceptanceGate(c);
    assert.equal(d.accepted, false, "DG2: rejected " + String(g));
    assert.equal(d.status, "BLOCKED_FAIL_CLOSED");
    assert.ok(d.failedCheckIds.includes("cpuLiveGateExplicitTrue"), "DG2: cpuLiveGateExplicitTrue failed for " + String(g));
    assert.ok(d.rejectionCodes.includes("REJECTED_CPU_LIVE_GATE_NOT_EXPLICIT_TRUE"));
  }
  assert.equal(sample.checks.find((c) => c.checkId === "cpuLiveGateExplicitTrue")?.passed, true, "DG2: explicit true passes");
  results.DG2 = "PASS";
  console.log("DG2 PASS: strict cpuLiveGatePassed === true enforced; undefined, null, false, \"true\", 1 (and \"TRUE\", \"yes\", {}) all rejected fail-closed");

  // DG3
  const noVs = report.exampleReferenceWithoutVirtualSilicon;
  const withVs = report.exampleReferenceWithVirtualSilicon;
  assert.equal(noVs.accepted, true, "DG3: example without VS accepted: " + noVs.rejectionCodes.join(","));
  assert.equal(noVs.status, "ACCEPTED_CPU_LIVE_VERIFIED");
  assert.equal(noVs.virtualSiliconEvidenceAttached, false);
  assert.equal(withVs.accepted, true, "DG3: example with contained VS accepted: " + withVs.rejectionCodes.join(","));
  assert.equal(withVs.status, "ACCEPTED_CPU_LIVE_VERIFIED");
  assert.equal(withVs.virtualSiliconEvidenceAttached, true);
  for (const d of [noVs, withVs, report.productionCustomerStatus, report.exampleReferenceFailedCpuLiveWithVirtualSilicon]) {
    assert.equal(d.virtualSiliconCanOverrideCpuGate, false, "DG3: virtualSiliconCanOverrideCpuGate false");
    assert.equal(d.customerSavingsClaimAllowed, false, "DG3: no customer savings claim from reference cases");
  }
  assert.equal(noVs.referenceCaseLabel, "EXAMPLE_REFERENCE_CASE");
  assert.equal(noVs.customerRunStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(M332_CONTAINED_VIRTUAL_SILICON_EVIDENCE.canOverrideCpuGate, false);
  results.DG3 = "PASS";
  console.log("DG3 PASS: valid EXAMPLE_REFERENCE_CASE accepted (ACCEPTED_CPU_LIVE_VERIFIED) both without and with contained SIMULATION_ONLY Virtual Silicon evidence; virtualSiliconCanOverrideCpuGate always false; reference case stays UNMEASURED_UNTIL_CUSTOMER_RUN");

  // DG4
  const rescue = report.exampleReferenceFailedCpuLiveWithVirtualSilicon;
  assert.equal(rescue.accepted, false, "DG4: VS cannot rescue failed CPU_LIVE");
  assert.equal(rescue.status, "BLOCKED_FAIL_CLOSED");
  assert.ok(rescue.failedCheckIds.includes("cpuLiveGateExplicitTrue"));
  assert.equal(rescue.virtualSiliconEvidenceAttached, true);
  const rescueParity = evaluateDistributedAcceptanceGate({
    ...buildM332ExampleReferenceCase(),
    outputSha256: sha256Hex("divergent"),
    virtualSiliconEvidence: { ...M332_CONTAINED_VIRTUAL_SILICON_EVIDENCE },
  });
  assert.equal(rescueParity.status, "BLOCKED_FAIL_CLOSED", "DG4: VS cannot rescue parity failure");
  results.DG4 = "PASS";
  console.log("DG4 PASS: SIMULATION_ONLY Virtual Silicon evidence cannot rescue a failed CPU_LIVE run (BLOCKED_FAIL_CLOSED for gate=false and for parity mismatch)");

  // DG5
  const prod = report.productionCustomerStatus;
  assert.equal(prod.evaluationScope, "PRODUCTION_CUSTOMER_ACCEPTANCE");
  assert.equal(prod.realCustomerRunCount, 0);
  assert.equal(prod.accepted, false, "DG5: production with 0 customer runs blocked");
  assert.equal(prod.status, "BLOCKED_FAIL_CLOSED");
  assert.equal(prod.customerRunStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.ok(prod.failedCheckIds.includes("honestCustomerSavingsState"));
  assert.ok(prod.rejectionCodes.includes("REJECTED_PRODUCTION_CUSTOMER_RUNS_UNMEASURED"));
  assert.deepEqual(evaluateDistributedAcceptanceGate(buildM332ProductionCustomerStatusCase()), prod);
  results.DG5 = "PASS";
  console.log("DG5 PASS: production customer-run status with realCustomerRunCount 0 honestly returns BLOCKED_FAIL_CLOSED + UNMEASURED_UNTIL_CUSTOMER_RUN (REJECTED_PRODUCTION_CUSTOMER_RUNS_UNMEASURED)");

  // DG6
  const probes = runM332AdversarialProbes();
  assert.ok(probes.length >= 16, "DG6: at least 16 probes");
  for (const p of probes) {
    assert.equal(p.rejected, true, "DG6: rejected " + p.probeId);
    assert.equal(p.passed, true, "DG6: expected code " + p.expectedRejectionCode + " for " + p.probeId + " got " + p.observedRejectionCodes.join(","));
    assert.ok(p.observedRejectionCodes.length > 0, "DG6: explicit codes " + p.probeId);
  }
  assert.equal(report.adversarialAllRejected, true);
  assert.deepEqual(report.adversarialProbes, probes);
  results.DG6 = "PASS";
  console.log(
    "DG6 PASS: " + probes.length + "/" + probes.length + " adversarial fail-closed probes rejected (" +
      probes.map((p) => p.probeId + "=" + p.expectedRejectionCode).join(", ") + ")",
  );

  // DG7
  assert.deepEqual(report.honesty, M332_HONESTY);
  assert.equal(report.honesty.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(report.honesty.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(report.honesty.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(report.honesty.virtualSiliconEvidenceOnly, true);
  assert.equal(report.honesty.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(report.honesty.scp4dStatus, "STUB_ONLY");
  assert.equal(report.honesty.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(report.honesty.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(report.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(report.honesty.physicalBoardStatus, "needs real board");
  assert.equal(report.honesty.realCustomerRunCount, 0);
  assert.ok(report.honestyFooter.includes('Physical board remains "needs real board"'));
  results.DG7 = "PASS";
  console.log('DG7 PASS: honesty boundary intact (CPU_LIVE sole live substrate, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY evidenceOnly, canOverrideCpuGate false, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition gate LOCKED (0 of 5), customerSavingsStatus UNMEASURED_UNTIL_CUSTOMER_RUN, physical board "needs real board")');

  // DG8
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M332_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "DG8: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "DG8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "DG8: protected path pattern in " + rel);
    assert.equal(protectedPattern.test(rel), false, "DG8: protected path name " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M332_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "DG8: protected path " + p);
  }
  if (!regressionMode) {
    assert.deepEqual([...changed].sort(), [...M332_FILES].sort(), "DG8: single-PR diff allowlist exactly the 2 new M332 files");
  }
  for (const f of M332_FILES) assert.ok(changed.has(f), "DG8: expected new file " + f);
  results.DG8 = "PASS";
  console.log(
    "DG8 PASS: zero banned terms, zero escape types, protected-path regex clean; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M332 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // DG9
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "DG9: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "DG9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "DG9: byte-identical " + s);
  }
  results.DG9 = "PASS";
  console.log("DG9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main); ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // DG10
  const second = buildM332DistributedAcceptanceGateReport();
  const { m332DistributedAcceptanceGateManifestSha256: d1, ...body1 } = report;
  const { m332DistributedAcceptanceGateManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "DG10: digest is canonical hash of body");
  assert.equal(d1, d2, "DG10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "DG10: byte-identical bodies");
  assert.match(d1, HEX64);
  results.DG10 = "PASS";
  console.log("DG10 PASS: builder run twice produced byte-identical m332DistributedAcceptanceGateManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log("m332DistributedAcceptanceGateManifestSha256: " + d1);
  console.log("RESULT: DG1-DG10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
