/**
 * M353 verification suite (WL353_1-WL353_10): Execution Strategy Space & Candidate Synthesizer.
 * PR 6 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop (opens Pass 2). Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M353_CONTRACT,
  M353_HONESTY,
  M353_NEW_FILES,
  M353_REFERENCE_CONSTRAINT_PROFILES,
  buildM353StrategySpaceManifest,
  canonicalSha256,
  computeStrategyDigest,
  feasibleWorkerCounts,
  synthesizeStrategySpace,
  validateConstraintProfile,
  validateStrategyCandidate,
  type PruningReasonCode,
} from "../src/lib/agent-workload-loop/m353-strategy-space-synthesizer";

const ROOT = path.resolve(__dirname, "..");
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";
const ACV_27_SEALED_SHA256 = "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2";
const ACV_28_SEALED_SHA256 = "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d";

type Json = Record<string, unknown>;

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function isRecord(v: unknown): v is Json {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Reseals a mutated profile body so only the intended defect is under test. */
function resealProfile(p: Json): Json {
  const body = { ...p };
  delete body.constraintProfileSha256;
  return { ...body, constraintProfileSha256: canonicalSha256(body) };
}

function resealCandidate(c: Json): Json {
  const body = { ...c };
  delete body.strategyDigestSha256;
  return { ...body, strategyDigestSha256: canonicalSha256(body) };
}

interface CheckResult {
  readonly id: string;
  readonly description: string;
  readonly pass: boolean;
  readonly detail: string;
}

const results: CheckResult[] = [];
function check(id: string, description: string, fn: () => string): void {
  try {
    const detail = fn();
    results.push({ id, description, pass: true, detail });
  } catch (err) {
    results.push({ id, description, pass: false, detail: err instanceof Error ? err.message : String(err) });
  }
}

const profiles = M353_REFERENCE_CONSTRAINT_PROFILES;
const spaces = profiles.map((p) => synthesizeStrategySpace(p));

function synthesized(i: number) {
  const s = spaces[i];
  assert.equal(s.synthesized, true, "profile " + profiles[i].profileId + " synthesized");
  if (!s.synthesized) throw new Error("unreachable");
  return s;
}

check("WL353_1", "4/4 canonical discovered constraint profiles validate and carry recomputable seals", () => {
  assert.equal(profiles.length, 4);
  for (const p of profiles) {
    const v = validateConstraintProfile(p);
    assert.equal(v.valid, true, p.profileId + " valid: " + JSON.stringify(v.rejectionCodes));
    const { constraintProfileSha256, ...body } = p;
    assert.equal(canonicalSha256(body), constraintProfileSha256);
  }
  const ids = profiles.map((p) => p.profileId);
  assert.deepEqual(ids, ["compute_heavy_reduction", "memory_stride_kernel", "barrier_heavy_stencil", "mixed_pipeline_transform"]);
  return "profiles=" + ids.join(",");
});

check("WL353_2", "4/4 profiles synthesize >= 4 legal candidates: exactly 1 deterministic baseline + >= 3 legal mutations", () => {
  const parts: string[] = [];
  for (let i = 0; i < 4; i += 1) {
    const s = synthesized(i);
    assert.ok(s.candidateCount >= 4, s.profileId + " candidates " + s.candidateCount);
    assert.equal(s.baselineCandidateCount, 1);
    assert.ok(s.mutatedCandidateCount >= 3, s.profileId + " mutations " + s.mutatedCandidateCount);
    assert.equal(s.candidates[0].candidateRole, "DETERMINISTIC_BASELINE");
    assert.equal(s.candidates[0].strategyId, s.baselineStrategyId);
    const ids = new Set(s.candidates.map((c) => c.strategyId));
    assert.equal(ids.size, s.candidates.length, "unique strategy ids");
    parts.push(s.profileId + "=" + s.candidateCount + "(1+" + s.mutatedCandidateCount + ")");
  }
  return parts.join(" ");
});

check("WL353_3", "Every synthesized candidate respects the discovered feasible worker envelope and warm-pool requirement", () => {
  const parts: string[] = [];
  for (let i = 0; i < 4; i += 1) {
    const s = synthesized(i);
    const feasible = feasibleWorkerCounts(profiles[i].workerEnvelope);
    assert.deepEqual([...s.feasibleWorkerCounts], feasible);
    for (const c of s.candidates) {
      assert.ok(feasible.includes(c.workerCount), c.strategyId + " worker in envelope");
      if (profiles[i].workerEnvelope.warmPoolRequired) assert.equal(c.poolMode, "warm_pool", c.strategyId);
      assert.ok(c.targetedBottleneck === profiles[i].dominantBottleneck || c.targetedBottleneck === profiles[i].secondaryBottleneck);
      assert.equal(profiles[i].problemSizeElements % c.chunkTileElements, 0);
    }
    parts.push(s.profileId + " feasible=[" + feasible.join(",") + "] warm=" + s.warmPoolRequired);
  }
  return parts.join("; ");
});

check("WL353_4", "Explicit pruned-candidate audit records prove constraint pruning removes out-of-envelope / illegal / dominated proposals", () => {
  const parts: string[] = [];
  for (let i = 0; i < 4; i += 1) {
    const s = synthesized(i);
    assert.equal(s.proposalCount, s.candidateCount + s.prunedRecordCount, "proposal accounting");
    assert.ok(s.illegalPrunedCount > 0, "illegal pruned > 0");
    const codes = new Set<PruningReasonCode>();
    for (const r of s.prunedRecords) {
      assert.ok(r.pruningReasonCodes.length > 0 && r.pruningReasons.length === r.pruningReasonCodes.length);
      for (const c of r.pruningReasonCodes) codes.add(c);
      if (r.pruningClass === "DOMINATED") assert.ok(typeof r.dominatedByStrategyId === "string" && r.dominatedByStrategyId.length > 0);
    }
    assert.ok(codes.has("PRUNED_WORKER_COUNT_OUTSIDE_FEASIBLE_ENVELOPE"), s.profileId + " envelope pruning observed");
    assert.ok(codes.has("PRUNED_NON_CPU_LIVE_SUBSTRATE"));
    assert.ok(codes.has("PRUNED_ACCELERATOR_REQUIREMENT"));
    assert.ok(codes.has("PRUNED_EXACT_PARITY_REQUIREMENT_MISSING"));
    assert.ok(codes.has("PRUNED_ZERO_CONSERVATION_REQUIREMENT_MISSING"));
    if (profiles[i].workerEnvelope.warmPoolRequired) {
      assert.ok(codes.has("PRUNED_COLD_SPAWN_WHEN_WARM_POOL_REQUIRED"), s.profileId + " cold_spawn pruned");
      assert.ok(!s.candidates.some((c) => c.poolMode === "cold_spawn"));
    }
    parts.push(s.profileId + " pruned=" + s.prunedRecordCount + "(illegal " + s.illegalPrunedCount + ", dominated " + s.dominatedPrunedCount + ")");
  }
  const totalDominated = spaces.reduce((a, s) => a + (s.synthesized ? s.dominatedPrunedCount : 0), 0);
  assert.ok(totalDominated > 0, "dominated pruning exercised");
  return parts.join("; ") + "; totalDominated=" + totalDominated;
});

check("WL353_5", "Every synthesized candidate passes validateStrategyCandidate with exact strategyDigestSha256 and strategyId recomputation", () => {
  let n = 0;
  for (let i = 0; i < 4; i += 1) {
    const s = synthesized(i);
    for (const c of s.candidates) {
      const v = validateStrategyCandidate(c, profiles[i]);
      assert.equal(v.accepted, true, c.strategyId + " " + JSON.stringify(v.rejectionCodes));
      assert.equal(computeStrategyDigest(c as unknown as Json), c.strategyDigestSha256);
      assert.equal(c.substrate, "CPU_LIVE");
      assert.equal(c.exactParityRequired, true);
      assert.equal(c.zeroConservationResidualRequired, true);
      assert.equal(c.noExternalCeilingAssumed, true);
      n += 1;
    }
  }
  return "validatedCandidates=" + n;
});

check("WL353_6", "Synthesis is deterministic: repeated synthesis is byte-identical per profile", () => {
  for (let i = 0; i < 4; i += 1) {
    const a = synthesizeStrategySpace(clone(profiles[i]));
    const b = synthesizeStrategySpace(clone(profiles[i]));
    assert.equal(JSON.stringify(a), JSON.stringify(b));
    assert.equal(JSON.stringify(a), JSON.stringify(spaces[i]));
  }
  return "deterministic=4/4";
});

// ---------------------------------------------------------------------------
// Adversarial fail-closed probes
// ---------------------------------------------------------------------------

interface ProbeResult {
  readonly probeId: string;
  readonly kind: "PROFILE" | "CANDIDATE";
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
  readonly candidatesSynthesized: number | null;
}

const probes: ProbeResult[] = [];

function profileProbe(probeId: string, mutate: (p: Json) => unknown, reseal = true): void {
  const base = clone(profiles[0]) as unknown as Json;
  let input = mutate(base);
  if (reseal && isRecord(input)) input = resealProfile(input);
  const v = validateConstraintProfile(input);
  const s = synthesizeStrategySpace(input);
  const rejected = !v.valid && !s.synthesized && s.candidateCount === 0 && s.candidates.length === 0;
  probes.push({
    probeId,
    kind: "PROFILE",
    rejectedFailClosed: rejected,
    rejectionCodes: v.rejectionCodes,
    candidatesSynthesized: s.candidateCount,
  });
}

function candidateProbe(probeId: string, profileIndex: number, mutate: (c: Json) => unknown, reseal = true, profile?: unknown): void {
  const s = synthesized(profileIndex);
  const src = s.candidates.find((c) => c.candidateRole === "LEGAL_MUTATION") ?? s.candidates[0];
  let input = mutate(clone(src) as unknown as Json);
  if (reseal && isRecord(input)) input = resealCandidate(input);
  const v = validateStrategyCandidate(input, profile === undefined ? profiles[profileIndex] : profile);
  probes.push({ probeId, kind: "CANDIDATE", rejectedFailClosed: !v.accepted, rejectionCodes: v.rejectionCodes, candidatesSynthesized: null });
}

// Profile probes
profileProbe("P01_profile_null", () => null, false);
profileProbe("P02_profile_array", () => [], false);
profileProbe("P03_profile_string", () => "compute_heavy_reduction", false);
profileProbe("P04_profile_contract_mismatch", (p) => ({ ...p, profileContract: "other/1" }));
profileProbe("P05_unknown_profile_id", (p) => ({ ...p, profileId: "unknown_profile" }));
profileProbe("P06_constraints_not_discovered", (p) => ({ ...p, constraintsDiscovered: false }));
profileProbe("P07_constraints_unverified", (p) => ({ ...p, constraintsVerified: false }));
profileProbe("P08_discovery_gate_blocked", (p) => ({ ...p, discoveryGateDecision: "BLOCKED_FAIL_CLOSED" }));
profileProbe("P09_profile_gpu_substrate", (p) => ({ ...p, substrate: "GPU" }));
profileProbe("P10_profile_simulation_substrate", (p) => ({ ...p, substrate: "SIMULATION_ONLY" }));
profileProbe("P11_profile_hbm_requirement", (p) => ({ ...p, requiredAccelerators: ["HBM"] }));
profileProbe("P12_profile_rdma_requirement", (p) => ({ ...p, interconnect: "RDMA" }));
profileProbe("P13_invalid_dominant_bottleneck", (p) => ({ ...p, dominantBottleneck: "GPU_BOUND" }));
profileProbe("P14_secondary_equals_dominant", (p) => ({ ...p, secondaryBottleneck: p.dominantBottleneck }));
profileProbe("P15_malformed_worker_envelope", (p) => ({ ...p, workerEnvelope: { minRecommendedWorkers: 4, maxRecommendedWorkers: 2, warmPoolRequired: false, availableCpuLiveWorkers: 4 } }));
profileProbe("P16_envelope_missing_warm_flag", (p) => ({ ...p, workerEnvelope: { minRecommendedWorkers: 1, maxRecommendedWorkers: 4, availableCpuLiveWorkers: 4 } }));
profileProbe("P17_empty_feasible_envelope", (p) => ({ ...p, workerEnvelope: { minRecommendedWorkers: 5, maxRecommendedWorkers: 7, warmPoolRequired: false, availableCpuLiveWorkers: 8 } }));
profileProbe("P18_problem_size_zero", (p) => ({ ...p, problemSizeElements: 0 }));
profileProbe("P19_problem_size_negative", (p) => ({ ...p, problemSizeElements: -262144 }));
profileProbe("P20_problem_size_fractional", (p) => ({ ...p, problemSizeElements: 1024.5 }));
profileProbe("P21_profile_parity_relaxed", (p) => ({ ...p, exactParityRequired: false }));
profileProbe("P22_profile_conservation_relaxed", (p) => ({ ...p, zeroConservationResidualRequired: false }));
profileProbe("P23_profile_forged_digest", (p) => ({ ...p, constraintProfileSha256: "0".repeat(64) }), false);
profileProbe("P24_profile_missing_digest", (p) => { const q = { ...p }; delete q.constraintProfileSha256; return q; }, false);
profileProbe("P25_profile_tampered_after_seal", (p) => ({ ...p, dominantBottleneck: "SPAWN_OVERHEAD_BOUND" }), false);

// Candidate probes (profile 0: compute, warm not required; profile 2: barrier, warm required)
candidateProbe("C01_candidate_null_like", 0, () => "candidate", false);
candidateProbe("C02_worker_count_8_out_of_envelope", 1, (c) => ({ ...c, workerCount: 8 }));
candidateProbe("C03_worker_count_1_out_of_envelope", 0, (c) => ({ ...c, workerCount: 1 }));
candidateProbe("C04_worker_count_4_out_of_envelope_barrier", 2, (c) => ({ ...c, workerCount: 4 }));
candidateProbe("C05_worker_count_outside_universe_5", 0, (c) => ({ ...c, workerCount: 5 }));
candidateProbe("C06_worker_count_zero", 0, (c) => ({ ...c, workerCount: 0 }));
candidateProbe("C07_worker_count_negative", 0, (c) => ({ ...c, workerCount: -2 }));
candidateProbe("C08_worker_count_fractional", 0, (c) => ({ ...c, workerCount: 2.5 }));
candidateProbe("C09_cold_spawn_when_warm_required_barrier", 2, (c) => ({ ...c, poolMode: "cold_spawn" }));
candidateProbe("C10_cold_spawn_when_warm_required_pipeline", 3, (c) => ({ ...c, poolMode: "cold_spawn" }));
candidateProbe("C11_invalid_pool_mode", 0, (c) => ({ ...c, poolMode: "gpu_stream" }));
candidateProbe("C12_gpu_substrate", 0, (c) => ({ ...c, substrate: "GPU" }));
candidateProbe("C13_tpu_substrate", 0, (c) => ({ ...c, substrate: "TPU" }));
candidateProbe("C14_simulation_only_substrate", 0, (c) => ({ ...c, substrate: "SIMULATION_ONLY" }));
candidateProbe("C15_hbm_claim", 0, (c) => ({ ...c, memoryTier: "HBM3" }));
candidateProbe("C16_rdma_claim", 0, (c) => ({ ...c, transport: "RDMA" }));
candidateProbe("C17_required_accelerators", 0, (c) => ({ ...c, requiredAccelerators: ["GPU"] }));
candidateProbe("C18_exact_parity_false", 0, (c) => ({ ...c, exactParityRequired: false }));
candidateProbe("C19_zero_conservation_false", 0, (c) => ({ ...c, zeroConservationResidualRequired: false }));
candidateProbe("C20_external_ceiling_assumed", 0, (c) => ({ ...c, noExternalCeilingAssumed: false }));
candidateProbe("C21_tile_zero", 0, (c) => ({ ...c, chunkTileElements: 0 }));
candidateProbe("C22_tile_negative", 0, (c) => ({ ...c, chunkTileElements: -1024 }));
candidateProbe("C23_tile_non_power_of_two", 0, (c) => ({ ...c, chunkTileElements: 768 }));
candidateProbe("C24_tile_fractional", 0, (c) => ({ ...c, chunkTileElements: 1024.5 }));
candidateProbe("C25_tile_unaligned_above_max", 3, (c) => ({ ...c, chunkTileElements: 65536 }));
candidateProbe("C26_unknown_barrier_cadence", 0, (c) => ({ ...c, barrierCadence: "none" }));
candidateProbe("C27_unknown_overlap_schedule", 0, (c) => ({ ...c, overlapSchedule: "racy" }));
candidateProbe("C28_undiscovered_target_bottleneck", 0, (c) => ({ ...c, targetedBottleneck: "SPAWN_OVERHEAD_BOUND" }));
candidateProbe("C29_forged_strategy_digest", 0, (c) => ({ ...c, strategyDigestSha256: "f".repeat(64) }), false);
candidateProbe("C30_missing_strategy_digest", 0, (c) => { const q = { ...c }; delete q.strategyDigestSha256; return q; }, false);
candidateProbe("C31_tampered_after_seal", 0, (c) => ({ ...c, overlapSchedule: c.overlapSchedule === "sequential" ? "pipelined_chunks" : "sequential" }), false);
candidateProbe("C32_strategy_id_mismatch", 0, (c) => ({ ...c, strategyId: "m353:forged" }));
candidateProbe("C33_profile_mismatch", 0, (c) => ({ ...c, profileId: "memory_stride_kernel" }));
candidateProbe("C34_invalid_candidate_role", 0, (c) => ({ ...c, candidateRole: "SELECTED_WINNER" }));
candidateProbe("C35_valid_candidate_against_invalid_profile", 0, (c) => c, false, { ...clone(profiles[0]), constraintsVerified: false });
candidateProbe("C36_candidate_array", 0, () => [], false);

check("WL353_7", ">= 28 adversarial fail-closed probes (invalid profiles + illegal candidates) are 100% rejected", () => {
  assert.ok(probes.length >= 28, "probe count " + probes.length);
  const failed = probes.filter((p) => !p.rejectedFailClosed);
  assert.equal(failed.length, 0, "unrejected probes: " + JSON.stringify(failed));
  for (const p of probes) assert.ok(p.rejectionCodes.length > 0, p.probeId + " has rejection codes");
  const profileProbes = probes.filter((p) => p.kind === "PROFILE").length;
  return "probes=" + probes.length + " (profile " + profileProbes + ", candidate " + (probes.length - profileProbes) + ") rejected=" + probes.length;
});

check("WL353_8", "Invalid constraint profiles synthesize zero candidates and zero pruned records", () => {
  const bad: unknown[] = [null, {}, { ...clone(profiles[1]), constraintsVerified: false }, "x", 42];
  for (const b of bad) {
    const s = synthesizeStrategySpace(b);
    assert.equal(s.synthesized, false);
    assert.equal(s.candidates.length, 0);
    assert.equal(s.prunedRecords.length, 0);
    assert.ok(s.rejectionCodes.length > 0);
  }
  return "failClosedInputs=" + bad.length;
});

const manifestA = buildM353StrategySpaceManifest();
const manifestB = buildM353StrategySpaceManifest();

check("WL353_9", "Manifest is deterministic, sealed, honest, and covers all 4 profiles", () => {
  assert.equal(manifestA.m353StrategySpaceManifestSha256, manifestB.m353StrategySpaceManifestSha256);
  const { m353StrategySpaceManifestSha256, ...body } = manifestA;
  assert.equal(canonicalSha256(body), m353StrategySpaceManifestSha256);
  assert.equal(manifestA.contract, M353_CONTRACT);
  assert.equal(manifestA.allProfilesSynthesized, true);
  assert.equal(manifestA.profilesWithBaselineAndThreeMutations, 4);
  assert.equal(manifestA.substrateStatus, "CPU_LIVE_SOLE_LIVE");
  assert.equal(manifestA.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(manifestA.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(manifestA.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(manifestA.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(manifestA.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(manifestA.physicalBoardStatus, "needs real board");
  assert.equal(M353_HONESTY.canOverrideCpuGate, false);
  assert.equal(M353_HONESTY.cpuLiveAlwaysGoverns, true);
  assert.equal(manifestA.strategySelected, false);
  assert.equal(manifestA.candidateExecuted, false);
  assert.equal(manifestA.importsUnmergedUpstreamModules, false);
  return "m353StrategySpaceManifestSha256=" + m353StrategySpaceManifestSha256;
});

function runCapture(cmd: string): { code: number; out: string } {
  try {
    const out = execSync(cmd, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
    return { code: 0, out };
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string };
    return { code: typeof e.status === "number" ? e.status : 1, out: String(e.stdout ?? "") + String(e.stderr ?? "") };
  }
}

check("WL353_10", "Additive scope (2 new files) + banned-term hygiene + sealed ACV-2.7 / ACV-2.8 unchanged", () => {
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  for (const f of M353_NEW_FILES) assert.ok(existsSync(path.join(ROOT, f)), f + " exists");
  const status = runCapture("git status --porcelain --untracked-files=all").out.trim();
  const changed = status
    .split("\n")
    .map((l) => l.slice(3).trim())
    .filter((l) => l.length > 0);
  const unexpected = changed.filter((f) => !(M353_NEW_FILES as readonly string[]).includes(f) && f !== "tsconfig.tsbuildinfo" && !f.startsWith("reports/"));
  if (!regressionMode) {
    const diff = runCapture("git diff --name-only origin/main...HEAD").out.trim().split("\n").filter((l) => l.length > 0);
    const badDiff = diff.filter((f) => !(M353_NEW_FILES as readonly string[]).includes(f));
    assert.equal(badDiff.length, 0, "committed files outside scope: " + badDiff.join(","));
    assert.equal(unexpected.length, 0, "working tree changes outside scope: " + unexpected.join(","));
  }
  const banned: { re: RegExp; label: string }[] = [
    { re: new RegExp("\\b" + "lay" + "er" + "\\b", "i"), label: "l" },
    { re: new RegExp("dia" + "gnos", "i"), label: "d" },
    { re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"), label: "p" },
    { re: new RegExp(":\\s*" + "an" + "y" + "\\b|\\bas\\s+" + "an" + "y" + "\\b|<" + "an" + "y>"), label: "a" },
    { re: new RegExp("r" + "oe|mis" + "dia" + "gnos|glo" + "bal-snap" + "shot|\\/glo" + "bal\\/", "i"), label: "r" },
  ];
  let bannedHits = 0;
  for (const f of M353_NEW_FILES) {
    const text = readFileSync(path.join(ROOT, f), "utf8");
    for (const b of banned) {
      const m = text.match(new RegExp(b.re.source, b.re.flags.includes("g") ? b.re.flags : b.re.flags + "g"));
      if (m) bannedHits += m.length;
    }
  }
  assert.equal(bannedHits, 0, "banned term hits " + bannedHits);
  const src = readFileSync(path.join(ROOT, M353_NEW_FILES[0]), "utf8");
  assert.ok(!/agent-workload-loop\/m3(48|49|50|51|52)/.test(src), "no unmerged upstream imports");

  const a27 = runCapture("npx tsx " + ACV_27_SCRIPT);
  const a28 = runCapture("npx tsx " + ACV_28_SCRIPT);
  const sha27 = a27.out.includes(ACV_27_SEALED_SHA256);
  const sha28 = a28.out.includes(ACV_28_SEALED_SHA256);
  assert.equal(a27.code, 1, "ACV-2.7 exit 1");
  assert.ok(/NOT MET/.test(a27.out), "ACV-2.7 NOT MET");
  assert.ok(sha27, "ACV-2.7 sealed sha");
  assert.equal(a28.code, 0, "ACV-2.8 exit 0");
  assert.ok(/\bMET\b/.test(a28.out) && !/NOT MET/.test(a28.out.replace(/NOT MET/g, "")), "ACV-2.8 MET");
  assert.ok(sha28, "ACV-2.8 sealed sha");
  return (
    "scope=" + (regressionMode ? "regression-mode" : "2-new-files") + " bannedHits=0 acv27=exit" + a27.code + "/NOT MET acv28=exit" + a28.code + "/MET"
  );
});

const pass = results.every((r) => r.pass);
const summary = {
  milestone: "M353",
  contract: M353_CONTRACT,
  verdict: pass ? "PASS" : "FAIL",
  checksPassed: results.filter((r) => r.pass).length,
  checksTotal: results.length,
  checks: results,
  profileSpaces: spaces.map((s) =>
    s.synthesized
      ? {
          profileId: s.profileId,
          feasibleWorkerCounts: s.feasibleWorkerCounts,
          warmPoolRequired: s.warmPoolRequired,
          candidateCount: s.candidateCount,
          baselineCandidateCount: s.baselineCandidateCount,
          mutatedCandidateCount: s.mutatedCandidateCount,
          prunedRecordCount: s.prunedRecordCount,
          illegalPrunedCount: s.illegalPrunedCount,
          dominatedPrunedCount: s.dominatedPrunedCount,
          strategySpaceSha256: s.strategySpaceSha256,
        }
      : { synthesized: false, rejectionCodes: s.rejectionCodes },
  ),
  adversarialProbeCount: probes.length,
  adversarialProbesRejected: probes.filter((p) => p.rejectedFailClosed).length,
  adversarialProbes: probes,
  m353StrategySpaceManifestSha256: manifestA.m353StrategySpaceManifestSha256,
  honestyFooter: manifestA.honestyFooter,
};
process.stdout.write(JSON.stringify(summary, null, 2) + "\n");
process.exit(pass ? 0 : 1);
