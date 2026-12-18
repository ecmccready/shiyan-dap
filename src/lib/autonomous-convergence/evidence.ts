/**
 * aethel.convergence-evidence/1 — Pure read-only Proof & Acceptance evidence composer
 * for live software-native CPU autonomous convergence.
 *
 * Browser-safe and Node-safe: zero node:* imports, zero DB writes, zero API calls,
 * zero Level 4 coupling. CPU is the sole live customer execution substrate.
 */
import { hashOf } from "../aethel-v1/sha256";
import {
  FAMILIES,
  FAMILY_IDS,
  type FamilyId,
  type LeafSpec,
  type SortDistribution,
} from "../aethel-v1/workloads";
import { runTamperedProbeSuite } from "./barrier-node";
import { type DecisionPolicy, type DecisionReason } from "./decision-engine";
import {
  runConvergenceBatch,
  type ConvergenceTraceEntry,
  type ExecutionSubstrate,
} from "./loop";
import { CrossWorkloadMemory } from "./memory";

export const CONVERGENCE_EVIDENCE_CONTRACT_VERSION =
  "aethel.convergence-evidence/1" as const;

export const CONVERGENCE_EVIDENCE_SUBSTRATE =
  "CPU_LIVE_SOFTWARE_NATIVE" as const;

export const CONVERGENCE_EVIDENCE_BOUNDARY_STATEMENT =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const CONVERGENCE_EVIDENCE_LABELS: readonly string[] = Object.freeze([
  "CPU_LIVE_SOFTWARE_NATIVE",
  "GPU/TPU NOT_AVAILABLE",
  "Virtual Silicon SIMULATION_ONLY",
  "4D-SCP STUB_ONLY",
  "Physical chip NOT_ESTABLISHED",
  "Acquisition gate LOCKED (0 of 5)",
  'Physical board: "needs real board"',
]);

const round3 = (x: number): number => Math.round(x * 1000) / 1000;
const round6 = (x: number): number => Math.round(x * 1e6) / 1e6;

type FamilyEvidencePlan = {
  readonly family: FamilyId;
  readonly size: number;
  readonly distribution?: SortDistribution;
};

const EVIDENCE_PLAN: readonly FamilyEvidencePlan[] = Object.freeze([
  Object.freeze({ family: "int-matmul", size: 32 }),
  Object.freeze({ family: "int-gram", size: 32 }),
  Object.freeze({ family: "int-sort", size: 2048, distribution: "uniform" }),
  Object.freeze({ family: "modp-convolution", size: 128 }),
  Object.freeze({ family: "modp-poly-square", size: 128 }),
]);

export type ConvergenceEvidenceOptions = {
  readonly tenantId?: string;
  readonly substrate?: ExecutionSubstrate;
  readonly runsPerFamily?: number;
  readonly baseSeed?: number;
  readonly probeSeed?: number;
  readonly policy?: Partial<DecisionPolicy>;
  /** Optional deterministic CPU ms per arm for offline replay checks only. */
  readonly deterministicCpuMsByArm?: Readonly<Record<string, number>>;
};

export const DEFAULT_CONVERGENCE_EVIDENCE_OPTIONS: Required<
  Pick<
    ConvergenceEvidenceOptions,
    "tenantId" | "substrate" | "runsPerFamily" | "baseSeed" | "probeSeed"
  >
> = Object.freeze({
  tenantId: "proof-live-cpu-convergence",
  substrate: "cpu-hosted",
  runsPerFamily: 4,
  baseSeed: 5100,
  probeSeed: 1337,
});

export type ConvergenceFamilyEvidenceRow = {
  readonly family: FamilyId;
  readonly size: number;
  readonly totalRuns: number;
  readonly verifiedCount: number;
  readonly baselineArm: string;
  readonly selectedArm: string;
  readonly decisionReason: DecisionReason;
  readonly transferPriorUsed: boolean;
  readonly baselineCpuMs: number;
  readonly convergenceCpuMs: number;
};

export type ConvergenceEvidenceBundle = {
  readonly contract: typeof CONVERGENCE_EVIDENCE_CONTRACT_VERSION;
  readonly substrate: typeof CONVERGENCE_EVIDENCE_SUBSTRATE;
  readonly executionSubstrate: ExecutionSubstrate;
  readonly tenantId: string;
  readonly runsPerFamily: number;
  readonly baselineTotalCpuMs: number;
  readonly convergenceTotalCpuMs: number;
  readonly baselineVerifiedPerCpuMs: number;
  readonly convergenceVerifiedPerCpuMs: number;
  readonly verifiedCount: number;
  readonly totalRuns: number;
  readonly verifiedRatePct: number;
  readonly tamperedProbesRejected: number;
  readonly tamperedProbesTotal: number;
  readonly transferPriorDecisions: number;
  readonly familySummaries: readonly ConvergenceFamilyEvidenceRow[];
  readonly baselineTraceHash: string;
  readonly convergenceTraceHash: string;
  readonly memorySnapshotHash: string;
  readonly bundleSha256: string;
  readonly labels: readonly string[];
  readonly boundaryStatement: typeof CONVERGENCE_EVIDENCE_BOUNDARY_STATEMENT;
};

export type ConvergenceEvidenceRejection = {
  readonly ok: false;
  readonly contract: typeof CONVERGENCE_EVIDENCE_CONTRACT_VERSION;
  readonly substrate: typeof CONVERGENCE_EVIDENCE_SUBSTRATE;
  readonly code: "INVALID_INPUT";
  readonly problems: readonly string[];
  readonly labels: readonly string[];
  readonly boundaryStatement: typeof CONVERGENCE_EVIDENCE_BOUNDARY_STATEMENT;
};

export type ConvergenceEvidenceSuccess = {
  readonly ok: true;
  readonly bundle: ConvergenceEvidenceBundle;
};

export type ConvergenceEvidenceOutcome =
  | ConvergenceEvidenceSuccess
  | ConvergenceEvidenceRejection;

const ALLOWED_OPTION_KEYS = new Set<string>([
  "tenantId",
  "substrate",
  "runsPerFamily",
  "baseSeed",
  "probeSeed",
  "policy",
  "deterministicCpuMsByArm",
]);

const ALLOWED_POLICY_KEYS = new Set<string>([
  "minObservationsPerArm",
  "maxRejectionsBeforeQuarantine",
  "reprobeInterval",
  "useTransferPrior",
]);

function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  Object.freeze(value);
  for (const prop of Object.values(value as Record<string, unknown>)) {
    deepFreeze(prop);
  }
  return value;
}

function makeRejection(problems: readonly string[]): ConvergenceEvidenceRejection {
  return deepFreeze({
    ok: false as const,
    contract: CONVERGENCE_EVIDENCE_CONTRACT_VERSION,
    substrate: CONVERGENCE_EVIDENCE_SUBSTRATE,
    code: "INVALID_INPUT" as const,
    problems: [...problems],
    labels: [...CONVERGENCE_EVIDENCE_LABELS],
    boundaryStatement: CONVERGENCE_EVIDENCE_BOUNDARY_STATEMENT,
  });
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type ValidatedOptions = {
  readonly tenantId: string;
  readonly substrate: ExecutionSubstrate;
  readonly runsPerFamily: number;
  readonly baseSeed: number;
  readonly probeSeed: number;
  readonly policy: Partial<DecisionPolicy>;
  readonly deterministicCpuMsByArm?: Readonly<Record<string, number>>;
};

function validateOptions(raw: unknown): { ok: true; value: ValidatedOptions } | { ok: false; problems: string[] } {
  if (raw === undefined) {
    return {
      ok: true,
      value: {
        ...DEFAULT_CONVERGENCE_EVIDENCE_OPTIONS,
        policy: {
          minObservationsPerArm: 1,
          useTransferPrior: true,
          reprobeInterval: 16,
        },
      },
    };
  }
  if (!isPlainRecord(raw)) {
    return { ok: false, problems: ["options must be a plain object or undefined"] };
  }

  const problems: string[] = [];
  for (const key of Object.keys(raw)) {
    if (!ALLOWED_OPTION_KEYS.has(key)) {
      problems.push(`unknown option "${key}"`);
    }
  }

  let tenantId = DEFAULT_CONVERGENCE_EVIDENCE_OPTIONS.tenantId;
  if (raw.tenantId !== undefined) {
    if (typeof raw.tenantId !== "string" || raw.tenantId.trim().length === 0 || raw.tenantId.length > 128) {
      problems.push("tenantId must be a non-empty string (<= 128 chars)");
    } else {
      tenantId = raw.tenantId.trim();
    }
  }

  let substrate: ExecutionSubstrate = DEFAULT_CONVERGENCE_EVIDENCE_OPTIONS.substrate;
  if (raw.substrate !== undefined) {
    if (raw.substrate !== "cpu-hosted" && raw.substrate !== "cpu-byob") {
      problems.push('substrate must be "cpu-hosted" or "cpu-byob"');
    } else {
      substrate = raw.substrate;
    }
  }

  let runsPerFamily = DEFAULT_CONVERGENCE_EVIDENCE_OPTIONS.runsPerFamily;
  if (raw.runsPerFamily !== undefined) {
    if (
      typeof raw.runsPerFamily !== "number" ||
      !Number.isInteger(raw.runsPerFamily) ||
      raw.runsPerFamily < 1 ||
      raw.runsPerFamily > 16
    ) {
      problems.push("runsPerFamily must be an integer between 1 and 16");
    } else {
      runsPerFamily = raw.runsPerFamily;
    }
  }

  let baseSeed = DEFAULT_CONVERGENCE_EVIDENCE_OPTIONS.baseSeed;
  if (raw.baseSeed !== undefined) {
    if (typeof raw.baseSeed !== "number" || !Number.isInteger(raw.baseSeed) || !Number.isFinite(raw.baseSeed)) {
      problems.push("baseSeed must be a finite integer");
    } else {
      baseSeed = raw.baseSeed;
    }
  }

  let probeSeed = DEFAULT_CONVERGENCE_EVIDENCE_OPTIONS.probeSeed;
  if (raw.probeSeed !== undefined) {
    if (typeof raw.probeSeed !== "number" || !Number.isInteger(raw.probeSeed) || !Number.isFinite(raw.probeSeed)) {
      problems.push("probeSeed must be a finite integer");
    } else {
      probeSeed = raw.probeSeed;
    }
  }

  const policy: Partial<DecisionPolicy> = {
    minObservationsPerArm: 1,
    useTransferPrior: true,
    reprobeInterval: 16,
  };
  if (raw.policy !== undefined) {
    if (!isPlainRecord(raw.policy)) {
      problems.push("policy must be a plain object");
    } else {
      for (const key of Object.keys(raw.policy)) {
        if (!ALLOWED_POLICY_KEYS.has(key)) {
          problems.push(`unknown policy key "${key}"`);
        }
      }
      if (raw.policy.minObservationsPerArm !== undefined) {
        const v = raw.policy.minObservationsPerArm;
        if (typeof v !== "number" || !Number.isInteger(v) || v < 1 || v > 16) {
          problems.push("policy.minObservationsPerArm must be an integer in [1, 16]");
        } else {
          (policy as { minObservationsPerArm?: number }).minObservationsPerArm = v;
        }
      }
      if (raw.policy.maxRejectionsBeforeQuarantine !== undefined) {
        const v = raw.policy.maxRejectionsBeforeQuarantine;
        if (typeof v !== "number" || !Number.isInteger(v) || v < 1 || v > 16) {
          problems.push("policy.maxRejectionsBeforeQuarantine must be an integer in [1, 16]");
        } else {
          (policy as { maxRejectionsBeforeQuarantine?: number }).maxRejectionsBeforeQuarantine = v;
        }
      }
      if (raw.policy.useTransferPrior !== undefined) {
        if (typeof raw.policy.useTransferPrior !== "boolean") {
          problems.push("policy.useTransferPrior must be a boolean");
        } else {
          (policy as { useTransferPrior?: boolean }).useTransferPrior = raw.policy.useTransferPrior;
        }
      }
      if (raw.policy.reprobeInterval !== undefined) {
        const v = raw.policy.reprobeInterval;
        if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 100) {
          problems.push("policy.reprobeInterval must be an integer in [0, 100]");
        } else {
          (policy as { reprobeInterval?: number }).reprobeInterval = v;
        }
      }
    }
  }

  let deterministicCpuMsByArm: Record<string, number> | undefined;
  if (raw.deterministicCpuMsByArm !== undefined) {
    if (!isPlainRecord(raw.deterministicCpuMsByArm)) {
      problems.push("deterministicCpuMsByArm must be a plain object mapping armId to positive finite numbers");
    } else {
      deterministicCpuMsByArm = {};
      for (const [k, v] of Object.entries(raw.deterministicCpuMsByArm)) {
        if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) {
          problems.push(`deterministicCpuMsByArm["${k}"] must be a positive finite number`);
        } else {
          deterministicCpuMsByArm[k] = v;
        }
      }
    }
  }

  if (problems.length > 0) {
    return { ok: false, problems };
  }

  return {
    ok: true,
    value: {
      tenantId,
      substrate,
      runsPerFamily,
      baseSeed,
      probeSeed,
      policy,
      deterministicCpuMsByArm,
    },
  };
}

function buildEvidenceLeaves(runsPerFamily: number, baseSeed: number): LeafSpec[] {
  const leaves: LeafSpec[] = [];
  let seedCounter = baseSeed;
  for (const plan of EVIDENCE_PLAN) {
    for (let i = 0; i < runsPerFamily; i += 1) {
      leaves.push({
        family: plan.family,
        size: plan.size,
        seed: seedCounter,
        ...(plan.distribution ? { distribution: plan.distribution } : {}),
      });
      seedCounter += 19;
    }
  }
  return leaves;
}

function buildBaselineArmMap(): Record<FamilyId, string> {
  return {
    "int-matmul": FAMILIES["int-matmul"].baselineArm,
    "int-gram": FAMILIES["int-gram"].baselineArm,
    "int-sort": FAMILIES["int-sort"].baselineArm,
    "modp-convolution": FAMILIES["modp-convolution"].baselineArm,
    "modp-poly-square": FAMILIES["modp-poly-square"].baselineArm,
  };
}

function buildFamilySummaries(
  baselineEntries: readonly ConvergenceTraceEntry[],
  convergenceEntries: readonly ConvergenceTraceEntry[],
): ConvergenceFamilyEvidenceRow[] {
  const rows: ConvergenceFamilyEvidenceRow[] = [];
  for (const family of FAMILY_IDS) {
    const plan = EVIDENCE_PLAN.find((p) => p.family === family);
    const baseSlice = baselineEntries.filter((e) => e.family === family);
    const convSlice = convergenceEntries.filter((e) => e.family === family);
    const verifiedCount = convSlice.filter((e) => e.verifiedOutcome === 1).length;
    const baselineCpuMs = round3(
      baseSlice.reduce((sum, e) => sum + e.executionCpuMs, 0),
    );
    const convergenceCpuMs = round3(
      convSlice.reduce((sum, e) => sum + e.executionCpuMs, 0),
    );
    const lastEntry = convSlice[convSlice.length - 1];
    const transferPriorUsed = convSlice.some(
      (e) => e.decision.reason === "transfer-prior-explore",
    );

    rows.push({
      family,
      size: plan ? plan.size : 0,
      totalRuns: convSlice.length,
      verifiedCount,
      baselineArm: FAMILIES[family].baselineArm,
      selectedArm: lastEntry ? lastEntry.decision.selectedArmId : FAMILIES[family].baselineArm,
      decisionReason: lastEntry ? lastEntry.decision.reason : "safety-fallback-baseline",
      transferPriorUsed,
      baselineCpuMs,
      convergenceCpuMs,
    });
  }
  return rows;
}

export function recomputeConvergenceEvidenceSha256(
  bundle: Omit<ConvergenceEvidenceBundle, "bundleSha256">,
): string {
  const { bundleSha256: _ignored, ...withoutHash } = bundle as ConvergenceEvidenceBundle;
  void _ignored;
  return hashOf(withoutHash);
}

/**
 * Runs a fast, bounded, deterministic live CPU autonomous convergence suite across all 5
 * live CPU integer families, comparing static baseline vs. unified autonomous convergence loop
 * (BarrierNode + cross-workload memory + autonomous decision engine), plus tampered-probe rejection.
 *
 * Returns a deeply frozen outcome and never throws on malformed input.
 */
export function composeConvergenceEvidence(
  options?: unknown,
): ConvergenceEvidenceOutcome {
  const parsed = validateOptions(options);
  if (!parsed.ok) {
    return makeRejection(parsed.problems);
  }

  const opts = parsed.value;
  const leaves = buildEvidenceLeaves(opts.runsPerFamily, opts.baseSeed);
  const baselineArmMap = buildBaselineArmMap();

  const baselineMemory = new CrossWorkloadMemory();
  const baselineRun = runConvergenceBatch({
    tenantId: `${opts.tenantId}:baseline`,
    substrate: opts.substrate,
    leaves,
    memory: baselineMemory,
    explicitArmByFamily: baselineArmMap,
    deterministicCpuMsByArm: opts.deterministicCpuMsByArm,
  });

  const convergenceMemory = new CrossWorkloadMemory();
  const convergenceRun = runConvergenceBatch({
    tenantId: opts.tenantId,
    substrate: opts.substrate,
    leaves,
    memory: convergenceMemory,
    policy: opts.policy,
    deterministicCpuMsByArm: opts.deterministicCpuMsByArm,
  });

  const tamperedSuite = runTamperedProbeSuite(opts.probeSeed);
  const transferPriorDecisions = convergenceRun.entries.filter(
    (e) => e.decision.reason === "transfer-prior-explore",
  ).length;
  const familySummaries = buildFamilySummaries(
    baselineRun.entries,
    convergenceRun.entries,
  );
  const totalRuns = convergenceRun.summary.totalRuns;
  const verifiedCount = convergenceRun.summary.verifiedRuns;
  const verifiedRatePct =
    totalRuns > 0 ? round3((verifiedCount / totalRuns) * 100) : 0;

  const unsignedBundle: Omit<ConvergenceEvidenceBundle, "bundleSha256"> = {
    contract: CONVERGENCE_EVIDENCE_CONTRACT_VERSION,
    substrate: CONVERGENCE_EVIDENCE_SUBSTRATE,
    executionSubstrate: opts.substrate,
    tenantId: opts.tenantId,
    runsPerFamily: opts.runsPerFamily,
    baselineTotalCpuMs: round3(baselineRun.summary.totalExecutionCpuMs),
    convergenceTotalCpuMs: round3(convergenceRun.summary.totalExecutionCpuMs),
    baselineVerifiedPerCpuMs: round6(baselineRun.summary.verifiedOutcomesPerCpuMs),
    convergenceVerifiedPerCpuMs: round6(
      convergenceRun.summary.verifiedOutcomesPerCpuMs,
    ),
    verifiedCount,
    totalRuns,
    verifiedRatePct,
    tamperedProbesRejected: tamperedSuite.rejectedProbes,
    tamperedProbesTotal: tamperedSuite.totalProbes,
    transferPriorDecisions,
    familySummaries,
    baselineTraceHash: baselineRun.summary.finalTraceHash,
    convergenceTraceHash: convergenceRun.summary.finalTraceHash,
    memorySnapshotHash: convergenceMemory.tenantSnapshotHash(opts.tenantId),
    labels: [...CONVERGENCE_EVIDENCE_LABELS],
    boundaryStatement: CONVERGENCE_EVIDENCE_BOUNDARY_STATEMENT,
  };

  const bundleSha256 = recomputeConvergenceEvidenceSha256(unsignedBundle);

  return deepFreeze({
    ok: true as const,
    bundle: {
      ...unsignedBundle,
      bundleSha256,
    },
  });
}
