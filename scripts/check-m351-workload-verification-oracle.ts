/**
 * M351 verification suite (WL351_1-WL351_10): Independent Workload Verification Oracle & Determinism Harness.
 * PR 4 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M351_CANONICAL_WORKLOADS,
  M351_CONTRACT,
  M351_HONESTY,
  M351_NEW_FILES,
  M351_WORKLOAD_KINDS,
  buildM351ReferenceCandidate,
  buildM351VerificationOracleManifest,
  canonicalJson,
  canonicalSha256,
  checkM351ReplayDeterminism,
  computeM351CertificateDigest,
  digestM351Output,
  executeM351ReferenceKernel,
  sha256Hex,
  verifyCandidateExecutionResult,
  type CandidateExecutionResult,
  type M351OracleReasonCode,
} from "../src/lib/agent-workload-loop/m351-workload-verification-oracle";
import { evaluateFabricValueEntry, sumFabricCostBreakdown } from "../src/lib/distributed-fabric/m328-system-value-ledger";

const ROOT = process.cwd();
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";
const ACV_27_SEALED_SHA256 = "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2";
const ACV_28_SEALED_SHA256 = "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d";
const HEX64 = /^[0-9a-f]{64}$/;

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
  "src/lib/distributed-fabric/",
  "src/app/page.tsx",
  ".github/workflows/",
];

type Mutable = Record<string, unknown>;

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}
function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function flipHex(d: string): string {
  const first = d[0] === "0" ? "1" : "0";
  return first + d.slice(1);
}

/** Mutates a reference candidate and re-seals its certificate unless keepCertificate is set. */
function mutate(base: CandidateExecutionResult, patch: Mutable, keepCertificate = false): Mutable {
  const m: Mutable = { ...clone(base), ...patch };
  if (!keepCertificate) m.certificateDigestSha256 = computeM351CertificateDigest(m);
  return m;
}

interface Probe {
  readonly label: string;
  readonly input: unknown;
  readonly expectReason?: M351OracleReasonCode;
}

function main(): void {
  const results: Record<string, string> = {};

  // WL351_1 contract, catalogue, independent mergeability
  assert.equal(M351_CONTRACT, "aethel.agent-workload-loop.m351-workload-verification-oracle/1", "WL351_1: contract");
  assert.equal(M351_CANONICAL_WORKLOADS.length, 4, "WL351_1: four canonical workloads");
  assert.deepEqual(M351_CANONICAL_WORKLOADS.map((w) => w.workloadKind), [...M351_WORKLOAD_KINDS], "WL351_1: canonical kind order");
  assert.equal(new Set(M351_CANONICAL_WORKLOADS.map((w) => w.workloadId)).size, 4, "WL351_1: distinct workload ids");
  for (const f of M351_NEW_FILES) {
    const text = readFileSync(path.join(ROOT, f), "utf8");
    assert.equal(/from\s+["'][^"']*m3(48|49)/.test(text), false, "WL351_1: no import from open M348/M349 " + f);
    assert.equal(/from\s+["'][^"']*m350/.test(text), false, "WL351_1: no import from open M350 " + f);
    assert.equal(/import\(/.test(text), false, "WL351_1: no dynamic import " + f);
  }
  const libText = readFileSync(path.join(ROOT, M351_NEW_FILES[0]), "utf8");
  assert.ok(libText.includes("../distributed-fabric/m328-system-value-ledger"), "WL351_1: live M328 import");
  results.WL351_1 = "PASS";
  console.log("WL351_1 PASS: contract identity; 4 canonical workload kinds; live-imports merged M328 ledger; open M348/M349/M350 modules not imported");

  // WL351_2 independent reference kernels + replay determinism
  const replays = M351_CANONICAL_WORKLOADS.map((w) => checkM351ReplayDeterminism(w.workloadId));
  for (const r of replays) {
    assert.equal(r.replayDeterministic, true, "WL351_2: replay deterministic " + r.workloadId);
    assert.equal(r.replayDigestsSha256[0], r.replayDigestsSha256[1], "WL351_2: replay digests identical " + r.workloadId);
    assert.match(r.referenceOutputDigestSha256, HEX64, "WL351_2: digest hex " + r.workloadId);
    assert.ok(r.referenceOutputElementCount > 0, "WL351_2: positive element count " + r.workloadId);
    const ref = executeM351ReferenceKernel(r.workloadId);
    assert.equal(ref.substrate, "CPU_LIVE");
    assert.equal(ref.output.length, r.referenceOutputElementCount, "WL351_2: output length = element count");
    assert.equal(digestM351Output(r.workloadKind, r.workloadId, ref.output), r.referenceOutputDigestSha256, "WL351_2: digest recomputes");
    for (const v of ref.output) assert.ok(Number.isFinite(v), "WL351_2: finite reference output");
  }
  assert.equal(new Set(replays.map((r) => r.referenceOutputDigestSha256)).size, 4, "WL351_2: distinct reference digests");
  const expectedCounts: Record<string, number> = {
    partitioned_reduction: 128,
    stride_memory_kernel: 131_072,
    iterative_barrier_stencil: 65_536,
    pipeline_transform: 98_304,
  };
  for (const r of replays) assert.equal(r.referenceOutputElementCount, expectedCounts[r.workloadKind], "WL351_2: expected element count " + r.workloadKind);
  results.WL351_2 = "PASS";
  console.log(
    "WL351_2 PASS: 4/4 independent single-threaded CPU_LIVE reference kernels replay-deterministic (two independent replays, identical SHA-256 + element counts): " +
      replays.map((r) => r.workloadKind + "=" + r.referenceOutputDigestSha256.slice(0, 12) + "…/" + r.referenceOutputElementCount).join(", "),
  );

  // WL351_3 reference candidates verified (digest-only and materialized output)
  const verifiedSummary: Mutable[] = [];
  for (const w of M351_CANONICAL_WORKLOADS) {
    for (const materialized of [false, true]) {
      const cand = buildM351ReferenceCandidate(w.workloadId, "reference-single-thread", materialized);
      const v = verifyCandidateExecutionResult(cand);
      const tag = w.workloadKind + (materialized ? " (materialized)" : " (digest-only)");
      assert.equal(v.verdict, "VERIFIED_USEFUL_COMPUTATION", "WL351_3: verified " + tag + " " + v.reasonCodes.join(","));
      assert.deepEqual([...v.reasonCodes], [], "WL351_3: no reasons " + tag);
      for (const [k, ok] of Object.entries(v.checks)) assert.equal(ok, true, "WL351_3: check " + k + " " + tag);
      assert.equal(v.candidateOutputDigestSha256, v.referenceOutputDigestSha256, "WL351_3: parity " + tag);
      assert.equal(v.candidateOutputElementCount, v.referenceOutputElementCount, "WL351_3: count " + tag);
      assert.equal(v.conservationResidual, 0, "WL351_3: residual 0 " + tag);
      assert.equal(v.m328LedgerAccepted, true, "WL351_3: M328 accepted " + tag);
      assert.equal(v.verifiedUsefulComputationUnits, v.referenceOutputElementCount, "WL351_3: units = verified elements " + tag);
      assert.ok(v.verifiedUsefulComputationUnits > 0 && v.verifiedSystemValue > 0, "WL351_3: positive verified Value " + tag);
      const ledger = evaluateFabricValueEntry({
        entryId: "m351-check-" + w.workloadKind,
        workloadId: w.workloadId,
        scaleTier: "CELL",
        provenance: "CPU_LIVE",
        verifiedUsefulComputation: v.verifiedUsefulComputationUnits,
        costBreakdown: { ...w.referenceCostBreakdown },
        totalCostUnits: sumFabricCostBreakdown(w.referenceCostBreakdown),
        canOverrideCpuGate: false,
      });
      assert.ok(ledger.ok, "WL351_3: live M328 ledger accepts verified entry " + tag);
      if (ledger.ok) {
        assert.equal(ledger.entry.conservationResidual, 0, "WL351_3: live M328 residual 0 " + tag);
        assert.equal(ledger.entry.systemValue, v.verifiedSystemValue, "WL351_3: Value equals live M328 systemValue " + tag);
      }
      const { verificationSha256, ...body } = v;
      assert.equal(verificationSha256, canonicalSha256(body), "WL351_3: verification digest recomputes " + tag);
      if (!materialized) {
        verifiedSummary.push({
          workloadKind: w.workloadKind,
          verdict: v.verdict,
          verifiedUsefulComputationUnits: v.verifiedUsefulComputationUnits,
          totalCostUnits: v.totalCostUnits,
          verifiedSystemValue: v.verifiedSystemValue,
          conservationResidual: v.conservationResidual,
        });
      }
    }
  }
  results.WL351_3 = "PASS";
  console.log(
    "WL351_3 PASS: 4/4 canonical workloads VERIFIED_USEFUL_COMPUTATION (digest-only and materialized output) with exact SHA-256 parity, element-count match, replay determinism and 5-term M328 conservation residual 0; verified Value = " +
      verifiedSummary.map((s) => String(s.workloadKind) + ":" + Number(s.verifiedSystemValue).toFixed(6)).join(", "),
  );

  // WL351_4 determinism of verification records
  for (const w of M351_CANONICAL_WORKLOADS) {
    const a = verifyCandidateExecutionResult(buildM351ReferenceCandidate(w.workloadId, "reference-single-thread", false));
    const b = verifyCandidateExecutionResult(buildM351ReferenceCandidate(w.workloadId, "reference-single-thread", false));
    assert.equal(a.verificationSha256, b.verificationSha256, "WL351_4: verification record deterministic " + w.workloadKind);
  }
  results.WL351_4 = "PASS";
  console.log("WL351_4 PASS: repeated oracle verifications of each reference candidate produce byte-identical verificationSha256 records");

  // WL351_5 substrate honesty on verified path
  for (const w of M351_CANONICAL_WORKLOADS) {
    const v = verifyCandidateExecutionResult(buildM351ReferenceCandidate(w.workloadId, "reference-single-thread", false));
    assert.equal(v.substrate, "CPU_LIVE");
    assert.equal(v.virtualSiliconEvidenceOnly, true);
    assert.equal(v.canOverrideCpuGate, false);
    assert.equal(v.cpuLiveAlwaysGoverns, true);
    assert.equal(v.claimedUnitsHonored, false);
  }
  assert.equal(M351_HONESTY.substrateStatus, "CPU_LIVE_SOLE_LIVE");
  assert.equal(M351_HONESTY.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(M351_HONESTY.hbmStatus, "NOT_AVAILABLE");
  assert.equal(M351_HONESTY.rdmaStatus, "NOT_AVAILABLE");
  assert.equal(M351_HONESTY.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(M351_HONESTY.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(M351_HONESTY.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(M351_HONESTY.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(M351_HONESTY.physicalBoardStatus, "needs real board");
  results.WL351_5 = "PASS";
  console.log("WL351_5 PASS: substrate honesty fields hold (CPU_LIVE_SOLE_LIVE, GPU/TPU/HBM/RDMA NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY evidence-only, canOverrideCpuGate=false, cpuLiveAlwaysGoverns=true, physical chip NOT_ESTABLISHED, acquisition LOCKED_0_OF_5, savings UNMEASURED_UNTIL_CUSTOMER_RUN, board \"needs real board\")");

  // WL351_6 + WL351_7 adversarial fail-closed probes
  const r0 = buildM351ReferenceCandidate(M351_CANONICAL_WORKLOADS[0].workloadId, "strategy-probe", true);
  const r1 = buildM351ReferenceCandidate(M351_CANONICAL_WORKLOADS[1].workloadId, "strategy-probe", false);
  const r2 = buildM351ReferenceCandidate(M351_CANONICAL_WORKLOADS[2].workloadId, "strategy-probe", true);
  const r3 = buildM351ReferenceCandidate(M351_CANONICAL_WORKLOADS[3].workloadId, "strategy-probe", false);
  const cost0 = { ...M351_CANONICAL_WORKLOADS[0].referenceCostBreakdown };

  const nanValues = Array.from(r0.candidateOutputValues ?? []);
  nanValues[3] = Number.NaN;
  const infValues = Array.from(r2.candidateOutputValues ?? []);
  infValues[10] = Number.POSITIVE_INFINITY;
  const ninfValues = Array.from(r2.candidateOutputValues ?? []);
  ninfValues[11] = Number.NEGATIVE_INFINITY;
  const flippedValues = Array.from(r0.candidateOutputValues ?? []);
  flippedValues[5] = (flippedValues[5] + 1) >>> 0;
  const truncatedValues = Array.from(r0.candidateOutputValues ?? []).slice(0, -1);
  const paddedValues = [...Array.from(r2.candidateOutputValues ?? []), 0];

  const probes: Probe[] = [
    { label: "bit-flipped output digest (reduction)", input: mutate(r0, { candidateOutputDigestSha256: flipHex(r0.candidateOutputDigestSha256) }), expectReason: "REJECTED_OUTPUT_DIGEST_MISMATCH" },
    { label: "bit-flipped output digest (stride, certificate re-sealed)", input: mutate(r1, { candidateOutputDigestSha256: flipHex(r1.candidateOutputDigestSha256) }), expectReason: "REJECTED_OUTPUT_DIGEST_MISMATCH" },
    { label: "uppercase / malformed digest", input: mutate(r3, { candidateOutputDigestSha256: r3.candidateOutputDigestSha256.toUpperCase() }), expectReason: "REJECTED_OUTPUT_DIGEST_MALFORMED" },
    { label: "silently truncated materialized output (values shorter, count unchanged)", input: mutate(r0, { candidateOutputValues: truncatedValues }), expectReason: "REJECTED_OUTPUT_VALUES_LENGTH_MISMATCH" },
    { label: "silent truncation (element count - 1)", input: mutate(r1, { candidateOutputElementCount: r1.candidateOutputElementCount - 1 }), expectReason: "REJECTED_OUTPUT_ELEMENT_COUNT_MISMATCH" },
    { label: "silent padding (element count + 1)", input: mutate(r3, { candidateOutputElementCount: r3.candidateOutputElementCount + 1 }), expectReason: "REJECTED_OUTPUT_ELEMENT_COUNT_MISMATCH" },
    { label: "padded materialized output", input: mutate(r2, { candidateOutputValues: paddedValues, candidateOutputElementCount: paddedValues.length }), expectReason: "REJECTED_OUTPUT_ELEMENT_COUNT_MISMATCH" },
    { label: "tampered output element with original digest", input: mutate(r0, { candidateOutputValues: flippedValues }), expectReason: "REJECTED_OUTPUT_VALUES_DIGEST_MISMATCH" },
    { label: "NaN output value", input: mutate(r0, { candidateOutputValues: nanValues }), expectReason: "REJECTED_NON_FINITE_OUTPUT_VALUE" },
    { label: "Infinity output value", input: mutate(r2, { candidateOutputValues: infValues }), expectReason: "REJECTED_NON_FINITE_OUTPUT_VALUE" },
    { label: "-Infinity output value", input: mutate(r2, { candidateOutputValues: ninfValues }), expectReason: "REJECTED_NON_FINITE_OUTPUT_VALUE" },
    { label: "negative output element count", input: mutate(r1, { candidateOutputElementCount: -r1.candidateOutputElementCount }), expectReason: "REJECTED_NEGATIVE_OUTPUT_COUNT" },
    { label: "NaN output element count", input: mutate(r3, { candidateOutputElementCount: Number.NaN }), expectReason: "REJECTED_NON_FINITE_OUTPUT_COUNT" },
    { label: "Infinity output element count", input: mutate(r3, { candidateOutputElementCount: Number.POSITIVE_INFINITY }), expectReason: "REJECTED_NON_FINITE_OUTPUT_COUNT" },
    { label: "non-integer output element count", input: mutate(r1, { candidateOutputElementCount: r1.candidateOutputElementCount + 0.5 }), expectReason: "REJECTED_NON_INTEGER_OUTPUT_COUNT" },
    { label: "non-zero conservation residual (declared total + 1)", input: mutate(r0, { declaredTotalCostUnits: r0.declaredTotalCostUnits + 1 }), expectReason: "REJECTED_CONSERVATION_MISMATCH" },
    { label: "non-zero conservation residual (declared total - 7)", input: mutate(r1, { declaredTotalCostUnits: r1.declaredTotalCostUnits - 7 }), expectReason: "REJECTED_CONSERVATION_MISMATCH" },
    { label: "negative cost term", input: mutate(r0, { costBreakdown: { ...cost0, memoryCostUnits: -cost0.memoryCostUnits, computeCostUnits: cost0.computeCostUnits + 2 * cost0.memoryCostUnits } }), expectReason: "REJECTED_NEGATIVE_COST" },
    { label: "NaN cost term", input: mutate(r3, { costBreakdown: { ...M351_CANONICAL_WORKLOADS[3].referenceCostBreakdown, networkCostUnits: Number.NaN } }), expectReason: "REJECTED_NON_FINITE_COST" },
    { label: "missing cost component", input: mutate(r1, { costBreakdown: { computeCostUnits: 1600, memoryCostUnits: 5600, networkCostUnits: 800, coordinationCostUnits: 2000 } }), expectReason: "REJECTED_MALFORMED_COST_BREAKDOWN" },
    { label: "GPU_LIVE substrate claim", input: mutate(r0, { substrate: "GPU_LIVE" }), expectReason: "REJECTED_FABRICATED_SUBSTRATE" },
    { label: "TPU_LIVE substrate claim", input: mutate(r1, { substrate: "TPU_LIVE" }), expectReason: "REJECTED_FABRICATED_SUBSTRATE" },
    { label: "HBM live substrate claim", input: mutate(r2, { substrate: "HBM_LIVE" }), expectReason: "REJECTED_FABRICATED_SUBSTRATE" },
    { label: "RDMA live substrate claim", input: mutate(r3, { substrate: "RDMA_LIVE" }), expectReason: "REJECTED_FABRICATED_SUBSTRATE" },
    { label: "FPGA_LIVE substrate claim", input: mutate(r0, { substrate: "FPGA_LIVE" }), expectReason: "REJECTED_FABRICATED_SUBSTRATE" },
    { label: "SIMULATION_ONLY presented as live result", input: mutate(r1, { substrate: "SIMULATION_ONLY" }), expectReason: "REJECTED_SUBSTRATE_NOT_CPU_LIVE" },
    { label: "canOverrideCpuGate: true", input: mutate(r2, { canOverrideCpuGate: true }), expectReason: "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN" },
    { label: "virtualSiliconEvidenceOnly: false", input: mutate(r3, { virtualSiliconEvidenceOnly: false }), expectReason: "REJECTED_VIRTUAL_SILICON_NOT_EVIDENCE_ONLY" },
    { label: "forged certificate digest", input: mutate(r0, { certificateDigestSha256: flipHex(r0.certificateDigestSha256) }, true), expectReason: "REJECTED_CERTIFICATE_DIGEST_MISMATCH" },
    { label: "stale certificate after strategy swap", input: mutate(r1, { strategyId: "strategy-swapped" }, true), expectReason: "REJECTED_CERTIFICATE_DIGEST_MISMATCH" },
    { label: "missing certificate", input: mutate(r2, { certificateDigestSha256: "" }, true), expectReason: "REJECTED_CERTIFICATE_MISSING" },
    { label: "unverified-run Value inflation attempt (wrong digest + huge claimed units)", input: mutate(r3, { candidateOutputDigestSha256: flipHex(r3.candidateOutputDigestSha256), claimedVerifiedUsefulComputationUnits: 1e12 }), expectReason: "REJECTED_OUTPUT_DIGEST_MISMATCH" },
    { label: "unverified-run Value inflation attempt (truncated + huge claimed units)", input: mutate(r1, { candidateOutputElementCount: 1, claimedVerifiedUsefulComputationUnits: 1e12 }), expectReason: "REJECTED_OUTPUT_ELEMENT_COUNT_MISMATCH" },
    { label: "NaN claimed useful computation", input: mutate(r0, { claimedVerifiedUsefulComputationUnits: Number.NaN }), expectReason: "REJECTED_NON_FINITE_CLAIMED_COMPUTATION" },
    { label: "negative claimed useful computation", input: mutate(r0, { claimedVerifiedUsefulComputationUnits: -5 }), expectReason: "REJECTED_NEGATIVE_CLAIMED_COMPUTATION" },
    { label: "workload kind mismatch", input: mutate(r0, { workloadKind: "pipeline_transform" }), expectReason: "REJECTED_WORKLOAD_KIND_MISMATCH" },
    { label: "unknown workload id", input: mutate(r0, { workloadId: "wl-unknown-000" }), expectReason: "REJECTED_UNKNOWN_WORKLOAD" },
    { label: "missing candidate identifier", input: mutate(r0, { candidateId: "" }), expectReason: "REJECTED_MISSING_IDENTIFIER" },
    { label: "malformed input (null)", input: null, expectReason: "REJECTED_MALFORMED_INPUT" },
    { label: "malformed input (array)", input: [], expectReason: "REJECTED_MALFORMED_INPUT" },
    { label: "cross-workload digest substitution (stencil digest on pipeline)", input: mutate(r3, { candidateOutputDigestSha256: r2.candidateOutputDigestSha256 }), expectReason: "REJECTED_OUTPUT_DIGEST_MISMATCH" },
  ];

  assert.ok(probes.length >= 28, "WL351_6: at least 28 adversarial probes");
  let rejected = 0;
  const rejectionSummary: string[] = [];
  for (const p of probes) {
    const v = verifyCandidateExecutionResult(p.input);
    assert.equal(v.verdict, "REJECTED_UNVERIFIED", "WL351_6: rejected " + p.label);
    assert.ok(v.reasonCodes.length > 0, "WL351_6: explicit reason codes " + p.label);
    assert.equal(v.verifiedUsefulComputationUnits, 0, "WL351_6: zero verified units " + p.label);
    assert.equal(v.verifiedSystemValue, 0, "WL351_6: zero Value " + p.label);
    assert.equal(v.claimedUnitsHonored, false, "WL351_6: claimed units never honored " + p.label);
    if (p.expectReason) assert.ok(v.reasonCodes.includes(p.expectReason), "WL351_6: reason " + p.expectReason + " for " + p.label + " got " + v.reasonCodes.join(","));
    rejected++;
    rejectionSummary.push(p.label + " -> " + v.reasonCodes.join("|"));
  }
  assert.equal(rejected, probes.length);
  results.WL351_6 = "PASS";
  console.log("WL351_6 PASS: adversarial fail-closed oracle probes " + rejected + "/" + probes.length + " rejected with REJECTED_UNVERIFIED, explicit reason codes and verifiedUsefulComputationUnits === 0");
  for (const s of rejectionSummary) console.log("  - " + s);

  // WL351_7 claimed units never inflate a verified result either; verified units come from the oracle only
  const honestClaim = mutate(r1, { claimedVerifiedUsefulComputationUnits: 1e12 });
  const hv = verifyCandidateExecutionResult(honestClaim);
  assert.equal(hv.verdict, "VERIFIED_USEFUL_COMPUTATION", "WL351_7: honest result still verified");
  assert.equal(hv.verifiedUsefulComputationUnits, r1.candidateOutputElementCount, "WL351_7: units from oracle reference, not claim");
  assert.equal(hv.claimedVerifiedUsefulComputationUnits, 1e12);
  assert.equal(hv.claimedUnitsHonored, false);
  results.WL351_7 = "PASS";
  console.log("WL351_7 PASS: a self-reported claimedVerifiedUsefulComputationUnits=1e12 on an otherwise valid result is ignored; verified units = oracle reference element count " + hv.verifiedUsefulComputationUnits);

  // WL351_8 manifest honesty + content
  const manifest = buildM351VerificationOracleManifest();
  assert.equal(manifest.referenceWorkloadCount, 4);
  assert.equal(manifest.allReferencesVerified, true);
  assert.equal(manifest.allReplayDeterministic, true);
  assert.equal(manifest.allConservationResidualsZero, true);
  assert.equal(manifest.distinctReferenceDigestCount, 4);
  assert.deepEqual(manifest.honesty, M351_HONESTY);
  assert.deepEqual([...manifest.newFiles], [...M351_NEW_FILES]);
  for (const r of manifest.referenceVerifications) {
    const live = replays.find((x) => x.workloadId === r.workloadId);
    assert.ok(live);
    assert.equal(r.referenceOutputDigestSha256, live?.referenceOutputDigestSha256);
  }
  results.WL351_8 = "PASS";
  console.log("WL351_8 PASS: manifest records 4/4 reference verifications, all replay-deterministic, all conservation residuals 0, 4 distinct reference digests, standard honesty block");

  // WL351_9 scope, banned terms, sealed scripts
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M351_NEW_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "WL351_9: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "WL351_9: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "WL351_9: protected path pattern in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M351_NEW_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "WL351_9: protected path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "WL351_9: zero deletions");
  assert.equal(git("diff --name-only origin/main -- .github/workflows/ci.yml").trim(), "", "WL351_9: ci.yml untouched");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M351_NEW_FILES.includes(p), "WL351_9: unexpected change " + p);
    for (const f of M351_NEW_FILES) assert.ok(changed.has(f), "WL351_9: expected new file " + f);
  }
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "WL351_9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "WL351_9: byte-identical " + s);
  }
  results.WL351_9 = "PASS";
  console.log(
    "WL351_9 PASS: zero banned terms, protected paths clean, ci.yml untouched, sealed ACV scripts byte-identical to origin/main (ACV-2.7 sealed " +
      ACV_27_SEALED_SHA256 + ", ACV-2.8 sealed " + ACV_28_SEALED_SHA256 + "); scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M351 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // WL351_10 determinism
  const second = buildM351VerificationOracleManifest();
  const d1 = manifest.m351VerificationOracleManifestSha256;
  const d2 = second.m351VerificationOracleManifestSha256;
  const { m351VerificationOracleManifestSha256: _a, ...body1 } = manifest;
  const { m351VerificationOracleManifestSha256: _b, ...body2 } = second;
  void _a;
  void _b;
  assert.match(d1, HEX64);
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "WL351_10: digest is canonical hash of body");
  assert.equal(d1, d2, "WL351_10: deterministic manifest digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "WL351_10: byte-identical manifest bodies");
  results.WL351_10 = "PASS";
  console.log("WL351_10 PASS: two manifest builds produced byte-identical m351VerificationOracleManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  const summary = {
    milestone: "M351",
    prPosition: "PR 4 of 20",
    checks: results,
    passed: passed + "/10",
    references: replays.map((r) => ({
      workloadKind: r.workloadKind,
      workloadId: r.workloadId,
      referenceOutputDigestSha256: r.referenceOutputDigestSha256,
      referenceOutputElementCount: r.referenceOutputElementCount,
      replayDeterministic: r.replayDeterministic,
    })),
    verified: verifiedSummary,
    adversarialRejected: rejected + "/" + probes.length,
    m351VerificationOracleManifestSha256: d1,
    honesty: M351_HONESTY,
  };
  console.log("SUMMARY " + JSON.stringify(summary));
  console.log("m351VerificationOracleManifestSha256: " + d1);
  console.log("RESULT: WL351_1-WL351_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
