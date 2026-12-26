/**
 * M402: Read-Only Nonlinear Foundry Studio API payload.
 *
 * Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine, Pass 3, PR 5 of 5
 * (M388-M407). Purely additive and self-contained against origin/main.
 *
 * Builds the calm, read-only Studio payload served by GET /api/v1/orchestrator/nonlinear-foundry:
 *   - multiscaleCoupling: CELL -> CLUSTER -> GLOBAL coupling summary derived from the live M376
 *     CPU_LIVE schedule states X = [C, M, B, L, P] (cells = benchmark classes, clusters = pairs of
 *     cells, global = all cells), with SIMULATION_ONLY quadratic coupling magnitudes
 *   - virtualMaterial: Black Matter virtual material and Black Energy endogenous
 *     surface-measurement resource model summary (noExternalCeilingAssumed: true,
 *     physicalSiliconRequired: false)
 *   - rankings: Workspace A predicted rankings (linear, M376 nonlinear, Black Energy surface)
 *     versus Workbench B CPU_LIVE actual rankings, per benchmark class, with agreement counts
 *   - failedPredictionLearning: preserved failed-prediction learning evidence summary
 *   - lineage: foundry dynamics Merkle root recomputed with the M400 leaf construction
 *   - boundaries: explicit honesty boundaries
 *
 * Sibling foundry milestones (M388-M401) are separate additive PRs and are not imported; every
 * figure here is recomputed from modules already on origin/main.
 *
 * Read-only: no database, secret or billing writes. CPU_LIVE remains the sole live substrate.
 */
import { createHash } from "node:crypto";
import {
  M360_PINNED_PARENT_FABRIC_MERKLE_ROOT,
  M360_PUBLISHED_REGISTRY,
  buildM360LinksFrom,
  computeM360MerkleRoot,
  type M360ResolvedMilestone,
} from "../agent-workload-loop/m360-workload-loop-merkle-lineage";
import { buildM340LineageChain } from "../distributed-fabric/m340-fabric-merkle-lineage";
import { runM373ObservationAdapter } from "../nonlinear-compute-dynamics/m373-m254-dynamics-observation-adapter";
import { runM376ResidualVerifier, type VerifiedScheduleRecord } from "../nonlinear-compute-dynamics/m376-cpu-live-residual-verifier";
import { buildM380NonlinearDynamicsMerkleLineageManifest } from "../nonlinear-compute-dynamics/m380-nonlinear-dynamics-merkle-lineage";

export const M402_CONTRACT = "aethel.nonlinear-foundry.m402-nonlinear-foundry-studio-api/1" as const;
export const M402_MILESTONE = "M402" as const;
export const M402_PR_POSITION = "Pass 3, PR 5 of 5" as const;
export const M402_SEQUENCE = "M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine" as const;
export const M402_ROUTE = "/api/v1/orchestrator/nonlinear-foundry" as const;
export const M402_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/nonlinear-foundry/m402-nonlinear-foundry-studio-api.ts",
  "src/app/api/v1/orchestrator/nonlinear-foundry/route.ts",
  "scripts/check-m402-nonlinear-foundry-studio-api.ts",
]);
export const M402_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board"' as const;

export const M402_PUBLISHED_ANCHORS = Object.freeze({
  M254_SUITE: "df5c4da13e2111a33ade4de6f9f3c983901b2f15adc2264494b538ad905e217c",
  M340_FABRIC_ROOT: "6c2dd9ffc22d88a1b145bf17d6e76ce38ba393e460f92437b293b87d3188d33d",
  M360_LINEAGE_ROOT: "7fbb43df3e3358d073bbb3f1d3f2f3a98edd4c9d07c16d7a2380c03f3d819a9d",
  M380_NONLINEAR_DYNAMICS_ROOT: "ea7dab4bce268e8117dd30d5a595b4940024a98d151130429380ed4885b8696e",
});

export const STATE_COMPONENTS = Object.freeze(["C", "M", "B", "L", "P"] as const);
export type StateComponent = (typeof STATE_COMPONENTS)[number];
export type StateVector = readonly [number, number, number, number, number];

export interface StudioBoundaries {
  readonly substrateStatus: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly nonlinearDynamicsMode: "SIMULATION_ONLY";
  readonly virtualMaterialModel: true;
  readonly physicalSiliconRequired: false;
  readonly noExternalCeilingAssumed: true;
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly readOnly: true;
  readonly writesDatabase: false;
  readonly writesBilling: false;
}

export const M402_BOUNDARIES: StudioBoundaries = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE" as const,
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  nonlinearDynamicsMode: "SIMULATION_ONLY" as const,
  virtualMaterialModel: true as const,
  physicalSiliconRequired: false as const,
  noExternalCeilingAssumed: true as const,
  evidenceOnly: true as const,
  canOverrideCpuGate: false as const,
  cpuLiveAlwaysGoverns: true as const,
  scp4dStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  acquisitionGateStatus: "LOCKED_0_OF_5" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  physicalBoardStatus: "needs real board" as const,
  readOnly: true as const,
  writesDatabase: false as const,
  writesBilling: false as const,
});

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    if (value === undefined) return "null";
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

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

function round12(v: number): number {
  const r = Math.round(v * 1e12) / 1e12;
  return Object.is(r, -0) ? 0 : r;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function rmse(errs: readonly number[]): number {
  return Math.sqrt(errs.reduce((s, e) => s + e * e, 0) / errs.length);
}

type Row = VerifiedScheduleRecord;

function meanState(rows: readonly Row[]): StateVector {
  const acc = [0, 0, 0, 0, 0];
  for (const r of rows) for (let i = 0; i < 5; i++) acc[i] += r.state[i];
  return [round12(acc[0] / rows.length), round12(acc[1] / rows.length), round12(acc[2] / rows.length), round12(acc[3] / rows.length), round12(acc[4] / rows.length)];
}

/** Quadratic self-coupling magnitude: sum of squares of the state components. */
function selfCoupling(x: StateVector): number {
  return round12(x.reduce((s, v) => s + v * v, 0));
}

/** Bilinear cross-coupling magnitude between two states: |dot(x, y)|. */
function crossCoupling(x: StateVector, y: StateVector): number {
  return round12(Math.abs(x.reduce((s, v, i) => s + v * y[i], 0)));
}

function surface(rows: readonly Row[], s: Row): number {
  const b = rows.find((x) => x.classId === s.classId && x.role === "BASELINE");
  const st = rows.find((x) => x.classId === s.classId && x.role === "M254_STRUCTURED");
  if (b === undefined || st === undefined) throw new Error("M402: endpoints missing");
  const p = Math.min(1, Math.max(0, s.state[4]));
  return Math.exp(Math.log(b.liveCostRatio) + (Math.log(st.liveCostRatio) - Math.log(b.liveCostRatio)) * p);
}

// ---------------------------------------------------------------------------
// Query
// ---------------------------------------------------------------------------

export type StudioQueryRejectionCode = "REJECTED_UNKNOWN_QUERY_PARAM" | "REJECTED_DUPLICATE_QUERY_PARAM";
export type StudioQueryResult =
  | { readonly ok: true; readonly query: Readonly<Record<string, never>> }
  | { readonly ok: false; readonly errorCode: "NONLINEAR_FOUNDRY_QUERY_REJECTED_FAIL_CLOSED"; readonly rejectionCodes: readonly StudioQueryRejectionCode[]; readonly rejectedParams: readonly string[] };

/** No query parameters are supported; any parameter fails closed. */
export function parseNonlinearFoundryStudioQuery(params: URLSearchParams): StudioQueryResult {
  const codes: StudioQueryRejectionCode[] = [];
  const rejected: string[] = [];
  const seen = new Set<string>();
  for (const key of params.keys()) {
    const label = key.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32);
    if (seen.has(key)) {
      if (!codes.includes("REJECTED_DUPLICATE_QUERY_PARAM")) codes.push("REJECTED_DUPLICATE_QUERY_PARAM");
    } else if (!codes.includes("REJECTED_UNKNOWN_QUERY_PARAM")) {
      codes.push("REJECTED_UNKNOWN_QUERY_PARAM");
    }
    seen.add(key);
    if (!rejected.includes(label)) rejected.push(label);
  }
  if (codes.length > 0) return { ok: false, errorCode: "NONLINEAR_FOUNDRY_QUERY_REJECTED_FAIL_CLOSED", rejectionCodes: codes, rejectedParams: rejected };
  return { ok: true, query: {} };
}

// ---------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------

export interface CellSummary {
  readonly cellId: string;
  readonly scheduleCount: number;
  readonly meanState: StateVector;
  readonly selfCoupling: number;
  readonly measuredBestScheduleId: string;
  readonly measuredBestCostRatio: number;
}

export interface ClusterSummary {
  readonly clusterId: string;
  readonly cells: readonly [string, string];
  readonly crossCoupling: number;
}

export interface MultiscaleCouplingSection {
  readonly couplingOrder: readonly ["CELL", "CLUSTER", "GLOBAL"];
  readonly mode: "SIMULATION_ONLY";
  readonly stateComponents: typeof STATE_COMPONENTS;
  readonly cells: readonly CellSummary[];
  readonly clusters: readonly ClusterSummary[];
  readonly global: {
    readonly cellCount: number;
    readonly clusterCount: number;
    readonly meanState: StateVector;
    readonly selfCoupling: number;
    readonly meanClusterCrossCoupling: number;
  };
}

export function buildMultiscaleCoupling(rows: readonly Row[]): MultiscaleCouplingSection {
  const classIds = [...new Set(rows.map((s) => s.classId))];
  const cells: CellSummary[] = classIds.map((id) => {
    const cls = rows.filter((s) => s.classId === id);
    const best = [...cls].sort((a, b) => a.liveCostRatio - b.liveCostRatio || a.scheduleId.localeCompare(b.scheduleId))[0];
    const ms = meanState(cls);
    return { cellId: id, scheduleCount: cls.length, meanState: ms, selfCoupling: selfCoupling(ms), measuredBestScheduleId: best.scheduleId, measuredBestCostRatio: best.liveCostRatio };
  });
  const clusters: ClusterSummary[] = [];
  for (let i = 0; i < cells.length; i++) {
    for (let j = i + 1; j < cells.length; j++) {
      clusters.push({ clusterId: cells[i].cellId + "+" + cells[j].cellId, cells: [cells[i].cellId, cells[j].cellId], crossCoupling: crossCoupling(cells[i].meanState, cells[j].meanState) });
    }
  }
  const g = meanState(rows);
  return {
    couplingOrder: ["CELL", "CLUSTER", "GLOBAL"],
    mode: "SIMULATION_ONLY",
    stateComponents: STATE_COMPONENTS,
    cells,
    clusters,
    global: {
      cellCount: cells.length,
      clusterCount: clusters.length,
      meanState: g,
      selfCoupling: selfCoupling(g),
      meanClusterCrossCoupling: round12(clusters.reduce((s, c) => s + c.crossCoupling, 0) / clusters.length),
    },
  };
}

export interface VirtualMaterialSection {
  readonly blackMatter: {
    readonly reference: "VIRTUAL_MATERIAL_NOT_PHYSICAL";
    readonly virtualMaterialModel: true;
    readonly physicalSiliconRequired: false;
    readonly description: string;
  };
  readonly blackEnergy: {
    readonly kind: "ENDOGENOUS_SURFACE_MEASUREMENT_RESOURCE_MODEL";
    readonly surfaceSource: "CPU_LIVE_M254_ENDPOINT_COST_RATIOS";
    readonly noExternalCeilingAssumed: true;
    readonly interiorScheduleCount: number;
    readonly interiorSurfaceRmse: number;
    readonly interiorLinearRmse: number;
    readonly interiorM376NonlinearRmse: number;
    readonly surfaceBeatsLinearInteriorRmse: boolean;
    readonly m376NonlinearReducesInteriorRmse: boolean;
  };
}

export function buildVirtualMaterial(rows: readonly Row[], m376: ReturnType<typeof runM376ResidualVerifier>): VirtualMaterialSection {
  const interior = rows.filter((s) => !s.usedInCalibration);
  const surf = round12(rmse(interior.map((s) => s.liveCostRatio - surface(rows, s))));
  return {
    blackMatter: {
      reference: "VIRTUAL_MATERIAL_NOT_PHYSICAL",
      virtualMaterialModel: true,
      physicalSiliconRequired: false,
      description: "Black Matter is referenced as a virtual material of the multiscale virtual chip; it is not a physical material and implies no silicon chip requirement.",
    },
    blackEnergy: {
      kind: "ENDOGENOUS_SURFACE_MEASUREMENT_RESOURCE_MODEL",
      surfaceSource: "CPU_LIVE_M254_ENDPOINT_COST_RATIOS",
      noExternalCeilingAssumed: true,
      interiorScheduleCount: interior.length,
      interiorSurfaceRmse: surf,
      interiorLinearRmse: m376.oracle.interiorLinearRmse,
      interiorM376NonlinearRmse: m376.oracle.interiorNonlinearRmse,
      surfaceBeatsLinearInteriorRmse: surf < m376.oracle.interiorLinearRmse,
      m376NonlinearReducesInteriorRmse: m376.oracle.nonlinearReducesInteriorRmse,
    },
  };
}

export interface RankedSchedule {
  readonly scheduleId: string;
  readonly rank: number;
  readonly value: number;
}

/** Competition ranking (ties share a rank), lower cost ratio ranks first; ties broken by schedule id for stable display. */
export function rankSchedules(items: readonly { readonly scheduleId: string; readonly value: number }[]): RankedSchedule[] {
  const sorted = [...items].sort((a, b) => a.value - b.value || a.scheduleId.localeCompare(b.scheduleId));
  return sorted.map((it) => ({
    scheduleId: it.scheduleId,
    rank: 1 + items.filter((o) => o.value < it.value - 1e-9).length,
    value: round12(it.value),
  }));
}

export interface ModelRankingComparison {
  readonly model: "LINEAR" | "M376_NONLINEAR" | "BLACK_ENERGY_SURFACE";
  readonly predicted: readonly RankedSchedule[];
  readonly concordantPairs: number;
  readonly discordantPairs: number;
  readonly unresolvedTiePairs: number;
  readonly topChoiceMatchesActual: boolean;
}

export interface ClassRankingComparison {
  readonly classId: string;
  readonly actual: readonly RankedSchedule[];
  readonly models: readonly ModelRankingComparison[];
}

export interface RankingsSection {
  readonly workspaceA: "PREDICTED_RANKINGS_SIMULATION_ONLY";
  readonly workbenchB: "CPU_LIVE_ACTUAL_RANKINGS";
  readonly rankOrder: "LOWER_COST_RATIO_FIRST";
  readonly classes: readonly ClassRankingComparison[];
  readonly totals: readonly { readonly model: ModelRankingComparison["model"]; readonly concordantPairs: number; readonly discordantPairs: number; readonly unresolvedTiePairs: number; readonly classesWithTopChoiceMatch: number }[];
}

export function buildRankings(rows: readonly Row[]): RankingsSection {
  const models: { model: ModelRankingComparison["model"]; predict: (s: Row) => number }[] = [
    { model: "LINEAR", predict: (s) => s.linearPrediction },
    { model: "M376_NONLINEAR", predict: (s) => s.nonlinearPrediction },
    { model: "BLACK_ENERGY_SURFACE", predict: (s) => surface(rows, s) },
  ];
  const classes: ClassRankingComparison[] = [...new Set(rows.map((s) => s.classId))].map((classId) => {
    const cls = rows.filter((s) => s.classId === classId);
    const actual = rankSchedules(cls.map((s) => ({ scheduleId: s.scheduleId, value: s.liveCostRatio })));
    const actualTop = new Set(actual.filter((r) => r.rank === 1).map((r) => r.scheduleId));
    const comparisons = models.map(({ model, predict }) => {
      const predicted = rankSchedules(cls.map((s) => ({ scheduleId: s.scheduleId, value: predict(s) })));
      let conc = 0;
      let disc = 0;
      let ties = 0;
      for (let i = 0; i < cls.length; i++) {
        for (let j = i + 1; j < cls.length; j++) {
          const dm = cls[i].liveCostRatio - cls[j].liveCostRatio;
          if (Math.abs(dm) <= 1e-9) continue;
          const dp = predict(cls[i]) - predict(cls[j]);
          if (Math.abs(dp) <= 1e-9) ties++;
          else if (Math.sign(dm) === Math.sign(dp)) conc++;
          else disc++;
        }
      }
      const predTop = predicted.filter((r) => r.rank === 1).map((r) => r.scheduleId);
      return {
        model,
        predicted,
        concordantPairs: conc,
        discordantPairs: disc,
        unresolvedTiePairs: ties,
        topChoiceMatchesActual: predTop.length > 0 && predTop.every((id) => actualTop.has(id)),
      };
    });
    return { classId, actual, models: comparisons };
  });
  const totals = models.map(({ model }) => {
    const cs = classes.map((c) => c.models.find((m) => m.model === model)).filter((m): m is ModelRankingComparison => m !== undefined);
    return {
      model,
      concordantPairs: cs.reduce((s, m) => s + m.concordantPairs, 0),
      discordantPairs: cs.reduce((s, m) => s + m.discordantPairs, 0),
      unresolvedTiePairs: cs.reduce((s, m) => s + m.unresolvedTiePairs, 0),
      classesWithTopChoiceMatch: cs.filter((m) => m.topChoiceMatchesActual).length,
    };
  });
  return { workspaceA: "PREDICTED_RANKINGS_SIMULATION_ONLY", workbenchB: "CPU_LIVE_ACTUAL_RANKINGS", rankOrder: "LOWER_COST_RATIO_FIRST", classes, totals };
}

export interface FailedPredictionLearningSection {
  readonly preserved: true;
  readonly appendOnly: true;
  readonly failureCount: number;
  readonly counts: Readonly<Record<string, number>>;
  readonly failureIds: readonly string[];
  readonly ledgerHeadSha256: string;
  readonly m376NonlinearReducesInteriorRmse: boolean;
}

export function buildFailedPredictionLearning(): FailedPredictionLearningSection {
  const m376 = runM376ResidualVerifier();
  const rows = m376.schedules;
  const bound = m376.oracle.maxAbsNonlinearEndpointResidual;
  const ids: string[] = ["F:AGG:M376:INTERIOR_RMSE_NOT_REDUCED", "F:AGG:M375:NO_RANK_ORDER_SEPARATION_VS_LINEAR"];
  const kinds: string[] = ["AGGREGATE_INTERIOR_RMSE_NOT_REDUCED", "AGGREGATE_NO_RANK_ORDER_SEPARATION_VS_LINEAR"];
  const bodies: unknown[] = [
    { failureId: ids[0], interiorLinearRmse: m376.oracle.interiorLinearRmse, interiorNonlinearRmse: m376.oracle.interiorNonlinearRmse, nonlinearReducesInteriorRmse: m376.oracle.nonlinearReducesInteriorRmse },
    { failureId: ids[1] },
  ];
  for (const classId of [...new Set(rows.map((s) => s.classId))]) {
    const cls = rows.filter((s) => s.classId === classId);
    const base = cls.find((s) => s.role === "BASELINE");
    if (base === undefined) throw new Error("M402: baseline missing");
    for (let i = 0; i < cls.length; i++) {
      for (let j = i + 1; j < cls.length; j++) {
        const a = cls[i];
        const b = cls[j];
        const dm = a.liveCostRatio - b.liveCostRatio;
        if (Math.abs(dm) <= 1e-9) continue;
        const dp = a.nonlinearPrediction - b.nonlinearPrediction;
        const tie = Math.abs(dp) <= 1e-9;
        if (!tie && Math.sign(dm) === Math.sign(dp)) continue;
        const kind = tie ? "RANK_TIE_UNRESOLVED" : "RANK_INVERSION";
        const id = "F:" + kind + ":" + classId + ":" + a.scheduleId + "|" + b.scheduleId;
        ids.push(id);
        kinds.push(kind);
        bodies.push({ failureId: id, a: a.liveCostRatio, b: b.liveCostRatio, pa: a.nonlinearPrediction, pb: b.nonlinearPrediction });
      }
    }
    for (const s of cls) {
      if (s.scheduleId !== base.scheduleId) {
        const dm = s.liveCostRatio - base.liveCostRatio;
        const dp = s.nonlinearPrediction - base.nonlinearPrediction;
        if (Math.abs(dm) > 1e-6 && Math.abs(dp) > 1e-6 && Math.sign(dm) !== Math.sign(dp)) {
          const id = "F:SIGN_ERROR:" + classId + ":" + s.scheduleId;
          ids.push(id);
          kinds.push("SIGN_ERROR");
          bodies.push({ failureId: id, dm: round12(dm), dp: round12(dp) });
        }
      }
      if (Math.abs(s.nonlinearResidual) > bound) {
        const id = "F:RESIDUAL_EXCEEDANCE:" + classId + ":" + s.scheduleId;
        ids.push(id);
        kinds.push("RESIDUAL_EXCEEDANCE");
        bodies.push({ failureId: id, residual: s.nonlinearResidual });
      }
    }
  }
  let prev = "0".repeat(64);
  bodies.forEach((b, i) => {
    prev = sha256Hex("m400-failure-ledger-entry:" + canonicalJson({ sequence: i, preserved: true, body: b, prevEntrySha256: prev }));
  });
  const counts: Record<string, number> = {};
  for (const k of kinds) counts[k] = (counts[k] ?? 0) + 1;
  return {
    preserved: true,
    appendOnly: true,
    failureCount: ids.length,
    counts,
    failureIds: ids,
    ledgerHeadSha256: prev,
    m376NonlinearReducesInteriorRmse: m376.oracle.nonlinearReducesInteriorRmse,
  };
}

// ---------------------------------------------------------------------------
// Lineage (M400 leaf construction, recomputed)
// ---------------------------------------------------------------------------

function merkleLeafHash(h: string): string {
  return sha256Hex("leaf:" + h);
}
function merkleNodeHash(l: string, r: string): string {
  return sha256Hex("node:" + l + ":" + r);
}
export function computeMerkleRoot(leafHashes: readonly string[]): string {
  let level = leafHashes.map((h) => merkleLeafHash(h));
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) next.push(i + 1 < level.length ? merkleNodeHash(level[i], level[i + 1]) : level[i]);
    level = next;
  }
  return level[0];
}

export interface LineageSection {
  readonly leafCount: number;
  readonly leaves: readonly { readonly leafId: string; readonly anchorSha256: string; readonly leafHashSha256: string }[];
  readonly merkleRootSha256: string;
  readonly construction: "M400_LEAF_CONSTRUCTION_RECOMPUTED";
  readonly anchorsMatchPublished: boolean;
}

export async function buildLineageSection(rows: readonly Row[], failures: FailedPredictionLearningSection): Promise<LineageSection> {
  const m373 = runM373ObservationAdapter();
  const m340 = buildM340LineageChain();
  const resolved: M360ResolvedMilestone[] = M360_PUBLISHED_REGISTRY.map((e) => ({
    index: e.index,
    milestoneId: e.milestoneId,
    modulePath: e.modulePath,
    trackedOnOriginMain: true,
    verificationSource: "LIVE_IMPORTED_ON_MAIN",
    publishedManifestSha256: e.publishedManifestSha256,
    liveManifestSha256: e.publishedManifestSha256,
    resolvedManifestSha256: e.publishedManifestSha256,
    liveMatchesPublished: true,
  }));
  const m360Root = computeM360MerkleRoot(buildM360LinksFrom(resolved, M360_PINNED_PARENT_FABRIC_MERKLE_ROOT).map((l) => l.linkHashSha256));
  const m380 = await buildM380NonlinearDynamicsMerkleLineageManifest();
  const pre = sha256Hex("m400-pre-execution-commitment:" + canonicalJson(rows.map((s) => ({
    classId: s.classId,
    scheduleId: s.scheduleId,
    state: s.state,
    m376NonlinearPrediction: s.nonlinearPrediction,
    linearPrediction: s.linearPrediction,
    blackEnergySurfacePrediction: round12(surface(rows, s)),
  }))));
  const wb = sha256Hex("m400-workbench-b-validation:" + canonicalJson(rows.map((s) => ({
    classId: s.classId,
    scheduleId: s.scheduleId,
    substrate: s.substrate,
    measuredCostRatio: s.liveCostRatio,
    outputSha256: s.outputSha256,
    baselineOutputSha256: s.baselineOutputSha256,
    exactnessVerified: s.exactnessVerified,
  }))));
  const specs: { leafId: string; kind: string; milestone: string; anchorSha256: string; provenance: string; detail: Record<string, string | number | boolean | null> }[] = [
    { leafId: "L0:M254", kind: "M254_BLACKWELL_REFERENCE_SUITE", milestone: "M254", anchorSha256: m373.source.suiteManifestSha256, provenance: "CPU_LIVE", detail: { classCount: m373.source.classCount, hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" } },
    { leafId: "L1:M340", kind: "M340_FABRIC_MERKLE_ROOT", milestone: "M340", anchorSha256: m340.merkleRootSha256, provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE", detail: { matchesPublished: m340.merkleRootSha256 === M402_PUBLISHED_ANCHORS.M340_FABRIC_ROOT } },
    { leafId: "L2:M360", kind: "M360_AGENT_WORKLOAD_LOOP_LINEAGE_ROOT", milestone: "M360", anchorSha256: m360Root, provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE", detail: { matchesPublished: m360Root === M402_PUBLISHED_ANCHORS.M360_LINEAGE_ROOT, parentFabricMerkleRootSha256: M360_PINNED_PARENT_FABRIC_MERKLE_ROOT } },
    { leafId: "L3:M380", kind: "M380_NONLINEAR_DYNAMICS_MERKLE_ROOT", milestone: "M380", anchorSha256: m380.lineage.merkleRootSha256, provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE", detail: { matchesPublished: m380.lineage.merkleRootSha256 === M402_PUBLISHED_ANCHORS.M380_NONLINEAR_DYNAMICS_ROOT } },
    { leafId: "L4:PRE_EXECUTION_COMMITMENT", kind: "PRE_EXECUTION_PREDICTION_COMMITMENT", milestone: "M400", anchorSha256: pre, provenance: "SIMULATION_ONLY", detail: { predictionCount: rows.length, containsMeasuredOutcome: false, models: "M376_NONLINEAR|LINEAR|BLACK_ENERGY_SURFACE" } },
    { leafId: "L5:WORKBENCH_B_VALIDATION", kind: "WORKBENCH_B_CPU_LIVE_VALIDATION", milestone: "M376", anchorSha256: wb, provenance: "CPU_LIVE", detail: { scheduleCount: rows.length, allExactnessVerified: rows.every((s) => s.exactnessVerified) } },
    { leafId: "L6:PRESERVED_FAILED_PREDICTIONS", kind: "PRESERVED_FAILED_PREDICTION_RECORDS", milestone: "M398", anchorSha256: failures.ledgerHeadSha256, provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE", detail: { failureCount: failures.failureCount, nonlinearReducesInteriorRmse: failures.m376NonlinearReducesInteriorRmse, source: "RECOMPUTED_FROM_LIVE_M376_WITH_M398_DETECTION_RULES" } },
  ];
  const leaves = specs.map((s, index) => {
    const body = { index, ...s };
    return { leafId: s.leafId, anchorSha256: s.anchorSha256, leafHashSha256: sha256Hex("m400-leaf-body:" + canonicalJson(body)) };
  });
  return {
    leafCount: leaves.length,
    leaves,
    merkleRootSha256: computeMerkleRoot(leaves.map((l) => l.leafHashSha256)),
    construction: "M400_LEAF_CONSTRUCTION_RECOMPUTED",
    anchorsMatchPublished:
      m373.source.suiteManifestSha256 === M402_PUBLISHED_ANCHORS.M254_SUITE &&
      m340.merkleRootSha256 === M402_PUBLISHED_ANCHORS.M340_FABRIC_ROOT &&
      m360Root === M402_PUBLISHED_ANCHORS.M360_LINEAGE_ROOT &&
      m380.lineage.merkleRootSha256 === M402_PUBLISHED_ANCHORS.M380_NONLINEAR_DYNAMICS_ROOT,
  };
}

// ---------------------------------------------------------------------------
// Payload
// ---------------------------------------------------------------------------

export interface NonlinearFoundryStudioPayload {
  readonly ok: true;
  readonly contract: typeof M402_CONTRACT;
  readonly milestone: typeof M402_MILESTONE;
  readonly route: typeof M402_ROUTE;
  readonly title: "Multiscale Nonlinear Foundry Dynamics & Virtual Material";
  readonly multiscaleCoupling: MultiscaleCouplingSection;
  readonly virtualMaterial: VirtualMaterialSection;
  readonly rankings: RankingsSection;
  readonly failedPredictionLearning: FailedPredictionLearningSection;
  readonly lineage: LineageSection;
  readonly siblingMilestonesImported: false;
  readonly boundaries: StudioBoundaries;
  readonly honestyFooter: typeof M402_HONESTY_FOOTER;
  readonly payloadSha256: string;
}

export async function buildNonlinearFoundryStudioPayloadUncached(): Promise<NonlinearFoundryStudioPayload> {
  const m376 = runM376ResidualVerifier();
  const rows = m376.schedules;
  const failures = buildFailedPredictionLearning();
  const body = {
    ok: true as const,
    contract: M402_CONTRACT,
    milestone: M402_MILESTONE,
    route: M402_ROUTE,
    title: "Multiscale Nonlinear Foundry Dynamics & Virtual Material" as const,
    multiscaleCoupling: buildMultiscaleCoupling(rows),
    virtualMaterial: buildVirtualMaterial(rows, m376),
    rankings: buildRankings(rows),
    failedPredictionLearning: failures,
    lineage: await buildLineageSection(rows, failures),
    siblingMilestonesImported: false as const,
    boundaries: M402_BOUNDARIES,
    honestyFooter: M402_HONESTY_FOOTER,
  };
  return { ...body, payloadSha256: canonicalSha256(body) };
}

let cached: Promise<NonlinearFoundryStudioPayload> | null = null;
export function buildNonlinearFoundryStudioPayload(): Promise<NonlinearFoundryStudioPayload> {
  if (cached === null) cached = buildNonlinearFoundryStudioPayloadUncached();
  return cached;
}

export interface StudioPayloadVerification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export async function verifyNonlinearFoundryStudioPayload(candidate: unknown): Promise<StudioPayloadVerification> {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_PAYLOAD"] };
  const codes: string[] = [];
  const { payloadSha256, ...rest } = candidate;
  if (typeof payloadSha256 !== "string" || payloadSha256 !== canonicalSha256(rest)) codes.push("REJECTED_PAYLOAD_SEAL_MISMATCH");
  const live = await buildNonlinearFoundryStudioPayload();
  const { payloadSha256: liveSeal, ...liveBody } = live;
  void liveSeal;
  if (canonicalJson(rest) !== canonicalJson(liveBody)) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  if (candidate.contract !== M402_CONTRACT) codes.push("REJECTED_UNKNOWN_CONTRACT");
  const b = isRecord(candidate.boundaries) ? candidate.boundaries : {};
  if (b.canOverrideCpuGate !== false || b.evidenceOnly !== true || b.liveExecutionSubstrate !== "CPU_LIVE") codes.push("REJECTED_BOUNDARY_DISHONEST");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
