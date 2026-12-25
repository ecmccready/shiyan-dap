/**
 * M348 verification suite (WL348_1-WL348_10): Agent-Acquired Distributed Workload Intake
 * Contract & Fail-Closed Admission Validator. PR 1 of 20 in the M348-M367 Agent-Acquired
 * Distributed Workload Loop rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M348_ACQUISITION_CHANNELS,
  M348_CONTRACT,
  M348_HONESTY,
  M348_REFERENCE_WORKLOAD_SUBMISSIONS,
  M348_WORKLOAD_KINDS,
  admitAgentAcquiredWorkload,
  buildM348AgentWorkloadIntakeManifest,
  canonicalJson,
  computeM348PayloadDigest,
  runM348AdversarialProbes,
  sha256Hex,
  verifyM348IntakeReceipt,
} from "../src/lib/agent-workload-loop/m348-agent-workload-intake";

const ROOT = process.cwd();
const M348_FILES = [
  "src/lib/agent-workload-loop/m348-agent-workload-intake.ts",
  "scripts/check-m348-agent-workload-intake.ts",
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
  "fixtures/",
  "README.md",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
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
  const manifest = buildM348AgentWorkloadIntakeManifest();
  const refs = M348_REFERENCE_WORKLOAD_SUBMISSIONS;

  // WL348_1: contract identity and canonical reference batch shape.
  assert.equal(M348_CONTRACT, "aethel.agent-workload-loop.m348-agent-workload-intake/1", "WL348_1: contract");
  assert.equal(refs.length, 4, "WL348_1: four reference submissions");
  assert.deepEqual(refs.map((r) => r.workloadKind).sort(), [...M348_WORKLOAD_KINDS].sort(), "WL348_1: all four workload kinds covered");
  assert.deepEqual(refs.map((r) => r.acquisitionChannel).sort(), [...M348_ACQUISITION_CHANNELS].sort(), "WL348_1: all four acquisition channels covered");
  assert.equal(new Set(refs.map((r) => r.tenantId)).size, 4, "WL348_1: distinct tenants");
  for (const r of refs) {
    assert.equal(r.claimedSubstrate, "CPU_LIVE");
    assert.equal(r.virtualSiliconEvidenceOnly, true);
    assert.equal(r.canOverrideCpuGate, false);
    assert.equal(r.verificationOracleSpec.mode, "exact_sha256_parity");
    assert.equal(r.verificationOracleSpec.deterministicRequired, true);
    assert.equal(r.costBudget.requireZeroConservationResidual, true);
    assert.equal(r.tenantIsolation, "TENANT_SCOPED");
    assert.equal(computeM348PayloadDigest(r), r.payloadDigestSha256, "WL348_1: sealed payload digest " + r.workloadId);
  }
  results.WL348_1 = "PASS";
  console.log("WL348_1 PASS: contract " + M348_CONTRACT + "; 4 reference submissions cover 4 workload kinds and 4 acquisition channels with sealed canonical payload digests");

  // WL348_2: 4/4 admitted with valid SHA-256 receipts.
  const receipts = refs.map((r) => {
    const res = admitAgentAcquiredWorkload(r);
    assert.equal(res.admitted, true, "WL348_2: admitted " + r.workloadId);
    assert.ok(res.receipt !== null, "WL348_2: receipt issued " + r.workloadId);
    assert.match(res.receipt.intakeReceiptSha256, HEX64);
    assert.equal(verifyM348IntakeReceipt(res.receipt), true, "WL348_2: receipt digest recomputes " + r.workloadId);
    assert.equal(res.receipt.payloadDigestSha256, r.payloadDigestSha256);
    assert.equal(res.receipt.executionSubstrate, "CPU_LIVE");
    assert.equal(res.receipt.executed, false, "WL348_2: admission is intake only");
    assert.equal(res.receipt.nextLoopStage, "CONSTRAINT_DISCOVERY");
    return res.receipt;
  });
  assert.equal(new Set(receipts.map((r) => r.intakeReceiptSha256)).size, 4, "WL348_2: distinct receipts");
  assert.equal(manifest.referenceAdmittedCount, 4);
  assert.equal(manifest.allReferenceSubmissionsAdmitted, true);
  results.WL348_2 = "PASS";
  console.log("WL348_2 PASS: 4/4 reference submissions admitted with recomputable SHA-256 intake receipts: " + receipts.map((r) => r.intakeReceiptSha256.slice(0, 12)).join(", "));

  // WL348_3: determinism across repeated runs, including key-order independence.
  for (let i = 0; i < refs.length; i++) {
    const again = admitAgentAcquiredWorkload(JSON.parse(JSON.stringify(refs[i])) as unknown);
    assert.ok(again.receipt !== null);
    assert.equal(again.receipt.intakeReceiptSha256, receipts[i].intakeReceiptSha256, "WL348_3: repeated receipt identical");
    const reversed: Record<string, unknown> = {};
    for (const k of Object.keys(refs[i]).sort().reverse()) reversed[k] = (refs[i] as unknown as Record<string, unknown>)[k];
    const reordered = admitAgentAcquiredWorkload(reversed);
    assert.ok(reordered.receipt !== null, "WL348_3: key order does not affect admission");
    assert.equal(reordered.receipt.intakeReceiptSha256, receipts[i].intakeReceiptSha256, "WL348_3: key-order independent receipt");
  }
  const tamperedReceipt = { ...receipts[0], problemSize: receipts[0].problemSize + 1 };
  assert.equal(verifyM348IntakeReceipt(tamperedReceipt), false, "WL348_3: tampered receipt detected");
  results.WL348_3 = "PASS";
  console.log("WL348_3 PASS: receipts deterministic across repeated admissions and independent of key order; tampered receipt digest detected");

  // WL348_4: adversarial fail-closed probe suite.
  const probes = runM348AdversarialProbes();
  assert.ok(probes.length >= 20, "WL348_4: at least 20 adversarial probes");
  assert.equal(new Set(probes.map((p) => p.probeId)).size, probes.length, "WL348_4: distinct probe ids");
  for (const p of probes) {
    assert.equal(p.rejectedFailClosed, true, "WL348_4: rejected " + p.probeId + " " + p.description);
    assert.equal(p.receiptIssued, false, "WL348_4: no receipt for " + p.probeId);
    assert.ok(p.rejectionCodes.length > 0, "WL348_4: rejection code present " + p.probeId);
  }
  const requiredCodes = [
    "REJECTED_UNSUPPORTED_CLAIMED_SUBSTRATE",
    "REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN",
    "REJECTED_VIRTUAL_SILICON_MUST_BE_EVIDENCE_ONLY",
    "REJECTED_NON_DETERMINISTIC_ORACLE",
    "REJECTED_NONZERO_CONSERVATION_RESIDUAL_ALLOWED",
    "REJECTED_WORKER_BOUNDS_INVALID",
    "REJECTED_PROBLEM_SIZE_OUT_OF_BOUNDS",
    "REJECTED_PAYLOAD_DIGEST_MISMATCH",
    "REJECTED_MISSING_OR_BLANK_IDENTIFIER",
    "REJECTED_MISSING_TENANT_ISOLATION",
    "REJECTED_FABRICATED_ACHIEVED_SAVINGS_CLAIM",
    "REJECTED_UNVERIFIED_EXTERNAL_PERFORMANCE_CLAIM",
    "REJECTED_MALFORMED_SUBMISSION",
  ];
  const seen = new Set(probes.flatMap((p) => [...p.rejectionCodes]));
  for (const c of requiredCodes) assert.ok(seen.has(c as (typeof probes)[number]["rejectionCodes"][number]), "WL348_4: probe coverage for " + c);
  const substrateProbes = probes.filter((p) => /GPU|TPU|HBM|RDMA|FPGA|ASIC/.test(p.description));
  assert.ok(substrateProbes.length >= 6, "WL348_4: GPU/TPU/FPGA/ASIC/HBM/RDMA substrate claims probed");
  for (const p of substrateProbes) assert.ok(p.rejectionCodes.includes("REJECTED_UNSUPPORTED_CLAIMED_SUBSTRATE"), "WL348_4: substrate code " + p.probeId);
  assert.equal(manifest.adversarialProbesRejectedCount, probes.length);
  assert.equal(manifest.allAdversarialProbesRejectedFailClosed, true);
  results.WL348_4 = "PASS";
  console.log("WL348_4 PASS: " + probes.length + "/" + probes.length + " adversarial probes rejected fail-closed with no receipt issued (" + requiredCodes.length + " required rejection codes covered)");

  // WL348_5: direct edge cases outside the probe table.
  const base = JSON.parse(JSON.stringify(refs[0])) as Record<string, unknown>;
  const missingSubstrate = { ...base };
  delete missingSubstrate.claimedSubstrate;
  missingSubstrate.payloadDigestSha256 = computeM348PayloadDigest(missingSubstrate);
  const r1 = admitAgentAcquiredWorkload(missingSubstrate);
  assert.equal(r1.admitted, false);
  assert.ok(r1.rejectionCodes.includes("REJECTED_UNSUPPORTED_CLAIMED_SUBSTRATE"));
  const stringOverride: Record<string, unknown> = { ...base, canOverrideCpuGate: "false" };
  stringOverride.payloadDigestSha256 = computeM348PayloadDigest(stringOverride);
  assert.equal(admitAgentAcquiredWorkload(stringOverride).admitted, false, "WL348_5: string \"false\" is not boolean false");
  const nanSize: Record<string, unknown> = { ...base, problemSize: Number.NaN };
  nanSize.payloadDigestSha256 = computeM348PayloadDigest(nanSize);
  assert.equal(admitAgentAcquiredWorkload(nanSize).admitted, false, "WL348_5: NaN problem size rejected");
  const infBudget: Record<string, unknown> = { ...base, costBudget: { ...(base.costBudget as Record<string, unknown>), maxTotalCostUnits: Number.POSITIVE_INFINITY } };
  infBudget.payloadDigestSha256 = computeM348PayloadDigest(infBudget);
  assert.equal(admitAgentAcquiredWorkload(infBudget).admitted, false, "WL348_5: infinite budget rejected");
  const upperDigest = { ...base, payloadDigestSha256: String(base.payloadDigestSha256).toUpperCase() };
  const r5 = admitAgentAcquiredWorkload(upperDigest);
  assert.equal(r5.admitted, false, "WL348_5: non-canonical digest rejected");
  assert.equal(admitAgentAcquiredWorkload(undefined).admitted, false);
  assert.equal(admitAgentAcquiredWorkload(42).admitted, false);
  results.WL348_5 = "PASS";
  console.log("WL348_5 PASS: edge cases rejected fail-closed (missing substrate, non-boolean override flag, NaN size, infinite budget, uppercase digest, undefined, number)");

  // WL348_6: honesty boundaries.
  assert.equal(manifest.substrateStatus, "CPU_LIVE_SOLE_LIVE");
  assert.equal(manifest.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(manifest.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(manifest.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(manifest.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(manifest.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(manifest.physicalBoardStatus, "needs real board");
  assert.equal(manifest.autoMergeAllowed, false);
  assert.equal(M348_HONESTY.canOverrideCpuGate, false);
  assert.equal(M348_HONESTY.cpuLiveAlwaysGoverns, true);
  assert.equal(M348_HONESTY.claimedAchievedSavings, false);
  for (const rc of receipts) assert.deepEqual(rc.honesty, M348_HONESTY, "WL348_6: receipt carries honesty block");
  assert.equal(manifest.admissionIsIntakeOnly, true);
  assert.equal(manifest.executesWorkload, false);
  results.WL348_6 = "PASS";
  console.log("WL348_6 PASS: honesty boundaries hold (CPU_LIVE sole live, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY, acquisition gate LOCKED_0_OF_5, savings UNMEASURED_UNTIL_CUSTOMER_RUN, physical board \"needs real board\", autoMergeAllowed false)");

  // WL348_7: upstream Distributed Compute Fabric present on origin/main and untouched.
  const upstream = [
    "src/lib/distributed-fabric/m328-system-value-ledger.ts",
    "src/lib/distributed-fabric/m341-agent-native-fabric-contract.ts",
  ];
  for (const u of upstream) {
    assert.ok(existsSync(path.join(ROOT, u)), "WL348_7: upstream present " + u);
    assert.equal(git("diff --name-only origin/main -- " + u).trim(), "", "WL348_7: upstream untouched " + u);
  }
  results.WL348_7 = "PASS";
  console.log("WL348_7 PASS: upstream M328 value ledger and M341 agent-native fabric contract present and untouched");

  // WL348_8: banned terms, self-contained imports, single-PR scope.
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M348_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "WL348_8: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "WL348_8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "WL348_8: protected path pattern in " + rel);
    const imports = [...text.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
    assert.ok(imports.length > 0, "WL348_8: imports found " + rel);
    for (const imp of imports) {
      assert.ok(
        imp.startsWith("node:") || imp === "../src/lib/agent-workload-loop/m348-agent-workload-intake",
        "WL348_8: self-contained import " + imp + " in " + rel,
      );
    }
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M348_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "WL348_8: protected path " + p);
  }
  if (!regressionMode) {
    assert.deepEqual([...changed].sort(), [...M348_FILES].sort(), "WL348_8: single-PR diff allowlist exactly the 2 new M348 files");
  } else {
    for (const f of M348_FILES) assert.ok(existsSync(path.join(ROOT, f)), "WL348_8: M348 file present " + f);
  }
  results.WL348_8 = "PASS";
  console.log(
    "WL348_8 PASS: zero banned terms, zero escape types, protected-path regex clean, imports limited to node built-ins; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M348 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // WL348_9: sealed ACV scripts untouched.
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "WL348_9: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "WL348_9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "WL348_9: byte-identical " + s);
  }
  results.WL348_9 = "PASS";
  console.log("WL348_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main); ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // WL348_10: manifest digest determinism.
  const second = buildM348AgentWorkloadIntakeManifest();
  const { m348AgentWorkloadIntakeManifestSha256: d1, ...body1 } = manifest;
  const { m348AgentWorkloadIntakeManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "WL348_10: digest is canonical hash of body");
  assert.equal(d1, d2, "WL348_10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "WL348_10: byte-identical bodies");
  assert.match(d1, HEX64);
  results.WL348_10 = "PASS";
  console.log("WL348_10 PASS: builder run twice produced byte-identical m348AgentWorkloadIntakeManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(
    JSON.stringify({
      milestone: "M348",
      checks: results,
      passed: passed + "/10",
      referenceAdmitted: manifest.referenceAdmittedCount + "/" + manifest.referenceSubmissionCount,
      adversarialProbesRejected: manifest.adversarialProbesRejectedCount + "/" + manifest.adversarialProbeCount,
      m348AgentWorkloadIntakeManifestSha256: d1,
      regressionMode,
    }),
  );
  console.log("m348AgentWorkloadIntakeManifestSha256: " + d1);
  console.log("RESULT: WL348_1-WL348_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
