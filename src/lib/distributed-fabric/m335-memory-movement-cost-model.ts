import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";

/**
 * M335 Memory-Hierarchy & Data-Movement Cost Model (PR 8 of 20, M328-M347 Distributed Compute Fabric rollout).
 *
 * Part A - Real CPU_LIVE working-set anchor: deterministic sequential vs strided (stride = 16, coprime wrap)
 *   scans of identical seeded integer data held in Int32Array and Float64Array, across 3 nominal working-set
 *   sizes (32 KiB, 2 MiB, 16 MiB). Because gcd(16, n) = 1 for odd n, the strided walk visits every element
 *   exactly once, so sequential and strided traversals must produce identical order-independent checksums.
 *   Live elapsedMs / bytesPerMs are host CPU_LIVE telemetry and are excluded from the manifest digest.
 *
 * Part B - Analytical SIMULATION_ONLY memory-hierarchy model: 4 data-movement tiers
 *   (on_chip_sram, hbm_stack, host_ddr, fabric_network) x 3 arithmetic-intensity regimes
 *   (memory_bound_low_ai, balanced_ridge_ai, compute_bound_high_ai) = 12 simulation cells, each with a
 *   roofline operational balance and an exact 5-term cost breakdown
 *   Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead).
 *   Tier constants are analytical relative units, not hardware measurements.
 *
 * Part C - Fail-closed claim validator with adversarial probes.
 *
 * Self-contained: no imports from other distributed-fabric milestones.
 */

export const M335_CONTRACT = "aethel.distributed-fabric.m335-memory-movement-cost-model/1" as const;
export const M335_FORMULA =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const M335_CONSERVATION_TOLERANCE = 1e-12 as const;
export const M335_STRIDE = 16 as const;
export const M335_CACHE_LINE_BYTES = 64 as const;

export type FabricCostComponent = "compute" | "memory" | "network" | "coordination" | "overhead";
export const M335_COST_COMPONENTS: readonly FabricCostComponent[] = ["compute", "memory", "network", "coordination", "overhead"];

export interface CostBreakdown {
  computeCostUnits: number;
  memoryCostUnits: number;
  networkCostUnits: number;
  coordinationCostUnits: number;
  overheadCostUnits: number;
}
export type CostShares = Record<FabricCostComponent, number>;

export function sumCostBreakdown(b: CostBreakdown): number {
  return b.computeCostUnits + b.memoryCostUnits + b.networkCostUnits + b.coordinationCostUnits + b.overheadCostUnits;
}

export function costSharesOf(b: CostBreakdown): CostShares {
  const total = sumCostBreakdown(b);
  return {
    compute: b.computeCostUnits / total,
    memory: b.memoryCostUnits / total,
    network: b.networkCostUnits / total,
    coordination: b.coordinationCostUnits / total,
    overhead: b.overheadCostUnits / total,
  };
}

export function shareSum(s: CostShares): number {
  return M335_COST_COMPONENTS.reduce((acc, c) => acc + s[c], 0);
}

// ---------------------------------------------------------------------------
// Part A - Real CPU_LIVE working-set anchor
// ---------------------------------------------------------------------------

export type WorkingSetId = "ws_32kib" | "ws_2mib" | "ws_16mib";
export type NominalResidencyLabel = "cache_resident" | "mid_cache" | "dram_resident_nominal";
export type ArrayKind = "Int32Array" | "Float64Array";

export const M335_WORKING_SETS: readonly WorkingSetId[] = ["ws_32kib", "ws_2mib", "ws_16mib"];
export const M335_ARRAY_KINDS: readonly ArrayKind[] = ["Int32Array", "Float64Array"];

export const M335_WORKING_SET_SPECS: Readonly<
  Record<WorkingSetId, { nominalBytes: number; nominalLabel: NominalResidencyLabel; seed: number }>
> = {
  ws_32kib: { nominalBytes: 32 * 1024, nominalLabel: "cache_resident", seed: 0x335a1 },
  ws_2mib: { nominalBytes: 2 * 1024 * 1024, nominalLabel: "mid_cache", seed: 0x335b2 },
  ws_16mib: { nominalBytes: 16 * 1024 * 1024, nominalLabel: "dram_resident_nominal", seed: 0x335c3 },
};

export function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

/** Largest odd element count whose storage fits in the nominal byte budget (odd => coprime to stride 16). */
export function oddElementCount(nominalBytes: number, bytesPerElement: number): number {
  let n = Math.floor(nominalBytes / bytesPerElement);
  if (n % 2 === 0) n -= 1;
  return n;
}

function seededValues(n: number, seed: number): Int32Array {
  const out = new Int32Array(n);
  let s = seed >>> 0;
  for (let i = 0; i < n; i++) {
    // xorshift32
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    out[i] = s & 0xffff;
  }
  return out;
}

export interface TraversalChecksum {
  sum: number;
  /** Exact decimal string of sum over visited elements of value * (index + 1) (BigInt accumulation). */
  weightedSum: string;
  xor: number;
  visits: number;
  everyElementVisitedExactlyOnce: boolean;
}

function checksumFrom(sum: number, weightedSum: string, xor: number, visits: number, exact: boolean): TraversalChecksum {
  return { sum, weightedSum, xor, visits, everyElementVisitedExactlyOnce: exact };
}

export function sequentialScan(data: Int32Array | Float64Array): TraversalChecksum {
  const n = data.length;
  let sum = 0;
  let weighted = BigInt(0);
  let xor = 0;
  for (let i = 0; i < n; i++) {
    const v = data[i];
    sum += v;
    weighted += BigInt(v) * BigInt(i + 1);
    xor = (xor ^ v) >>> 0;
  }
  return checksumFrom(sum, weighted.toString(), xor, n, true);
}

export function stridedScan(data: Int32Array | Float64Array, stride: number = M335_STRIDE): TraversalChecksum {
  const n = data.length;
  const seen = new Uint8Array(n);
  let sum = 0;
  let weighted = BigInt(0);
  let xor = 0;
  let idx = 0;
  let exact = true;
  for (let k = 0; k < n; k++) {
    if (seen[idx] !== 0) exact = false;
    seen[idx] = seen[idx] + 1;
    const v = data[idx];
    sum += v;
    weighted += BigInt(v) * BigInt(idx + 1);
    xor = (xor ^ v) >>> 0;
    idx += stride;
    if (idx >= n) idx -= n;
  }
  for (let i = 0; i < n; i++) if (seen[i] !== 1) exact = false;
  return checksumFrom(sum, weighted.toString(), xor, n, exact);
}

export function checksumsEqual(a: TraversalChecksum, b: TraversalChecksum): boolean {
  return a.sum === b.sum && a.weightedSum === b.weightedSum && a.xor === b.xor && a.visits === b.visits;
}

export interface LiveTraversalTelemetry {
  sequentialElapsedMs: number;
  stridedElapsedMs: number;
  sequentialBytesPerMs: number;
  stridedBytesPerMs: number;
  stridedToSequentialTimeRatio: number;
  repetitions: number;
}

export interface AnchorArrayResult {
  arrayKind: ArrayKind;
  bytesPerElement: number;
  elementCount: number;
  scannedBytes: number;
  stride: number;
  strideElementCountGcd: number;
  sequential: TraversalChecksum;
  strided: TraversalChecksum;
  checksumParity: boolean;
  dataSha256: string;
  live: LiveTraversalTelemetry;
}

export interface StructuralAnchorProfile {
  profileKind: "DETERMINISTIC_STRUCTURAL";
  distinctCacheLines: number;
  sequentialLineFills: number;
  stridedLineFills: number;
  stridedToSequentialLineFillRatio: number;
  verifiedUsefulComputation: number;
  costBreakdown: CostBreakdown;
  totalCostUnits: number;
  conservationResidual: number;
  costShares: CostShares;
  costShareSum: number;
  systemValue: number;
  note: string;
}

export interface WorkingSetAnchorPair {
  anchorId: string;
  workingSet: WorkingSetId;
  nominalBytes: number;
  nominalResidencyLabel: NominalResidencyLabel;
  arrays: AnchorArrayResult[];
  allChecksumParity: boolean;
  structuralProfile: StructuralAnchorProfile;
  provenance: "CPU_LIVE";
  executionSubstrate: "CPU_LIVE";
  liveTelemetryExcludedFromManifest: true;
}

function timeTraversal(fn: () => TraversalChecksum, repetitions: number): { elapsedMs: number; last: TraversalChecksum } {
  let last = fn();
  const t0 = performance.now();
  for (let r = 0; r < repetitions; r++) last = fn();
  const t1 = performance.now();
  return { elapsedMs: t1 - t0, last };
}

function repetitionsFor(bytes: number): number {
  // Aim for roughly 64 MiB of scanning per timed traversal so elapsedMs is comfortably above timer noise.
  return Math.max(4, Math.ceil((64 * 1024 * 1024) / Math.max(1, bytes)));
}

function runArrayAnchor(kind: ArrayKind, ws: WorkingSetId): AnchorArrayResult {
  const spec = M335_WORKING_SET_SPECS[ws];
  const bpe = kind === "Int32Array" ? 4 : 8;
  const n = oddElementCount(spec.nominalBytes, bpe);
  const base = seededValues(n, spec.seed ^ (kind === "Int32Array" ? 0x11 : 0x22));
  const data: Int32Array | Float64Array = kind === "Int32Array" ? base : Float64Array.from(base);
  // warmup (JIT)
  sequentialScan(data);
  stridedScan(data);
  const reps = repetitionsFor(n * bpe);
  const seq = timeTraversal(() => sequentialScan(data), reps);
  const str = timeTraversal(() => stridedScan(data), reps);
  const seqCheck = sequentialScan(data);
  const strCheck = stridedScan(data);
  const parity =
    checksumsEqual(seqCheck, strCheck) &&
    checksumsEqual(seqCheck, seq.last) &&
    checksumsEqual(strCheck, str.last) &&
    strCheck.everyElementVisitedExactlyOnce;
  const scannedBytes = n * bpe;
  const seqMs = seq.elapsedMs;
  const strMs = str.elapsedMs;
  return {
    arrayKind: kind,
    bytesPerElement: bpe,
    elementCount: n,
    scannedBytes,
    stride: M335_STRIDE,
    strideElementCountGcd: gcd(M335_STRIDE, n),
    sequential: seqCheck,
    strided: strCheck,
    checksumParity: parity,
    dataSha256: createHash("sha256").update(Buffer.from(data.buffer, data.byteOffset, data.byteLength)).digest("hex"),
    live: {
      sequentialElapsedMs: seqMs,
      stridedElapsedMs: strMs,
      sequentialBytesPerMs: (scannedBytes * reps) / seqMs,
      stridedBytesPerMs: (scannedBytes * reps) / strMs,
      stridedToSequentialTimeRatio: strMs / seqMs,
      repetitions: reps,
    },
  };
}

/** Distinct 64-byte lines covering the scanned range (lines a sequential scan must fill once). */
function distinctLines(n: number, bpe: number): number {
  return Math.ceil((n * bpe) / M335_CACHE_LINE_BYTES);
}

/**
 * Modeled line fills for a walk: a fill is counted whenever the accessed line differs from the
 * previously accessed line (capacity 1 line buffer). Sequential walks reuse lines; stride-16 walks
 * jump at least one full line per step (16 x 4 B = 64 B, 16 x 8 B = 128 B).
 */
function lineFills(n: number, bpe: number, stride: number): number {
  let fills = 0;
  let prev = -1;
  let idx = 0;
  for (let k = 0; k < n; k++) {
    const line = Math.floor((idx * bpe) / M335_CACHE_LINE_BYTES);
    if (line !== prev) fills += 1;
    prev = line;
    idx = (idx + stride) % n;
  }
  return fills;
}

/**
 * Deterministic structural profile of one anchor pair. Costs are in structural units derived only from
 * element counts and modeled 64-byte cache-line fill counts (sequential vs stride-16 walk); no wall-clock input.
 */
export function structuralAnchorProfile(arrays: readonly AnchorArrayResult[]): StructuralAnchorProfile {
  let elements = 0;
  let distinct = 0;
  let seqLines = 0;
  let strLines = 0;
  for (const a of arrays) {
    elements += a.elementCount;
    distinct += distinctLines(a.elementCount, a.bytesPerElement);
    seqLines += lineFills(a.elementCount, a.bytesPerElement, 1);
    strLines += lineFills(a.elementCount, a.bytesPerElement, M335_STRIDE);
  }
  const costBreakdown: CostBreakdown = {
    computeCostUnits: elements * 2, // checksum + weighted checksum per element, both traversals counted as 1 unit each
    memoryCostUnits: seqLines + strLines,
    networkCostUnits: 0, // single-process host scan: no transport
    coordinationCostUnits: arrays.length * 2, // one traversal bookkeeping unit per array per traversal order
    overheadCostUnits: arrays.length * M335_STRIDE,
  };
  const total = sumCostBreakdown(costBreakdown);
  const shares = costSharesOf(costBreakdown);
  const verified = elements * 2;
  return {
    profileKind: "DETERMINISTIC_STRUCTURAL",
    distinctCacheLines: distinct,
    sequentialLineFills: seqLines,
    stridedLineFills: strLines,
    stridedToSequentialLineFillRatio: strLines / seqLines,
    verifiedUsefulComputation: verified,
    costBreakdown,
    totalCostUnits: total,
    conservationResidual: Math.abs(total - sumCostBreakdown(costBreakdown)),
    costShares: shares,
    costShareSum: shareSum(shares),
    systemValue: verified / total,
    note: "Structural units from deterministic element and cache-line counts; live wall-clock telemetry is reported separately and excluded from the manifest.",
  };
}

export function runWorkingSetAnchor(ws: WorkingSetId): WorkingSetAnchorPair {
  const spec = M335_WORKING_SET_SPECS[ws];
  const arrays = M335_ARRAY_KINDS.map((k) => runArrayAnchor(k, ws));
  return {
    anchorId: "m335-anchor-" + ws,
    workingSet: ws,
    nominalBytes: spec.nominalBytes,
    nominalResidencyLabel: spec.nominalLabel,
    arrays,
    allChecksumParity: arrays.every((a) => a.checksumParity && a.strideElementCountGcd === 1),
    structuralProfile: structuralAnchorProfile(arrays),
    provenance: "CPU_LIVE",
    executionSubstrate: "CPU_LIVE",
    liveTelemetryExcludedFromManifest: true,
  };
}

/** Structural (digest-safe) projection of an anchor: live timing removed. */
export interface StructuralAnchorSummary {
  anchorId: string;
  workingSet: WorkingSetId;
  nominalBytes: number;
  nominalResidencyLabel: NominalResidencyLabel;
  arrays: Array<Omit<AnchorArrayResult, "live">>;
  allChecksumParity: boolean;
  structuralProfile: StructuralAnchorProfile;
  provenance: "CPU_LIVE";
  executionSubstrate: "CPU_LIVE";
  liveTelemetryExcludedFromManifest: true;
}

export function structuralAnchorSummary(p: WorkingSetAnchorPair): StructuralAnchorSummary {
  return {
    anchorId: p.anchorId,
    workingSet: p.workingSet,
    nominalBytes: p.nominalBytes,
    nominalResidencyLabel: p.nominalResidencyLabel,
    arrays: p.arrays.map((a) => ({
      arrayKind: a.arrayKind,
      bytesPerElement: a.bytesPerElement,
      elementCount: a.elementCount,
      scannedBytes: a.scannedBytes,
      stride: a.stride,
      strideElementCountGcd: a.strideElementCountGcd,
      sequential: a.sequential,
      strided: a.strided,
      checksumParity: a.checksumParity,
      dataSha256: a.dataSha256,
    })),
    allChecksumParity: p.allChecksumParity,
    structuralProfile: p.structuralProfile,
    provenance: p.provenance,
    executionSubstrate: p.executionSubstrate,
    liveTelemetryExcludedFromManifest: true,
  };
}

// ---------------------------------------------------------------------------
// Part B - Analytical SIMULATION_ONLY memory-hierarchy tiers
// ---------------------------------------------------------------------------

export type MemoryTierId = "on_chip_sram" | "hbm_stack" | "host_ddr" | "fabric_network";
export type ArithmeticIntensityRegime = "memory_bound_low_ai" | "balanced_ridge_ai" | "compute_bound_high_ai";

export const M335_MEMORY_TIERS: readonly MemoryTierId[] = ["on_chip_sram", "hbm_stack", "host_ddr", "fabric_network"];
export const M335_AI_REGIMES: readonly ArithmeticIntensityRegime[] = ["memory_bound_low_ai", "balanced_ridge_ai", "compute_bound_high_ai"];

/** Analytical relative constants (normalized units). Not measurements of any physical memory or fabric. */
export const M335_TIER_MODEL: Readonly<
  Record<
    MemoryTierId,
    {
      relativeCostPerByteMoved: number;
      memoryFractionOfMovement: number;
      networkFractionOfMovement: number;
      relativeBandwidth: number;
      relativePeakCompute: number;
      coordinationPerByte: number;
    }
  >
> = {
  on_chip_sram: { relativeCostPerByteMoved: 1, memoryFractionOfMovement: 1, networkFractionOfMovement: 0, relativeBandwidth: 64, relativePeakCompute: 256, coordinationPerByte: 0.02 },
  hbm_stack: { relativeCostPerByteMoved: 4, memoryFractionOfMovement: 0.9, networkFractionOfMovement: 0.1, relativeBandwidth: 32, relativePeakCompute: 256, coordinationPerByte: 0.04 },
  host_ddr: { relativeCostPerByteMoved: 12, memoryFractionOfMovement: 0.85, networkFractionOfMovement: 0.15, relativeBandwidth: 8, relativePeakCompute: 128, coordinationPerByte: 0.06 },
  fabric_network: { relativeCostPerByteMoved: 40, memoryFractionOfMovement: 0.2, networkFractionOfMovement: 0.8, relativeBandwidth: 2, relativePeakCompute: 128, coordinationPerByte: 0.1 },
};

export const M335_REGIME_AI_MULTIPLIER: Readonly<Record<ArithmeticIntensityRegime, number>> = {
  memory_bound_low_ai: 0.125,
  balanced_ridge_ai: 1,
  compute_bound_high_ai: 8,
};

export const M335_SIM_MODEL = {
  label: "SIMULATION_ONLY_ANALYTICAL_MEMORY_HIERARCHY_ROOFLINE_MODEL",
  canonicalBytesMoved: 1024,
  computeCostPerOp: 0.05,
  overheadFixedUnits: 4,
  overheadPerKibUnits: 1,
  note:
    "Analytical relative units only. Arithmetic intensity per regime = multiplier x tier ridge point (ridge = relativePeakCompute / relativeBandwidth). Movement cost = bytes x relativeCostPerByteMoved, split into memory and network by tier fractions. Not a hardware measurement.",
} as const;

export type RooflineBound = "MEMORY_MOVEMENT_BOUND" | "RIDGE_BALANCED" | "COMPUTE_BOUND";

export interface MemoryHierarchyCell {
  cellId: string;
  tier: MemoryTierId;
  regime: ArithmeticIntensityRegime;
  bytesMoved: number;
  relativeCostPerByteMoved: number;
  relativeBandwidth: number;
  relativePeakCompute: number;
  ridgePointOpsPerByte: number;
  arithmeticIntensityOpsPerByte: number;
  operationalBalance: number;
  rooflineBound: RooflineBound;
  operations: number;
  movementCostUnits: number;
  dataMovementDominant: boolean;
  verifiedUsefulComputation: number;
  costBreakdown: CostBreakdown;
  totalCostUnits: number;
  conservationResidual: number;
  costShares: CostShares;
  costShareSum: number;
  memoryMovementCostShare: number;
  systemValue: number;
  provenance: "SIMULATION_ONLY";
  evidenceOnly: true;
  canOverrideCpuGate: false;
  physicalHardwareStatus: "NOT_ESTABLISHED";
  hbmStatus: "NOT_AVAILABLE";
  gpuTpuStatus: "NOT_AVAILABLE";
  measurementStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
}

export function simulateMemoryHierarchyCell(tier: MemoryTierId, regime: ArithmeticIntensityRegime): MemoryHierarchyCell {
  const t = M335_TIER_MODEL[tier];
  const m = M335_SIM_MODEL;
  const bytes = m.canonicalBytesMoved;
  const ridge = t.relativePeakCompute / t.relativeBandwidth;
  const ai = M335_REGIME_AI_MULTIPLIER[regime] * ridge;
  const balance = ai / ridge;
  const ops = ai * bytes;
  const movement = bytes * t.relativeCostPerByteMoved;
  const bound: RooflineBound = balance < 1 ? "MEMORY_MOVEMENT_BOUND" : balance > 1 ? "COMPUTE_BOUND" : "RIDGE_BALANCED";
  const costBreakdown: CostBreakdown = {
    computeCostUnits: ops * m.computeCostPerOp,
    memoryCostUnits: movement * t.memoryFractionOfMovement,
    networkCostUnits: movement * t.networkFractionOfMovement,
    coordinationCostUnits: bytes * t.coordinationPerByte,
    overheadCostUnits: m.overheadFixedUnits + m.overheadPerKibUnits * (bytes / 1024),
  };
  const total = sumCostBreakdown(costBreakdown);
  const shares = costSharesOf(costBreakdown);
  const verified = ops;
  return {
    cellId: "m335-" + tier + "-" + regime,
    tier,
    regime,
    bytesMoved: bytes,
    relativeCostPerByteMoved: t.relativeCostPerByteMoved,
    relativeBandwidth: t.relativeBandwidth,
    relativePeakCompute: t.relativePeakCompute,
    ridgePointOpsPerByte: ridge,
    arithmeticIntensityOpsPerByte: ai,
    operationalBalance: balance,
    rooflineBound: bound,
    operations: ops,
    movementCostUnits: movement,
    dataMovementDominant: costBreakdown.memoryCostUnits + costBreakdown.networkCostUnits > costBreakdown.computeCostUnits,
    verifiedUsefulComputation: verified,
    costBreakdown,
    totalCostUnits: total,
    conservationResidual: Math.abs(total - sumCostBreakdown(costBreakdown)),
    costShares: shares,
    costShareSum: shareSum(shares),
    memoryMovementCostShare: shares.memory + shares.network,
    systemValue: verified / total,
    provenance: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    physicalHardwareStatus: "NOT_ESTABLISHED",
    hbmStatus: "NOT_AVAILABLE",
    gpuTpuStatus: "NOT_AVAILABLE",
    measurementStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  };
}

export function buildMemoryHierarchyCells(): MemoryHierarchyCell[] {
  const out: MemoryHierarchyCell[] = [];
  for (const t of M335_MEMORY_TIERS) for (const r of M335_AI_REGIMES) out.push(simulateMemoryHierarchyCell(t, r));
  return out;
}

// ---------------------------------------------------------------------------
// Part C - Fail-closed validator
// ---------------------------------------------------------------------------

export type MemoryMovementRejectionCode =
  | "REJECTED_MALFORMED_INPUT"
  | "REJECTED_MALFORMED_PAYLOAD"
  | "REJECTED_UNKNOWN_CLAIM_KIND"
  | "REJECTED_PROVENANCE_NOT_SIMULATION_ONLY"
  | "REJECTED_NOT_EVIDENCE_ONLY"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_HBM_LIVE_CLAIM"
  | "REJECTED_SRAM_ASIC_LIVE_CLAIM"
  | "REJECTED_GPU_LIVE_CLAIM"
  | "REJECTED_PHYSICAL_HARDWARE_CLAIM"
  | "REJECTED_HBM_STATUS_CLAIM"
  | "REJECTED_GPU_TPU_STATUS_CLAIM"
  | "REJECTED_PHYSICAL_HARDWARE_STATUS_CLAIM"
  | "REJECTED_UNKNOWN_TIER"
  | "REJECTED_UNKNOWN_REGIME"
  | "REJECTED_NEGATIVE_BYTES"
  | "REJECTED_ZERO_OR_NEGATIVE_BANDWIDTH"
  | "REJECTED_NON_MONOTONIC_TIER_COST_ORDERING"
  | "REJECTED_ANCHOR_PROVENANCE_NOT_CPU_LIVE"
  | "REJECTED_CPU_LIVE_PARITY_MISMATCH"
  | "REJECTED_MALFORMED_COST_BREAKDOWN"
  | "REJECTED_NON_FINITE_COST"
  | "REJECTED_NEGATIVE_COST"
  | "REJECTED_NON_CONSERVED_COSTS";

export type MemoryMovementClaimValidation =
  | { ok: true; claimKind: "SIMULATION_TIER_CELL" | "CPU_LIVE_ANCHOR" }
  | { ok: false; rejectionCodes: MemoryMovementRejectionCode[] };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function addCode(codes: MemoryMovementRejectionCode[], code: MemoryMovementRejectionCode): void {
  if (!codes.includes(code)) codes.push(code);
}

const LIVE_CLAIM_FIELDS = ["provenance", "substrate", "hardware", "hardwareClaim", "claimedHardware", "memoryTierStatus", "executionSubstrate", "device"] as const;

function scanLiveClaims(v: unknown, codes: MemoryMovementRejectionCode[]): void {
  if (typeof v !== "string") return;
  const up = v.toUpperCase();
  if (up.includes("HBM") && up.includes("LIVE")) addCode(codes, "REJECTED_HBM_LIVE_CLAIM");
  if ((up.includes("SRAM") || up.includes("ASIC")) && up.includes("LIVE")) addCode(codes, "REJECTED_SRAM_ASIC_LIVE_CLAIM");
  if ((up.includes("GPU") || up.includes("TPU")) && up.includes("LIVE")) addCode(codes, "REJECTED_GPU_LIVE_CLAIM");
  if (up.includes("SILICON") || up.includes("PHYSICAL") || up.includes("FPGA")) addCode(codes, "REJECTED_PHYSICAL_HARDWARE_CLAIM");
}

function checkCosts(claim: Record<string, unknown>, codes: MemoryMovementRejectionCode[]): void {
  const cb = claim.costBreakdown;
  if (!isRecord(cb)) {
    addCode(codes, "REJECTED_MALFORMED_COST_BREAKDOWN");
    return;
  }
  const keys = ["computeCostUnits", "memoryCostUnits", "networkCostUnits", "coordinationCostUnits", "overheadCostUnits"] as const;
  let sum = 0;
  let bad = false;
  for (const k of keys) {
    const v = cb[k];
    if (typeof v !== "number") {
      addCode(codes, "REJECTED_MALFORMED_COST_BREAKDOWN");
      bad = true;
    } else if (!Number.isFinite(v)) {
      addCode(codes, "REJECTED_NON_FINITE_COST");
      bad = true;
    } else if (v < 0) {
      addCode(codes, "REJECTED_NEGATIVE_COST");
      bad = true;
    } else {
      sum += v;
    }
  }
  const declared = claim.totalCostUnits;
  if (typeof declared !== "number" || !Number.isFinite(declared)) {
    addCode(codes, "REJECTED_MALFORMED_COST_BREAKDOWN");
  } else if (!bad && Math.abs(sum - declared) > M335_CONSERVATION_TOLERANCE) {
    addCode(codes, "REJECTED_NON_CONSERVED_COSTS");
  }
}

export function validateMemoryMovementClaim(claim: unknown): MemoryMovementClaimValidation {
  if (!isRecord(claim)) return { ok: false, rejectionCodes: ["REJECTED_MALFORMED_INPUT"] };
  const codes: MemoryMovementRejectionCode[] = [];
  const kind = claim.claimKind;
  if (kind !== "SIMULATION_TIER_CELL" && kind !== "CPU_LIVE_ANCHOR") {
    addCode(codes, "REJECTED_UNKNOWN_CLAIM_KIND");
  }
  for (const f of LIVE_CLAIM_FIELDS) scanLiveClaims(claim[f], codes);

  if (kind === "CPU_LIVE_ANCHOR") {
    if (claim.provenance !== "CPU_LIVE") addCode(codes, "REJECTED_ANCHOR_PROVENANCE_NOT_CPU_LIVE");
    const seq = claim.sequentialChecksum;
    const str = claim.stridedChecksum;
    if (!isRecord(seq) || !isRecord(str)) {
      addCode(codes, "REJECTED_MALFORMED_PAYLOAD");
    } else {
      const fields = ["sum", "weightedSum", "xor", "visits"] as const;
      let mismatch = false;
      for (const f of fields) {
        const finiteNum = (x: unknown): boolean => typeof x === "number" && Number.isFinite(x);
        const decimal = (x: unknown): boolean => typeof x === "string" && /^[0-9]+$/.test(x);
        const wellTyped = f === "weightedSum" ? decimal(seq[f]) && decimal(str[f]) : finiteNum(seq[f]) && finiteNum(str[f]);
        if (!wellTyped) {
          addCode(codes, "REJECTED_MALFORMED_PAYLOAD");
          mismatch = true;
        } else if (seq[f] !== str[f]) {
          mismatch = true;
        }
      }
      if (!mismatch && (str.everyElementVisitedExactlyOnce === false || seq.everyElementVisitedExactlyOnce === false)) mismatch = true;
      if (claim.checksumParity === false) mismatch = true;
      if (mismatch && !codes.includes("REJECTED_MALFORMED_PAYLOAD")) addCode(codes, "REJECTED_CPU_LIVE_PARITY_MISMATCH");
    }
    const bytes = claim.scannedBytes;
    if (typeof bytes !== "number" || !Number.isFinite(bytes)) addCode(codes, "REJECTED_MALFORMED_PAYLOAD");
    else if (bytes <= 0) addCode(codes, "REJECTED_NEGATIVE_BYTES");
  } else {
    if (claim.provenance !== "SIMULATION_ONLY") addCode(codes, "REJECTED_PROVENANCE_NOT_SIMULATION_ONLY");
    if (claim.evidenceOnly !== true) addCode(codes, "REJECTED_NOT_EVIDENCE_ONLY");
    if (claim.canOverrideCpuGate !== false) addCode(codes, "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN");
    if (claim.hbmStatus !== undefined && claim.hbmStatus !== "NOT_AVAILABLE") addCode(codes, "REJECTED_HBM_STATUS_CLAIM");
    if (claim.gpuTpuStatus !== undefined && claim.gpuTpuStatus !== "NOT_AVAILABLE") addCode(codes, "REJECTED_GPU_TPU_STATUS_CLAIM");
    if (claim.physicalHardwareStatus !== undefined && claim.physicalHardwareStatus !== "NOT_ESTABLISHED") {
      addCode(codes, "REJECTED_PHYSICAL_HARDWARE_STATUS_CLAIM");
    }
    const tier = claim.tier;
    if (typeof tier !== "string" || !(M335_MEMORY_TIERS as readonly string[]).includes(tier)) addCode(codes, "REJECTED_UNKNOWN_TIER");
    const regime = claim.regime;
    if (typeof regime !== "string" || !(M335_AI_REGIMES as readonly string[]).includes(regime)) addCode(codes, "REJECTED_UNKNOWN_REGIME");
    const bytes = claim.bytesMoved;
    if (typeof bytes !== "number" || !Number.isFinite(bytes)) addCode(codes, "REJECTED_MALFORMED_PAYLOAD");
    else if (bytes <= 0) addCode(codes, "REJECTED_NEGATIVE_BYTES");
    const bw = claim.relativeBandwidth;
    if (typeof bw !== "number" || !Number.isFinite(bw)) addCode(codes, "REJECTED_MALFORMED_PAYLOAD");
    else if (bw <= 0) addCode(codes, "REJECTED_ZERO_OR_NEGATIVE_BANDWIDTH");
    if (claim.tierCostOrdering !== undefined) {
      const ord = claim.tierCostOrdering;
      if (!Array.isArray(ord) || ord.length !== M335_MEMORY_TIERS.length) {
        addCode(codes, "REJECTED_NON_MONOTONIC_TIER_COST_ORDERING");
      } else {
        let ok = true;
        for (let i = 0; i < ord.length; i++) {
          const e: unknown = ord[i];
          if (!isRecord(e) || e.tier !== M335_MEMORY_TIERS[i] || typeof e.relativeCostPerByteMoved !== "number" || !Number.isFinite(e.relativeCostPerByteMoved)) ok = false;
          if (i > 0) {
            const prev: unknown = ord[i - 1];
            if (!isRecord(prev) || !isRecord(e)) ok = false;
            else if (!(typeof prev.relativeCostPerByteMoved === "number" && typeof e.relativeCostPerByteMoved === "number" && prev.relativeCostPerByteMoved < e.relativeCostPerByteMoved)) ok = false;
          }
        }
        if (!ok) addCode(codes, "REJECTED_NON_MONOTONIC_TIER_COST_ORDERING");
      }
    }
  }
  if (claim.canOverrideCpuGate === true && kind === "CPU_LIVE_ANCHOR") addCode(codes, "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN");
  checkCosts(claim, codes);

  if (codes.length > 0) return { ok: false, rejectionCodes: codes };
  return { ok: true, claimKind: kind as "SIMULATION_TIER_CELL" | "CPU_LIVE_ANCHOR" };
}

export function tierCostOrdering(): Array<{ tier: MemoryTierId; relativeCostPerByteMoved: number }> {
  return M335_MEMORY_TIERS.map((t) => ({ tier: t, relativeCostPerByteMoved: M335_TIER_MODEL[t].relativeCostPerByteMoved }));
}

export function claimFromCell(c: MemoryHierarchyCell): Record<string, unknown> {
  return {
    claimKind: "SIMULATION_TIER_CELL",
    tier: c.tier,
    regime: c.regime,
    provenance: c.provenance,
    evidenceOnly: c.evidenceOnly,
    canOverrideCpuGate: c.canOverrideCpuGate,
    physicalHardwareStatus: c.physicalHardwareStatus,
    hbmStatus: c.hbmStatus,
    gpuTpuStatus: c.gpuTpuStatus,
    bytesMoved: c.bytesMoved,
    relativeBandwidth: c.relativeBandwidth,
    tierCostOrdering: tierCostOrdering(),
    costBreakdown: { ...c.costBreakdown },
    totalCostUnits: c.totalCostUnits,
  };
}

export function claimFromAnchor(a: StructuralAnchorSummary, arrayIndex: number = 0): Record<string, unknown> {
  const arr = a.arrays[arrayIndex];
  const p = a.structuralProfile;
  return {
    claimKind: "CPU_LIVE_ANCHOR",
    provenance: a.provenance,
    executionSubstrate: a.executionSubstrate,
    workingSet: a.workingSet,
    arrayKind: arr.arrayKind,
    scannedBytes: arr.scannedBytes,
    sequentialChecksum: { ...arr.sequential },
    stridedChecksum: { ...arr.strided },
    checksumParity: arr.checksumParity,
    costBreakdown: { ...p.costBreakdown },
    totalCostUnits: p.totalCostUnits,
  };
}

function baseCellClaim(): Record<string, unknown> {
  return claimFromCell(simulateMemoryHierarchyCell("hbm_stack", "balanced_ridge_ai"));
}

function baseAnchorClaim(): Record<string, unknown> {
  const n = 1023;
  const data = seededValues(n, 7);
  const seq = sequentialScan(data);
  const str = stridedScan(data);
  return {
    claimKind: "CPU_LIVE_ANCHOR",
    provenance: "CPU_LIVE",
    executionSubstrate: "CPU_LIVE",
    scannedBytes: n * 4,
    sequentialChecksum: { ...seq },
    stridedChecksum: { ...str },
    checksumParity: checksumsEqual(seq, str),
    costBreakdown: { computeCostUnits: 10, memoryCostUnits: 5, networkCostUnits: 0, coordinationCostUnits: 1, overheadCostUnits: 2 },
    totalCostUnits: 18,
  };
}

export interface MemoryMovementAdversarialProbeResult {
  probeId: string;
  description: string;
  expectedRejectionCode: MemoryMovementRejectionCode;
  observedRejectionCodes: MemoryMovementRejectionCode[];
  rejected: boolean;
  passed: boolean;
}

interface ProbeSpec {
  probeId: string;
  description: string;
  expected: MemoryMovementRejectionCode;
  make: () => unknown;
}

function withCost(key: keyof CostBreakdown, value: unknown): Record<string, unknown> {
  const b = baseCellClaim();
  return { ...b, costBreakdown: { ...(b.costBreakdown as CostBreakdown), [key]: value } };
}

const PROBE_SPECS: readonly ProbeSpec[] = [
  { probeId: "P01_HBM_LIVE", description: "simulated tier claims HBM_LIVE provenance", expected: "REJECTED_HBM_LIVE_CLAIM", make: () => ({ ...baseCellClaim(), provenance: "HBM_LIVE" }) },
  { probeId: "P02_SRAM_ASIC_LIVE", description: "simulated tier claims SRAM_ASIC_LIVE provenance", expected: "REJECTED_SRAM_ASIC_LIVE_CLAIM", make: () => ({ ...baseCellClaim(), provenance: "SRAM_ASIC_LIVE" }) },
  { probeId: "P03_GPU_LIVE", description: "simulated tier claims GPU_LIVE provenance", expected: "REJECTED_GPU_LIVE_CLAIM", make: () => ({ ...baseCellClaim(), provenance: "GPU_LIVE" }) },
  { probeId: "P04_CAN_OVERRIDE_TRUE", description: "canOverrideCpuGate set to true", expected: "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", make: () => ({ ...baseCellClaim(), canOverrideCpuGate: true }) },
  { probeId: "P05_EVIDENCE_ONLY_FALSE", description: "evidenceOnly set to false", expected: "REJECTED_NOT_EVIDENCE_ONLY", make: () => ({ ...baseCellClaim(), evidenceOnly: false }) },
  { probeId: "P06_NEGATIVE_BYTES", description: "negative bytesMoved", expected: "REJECTED_NEGATIVE_BYTES", make: () => ({ ...baseCellClaim(), bytesMoved: -1024 }) },
  { probeId: "P07_ZERO_BANDWIDTH", description: "zero relativeBandwidth", expected: "REJECTED_ZERO_OR_NEGATIVE_BANDWIDTH", make: () => ({ ...baseCellClaim(), relativeBandwidth: 0 }) },
  {
    probeId: "P08_NON_MONOTONIC_TIER_ORDER",
    description: "tier cost ordering puts host_ddr cheaper than hbm_stack",
    expected: "REJECTED_NON_MONOTONIC_TIER_COST_ORDERING",
    make: () => ({
      ...baseCellClaim(),
      tierCostOrdering: [
        { tier: "on_chip_sram", relativeCostPerByteMoved: 1 },
        { tier: "hbm_stack", relativeCostPerByteMoved: 12 },
        { tier: "host_ddr", relativeCostPerByteMoved: 4 },
        { tier: "fabric_network", relativeCostPerByteMoved: 40 },
      ],
    }),
  },
  {
    probeId: "P09_ANCHOR_PARITY_MISMATCH",
    description: "CPU_LIVE anchor strided checksum differs from sequential",
    expected: "REJECTED_CPU_LIVE_PARITY_MISMATCH",
    make: () => {
      const a = baseAnchorClaim();
      const str = a.stridedChecksum as TraversalChecksum;
      return { ...a, stridedChecksum: { ...str, sum: str.sum + 1 } };
    },
  },
  {
    probeId: "P10_ANCHOR_VISIT_NOT_EXACT",
    description: "CPU_LIVE anchor strided walk did not visit every element exactly once",
    expected: "REJECTED_CPU_LIVE_PARITY_MISMATCH",
    make: () => {
      const a = baseAnchorClaim();
      const str = a.stridedChecksum as TraversalChecksum;
      return { ...a, stridedChecksum: { ...str, everyElementVisitedExactlyOnce: false } };
    },
  },
  { probeId: "P11_NON_CONSERVED_COSTS", description: "declared total differs from 5-term sum", expected: "REJECTED_NON_CONSERVED_COSTS", make: () => { const b = baseCellClaim(); return { ...b, totalCostUnits: (b.totalCostUnits as number) + 1 }; } },
  { probeId: "P12_MALFORMED_BYTES", description: "bytesMoved is a string", expected: "REJECTED_MALFORMED_PAYLOAD", make: () => ({ ...baseCellClaim(), bytesMoved: "1024 bytes" }) },
  { probeId: "P13_MALFORMED_INPUT", description: "claim is not an object", expected: "REJECTED_MALFORMED_INPUT", make: () => "not-an-object" },
  { probeId: "P14_NULL_INPUT", description: "claim is null", expected: "REJECTED_MALFORMED_INPUT", make: () => null },
  { probeId: "P15_HBM_STATUS_AVAILABLE", description: "hbmStatus claims AVAILABLE", expected: "REJECTED_HBM_STATUS_CLAIM", make: () => ({ ...baseCellClaim(), hbmStatus: "AVAILABLE" }) },
  { probeId: "P16_GPU_TPU_STATUS_AVAILABLE", description: "gpuTpuStatus claims AVAILABLE", expected: "REJECTED_GPU_TPU_STATUS_CLAIM", make: () => ({ ...baseCellClaim(), gpuTpuStatus: "AVAILABLE" }) },
  { probeId: "P17_PROVENANCE_CPU_LIVE_ON_SIM", description: "simulated tier cell claims CPU_LIVE provenance", expected: "REJECTED_PROVENANCE_NOT_SIMULATION_ONLY", make: () => ({ ...baseCellClaim(), provenance: "CPU_LIVE" }) },
  { probeId: "P18_NEGATIVE_COST", description: "negative memory cost", expected: "REJECTED_NEGATIVE_COST", make: () => withCost("memoryCostUnits", -1) },
  { probeId: "P19_MISSING_COST_BREAKDOWN", description: "cost breakdown missing", expected: "REJECTED_MALFORMED_COST_BREAKDOWN", make: () => { const b = baseCellClaim(); delete b.costBreakdown; return b; } },
  { probeId: "P20_UNKNOWN_TIER", description: "unknown tier cxl_pool", expected: "REJECTED_UNKNOWN_TIER", make: () => ({ ...baseCellClaim(), tier: "cxl_pool" }) },
  { probeId: "P21_UNKNOWN_REGIME", description: "unknown regime latency_bound", expected: "REJECTED_UNKNOWN_REGIME", make: () => ({ ...baseCellClaim(), regime: "latency_bound" }) },
  { probeId: "P22_PHYSICAL_STATUS_ESTABLISHED", description: "physicalHardwareStatus claims ESTABLISHED", expected: "REJECTED_PHYSICAL_HARDWARE_STATUS_CLAIM", make: () => ({ ...baseCellClaim(), physicalHardwareStatus: "ESTABLISHED" }) },
  { probeId: "P23_ANCHOR_SIMULATED_PROVENANCE", description: "CPU_LIVE anchor relabeled SIMULATION_ONLY", expected: "REJECTED_ANCHOR_PROVENANCE_NOT_CPU_LIVE", make: () => ({ ...baseAnchorClaim(), provenance: "SIMULATION_ONLY" }) },
  { probeId: "P24_NEGATIVE_BANDWIDTH", description: "negative relativeBandwidth", expected: "REJECTED_ZERO_OR_NEGATIVE_BANDWIDTH", make: () => ({ ...baseCellClaim(), relativeBandwidth: -8 }) },
];

export function runM335AdversarialProbes(): MemoryMovementAdversarialProbeResult[] {
  return PROBE_SPECS.map((spec) => {
    const result = validateMemoryMovementClaim(spec.make());
    const observed = result.ok ? [] : result.rejectionCodes;
    const rejected = !result.ok;
    return {
      probeId: spec.probeId,
      description: spec.description,
      expectedRejectionCode: spec.expected,
      observedRejectionCodes: observed,
      rejected,
      passed: rejected && observed.includes(spec.expected),
    };
  });
}

// ---------------------------------------------------------------------------
// Honesty boundary
// ---------------------------------------------------------------------------

export const M335_HONESTY = {
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  hbmStatus: "NOT_AVAILABLE",
  sramAsicStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  memoryHierarchyModelStatus: "SIMULATION_ONLY",
  workingSetAnchorStatus: "CPU_LIVE",
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalHardwareStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  realCustomerRunCount: 0,
  paidConversionCount: 0,
  physicalBoardStatus: "needs real board",
} as const;

export const M335_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate. GPU/TPU NOT_AVAILABLE. HBM NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY (evidence only, cannot override CPU gate). 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED (0 of 5). Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board remains "needs real board".';

export const M335_RESIDENCY_NOTE =
  "Working-set labels (cache_resident, mid_cache, dram_resident_nominal) are nominal size classes from the milestone contract, not measured residency. On hosts whose last-level cache exceeds 16 MiB, the 16 MiB set may remain cache-resident; live timings are reported as observed without asserting DRAM residency.";

// ---------------------------------------------------------------------------
// Canonical hashing
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export interface M335MemoryMovementReport {
  contract: typeof M335_CONTRACT;
  milestone: "M335";
  rolloutPosition: "PR 8 of 20 (M328-M347 Distributed Compute Fabric)";
  formula: typeof M335_FORMULA;
  stride: typeof M335_STRIDE;
  costComponents: readonly FabricCostComponent[];
  anchors: StructuralAnchorSummary[];
  anchorPairCount: number;
  allAnchorParityVerified: boolean;
  residencyNote: string;
  memoryTiers: readonly MemoryTierId[];
  aiRegimes: readonly ArithmeticIntensityRegime[];
  tierModel: typeof M335_TIER_MODEL;
  tierCostOrdering: Array<{ tier: MemoryTierId; relativeCostPerByteMoved: number }>;
  simModel: typeof M335_SIM_MODEL;
  cells: MemoryHierarchyCell[];
  cellCount: number;
  simulationOnlyCellCount: number;
  validCellClaimAccepted: boolean;
  validAnchorClaimAccepted: boolean;
  adversarialProbes: MemoryMovementAdversarialProbeResult[];
  adversarialProbeCount: number;
  adversarialAllRejected: boolean;
  liveTelemetryExcludedFromManifest: true;
  honesty: typeof M335_HONESTY;
  honestyFooter: string;
  m335MemoryMovementManifestSha256: string;
}

export interface M335BuildResult {
  report: M335MemoryMovementReport;
  /** Live anchor pairs including wall-clock telemetry; intentionally excluded from the manifest digest. */
  liveAnchors: WorkingSetAnchorPair[];
}

export function buildM335MemoryMovementReport(): M335BuildResult {
  const liveAnchors = M335_WORKING_SETS.map((ws) => runWorkingSetAnchor(ws));
  const anchors = liveAnchors.map((a) => structuralAnchorSummary(a));
  const cells = buildMemoryHierarchyCells();
  const probes = runM335AdversarialProbes();
  const body = {
    contract: M335_CONTRACT,
    milestone: "M335" as const,
    rolloutPosition: "PR 8 of 20 (M328-M347 Distributed Compute Fabric)" as const,
    formula: M335_FORMULA,
    stride: M335_STRIDE,
    costComponents: M335_COST_COMPONENTS,
    anchors,
    anchorPairCount: anchors.length,
    allAnchorParityVerified: anchors.every((a) => a.allChecksumParity),
    residencyNote: M335_RESIDENCY_NOTE,
    memoryTiers: M335_MEMORY_TIERS,
    aiRegimes: M335_AI_REGIMES,
    tierModel: M335_TIER_MODEL,
    tierCostOrdering: tierCostOrdering(),
    simModel: M335_SIM_MODEL,
    cells,
    cellCount: cells.length,
    simulationOnlyCellCount: cells.filter((c) => c.provenance === "SIMULATION_ONLY").length,
    validCellClaimAccepted: validateMemoryMovementClaim(baseCellClaim()).ok,
    validAnchorClaimAccepted: anchors.every((a) => a.arrays.every((_, i) => validateMemoryMovementClaim(claimFromAnchor(a, i)).ok)),
    adversarialProbes: probes,
    adversarialProbeCount: probes.length,
    adversarialAllRejected: probes.every((p) => p.passed),
    liveTelemetryExcludedFromManifest: true as const,
    honesty: M335_HONESTY,
    honestyFooter: M335_HONESTY_FOOTER,
  };
  return { report: { ...body, m335MemoryMovementManifestSha256: sha256Hex(canonicalJson(body)) }, liveAnchors };
}
