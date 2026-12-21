/**
 * M180 - Autonomous optimization proof orchestration.
 *
 * Workspace A decision rule (deterministic, experience-bounded):
 *   - lookup(signature) hit with a candidate that is still available -> PERSISTED_BOUNDED_EXPERIENCE:
 *     execute only the verified best strategy recorded by an earlier verified run.
 *   - miss -> COLD_CHARACTERIZATION: execute the baseline and every candidate strategy on the real CPU,
 *     verify each independently, deliver the verified best (lowest median measured CPU time, tie -> registry
 *     order), and commit that verified knowledge to the bounded hash-chained experience ledger.
 *
 * Total compute cost of a run = measured CPU time of every strategy execution the run performed
 * (characterization included) + measured CPU time of every independent verification the run performed.
 * Economics: Verified useful outcomes / Total compute cost, measured, at the configured rate, CPU_LIVE.
 */
import {
  CONFIGURED_CPU_RATE,
  deepFreeze,
  round3,
  round6,
  type CpuFamilyId,
  type SelectionSource,
} from "./contract";
import {
  baselineStrategyId,
  candidateStrategyIds,
  executeMeasured,
  makeWorkload,
  verifyIndependently,
  warmJit,
  type ProofWorkload,
  type VerificationResult,
} from "./cpu-live-runner";
import { BoundedExperienceLedger, signatureOf, type StrategyMeasurement } from "./experience-ledger";

export interface CandidateRunRecord {
  readonly strategyId: string;
  readonly medianCpuMs: number;
  readonly totalCpuMs: number;
  readonly outputSha256: string;
  readonly verification: VerificationResult;
}

export interface ProofRunRecord {
  readonly runId: string;
  readonly phase: "RUN_1_COLD" | "RUN_2_WARM" | "RUN_2_ABLATION_EXPERIENCE_CLEARED" | "RUN_2_ABLATION_EXPERIENCE_DISABLED";
  readonly substrate: "CPU_LIVE";
  readonly workloadId: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly inputSha256: string;
  readonly signature: string;
  readonly selectionSource: SelectionSource;
  readonly experienceRecordSha256: string | null;
  readonly baselineStrategyId: string;
  readonly candidateRuns: readonly CandidateRunRecord[];
  readonly strategiesExecuted: readonly string[];
  readonly deliveredStrategyId: string;
  readonly deliveredOutputSha256: string;
  readonly deliveredVerification: VerificationResult;
  readonly baselineMedianCpuMs: number | null;
  readonly deliveredMedianCpuMs: number;
  readonly executionCpuMs: number;
  readonly verificationCpuMs: number;
  readonly totalComputeCostCpuMs: number;
  readonly totalComputeCostAtConfiguredRate: number;
  readonly verifiedUsefulOutcomes: number;
  readonly verifiedUsefulOutcomesPerTotalComputeCost: number;
  readonly committedExperienceRecordSha256: string | null;
  readonly experienceAdmission: string;
}

export interface FamilyProof {
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly signature: string;
  readonly run1: ProofRunRecord;
  readonly run2: ProofRunRecord;
  readonly ablationCleared: ProofRunRecord;
  readonly ablationDisabled: ProofRunRecord;
  readonly run2VsRun1CostRatio: number;
  readonly run2VsRun1MetricRatio: number;
  readonly run2ImprovedOverRun1: boolean;
  readonly ablationClearedReturnsToColdCost: boolean;
  readonly ablationDisabledReturnsToColdCost: boolean;
  readonly run2OutputMatchesRun2Reference: boolean;
}

export interface ProofOptions {
  readonly families?: readonly { readonly familyId: CpuFamilyId; readonly size: number }[];
  readonly repeats?: number;
  readonly ledgerCapacity?: number;
  readonly seedRun1?: number;
  readonly seedRun2?: number;
}

export const DEFAULT_PROOF_FAMILIES: readonly { readonly familyId: CpuFamilyId; readonly size: number }[] = Object.freeze([
  { familyId: "int-matmul", size: 192 },
  { familyId: "int-gram", size: 192 },
  { familyId: "int-sort", size: 10000 },
  { familyId: "modp-convolution", size: 1024 },
  { familyId: "modp-poly-square", size: 1024 },
]);

interface RunArgs {
  readonly runId: string;
  readonly phase: ProofRunRecord["phase"];
  readonly workload: ProofWorkload;
  readonly ledger: BoundedExperienceLedger;
  readonly experienceEnabled: boolean;
  readonly repeats: number;
  readonly commitOnCold: boolean;
}

function costAtRate(cpuMs: number): number {
  return round6((cpuMs / 1000) * CONFIGURED_CPU_RATE.costUnitsPerCpuSecond);
}

function metric(outcomes: number, cost: number): number {
  return cost <= 0 ? 0 : round6(outcomes / cost);
}

/** One autonomous run: Workspace A selects, Workbench B executes on CPU_LIVE, independent verifier checks. */
export function runAutonomous(args: RunArgs): ProofRunRecord {
  const w = args.workload;
  const signature = signatureOf(w.familyId, w.size);
  const candidates = candidateStrategyIds(w.familyId);
  const baseline = baselineStrategyId(w.familyId);
  const hit = args.experienceEnabled ? args.ledger.lookup(signature) : null;
  const warm = hit !== null && candidates.includes(hit.verifiedBestStrategyId) && hit.familyId === w.familyId && hit.size === w.size;

  const candidateRuns: CandidateRunRecord[] = [];
  let deliveredStrategyId: string;
  let deliveredVerification: VerificationResult;
  let deliveredMedian: number;
  let baselineMedian: number | null = null;
  let committed: string | null = null;
  let admission = "NOT_ATTEMPTED";

  if (warm && hit) {
    const ex = executeMeasured(w, hit.verifiedBestStrategyId, args.repeats);
    const v = verifyIndependently(w, ex.output);
    candidateRuns.push({ strategyId: ex.strategyId, medianCpuMs: ex.medianCpuMs, totalCpuMs: ex.totalCpuMs, outputSha256: ex.outputSha256, verification: v });
    deliveredStrategyId = ex.strategyId;
    deliveredVerification = v;
    deliveredMedian = ex.medianCpuMs;
  } else {
    const measurements: StrategyMeasurement[] = [];
    const outputs = new Map<string, Int32Array>();
    for (const s of candidates) {
      const ex = executeMeasured(w, s, args.repeats);
      const v = verifyIndependently(w, ex.output);
      candidateRuns.push({ strategyId: s, medianCpuMs: ex.medianCpuMs, totalCpuMs: ex.totalCpuMs, outputSha256: ex.outputSha256, verification: v });
      measurements.push({ strategyId: s, verified: v.verified, outputSha256: ex.outputSha256, medianCpuMs: ex.medianCpuMs, totalCpuMs: ex.totalCpuMs });
      outputs.set(s, ex.output);
      if (s === baseline) baselineMedian = ex.medianCpuMs;
    }
    const verifiedRuns = candidateRuns.filter((c) => c.verification.verified);
    const pool = verifiedRuns.length > 0 ? verifiedRuns : [];
    let best: CandidateRunRecord | null = null;
    for (const c of pool) {
      if (best === null || c.medianCpuMs < best.medianCpuMs) best = c;
    }
    if (best === null) {
      best = candidateRuns.find((c) => c.strategyId === baseline) ?? candidateRuns[0];
    }
    deliveredStrategyId = best.strategyId;
    deliveredVerification = best.verification;
    deliveredMedian = best.medianCpuMs;
    if (args.commitOnCold && args.experienceEnabled) {
      const res = args.ledger.commit({
        signature,
        familyId: w.familyId,
        size: w.size,
        candidateStrategyIds: candidates,
        measurements,
        verifiedBestStrategyId: deliveredStrategyId,
        characterizationInputSha256: w.inputSha256,
        verifiedOutputSha256: best.outputSha256,
        characterizationTotalCpuMs: round3(candidateRuns.reduce((a, c) => a + c.totalCpuMs, 0)),
        sourceRunId: args.runId,
      });
      admission = res.accepted ? "ACCEPTED" : res.reason;
      committed = res.accepted ? res.record.recordSha256 : null;
    } else {
      admission = args.experienceEnabled ? "NOT_ATTEMPTED" : "EXPERIENCE_DISABLED";
    }
  }

  const executionCpuMs = round3(candidateRuns.reduce((a, c) => a + c.totalCpuMs, 0));
  const verificationCpuMs = round3(candidateRuns.reduce((a, c) => a + c.verification.verifierCpuMs, 0));
  const totalCpuMs = round3(executionCpuMs + verificationCpuMs);
  const outcomes = deliveredVerification.verified ? 1 : 0;
  const cost = costAtRate(totalCpuMs);

  return deepFreeze({
    runId: args.runId,
    phase: args.phase,
    substrate: "CPU_LIVE" as const,
    workloadId: w.workloadId,
    familyId: w.familyId,
    size: w.size,
    seed: w.seed,
    inputSha256: w.inputSha256,
    signature,
    selectionSource: warm ? ("PERSISTED_BOUNDED_EXPERIENCE" as const) : ("COLD_CHARACTERIZATION" as const),
    experienceRecordSha256: warm && hit ? hit.recordSha256 : null,
    baselineStrategyId: baseline,
    candidateRuns,
    strategiesExecuted: candidateRuns.map((c) => c.strategyId),
    deliveredStrategyId,
    deliveredOutputSha256: deliveredVerification.actualSha256,
    deliveredVerification,
    baselineMedianCpuMs: baselineMedian,
    deliveredMedianCpuMs: deliveredMedian,
    executionCpuMs,
    verificationCpuMs,
    totalComputeCostCpuMs: totalCpuMs,
    totalComputeCostAtConfiguredRate: cost,
    verifiedUsefulOutcomes: outcomes,
    verifiedUsefulOutcomesPerTotalComputeCost: metric(outcomes, cost),
    committedExperienceRecordSha256: committed,
    experienceAdmission: admission,
  });
}

export interface AutonomousOptimizationProofResult {
  readonly families: readonly FamilyProof[];
  readonly ledger: BoundedExperienceLedger;
  readonly serializedLedger: string;
  readonly repeats: number;
}

export function runAutonomousOptimizationProof(options: ProofOptions = {}): AutonomousOptimizationProofResult {
  const fams = options.families ?? DEFAULT_PROOF_FAMILIES;
  const repeats = options.repeats ?? 3;
  const seed1 = options.seedRun1 ?? 180001;
  const seed2 = options.seedRun2 ?? 180002;
  warmJit(fams.map((f) => f.familyId));
  const ledger = new BoundedExperienceLedger(options.ledgerCapacity ?? 8);
  const families: FamilyProof[] = [];

  for (const f of fams) {
    const w1 = makeWorkload(f.familyId, f.size, seed1, "run1");
    const w2 = makeWorkload(f.familyId, f.size, seed2, "run2");

    // Run 1: cold, empty experience for this signature.
    const run1 = runAutonomous({ runId: "run1-" + f.familyId, phase: "RUN_1_COLD", workload: w1, ledger, experienceEnabled: true, repeats, commitOnCold: true });

    // Persist + cold restart: Run 2 consults experience reloaded from sealed serialized storage.
    const restored = BoundedExperienceLedger.deserialize(ledger.serialize());
    if (!restored.ok) throw new Error("experience ledger cold restart failed: " + restored.reason);
    const warmLedger = restored.ledger;

    const run2 = runAutonomous({ runId: "run2-" + f.familyId, phase: "RUN_2_WARM", workload: w2, ledger: warmLedger, experienceEnabled: true, repeats, commitOnCold: false });

    // Ablation A: clear Run 1 experience (empty ledger) and re-run the Run 2 workload.
    const cleared = new BoundedExperienceLedger(ledger.capacity);
    const ablationCleared = runAutonomous({ runId: "run2-ablation-cleared-" + f.familyId, phase: "RUN_2_ABLATION_EXPERIENCE_CLEARED", workload: w2, ledger: cleared, experienceEnabled: true, repeats, commitOnCold: false });

    // Ablation B: keep the ledger but disable experience lookup.
    const ablationDisabled = runAutonomous({ runId: "run2-ablation-disabled-" + f.familyId, phase: "RUN_2_ABLATION_EXPERIENCE_DISABLED", workload: w2, ledger: warmLedger, experienceEnabled: false, repeats, commitOnCold: false });

    const costRatio = run2.totalComputeCostCpuMs > 0 ? round3(run1.totalComputeCostCpuMs / run2.totalComputeCostCpuMs) : 0;
    const metricRatio = run1.verifiedUsefulOutcomesPerTotalComputeCost > 0 ? round3(run2.verifiedUsefulOutcomesPerTotalComputeCost / run1.verifiedUsefulOutcomesPerTotalComputeCost) : 0;
    families.push(
      deepFreeze({
        familyId: f.familyId,
        size: f.size,
        signature: signatureOf(f.familyId, f.size),
        run1,
        run2,
        ablationCleared,
        ablationDisabled,
        run2VsRun1CostRatio: costRatio,
        run2VsRun1MetricRatio: metricRatio,
        run2ImprovedOverRun1:
          run2.selectionSource === "PERSISTED_BOUNDED_EXPERIENCE" &&
          run2.totalComputeCostCpuMs < run1.totalComputeCostCpuMs &&
          run2.verifiedUsefulOutcomesPerTotalComputeCost > run1.verifiedUsefulOutcomesPerTotalComputeCost,
        ablationClearedReturnsToColdCost:
          ablationCleared.selectionSource === "COLD_CHARACTERIZATION" && ablationCleared.totalComputeCostCpuMs > run2.totalComputeCostCpuMs,
        ablationDisabledReturnsToColdCost:
          ablationDisabled.selectionSource === "COLD_CHARACTERIZATION" && ablationDisabled.totalComputeCostCpuMs > run2.totalComputeCostCpuMs,
        run2OutputMatchesRun2Reference: run2.deliveredVerification.verified,
      })
    );
  }
  return { families, ledger, serializedLedger: ledger.serialize(), repeats };
}
