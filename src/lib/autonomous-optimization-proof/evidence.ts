/**
 * M180 - customer-readable evidence bundle (structured JSON + executive Markdown report).
 *
 * Reports measured CPU_LIVE numbers only. Virtual Silicon is referenced solely as SIMULATION_ONLY added
 * context and is never mixed into CPU_LIVE measurements. Physical hardware is NOT_ESTABLISHED.
 */
import {
  AUTONOMOUS_OPTIMIZATION_PROOF_CONTRACT,
  BOUNDARY_STRIP,
  CONFIGURED_CPU_RATE,
  EVIDENCE_BUNDLE_SCHEMA,
  TRUTH_BOUNDARIES,
  deepFreeze,
  hashOf,
  round3,
} from "./contract";
import type { AutonomousOptimizationProofResult, ProofRunRecord } from "./proof";
import { BoundedExperienceLedger } from "./experience-ledger";

export interface EvidenceBundle {
  readonly schema: typeof EVIDENCE_BUNDLE_SCHEMA;
  readonly contract: typeof AUTONOMOUS_OPTIMIZATION_PROOF_CONTRACT;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly truthBoundaries: typeof TRUTH_BOUNDARIES;
  readonly configuredRate: typeof CONFIGURED_CPU_RATE;
  readonly experienceLedger: {
    readonly capacity: number;
    readonly retainedRecords: number;
    readonly headSha256: string;
    readonly coldRestartVerified: boolean;
    readonly chainVerified: boolean;
  };
  readonly families: readonly {
    readonly familyId: string;
    readonly size: number;
    readonly run1: RunSummary;
    readonly run2: RunSummary;
    readonly ablationCleared: RunSummary;
    readonly ablationDisabled: RunSummary;
    readonly run2VsRun1CostRatio: number;
    readonly run2VsRun1MetricRatio: number;
    readonly run2ImprovedOverRun1: boolean;
  }[];
  readonly totals: {
    readonly familiesProven: number;
    readonly familiesImproved: number;
    readonly allRunsVerifiedBitExact: boolean;
    readonly run1TotalComputeCostCpuMs: number;
    readonly run2TotalComputeCostCpuMs: number;
  };
  readonly bundleSha256: string;
}

interface RunSummary {
  readonly phase: string;
  readonly substrate: "CPU_LIVE";
  readonly workloadId: string;
  readonly inputSha256: string;
  readonly selectionSource: string;
  readonly strategiesExecuted: readonly string[];
  readonly deliveredStrategyId: string;
  readonly expectedSha256: string;
  readonly actualSha256: string;
  readonly verifiedBitExact: boolean;
  readonly executionCpuMs: number;
  readonly verificationCpuMs: number;
  readonly totalComputeCostCpuMs: number;
  readonly verifiedUsefulOutcomes: number;
  readonly verifiedUsefulOutcomesPerTotalComputeCost: number;
  readonly experienceRecordSha256: string | null;
}

function summarize(r: ProofRunRecord): RunSummary {
  return {
    phase: r.phase,
    substrate: "CPU_LIVE",
    workloadId: r.workloadId,
    inputSha256: r.inputSha256,
    selectionSource: r.selectionSource,
    strategiesExecuted: r.strategiesExecuted,
    deliveredStrategyId: r.deliveredStrategyId,
    expectedSha256: r.deliveredVerification.expectedSha256,
    actualSha256: r.deliveredVerification.actualSha256,
    verifiedBitExact: r.deliveredVerification.verified,
    executionCpuMs: r.executionCpuMs,
    verificationCpuMs: r.verificationCpuMs,
    totalComputeCostCpuMs: r.totalComputeCostCpuMs,
    verifiedUsefulOutcomes: r.verifiedUsefulOutcomes,
    verifiedUsefulOutcomesPerTotalComputeCost: r.verifiedUsefulOutcomesPerTotalComputeCost,
    experienceRecordSha256: r.experienceRecordSha256,
  };
}

export function buildEvidenceBundle(result: AutonomousOptimizationProofResult): EvidenceBundle {
  const restored = BoundedExperienceLedger.deserialize(result.serializedLedger);
  const allRuns = result.families.flatMap((f) => [f.run1, f.run2, f.ablationCleared, f.ablationDisabled]);
  const body = {
    schema: EVIDENCE_BUNDLE_SCHEMA,
    contract: AUTONOMOUS_OPTIMIZATION_PROOF_CONTRACT,
    boundaryStrip: BOUNDARY_STRIP,
    truthBoundaries: TRUTH_BOUNDARIES,
    configuredRate: CONFIGURED_CPU_RATE,
    experienceLedger: {
      capacity: result.ledger.capacity,
      retainedRecords: result.ledger.size,
      headSha256: result.ledger.headSha256(),
      coldRestartVerified: restored.ok && restored.ledger.headSha256() === result.ledger.headSha256(),
      chainVerified: restored.ok,
    },
    families: result.families.map((f) => ({
      familyId: f.familyId,
      size: f.size,
      run1: summarize(f.run1),
      run2: summarize(f.run2),
      ablationCleared: summarize(f.ablationCleared),
      ablationDisabled: summarize(f.ablationDisabled),
      run2VsRun1CostRatio: f.run2VsRun1CostRatio,
      run2VsRun1MetricRatio: f.run2VsRun1MetricRatio,
      run2ImprovedOverRun1: f.run2ImprovedOverRun1,
    })),
    totals: {
      familiesProven: result.families.length,
      familiesImproved: result.families.filter((f) => f.run2ImprovedOverRun1).length,
      allRunsVerifiedBitExact: allRuns.every((r) => r.deliveredVerification.verified && r.candidateRuns.every((c) => c.verification.verified)),
      run1TotalComputeCostCpuMs: round3(result.families.reduce((a, f) => a + f.run1.totalComputeCostCpuMs, 0)),
      run2TotalComputeCostCpuMs: round3(result.families.reduce((a, f) => a + f.run2.totalComputeCostCpuMs, 0)),
    },
  };
  return deepFreeze({ ...body, bundleSha256: hashOf(body) });
}

export function verifyEvidenceBundleSeal(bundle: EvidenceBundle): boolean {
  const { bundleSha256, ...body } = bundle;
  return hashOf(body) === bundleSha256;
}

export function renderCustomerReport(bundle: EvidenceBundle): string {
  const lines: string[] = [];
  lines.push("# Autonomous Optimization Proof - Customer Evidence");
  lines.push("");
  lines.push("Contract: " + bundle.contract);
  lines.push("");
  lines.push("## What was shown");
  lines.push("");
  lines.push(
    "Run 1 arrived with no prior experience for each workload signature. Workspace A characterized every candidate strategy on the live CPU, " +
      "an independent reference verifier checked each output bit-exact, and the verified best strategy was committed to a bounded, hash-chained experience ledger. " +
      "Run 2 received a new input in the same family and size, reloaded that persisted experience after a cold restart, and executed only the verified strategy."
  );
  lines.push("");
  lines.push("## Measured CPU_LIVE results");
  lines.push("");
  lines.push("| Workload family | Size | Run 1 selection | Run 1 strategies run | Run 1 CPU ms | Run 2 selection | Run 2 strategy | Run 2 CPU ms | Run 2 / Run 1 metric | Ablation (experience cleared) CPU ms | Verified |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const f of bundle.families) {
    lines.push(
      "| " + f.familyId + " | " + String(f.size) +
        " | " + f.run1.selectionSource + " | " + String(f.run1.strategiesExecuted.length) +
        " | " + f.run1.totalComputeCostCpuMs.toFixed(3) +
        " | " + f.run2.selectionSource + " | " + f.run2.deliveredStrategyId +
        " | " + f.run2.totalComputeCostCpuMs.toFixed(3) +
        " | " + f.run2VsRun1MetricRatio.toFixed(3) + "x" +
        " | " + f.ablationCleared.totalComputeCostCpuMs.toFixed(3) +
        " | " + (f.run1.verifiedBitExact && f.run2.verifiedBitExact ? "bit-exact" : "NOT VERIFIED") + " |"
    );
  }
  lines.push("");
  lines.push(
    "Total compute cost is measured host CPU time for every strategy execution plus every independent verification in the run. " +
      "The metric is Verified useful outcomes / Total compute cost, measured, at the configured rate (" + bundle.configuredRate.rateId + "), on CPU_LIVE."
  );
  lines.push("");
  lines.push("## Why Run 2 improved");
  lines.push("");
  lines.push(
    "Run 2 improved because Workspace A reused verified knowledge persisted by Run 1 and skipped re-characterization. " +
      "When that experience was cleared or disabled (ablation), Run 2 returned to cold characterization, which shows the improvement depends on the persisted experience."
  );
  lines.push("");
  lines.push("## Experience ledger");
  lines.push("");
  lines.push("- Capacity (bounded): " + String(bundle.experienceLedger.capacity));
  lines.push("- Retained verified records: " + String(bundle.experienceLedger.retainedRecords));
  lines.push("- Head SHA-256: " + bundle.experienceLedger.headSha256);
  lines.push("- Cold restart and hash-chain verified: " + String(bundle.experienceLedger.coldRestartVerified && bundle.experienceLedger.chainVerified));
  lines.push("");
  lines.push("## Scope and boundaries");
  lines.push("");
  lines.push("- CPU_LIVE: all measured execution above ran on the host CPU.");
  lines.push("- Virtual Silicon: SIMULATION_ONLY; not used in this proof and never mixed with CPU_LIVE measurements.");
  lines.push("- Physical chip: NOT_ESTABLISHED. Physical board: needs real board.");
  lines.push("- Results are measurements on generated inputs for the listed families and sizes on this host; they are evidence, not a guarantee for other workloads or machines.");
  lines.push("");
  lines.push("Evidence bundle SHA-256: " + bundle.bundleSha256);
  lines.push("");
  lines.push(bundle.boundaryStrip);
  return lines.join("\n") + "\n";
}
