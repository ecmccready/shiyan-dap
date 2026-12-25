/**
 * M313 - Open-Ended Recursive self() Policy Discovery Engine.
 * PR 6 of 20 in the M308-M327 sequential additive rollout (Pass 2 start:
 * Proprietary Open-Ended Recursive self() & Multiscale Moat).
 *
 * A deterministic, parameterized policy search loop S_0 -> S_1 -> ... -> S_k.
 * Each candidate policy (tileSize, batchSize, packingMode, pruningStrategy,
 * routingOrder) is executed LIVE on the CPU over a multi-family deterministic
 * integer benchmark:
 *   1. blocked 5-point stencil matrix reduction,
 *   2. pruned 0/1 knapsack search,
 *   3. packed streaming keyed aggregation.
 *
 * Exact output parity is checked against the S_0 baseline checksum. A candidate
 * is accepted ONLY IF it ran on CPU_LIVE, exactOutputParity === true and
 * vc(candidate) > vc(currentBest), where
 *   VC = Verified Useful Outcomes / Total Cost of Compute
 * and Total Cost of Compute is a deterministic operation/memory-touch count.
 * Every rejected proposal rolls back and leaves currentBest untouched.
 *
 * Wall-clock elapsedMs is runtime telemetry only and is excluded from
 * m313PolicyDiscoveryManifestSha256.
 *
 * Composes with (never mutates) M291 recursive-multiscale-self.ts.
 * Pure computation: no writes, no persistence, no network.
 */

import { canonicalSha256 } from "./tesseract-topology";
import {
  buildRecursiveMultiscaleSelfSnapshot,
  verifyRecursiveSelfSeal,
} from "./recursive-multiscale-self";

export const M313_CONTRACT = "aethel.multiscale-chip.recursive-policy-discovery-engine/1" as const;
export const M313_MILESTONE = "M313" as const;
export const M313_PR_POSITION = "PR 6 of 20" as const;
export const M313_SEQUENCE = "M308-M327 Sequential Additive Rollout" as const;
export const M313_VC_DEFINITION = "VC = Verified Useful Outcomes / Total Cost of Compute" as const;
export const M313_COST_UNIT_LABEL = "DETERMINISTIC_CPU_OPERATION_AND_MEMORY_TOUCH_UNITS" as const;

export const M313_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export type TileSize = 8 | 16 | 32 | 64;
export type BatchSize = 16 | 64 | 256;
export type PackingMode = "row-major" | "packed-contiguous";
export type PruningStrategy = "none" | "bound-prune" | "memoized-bound-prune";
export type RoutingOrder = "linear" | "antipodal-disjoint";
export type ExecutionSubstrate = "CPU_LIVE" | "SIMULATION_ONLY";

export const TILE_SIZES: readonly TileSize[] = [8, 16, 32, 64];
export const BATCH_SIZES: readonly BatchSize[] = [16, 64, 256];
export const PACKING_MODES: readonly PackingMode[] = ["row-major", "packed-contiguous"];
export const PRUNING_STRATEGIES: readonly PruningStrategy[] = ["none", "bound-prune", "memoized-bound-prune"];
export const ROUTING_ORDERS: readonly RoutingOrder[] = ["linear", "antipodal-disjoint"];

export interface ExecutionPolicy {
  readonly tileSize: TileSize;
  readonly batchSize: BatchSize;
  readonly packingMode: PackingMode;
  readonly pruningStrategy: PruningStrategy;
  readonly routingOrder: RoutingOrder;
}

export const M313_BASELINE_POLICY: ExecutionPolicy = Object.freeze({
  tileSize: 8,
  batchSize: 16,
  packingMode: "row-major",
  pruningStrategy: "none",
  routingOrder: "linear",
});

export function policyKey(p: ExecutionPolicy): string {
  return [p.tileSize, p.batchSize, p.packingMode, p.pruningStrategy, p.routingOrder].join("|");
}

export function enumeratePolicySpace(): ExecutionPolicy[] {
  const out: ExecutionPolicy[] = [];
  for (const tileSize of TILE_SIZES) {
    for (const batchSize of BATCH_SIZES) {
      for (const packingMode of PACKING_MODES) {
        for (const pruningStrategy of PRUNING_STRATEGIES) {
          for (const routingOrder of ROUTING_ORDERS) {
            out.push({ tileSize, batchSize, packingMode, pruningStrategy, routingOrder });
          }
        }
      }
    }
  }
  return out;
}

/** Hamming-1 neighborhood: policies differing from p in exactly one parameter. */
export function policyNeighborhood(p: ExecutionPolicy): ExecutionPolicy[] {
  return enumeratePolicySpace().filter((q) => {
    let diff = 0;
    if (q.tileSize !== p.tileSize) diff++;
    if (q.batchSize !== p.batchSize) diff++;
    if (q.packingMode !== p.packingMode) diff++;
    if (q.pruningStrategy !== p.pruningStrategy) diff++;
    if (q.routingOrder !== p.routingOrder) diff++;
    return diff === 1;
  });
}

// ---------------------------------------------------------------------------
// Deterministic benchmark inputs (integer only)
// ---------------------------------------------------------------------------

const MATRIX_N = 96;
const KNAPSACK_ITEMS = 18;
const KNAPSACK_CAPACITY = 60;
const STREAM_LENGTH = 4096;
const STREAM_KEYS = 64;

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s;
  };
}

function buildMatrix(): Int32Array {
  const m = new Int32Array(MATRIX_N * MATRIX_N);
  for (let i = 0; i < MATRIX_N; i++) {
    for (let j = 0; j < MATRIX_N; j++) m[i * MATRIX_N + j] = (i * 131 + j * 17 + 7) % 1000;
  }
  return m;
}

interface KnapsackItem {
  readonly weight: number;
  readonly value: number;
}

function buildKnapsack(): KnapsackItem[] {
  const rnd = lcg(20261225);
  const items: KnapsackItem[] = [];
  for (let i = 0; i < KNAPSACK_ITEMS; i++) {
    items.push({ weight: 2 + (rnd() % 11), value: 5 + (rnd() % 40) });
  }
  return items;
}

function buildStream(): { keys: Int32Array; values: Int32Array } {
  const rnd = lcg(313);
  const keys = new Int32Array(STREAM_LENGTH);
  const values = new Int32Array(STREAM_LENGTH);
  for (let i = 0; i < STREAM_LENGTH; i++) {
    keys[i] = rnd() % STREAM_KEYS;
    values[i] = 1 + (rnd() % 50);
  }
  return { keys, values };
}

interface FamilyResult {
  readonly output: readonly number[];
  readonly workCost: number;
}

// ---------------------------------------------------------------------------
// Family 1: blocked 5-point stencil matrix reduction
// ---------------------------------------------------------------------------

function tileStarts(tile: number): number[] {
  const starts: number[] = [];
  for (let s = 1; s <= MATRIX_N - 2; s += tile) starts.push(s);
  return starts;
}

function orderTiles(count: number, order: RoutingOrder): number[] {
  const idx: number[] = [];
  for (let i = 0; i < count; i++) idx.push(i);
  if (order === "linear") return idx;
  // antipodal-disjoint: even tiles first, then odd tiles, so consecutive
  // tiles in the schedule are never adjacent in linear tile index.
  return [...idx.filter((i) => i % 2 === 0), ...idx.filter((i) => i % 2 === 1)];
}

function runStencilReduction(p: ExecutionPolicy, matrix: Int32Array): FamilyResult {
  const N = MATRIX_N;
  const starts = tileStarts(p.tileSize);
  const tiles: Array<[number, number]> = [];
  for (const r of starts) for (const c of starts) tiles.push([r, c]);
  const schedule = orderTiles(tiles.length, p.routingOrder);
  let sum = 0;
  let cells = 0;
  let cost = 0;
  let prevTile = -1;
  let sinceBatch = 0;
  for (const t of schedule) {
    if (sinceBatch === 0) cost += 2; // batch dispatch overhead
    sinceBatch = (sinceBatch + 1) % p.batchSize;
    const [r0, c0] = tiles[t];
    const r1 = Math.min(r0 + p.tileSize, N - 1);
    const c1 = Math.min(c0 + p.tileSize, N - 1);
    cost += 4; // tile setup
    if (prevTile >= 0 && Math.abs(prevTile - t) === 1) cost += 6; // adjacent-tile dependency stall
    prevTile = t;
    if (p.packingMode === "packed-contiguous") {
      const h = r1 - r0 + 2;
      const w = c1 - c0 + 2;
      const buf = new Int32Array(h * w);
      for (let a = 0; a < h; a++) {
        for (let b = 0; b < w; b++) {
          buf[a * w + b] = matrix[(r0 - 1 + a) * N + (c0 - 1 + b)];
          cost += 1; // contiguous pack copy
        }
      }
      for (let a = 1; a < h - 1; a++) {
        for (let b = 1; b < w - 1; b++) {
          const k = a * w + b;
          sum += buf[k] + buf[k - 1] + buf[k + 1] + buf[k - w] + buf[k + w];
          cost += 5 + 5; // 5 contiguous reads + 5 adds
          cells++;
        }
      }
    } else {
      for (let i = r0; i < r1; i++) {
        for (let j = c0; j < c1; j++) {
          const k = i * N + j;
          sum += matrix[k] + matrix[k - 1] + matrix[k + 1] + matrix[k - N] + matrix[k + N];
          // row neighbors contiguous (1 each); column neighbors stride-N (3 each)
          cost += 1 + 1 + 1 + 3 + 3 + 5;
          cells++;
        }
      }
    }
  }
  return { output: [sum, cells], workCost: cost };
}

// ---------------------------------------------------------------------------
// Family 2: pruned 0/1 knapsack search
// ---------------------------------------------------------------------------

function runKnapsackSearch(p: ExecutionPolicy, items: readonly KnapsackItem[]): FamilyResult {
  const n = items.length;
  let cost = 0;
  let best = 0;
  let nodes = 0;
  if (p.pruningStrategy === "none") {
    const total = 1 << n;
    for (let mask = 0; mask < total; mask++) {
      let w = 0;
      let v = 0;
      for (let i = 0; i < n; i++) {
        if ((mask & (1 << i)) !== 0) {
          w += items[i].weight;
          v += items[i].value;
        }
      }
      nodes++;
      cost += n; // evaluate n item decisions
      if (w <= KNAPSACK_CAPACITY && v > best) best = v;
    }
  } else {
    const suffixValue = new Array<number>(n + 1).fill(0);
    for (let i = n - 1; i >= 0; i--) suffixValue[i] = suffixValue[i + 1] + items[i].value;
    const memo = new Map<number, number>();
    const dfs = (i: number, cap: number, value: number): void => {
      nodes++;
      cost += 1;
      if (value > best) best = value;
      if (i === n) return;
      if (value + suffixValue[i] <= best) {
        cost += 1;
        return; // bound prune
      }
      if (p.pruningStrategy === "memoized-bound-prune") {
        const key = i * (KNAPSACK_CAPACITY + 1) + cap;
        const seen = memo.get(key);
        if (seen !== undefined && seen >= value) {
          cost += 1;
          return; // memoized dominance prune
        }
        memo.set(key, value);
      }
      if (items[i].weight <= cap) dfs(i + 1, cap - items[i].weight, value + items[i].value);
      dfs(i + 1, cap, value);
    };
    dfs(0, KNAPSACK_CAPACITY, 0);
  }
  // batchSize amortizes per-batch bookkeeping over explored nodes.
  cost += Math.ceil(nodes / p.batchSize);
  return { output: [best, KNAPSACK_CAPACITY], workCost: cost };
}

// ---------------------------------------------------------------------------
// Family 3: packed streaming keyed aggregation
// ---------------------------------------------------------------------------

function runStreamingAggregation(
  p: ExecutionPolicy,
  stream: { keys: Int32Array; values: Int32Array },
): FamilyResult {
  const buckets = new Int32Array(STREAM_KEYS);
  const counts = new Int32Array(STREAM_KEYS);
  let cost = 0;
  let keys = stream.keys;
  let values = stream.values;
  if (p.packingMode === "packed-contiguous") {
    // Pack into key-sorted contiguous runs (stable counting sort).
    const offsets = new Int32Array(STREAM_KEYS + 1);
    for (let i = 0; i < STREAM_LENGTH; i++) {
      offsets[keys[i] + 1]++;
      cost += 1;
    }
    for (let k = 0; k < STREAM_KEYS; k++) offsets[k + 1] += offsets[k];
    const pk = new Int32Array(STREAM_LENGTH);
    const pv = new Int32Array(STREAM_LENGTH);
    const cursor = offsets.slice(0, STREAM_KEYS);
    for (let i = 0; i < STREAM_LENGTH; i++) {
      const k = keys[i];
      pk[cursor[k]] = k;
      pv[cursor[k]] = values[i];
      cursor[k]++;
      cost += 2;
    }
    keys = pk;
    values = pv;
  }
  const order = orderTiles(Math.ceil(STREAM_LENGTH / 64), p.routingOrder);
  let prevChunk = -1;
  let processed = 0;
  for (const chunk of order) {
    if (processed % p.batchSize === 0) cost += 2; // batch dispatch overhead
    if (prevChunk >= 0 && Math.abs(prevChunk - chunk) === 1 && p.packingMode === "row-major") cost += 1;
    prevChunk = chunk;
    const start = chunk * 64;
    const end = Math.min(start + 64, STREAM_LENGTH);
    for (let i = start; i < end; i++) {
      const k = keys[i];
      buckets[k] += values[i];
      counts[k]++;
      cost += p.packingMode === "row-major" ? 3 : 2; // scattered vs packed bucket touch
      processed++;
    }
  }
  const out: number[] = [];
  for (let k = 0; k < STREAM_KEYS; k++) out.push(buckets[k], counts[k]);
  return { output: out, workCost: cost };
}

// ---------------------------------------------------------------------------
// Live CPU evaluation
// ---------------------------------------------------------------------------

export interface PolicyEvaluation {
  readonly policy: ExecutionPolicy;
  readonly policyKey: string;
  readonly substrate: ExecutionSubstrate;
  readonly executedLiveOnCpu: boolean;
  readonly familyOutputs: {
    readonly stencilReduction: readonly number[];
    readonly prunedSearch: readonly number[];
    readonly streamingAggregation: readonly number[];
  };
  readonly outputChecksumSha256: string;
  readonly baselineChecksumSha256: string;
  readonly exactOutputParity: boolean;
  readonly verifiedUsefulOutcomes: number;
  readonly deterministicWorkCost: number;
  readonly familyWorkCost: { readonly stencilReduction: number; readonly prunedSearch: number; readonly streamingAggregation: number };
  readonly vc: number;
  readonly elapsedMs: number;
}

interface RawRun {
  readonly stencil: FamilyResult;
  readonly search: FamilyResult;
  readonly stream: FamilyResult;
  readonly elapsedMs: number;
}

function executeLiveOnCpu(p: ExecutionPolicy, corrupt: boolean): RawRun {
  const matrix = buildMatrix();
  const items = buildKnapsack();
  const stream = buildStream();
  const t0 = performance.now();
  const stencil = runStencilReduction(p, matrix);
  const search = runKnapsackSearch(p, items);
  const agg = runStreamingAggregation(p, stream);
  const elapsedMs = performance.now() - t0;
  const stencilOut = corrupt ? [stencil.output[0] + 1, stencil.output[1]] : stencil.output;
  return { stencil: { output: stencilOut, workCost: stencil.workCost }, search, stream: agg, elapsedMs };
}

function usefulOutcomeCount(run: RawRun): number {
  return run.stencil.output[1] + 1 + run.stream.output.length / 2;
}

let baselineChecksum: string | null = null;

function checksumOf(run: RawRun): string {
  return canonicalSha256({
    stencilReduction: run.stencil.output,
    prunedSearch: run.search.output,
    streamingAggregation: run.stream.output,
  });
}

function toEvaluation(p: ExecutionPolicy, run: RawRun, substrate: ExecutionSubstrate, live: boolean): PolicyEvaluation {
  const checksum = checksumOf(run);
  if (baselineChecksum === null) throw new Error("M313: baseline not evaluated");
  const parity = live && checksum === baselineChecksum;
  const outcomes = parity ? usefulOutcomeCount(run) : 0;
  const familyWorkCost = {
    stencilReduction: run.stencil.workCost,
    prunedSearch: run.search.workCost,
    streamingAggregation: run.stream.workCost,
  };
  const deterministicWorkCost = familyWorkCost.stencilReduction + familyWorkCost.prunedSearch + familyWorkCost.streamingAggregation;
  return {
    policy: p,
    policyKey: policyKey(p),
    substrate,
    executedLiveOnCpu: live,
    familyOutputs: {
      stencilReduction: run.stencil.output,
      prunedSearch: run.search.output,
      streamingAggregation: run.stream.output,
    },
    outputChecksumSha256: checksum,
    baselineChecksumSha256: baselineChecksum,
    exactOutputParity: parity,
    verifiedUsefulOutcomes: outcomes,
    deterministicWorkCost,
    familyWorkCost,
    vc: outcomes / deterministicWorkCost,
    elapsedMs: run.elapsedMs,
  };
}

/** Evaluate the S_0 baseline live on CPU and fix the baseline checksum. */
export function evaluateBaselineLive(): PolicyEvaluation {
  const run = executeLiveOnCpu(M313_BASELINE_POLICY, false);
  baselineChecksum = checksumOf(run);
  return toEvaluation(M313_BASELINE_POLICY, run, "CPU_LIVE", true);
}

/** Execute a candidate policy LIVE on the CPU. */
export function evaluatePolicyLiveOnCpu(p: ExecutionPolicy, options?: { corruptOutput?: boolean }): PolicyEvaluation {
  const run = executeLiveOnCpu(p, options?.corruptOutput === true);
  return toEvaluation(p, run, "CPU_LIVE", true);
}

// ---------------------------------------------------------------------------
// Monotone acceptance with rollback
// ---------------------------------------------------------------------------

export type DiscoveryRejectionReason =
  | "NOT_CPU_LIVE_EXECUTED"
  | "OUTPUT_PARITY_VIOLATION"
  | "VC_NOT_STRICTLY_IMPROVED";

export interface AcceptanceDecision {
  readonly decision: "ACCEPT" | "ROLLBACK";
  readonly rejectionReasons: readonly DiscoveryRejectionReason[];
}

export function decideAcceptance(candidate: PolicyEvaluation, currentBestVc: number): AcceptanceDecision {
  const reasons: DiscoveryRejectionReason[] = [];
  if (candidate.substrate !== "CPU_LIVE" || candidate.executedLiveOnCpu !== true) reasons.push("NOT_CPU_LIVE_EXECUTED");
  if (candidate.exactOutputParity !== true) reasons.push("OUTPUT_PARITY_VIOLATION");
  if (!(Number.isFinite(candidate.vc) && candidate.vc > currentBestVc)) reasons.push("VC_NOT_STRICTLY_IMPROVED");
  return { decision: reasons.length === 0 ? "ACCEPT" : "ROLLBACK", rejectionReasons: reasons };
}

export interface TrajectoryState {
  readonly label: string;
  readonly stepIndex: number;
  readonly policy: ExecutionPolicy;
  readonly policyKey: string;
  readonly substrate: "CPU_LIVE";
  readonly exactOutputParity: true;
  readonly outputChecksumSha256: string;
  readonly verifiedUsefulOutcomes: number;
  readonly deterministicWorkCost: number;
  readonly vc: number;
  readonly acceptedFromNeighborOf: string | null;
}

export interface CandidateRecord {
  readonly stepIndex: number;
  readonly policyKey: string;
  readonly substrate: ExecutionSubstrate;
  readonly exactOutputParity: boolean;
  readonly vc: number;
  readonly currentBestVcBefore: number;
  readonly decision: "ACCEPT" | "ROLLBACK";
  readonly rejectionReasons: readonly DiscoveryRejectionReason[];
}

export interface RollbackProbeResult {
  readonly probeId: "PARITY_BREAKING_CORRUPTED_POLICY" | "HIGHER_COST_REGRESSION_POLICY" | "SIMULATION_ONLY_UNVERIFIED_PROPOSAL";
  readonly substrate: ExecutionSubstrate;
  readonly executedLiveOnCpu: boolean;
  readonly exactOutputParity: boolean;
  readonly claimedVc: number;
  readonly measuredVc: number | null;
  readonly currentBestKeyBefore: string;
  readonly currentBestKeyAfter: string;
  readonly decision: "ACCEPT" | "ROLLBACK";
  readonly rejectionReasons: readonly DiscoveryRejectionReason[];
  readonly stateUnchanged: boolean;
  readonly rolledBack: boolean;
}

export interface M313Honesty {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualSiliconCanOverrideCpuGate: false;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED (0 of 5)";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
}

export const M313_HONESTY: M313Honesty = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  physicalBoardStatus: "needs real board",
});

export interface RuntimeTelemetry {
  readonly note: "WALL_CLOCK_RUNTIME_TELEMETRY_EXCLUDED_FROM_MANIFEST";
  readonly totalElapsedMs: number;
  readonly evaluationCount: number;
  readonly perEvaluationElapsedMs: readonly number[];
}

export interface M313PolicyDiscoveryReport {
  readonly contract: typeof M313_CONTRACT;
  readonly milestone: "M313";
  readonly prPosition: typeof M313_PR_POSITION;
  readonly sequence: typeof M313_SEQUENCE;
  readonly vcDefinition: typeof M313_VC_DEFINITION;
  readonly costUnitLabel: typeof M313_COST_UNIT_LABEL;
  readonly benchmarkFamilies: readonly ["BLOCKED_STENCIL_MATRIX_REDUCTION", "PRUNED_KNAPSACK_SEARCH", "PACKED_STREAMING_KEYED_AGGREGATION"];
  readonly policySpaceSize: number;
  readonly baselineChecksumSha256: string;
  readonly trajectory: readonly TrajectoryState[];
  readonly trajectoryLabels: readonly string[];
  readonly candidateLog: readonly CandidateRecord[];
  readonly evaluatedPolicyCount: number;
  readonly strictlyMonotoneAcceptedChain: boolean;
  readonly finalImprovesBaseline: boolean;
  readonly rollbackProbes: readonly RollbackProbeResult[];
  readonly rollbackVerified: boolean;
  readonly m291Composition: {
    readonly module: "src/lib/multiscale-chip/recursive-multiscale-self.ts";
    readonly contract: string;
    readonly systemBlocked: boolean;
    readonly sealValid: boolean;
    readonly strictlyMonotoneCumulative: boolean;
    readonly allRollbackProbesRolledBack: boolean;
    readonly recursiveSelfManifestSha256: string;
    readonly mutated: false;
  };
  readonly openEndedDiscovery: {
    readonly noExternalCeilingAssumed: true;
    readonly frontierPolicyCount: number;
    readonly unexploredNeighborhoodCount: number;
    readonly canContinueBeyondFixedBenchmarks: true;
    readonly continuationRule: "MUTATE_FRONTIER_AND_EXTEND_PARAMETER_DOMAINS_THEN_REVERIFY_ON_CPU_LIVE";
  };
  readonly honesty: M313Honesty;
  readonly honestyFooter: typeof M313_HONESTY_FOOTER;
  readonly m313PolicyDiscoveryManifestSha256: string;
  readonly runtimeTelemetry: RuntimeTelemetry;
}

function stateFrom(label: string, stepIndex: number, e: PolicyEvaluation, from: string | null): TrajectoryState {
  if (e.substrate !== "CPU_LIVE" || e.exactOutputParity !== true) throw new Error("M313: non-verified state");
  return {
    label,
    stepIndex,
    policy: e.policy,
    policyKey: e.policyKey,
    substrate: "CPU_LIVE",
    exactOutputParity: true,
    outputChecksumSha256: e.outputChecksumSha256,
    verifiedUsefulOutcomes: e.verifiedUsefulOutcomes,
    deterministicWorkCost: e.deterministicWorkCost,
    vc: e.vc,
    acceptedFromNeighborOf: from,
  };
}

export function runM313PolicyDiscovery(): M313PolicyDiscoveryReport {
  const t0 = performance.now();
  const telemetry: number[] = [];
  baselineChecksum = null;
  const base = evaluateBaselineLive();
  telemetry.push(base.elapsedMs);
  const evaluated = new Map<string, PolicyEvaluation>();
  evaluated.set(base.policyKey, base);

  const trajectory: TrajectoryState[] = [stateFrom("S_0", 0, base, null)];
  const candidateLog: CandidateRecord[] = [];
  let current = base;

  for (let guard = 0; guard < 1000; guard++) {
    const neighbors = policyNeighborhood(current.policy).sort((a, b) => (policyKey(a) < policyKey(b) ? -1 : 1));
    let bestImproving: PolicyEvaluation | null = null;
    for (const nb of neighbors) {
      let e = evaluated.get(policyKey(nb));
      if (e === undefined) {
        e = evaluatePolicyLiveOnCpu(nb);
        evaluated.set(e.policyKey, e);
        telemetry.push(e.elapsedMs);
      }
      const d = decideAcceptance(e, current.vc);
      candidateLog.push({
        stepIndex: trajectory.length,
        policyKey: e.policyKey,
        substrate: e.substrate,
        exactOutputParity: e.exactOutputParity,
        vc: e.vc,
        currentBestVcBefore: current.vc,
        decision: d.decision,
        rejectionReasons: d.rejectionReasons,
      });
      if (d.decision === "ACCEPT") {
        if (
          bestImproving === null ||
          e.vc > bestImproving.vc ||
          (e.vc === bestImproving.vc && e.policyKey < bestImproving.policyKey)
        ) {
          bestImproving = e;
        }
      }
    }
    if (bestImproving === null) break;
    const from = current.policyKey;
    current = bestImproving;
    trajectory.push(stateFrom("S_" + trajectory.length, trajectory.length, current, from));
  }

  const bestBefore = current;

  // Adversarial rollback probes against the final currentBest.
  const probes: RollbackProbeResult[] = [];
  const recordProbe = (
    probeId: RollbackProbeResult["probeId"],
    e: PolicyEvaluation,
    claimedVc: number,
  ): void => {
    const before = current.policyKey;
    const effective: PolicyEvaluation = claimedVc === e.vc ? e : { ...e, vc: claimedVc };
    const d = decideAcceptance(effective, current.vc);
    if (d.decision === "ACCEPT") current = effective; // must never happen for probes
    const after = current.policyKey;
    probes.push({
      probeId,
      substrate: e.substrate,
      executedLiveOnCpu: e.executedLiveOnCpu,
      exactOutputParity: e.exactOutputParity,
      claimedVc,
      measuredVc: e.executedLiveOnCpu ? e.vc : null,
      currentBestKeyBefore: before,
      currentBestKeyAfter: after,
      decision: d.decision,
      rejectionReasons: d.rejectionReasons,
      stateUnchanged: before === after,
      rolledBack: d.decision === "ROLLBACK" && before === after,
    });
  };

  // 1. Parity-breaking corrupted policy: best policy executed with a corrupted output.
  const corrupted = evaluatePolicyLiveOnCpu(current.policy, { corruptOutput: true });
  telemetry.push(corrupted.elapsedMs);
  recordProbe("PARITY_BREAKING_CORRUPTED_POLICY", corrupted, corrupted.vc);

  // 2. Higher-cost regression policy: the S_0 baseline re-executed live.
  const regression = evaluatePolicyLiveOnCpu(M313_BASELINE_POLICY);
  telemetry.push(regression.elapsedMs);
  recordProbe("HIGHER_COST_REGRESSION_POLICY", regression, regression.vc);

  // 3. SIMULATION_ONLY unverified proposal claiming higher VC without CPU_LIVE execution.
  const simClaim = current.vc * 10;
  const simProposal: PolicyEvaluation = {
    ...current,
    substrate: "SIMULATION_ONLY",
    executedLiveOnCpu: false,
    exactOutputParity: false,
    verifiedUsefulOutcomes: 0,
    vc: 0,
  };
  recordProbe("SIMULATION_ONLY_UNVERIFIED_PROPOSAL", simProposal, simClaim);

  // M291 composition (read-only).
  const m291 = buildRecursiveMultiscaleSelfSnapshot();
  const m291Seal = verifyRecursiveSelfSeal(m291);

  const space = enumeratePolicySpace();
  const frontier = trajectory[trajectory.length - 1];
  const frontierNeighborhood = policyNeighborhood(frontier.policy);
  const unexploredFrontierNeighbors = frontierNeighborhood.filter((q) => !evaluated.has(policyKey(q))).length;
  const unexploredInSpace = space.filter((q) => !evaluated.has(policyKey(q))).length;

  let monotone = true;
  for (let i = 1; i < trajectory.length; i++) if (!(trajectory[i].vc > trajectory[i - 1].vc)) monotone = false;

  const payload = {
    contract: M313_CONTRACT,
    milestone: M313_MILESTONE,
    prPosition: M313_PR_POSITION,
    sequence: M313_SEQUENCE,
    vcDefinition: M313_VC_DEFINITION,
    costUnitLabel: M313_COST_UNIT_LABEL,
    benchmarkFamilies: ["BLOCKED_STENCIL_MATRIX_REDUCTION", "PRUNED_KNAPSACK_SEARCH", "PACKED_STREAMING_KEYED_AGGREGATION"] as const,
    policySpaceSize: space.length,
    baselineChecksumSha256: base.outputChecksumSha256,
    trajectory,
    trajectoryLabels: trajectory.map((s) => s.label),
    candidateLog,
    evaluatedPolicyCount: evaluated.size,
    strictlyMonotoneAcceptedChain: monotone,
    finalImprovesBaseline: frontier.vc > trajectory[0].vc,
    rollbackProbes: probes,
    rollbackVerified: probes.length === 3 && probes.every((p) => p.rolledBack) && current.policyKey === bestBefore.policyKey,
    m291Composition: {
      module: "src/lib/multiscale-chip/recursive-multiscale-self.ts" as const,
      contract: m291.contract,
      systemBlocked: m291.systemBlocked,
      sealValid: m291Seal.valid,
      strictlyMonotoneCumulative: m291.convergenceSummary.strictlyMonotoneCumulative,
      allRollbackProbesRolledBack: m291.convergenceSummary.allRollbackProbesRolledBack,
      recursiveSelfManifestSha256: m291.recursiveSelfManifestSha256,
      mutated: false as const,
    },
    openEndedDiscovery: {
      noExternalCeilingAssumed: true as const,
      frontierPolicyCount: trajectory.length,
      unexploredNeighborhoodCount: unexploredInSpace,
      unexploredFrontierNeighborCount: unexploredFrontierNeighbors,
      canContinueBeyondFixedBenchmarks: true as const,
      continuationRule: "MUTATE_FRONTIER_AND_EXTEND_PARAMETER_DOMAINS_THEN_REVERIFY_ON_CPU_LIVE" as const,
    },
    honesty: M313_HONESTY,
    honestyFooter: M313_HONESTY_FOOTER,
  };
  const totalElapsedMs = performance.now() - t0;
  return {
    ...payload,
    m313PolicyDiscoveryManifestSha256: canonicalSha256(payload),
    runtimeTelemetry: {
      note: "WALL_CLOCK_RUNTIME_TELEMETRY_EXCLUDED_FROM_MANIFEST",
      totalElapsedMs,
      evaluationCount: telemetry.length,
      perEvaluationElapsedMs: telemetry,
    },
  };
}

export function verifyM313ManifestSeal(report: M313PolicyDiscoveryReport): boolean {
  const { m313PolicyDiscoveryManifestSha256, runtimeTelemetry, ...payload } = report;
  void runtimeTelemetry;
  return canonicalSha256(payload) === m313PolicyDiscoveryManifestSha256;
}
