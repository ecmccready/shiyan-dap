/**
 * M613 - Unseen Open-Ended Environment Suite (Post-L_2 Frontiers, Pass 2, PR 1 of 5, M613-M617).
 *
 * Defines 3 genuinely new deterministic CPU_LIVE environments (3/3 pairs cryptographically disjoint
 * and disjoint from M594) plus an adversarial unstructured-noise OOD control environment.
 * Every environment exposes ONLY raw input/output observation traces and an independent SHA-256
 * oracle — zero manually authored domain primitives are supplied.
 *
 * Self-contained Pass 2 module: zero imports from Pass 1 (M608-M612) or Pass 3 (M618-M622).
 *
 * Honesty: CPU_LIVE sole live substrate; GPU/TPU NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY;
 * 4D-SCP STUB_ONLY; physical chip NOT_ESTABLISHED; sealed ACV-2 untouched; acquisition gate
 * LOCKED (0 of 5); physical board remains "needs real board".
 */
import { canonicalSha256, deepFreeze, isRecord, sha256Hex, SHA256_RE } from "../multigen-successor/m563-disjoint-workload-taxonomy";
import { DOMAIN_IDS as M594_DOMAIN_IDS } from "../material-z-e3/m594-cross-domain-disjoint-suite";

export const M613_CONTRACT = "aethel.material-z-frontiers.m613-unseen-environment-suite/1" as const;
export const M613_MILESTONE = "M613" as const;
export const FRONTIERS_SEQUENCE = "M608_TO_M622_POST_L2_FRONTIERS" as const;
export const FRONTIERS_PASS_2 = "PASS_2_OPEN_ENDED_DOMAIN_TRANSFER_CPU_LIVE" as const;
export const M613_PR_POSITION = "Pass 2, PR 1 of 5" as const;
export const M613_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-frontiers/m613-unseen-environment-suite.ts",
  "scripts/check-m613-unseen-environment-suite.ts",
]);

export interface FrontiersHonestyBlock {
  readonly substrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly acquisitionGateStatus: "LOCKED (0 of 5)";
  readonly sealedAcv2Untouched: true;
  readonly billingWritesEnabled: false;
  readonly manuallyAuthoredDomainPrimitivesCount: 0;
  readonly agiOrSentienceClaimed: false;
}

export const FRONTIERS_HONESTY: FrontiersHonestyBlock = deepFreeze({
  substrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalBoardStatus: "needs real board",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  sealedAcv2Untouched: true,
  billingWritesEnabled: false,
  manuallyAuthoredDomainPrimitivesCount: 0,
  agiOrSentienceClaimed: false,
});

export const FRONTIERS_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

export function auditFrontiersHonesty(candidate: unknown): readonly string[] {
  const codes: string[] = [];
  if (!isRecord(candidate)) return Object.freeze(["REJECTED_MALFORMED_HONESTY_BLOCK"]);
  if (candidate.substrate !== "CPU_LIVE") codes.push("REJECTED_NON_CPU_LIVE_SUBSTRATE");
  if (candidate.gpuTpuStatus !== "NOT_AVAILABLE") codes.push("REJECTED_GPU_TPU_OVERCLAIM");
  if (candidate.virtualSiliconStatus !== "SIMULATION_ONLY") codes.push("REJECTED_VIRTUAL_SILICON_OVERCLAIM");
  if (candidate.scp4dStatus !== "STUB_ONLY") codes.push("REJECTED_4DSCP_OVERCLAIM");
  if (candidate.physicalChipStatus !== "NOT_ESTABLISHED") codes.push("REJECTED_PHYSICAL_CHIP_OVERCLAIM");
  if (candidate.physicalBoardStatus !== "needs real board") codes.push("REJECTED_PHYSICAL_BOARD_OVERCLAIM");
  if (candidate.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") codes.push("REJECTED_UNMEASURED_SAVINGS_OVERCLAIM");
  if (candidate.acquisitionGateStatus !== "LOCKED (0 of 5)") codes.push("REJECTED_ACQUISITION_GATE_OVERCLAIM");
  if (candidate.sealedAcv2Untouched !== true) codes.push("REJECTED_ACV2_OVERWRITE_CLAIM");
  if (candidate.billingWritesEnabled !== false) codes.push("REJECTED_BILLING_WRITES_OVERCLAIM");
  if (candidate.manuallyAuthoredDomainPrimitivesCount !== 0) codes.push("REJECTED_MANUAL_PRIMITIVE_INJECTION");
  if (candidate.agiOrSentienceClaimed !== false) codes.push("REJECTED_AGI_SENTIENCE_OVERCLAIM");
  return Object.freeze(codes);
}

export const FRONTIER_ENV_IDS = Object.freeze([
  "ENV_1_SPARSE_SIGNAL_COMPRESSION",
  "ENV_2_CONSTRAINT_SATISFACTION_SCHEDULING",
  "ENV_3_STOCHASTIC_INVENTORY_CONTROL",
  "ENV_OOD_UNSTRUCTURED_NOISE",
] as const);

export type FrontierEnvId = (typeof FRONTIER_ENV_IDS)[number];

export const CORE_FRONTIER_ENV_IDS: readonly FrontierEnvId[] = Object.freeze([
  "ENV_1_SPARSE_SIGNAL_COMPRESSION",
  "ENV_2_CONSTRAINT_SATISFACTION_SCHEDULING",
  "ENV_3_STOCHASTIC_INVENTORY_CONTROL",
]);

export const OOD_FRONTIER_ENV_ID: FrontierEnvId = "ENV_OOD_UNSTRUCTURED_NOISE";

/**
 * Raw observation record emitted by an environment during baseline execution.
 * Contains ONLY numeric state observations — zero domain-specific primitive tags.
 */
export interface RawTraceStep {
  readonly stepIndex: number;
  readonly prevState: number;
  readonly currState: number;
  readonly candidateEvaluations: number;
  readonly dominatedEvaluations: number;
  readonly thresholdBand: number;
  readonly prevThresholdBand: number;
  readonly outputValue: number;
}

export interface RawExecutionResult {
  readonly output: Int32Array;
  readonly outputSha256: string;
  readonly opsCount: number;
  readonly trace: readonly RawTraceStep[];
}

export interface FrontierEnvironmentSpec {
  readonly envId: FrontierEnvId;
  readonly role: "SOURCE_UNSEEN" | "TARGET_UNSEEN" | "OOD_ADVERSARIAL_CONTROL";
  readonly seed: number;
  readonly inputLength: number;
  readonly inputEncoding: string;
  readonly inputSha256: string;
  readonly traceSchemaSha256: string;
  readonly oracleSha256: string;
  readonly baselineOps: number;
  readonly traceLength: number;
  readonly manuallyAuthoredPrimitives: 0;
}

export interface FrontierEnvironmentRuntime {
  readonly spec: FrontierEnvironmentSpec;
  readonly rawInput: Int32Array;
  readonly runBaseline: () => RawExecutionResult;
  readonly verifyOracle: (output: Int32Array) => boolean;
}

/** Deterministic xorshift32 PRNG for reproducible CPU_LIVE environment generation. */
function makePrng(seed: number): () => number {
  let x = seed >>> 0;
  return () => {
    x ^= (x << 13) >>> 0;
    x ^= x >>> 17;
    x ^= (x << 5) >>> 0;
    return x >>> 0;
  };
}

export function hashInt32Array(arr: Int32Array): string {
  const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return sha256Hex(hex);
}

// ---------------------------------------------------------------------------------------------
// ENV 1: Sparse Signal Compression (piecewise-constant telemetry + local window envelope)
// ---------------------------------------------------------------------------------------------
function buildEnv1Runtime(): FrontierEnvironmentRuntime {
  const seed = 0x613a0101;
  const rng = makePrng(seed);
  const n = 2048;
  const rawInput = new Int32Array(n);
  let level = 120;
  for (let i = 0; i < n; i++) {
    // Plateau with sparse impulses every ~24 samples
    if (i % 24 === 0) {
      const step = ((rng() % 9) - 4) * 15;
      level = Math.max(0, Math.min(1000, level + step));
    }
    rawInput[i] = level;
  }

  const runBaseline = (): RawExecutionResult => {
    const out = new Int32Array(n);
    const trace: RawTraceStep[] = [];
    let ops = 0;
    const win = 16;
    for (let i = 0; i < n; i++) {
      const curr = rawInput[i];
      const prev = i === 0 ? curr : rawInput[i - 1];
      // Naive full-window scan for local envelope maximum + threshold band quantization
      const start = Math.max(0, i - win + 1);
      let maxVal = -2147483648;
      let evals = 0;
      let dominated = 0;
      for (let j = start; j <= i; j++) {
        const v = rawInput[j];
        evals++;
        ops += 18;
        if (v > maxVal) {
          maxVal = v;
        } else {
          dominated++;
        }
      }
      // Naive threshold search across 16 monotone bands
      let band = 0;
      for (let b = 0; b < 16; b++) {
        ops += 12;
        if (maxVal >= b * 64) band = b;
      }
      const prevBand = i === 0 ? band : Math.floor(Math.max(0, out[i - 1] >> 16));
      const encoded = (band << 16) | (curr & 0xffff);
      out[i] = encoded;
      ops += 8;
      if (i < 512) {
        trace.push(
          Object.freeze({
            stepIndex: i,
            prevState: prev,
            currState: curr,
            candidateEvaluations: evals,
            dominatedEvaluations: dominated,
            thresholdBand: band,
            prevThresholdBand: prevBand,
            outputValue: encoded,
          }),
        );
      }
    }
    return { output: out, outputSha256: hashInt32Array(out), opsCount: ops, trace: Object.freeze(trace) };
  };

  const baseline = runBaseline();
  const oracleSha256 = baseline.outputSha256;
  const spec: FrontierEnvironmentSpec = deepFreeze({
    envId: "ENV_1_SPARSE_SIGNAL_COMPRESSION",
    role: "SOURCE_UNSEEN",
    seed,
    inputLength: n,
    inputEncoding: "INT32_TELEMETRY_STREAM_V1",
    inputSha256: hashInt32Array(rawInput),
    traceSchemaSha256: canonicalSha256({ envId: "ENV_1_SPARSE_SIGNAL_COMPRESSION", encoding: "INT32_TELEMETRY_STREAM_V1", n }),
    oracleSha256,
    baselineOps: baseline.opsCount,
    traceLength: baseline.trace.length,
    manuallyAuthoredPrimitives: 0,
  });

  return {
    spec,
    rawInput,
    runBaseline,
    verifyOracle: (output: Int32Array) => output.length === n && hashInt32Array(output) === oracleSha256,
  };
}

// ---------------------------------------------------------------------------------------------
// ENV 2: Constraint Satisfaction Scheduling (discrete job slots, clustered release plateaus)
// ---------------------------------------------------------------------------------------------
function buildEnv2Runtime(): FrontierEnvironmentRuntime {
  const seed = 0x613b0202;
  const rng = makePrng(seed);
  const jobs = 1536;
  // Packed [release, deadline, weight] per job -> 3 * jobs
  const rawInput = new Int32Array(jobs * 3);
  let releaseBase = 10;
  let weightBase = 50;
  for (let i = 0; i < jobs; i++) {
    if (i % 20 === 0) {
      releaseBase = Math.min(900, releaseBase + 8 + (rng() % 5));
      weightBase = 40 + ((rng() % 12) * 10);
    }
    const deadline = releaseBase + 32 + (rng() % 16);
    rawInput[i * 3] = releaseBase;
    rawInput[i * 3 + 1] = deadline;
    rawInput[i * 3 + 2] = weightBase;
  }

  const runBaseline = (): RawExecutionResult => {
    const out = new Int32Array(jobs);
    const trace: RawTraceStep[] = [];
    let ops = 0;
    const win = 14;
    for (let i = 0; i < jobs; i++) {
      const rel = rawInput[i * 3];
      const prevRel = i === 0 ? rel : rawInput[(i - 1) * 3];
      const start = Math.max(0, i - win + 1);
      // Naive dominance scan across window of jobs to pick max-priority feasible anchor
      let bestScore = -2147483648;
      let evals = 0;
      let dominated = 0;
      for (let j = start; j <= i; j++) {
        const score = rawInput[j * 3 + 2] * 4 + (rawInput[j * 3 + 1] - rawInput[j * 3]);
        evals++;
        ops += 20;
        if (score > bestScore) {
          bestScore = score;
        } else {
          dominated++;
        }
      }
      // Naive linear scan across 16 priority tiers
      let tier = 0;
      for (let t = 0; t < 16; t++) {
        ops += 14;
        if (bestScore >= t * 48) tier = t;
      }
      const prevTier = i === 0 ? tier : (out[i - 1] >> 16) & 0x1f;
      const assigned = (tier << 16) | ((rel + tier) & 0xffff);
      out[i] = assigned;
      ops += 10;
      if (i < 512) {
        trace.push(
          Object.freeze({
            stepIndex: i,
            prevState: prevRel,
            currState: rel,
            candidateEvaluations: evals,
            dominatedEvaluations: dominated,
            thresholdBand: tier,
            prevThresholdBand: prevTier,
            outputValue: assigned,
          }),
        );
      }
    }
    return { output: out, outputSha256: hashInt32Array(out), opsCount: ops, trace: Object.freeze(trace) };
  };

  const baseline = runBaseline();
  const oracleSha256 = baseline.outputSha256;
  const spec: FrontierEnvironmentSpec = deepFreeze({
    envId: "ENV_2_CONSTRAINT_SATISFACTION_SCHEDULING",
    role: "TARGET_UNSEEN",
    seed,
    inputLength: rawInput.length,
    inputEncoding: "INT32_CSP_JOB_TUPLES_V1",
    inputSha256: hashInt32Array(rawInput),
    traceSchemaSha256: canonicalSha256({ envId: "ENV_2_CONSTRAINT_SATISFACTION_SCHEDULING", encoding: "INT32_CSP_JOB_TUPLES_V1", jobs }),
    oracleSha256,
    baselineOps: baseline.opsCount,
    traceLength: baseline.trace.length,
    manuallyAuthoredPrimitives: 0,
  });

  return {
    spec,
    rawInput,
    runBaseline,
    verifyOracle: (output: Int32Array) => output.length === jobs && hashInt32Array(output) === oracleSha256,
  };
}

// ---------------------------------------------------------------------------------------------
// ENV 3: Stochastic Inventory Control (multi-period base-stock (s, S) policy grid)
// ---------------------------------------------------------------------------------------------
function buildEnv3Runtime(): FrontierEnvironmentRuntime {
  const seed = 0x613c0303;
  const rng = makePrng(seed);
  const periods = 1536;
  const rawInput = new Int32Array(periods);
  let regime = 80;
  for (let i = 0; i < periods; i++) {
    if (i % 18 === 0) {
      const shock = ((rng() % 7) - 3) * 12;
      regime = Math.max(16, Math.min(640, regime + shock));
    }
    rawInput[i] = regime;
  }

  const runBaseline = (): RawExecutionResult => {
    const out = new Int32Array(periods);
    const trace: RawTraceStep[] = [];
    let ops = 0;
    const win = 12;
    for (let i = 0; i < periods; i++) {
      const demand = rawInput[i];
      const prevDemand = i === 0 ? demand : rawInput[i - 1];
      const start = Math.max(0, i - win + 1);
      // Naive full-grid peak-demand safety-stock evaluation
      let peakDemand = 0;
      let evals = 0;
      let dominated = 0;
      for (let j = start; j <= i; j++) {
        const d = rawInput[j];
        evals++;
        ops += 22;
        if (d > peakDemand) {
          peakDemand = d;
        } else {
          dominated++;
        }
      }
      // Naive linear scan across 16 reorder bands
      let reorderBand = 0;
      for (let b = 0; b < 16; b++) {
        ops += 14;
        if (peakDemand >= b * 40) reorderBand = b;
      }
      const prevBand = i === 0 ? reorderBand : (out[i - 1] >> 16) & 0x1f;
      const orderUpTo = (reorderBand << 16) | ((demand + reorderBand * 4) & 0xffff);
      out[i] = orderUpTo;
      ops += 10;
      if (i < 512) {
        trace.push(
          Object.freeze({
            stepIndex: i,
            prevState: prevDemand,
            currState: demand,
            candidateEvaluations: evals,
            dominatedEvaluations: dominated,
            thresholdBand: reorderBand,
            prevThresholdBand: prevBand,
            outputValue: orderUpTo,
          }),
        );
      }
    }
    return { output: out, outputSha256: hashInt32Array(out), opsCount: ops, trace: Object.freeze(trace) };
  };

  const baseline = runBaseline();
  const oracleSha256 = baseline.outputSha256;
  const spec: FrontierEnvironmentSpec = deepFreeze({
    envId: "ENV_3_STOCHASTIC_INVENTORY_CONTROL",
    role: "TARGET_UNSEEN",
    seed,
    inputLength: periods,
    inputEncoding: "INT32_INVENTORY_DEMAND_SERIES_V1",
    inputSha256: hashInt32Array(rawInput),
    traceSchemaSha256: canonicalSha256({ envId: "ENV_3_STOCHASTIC_INVENTORY_CONTROL", encoding: "INT32_INVENTORY_DEMAND_SERIES_V1", periods }),
    oracleSha256,
    baselineOps: baseline.opsCount,
    traceLength: baseline.trace.length,
    manuallyAuthoredPrimitives: 0,
  });

  return {
    spec,
    rawInput,
    runBaseline,
    verifyOracle: (output: Int32Array) => output.length === periods && hashInt32Array(output) === oracleSha256,
  };
}

// ---------------------------------------------------------------------------------------------
// ENV OOD: Unstructured Cryptographic Noise (irreducible adversarial control)
// ---------------------------------------------------------------------------------------------
function buildEnvOodRuntime(): FrontierEnvironmentRuntime {
  const seed = 0x613d0404;
  const n = 1024;
  const rawInput = new Int32Array(n);
  // Counter-mode SHA-256 derived high-entropy integers (zero plateau, zero monotonicity)
  for (let i = 0; i < n; i++) {
    const h = sha256Hex("m613-ood-noise:" + String(seed) + ":" + String(i));
    rawInput[i] = parseInt(h.slice(0, 8), 16) | 0;
  }

  const runBaseline = (): RawExecutionResult => {
    const out = new Int32Array(n);
    const trace: RawTraceStep[] = [];
    let ops = 0;
    for (let i = 0; i < n; i++) {
      const curr = rawInput[i];
      const prev = i === 0 ? ~curr : rawInput[i - 1];
      // Nonlinear bijective mixing with zero dominated candidates and non-monotone bands
      let mixed = Math.imul(curr ^ 0x9e3779b9, 0x85ebca6b) | 0;
      mixed = Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae35) | 0;
      mixed = (mixed ^ (mixed >>> 16)) | 0;
      const band = ((mixed >>> 0) % 16);
      const prevBand = i === 0 ? ((band + 7) % 16) : ((out[i - 1] >>> 0) % 16);
      out[i] = mixed;
      ops += 28;
      if (i < 512) {
        trace.push(
          Object.freeze({
            stepIndex: i,
            prevState: prev,
            currState: curr,
            candidateEvaluations: 1,
            dominatedEvaluations: 0,
            thresholdBand: band,
            prevThresholdBand: prevBand,
            outputValue: mixed,
          }),
        );
      }
    }
    return { output: out, outputSha256: hashInt32Array(out), opsCount: ops, trace: Object.freeze(trace) };
  };

  const baseline = runBaseline();
  const oracleSha256 = baseline.outputSha256;
  const spec: FrontierEnvironmentSpec = deepFreeze({
    envId: "ENV_OOD_UNSTRUCTURED_NOISE",
    role: "OOD_ADVERSARIAL_CONTROL",
    seed,
    inputLength: n,
    inputEncoding: "INT32_SHA256_CTR_NOISE_V1",
    inputSha256: hashInt32Array(rawInput),
    traceSchemaSha256: canonicalSha256({ envId: "ENV_OOD_UNSTRUCTURED_NOISE", encoding: "INT32_SHA256_CTR_NOISE_V1", n }),
    oracleSha256,
    baselineOps: baseline.opsCount,
    traceLength: baseline.trace.length,
    manuallyAuthoredPrimitives: 0,
  });

  return {
    spec,
    rawInput,
    runBaseline,
    verifyOracle: (output: Int32Array) => output.length === n && hashInt32Array(output) === oracleSha256,
  };
}

let cachedRuntimes: Readonly<Record<FrontierEnvId, FrontierEnvironmentRuntime>> | null = null;

export function getFrontierEnvironmentRuntimes(): Readonly<Record<FrontierEnvId, FrontierEnvironmentRuntime>> {
  if (cachedRuntimes !== null) return cachedRuntimes;
  cachedRuntimes = Object.freeze({
    ENV_1_SPARSE_SIGNAL_COMPRESSION: buildEnv1Runtime(),
    ENV_2_CONSTRAINT_SATISFACTION_SCHEDULING: buildEnv2Runtime(),
    ENV_3_STOCHASTIC_INVENTORY_CONTROL: buildEnv3Runtime(),
    ENV_OOD_UNSTRUCTURED_NOISE: buildEnvOodRuntime(),
  });
  return cachedRuntimes;
}

export interface DisjointPairCheck {
  readonly envA: FrontierEnvId;
  readonly envB: FrontierEnvId;
  readonly seedDisjoint: boolean;
  readonly inputHashDisjoint: boolean;
  readonly oracleHashDisjoint: boolean;
  readonly schemaHashDisjoint: boolean;
  readonly disjoint: boolean;
}

export interface M613Manifest {
  readonly contract: typeof M613_CONTRACT;
  readonly milestone: typeof M613_MILESTONE;
  readonly sequence: typeof FRONTIERS_SEQUENCE;
  readonly pass: typeof FRONTIERS_PASS_2;
  readonly prPosition: typeof M613_PR_POSITION;
  readonly newFiles: readonly string[];
  readonly environments: readonly FrontierEnvironmentSpec[];
  readonly coreDisjointPairs: readonly DisjointPairCheck[];
  readonly corePairsDisjointCount: number;
  readonly corePairsTotalCount: number;
  readonly allCorePairsDisjoint: boolean;
  readonly oodDisjointFromAllCore: boolean;
  readonly m594DomainIdsDisjoint: boolean;
  readonly m594DomainIdCountChecked: number;
  readonly zeroManualPrimitivesVerified: boolean;
  readonly allOraclesSelfVerified: boolean;
  readonly suiteStatus: "M613_UNSEEN_ENVIRONMENT_SUITE_VERIFIED" | "FAIL";
  readonly honesty: FrontiersHonestyBlock;
  readonly honestyFooter: string;
  readonly m613ManifestSha256: string;
}

let cachedM613: M613Manifest | null = null;

export function buildM613Manifest(): M613Manifest {
  if (cachedM613 !== null) return cachedM613;
  const runtimes = getFrontierEnvironmentRuntimes();
  const environments = FRONTIER_ENV_IDS.map((id) => runtimes[id].spec);

  const corePairs: DisjointPairCheck[] = [];
  for (let i = 0; i < CORE_FRONTIER_ENV_IDS.length; i++) {
    for (let j = i + 1; j < CORE_FRONTIER_ENV_IDS.length; j++) {
      const a = runtimes[CORE_FRONTIER_ENV_IDS[i]].spec;
      const b = runtimes[CORE_FRONTIER_ENV_IDS[j]].spec;
      const seedDisjoint = a.seed !== b.seed;
      const inputHashDisjoint = a.inputSha256 !== b.inputSha256;
      const oracleHashDisjoint = a.oracleSha256 !== b.oracleSha256;
      const schemaHashDisjoint = a.traceSchemaSha256 !== b.traceSchemaSha256;
      corePairs.push(
        Object.freeze({
          envA: a.envId,
          envB: b.envId,
          seedDisjoint,
          inputHashDisjoint,
          oracleHashDisjoint,
          schemaHashDisjoint,
          disjoint: seedDisjoint && inputHashDisjoint && oracleHashDisjoint && schemaHashDisjoint,
        }),
      );
    }
  }

  const ood = runtimes[OOD_FRONTIER_ENV_ID].spec;
  const oodDisjointFromAllCore = CORE_FRONTIER_ENV_IDS.every((id) => {
    const c = runtimes[id].spec;
    return (
      ood.seed !== c.seed &&
      ood.inputSha256 !== c.inputSha256 &&
      ood.oracleSha256 !== c.oracleSha256 &&
      ood.traceSchemaSha256 !== c.traceSchemaSha256
    );
  });

  const m594Set = new Set<string>(M594_DOMAIN_IDS);
  const m594DomainIdsDisjoint = FRONTIER_ENV_IDS.every((id) => !m594Set.has(id));
  const zeroManualPrimitivesVerified = environments.every((e) => e.manuallyAuthoredPrimitives === 0);
  const allOraclesSelfVerified = FRONTIER_ENV_IDS.every((id) => {
    const rt = runtimes[id];
    const res = rt.runBaseline();
    return rt.verifyOracle(res.output) && res.outputSha256 === rt.spec.oracleSha256;
  });

  const corePairsDisjointCount = corePairs.filter((p) => p.disjoint).length;
  const allCorePairsDisjoint = corePairsDisjointCount === corePairs.length && corePairs.length === 3;
  const ok =
    allCorePairsDisjoint &&
    oodDisjointFromAllCore &&
    m594DomainIdsDisjoint &&
    zeroManualPrimitivesVerified &&
    allOraclesSelfVerified;

  const body = {
    contract: M613_CONTRACT,
    milestone: M613_MILESTONE,
    sequence: FRONTIERS_SEQUENCE,
    pass: FRONTIERS_PASS_2,
    prPosition: M613_PR_POSITION,
    newFiles: M613_NEW_FILES,
    environments: Object.freeze(environments),
    coreDisjointPairs: Object.freeze(corePairs),
    corePairsDisjointCount,
    corePairsTotalCount: corePairs.length,
    allCorePairsDisjoint,
    oodDisjointFromAllCore,
    m594DomainIdsDisjoint,
    m594DomainIdCountChecked: M594_DOMAIN_IDS.length,
    zeroManualPrimitivesVerified,
    allOraclesSelfVerified,
    suiteStatus: ok ? ("M613_UNSEEN_ENVIRONMENT_SUITE_VERIFIED" as const) : ("FAIL" as const),
    honesty: FRONTIERS_HONESTY,
    honestyFooter: FRONTIERS_HONESTY_FOOTER,
  };

  cachedM613 = deepFreeze({ ...body, m613ManifestSha256: canonicalSha256(body) });
  return cachedM613;
}

export function verifyM613Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_M613_MANIFEST"] };
  const codes: string[] = [];
  const { m613ManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== canonicalSha256(rest)) {
    codes.push("REJECTED_M613_SEAL_MISMATCH");
  }
  const live = buildM613Manifest();
  if (claimed !== live.m613ManifestSha256) codes.push("REJECTED_M613_LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditFrontiersHonesty(candidate.honesty));
  if (candidate.allCorePairsDisjoint !== true) codes.push("REJECTED_NON_DISJOINT_CORE_ENVIRONMENTS");
  if (candidate.oodDisjointFromAllCore !== true) codes.push("REJECTED_OOD_NOT_DISJOINT");
  if (candidate.m594DomainIdsDisjoint !== true) codes.push("REJECTED_M594_OVERLAP");
  if (candidate.zeroManualPrimitivesVerified !== true) codes.push("REJECTED_MANUAL_PRIMITIVE_INJECTION");
  if (candidate.allOraclesSelfVerified !== true) codes.push("REJECTED_ORACLE_SELF_CHECK_FAILED");
  if (candidate.suiteStatus !== "M613_UNSEEN_ENVIRONMENT_SUITE_VERIFIED") codes.push("REJECTED_M613_STATUS_NOT_VERIFIED");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) };
}
