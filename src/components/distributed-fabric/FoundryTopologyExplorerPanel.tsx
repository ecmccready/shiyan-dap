"use client";

/**
 * M344 - Foundry Topology Explorer Panel.
 * PR 17 of 20 in the M328-M347 Distributed Compute Fabric sequential additive rollout
 * (Pass 4: Premium Product UI/UX Loop).
 *
 * A calm, premium "use client" panel for exploring Virtual Silicon Foundry topologies
 * (Ring, 2D Torus, 3D Mesh, Fat-Tree, Dragonfly) across the CELL, CLUSTER, and GLOBAL scale
 * tiers. Every figure shown is SIMULATION_ONLY evidence: it is labeled as such, and the
 * containment line states that Foundry guidance cannot override CPU_LIVE acceptance.
 *
 * Browser safety: imports only React. Callers map landed Foundry catalog and collective
 * simulation manifests (M333, M334) into plain, self-contained view data outside the client bundle.
 *
 * Fail-closed: validateFoundryTopologyExplorerViewData rejects missing, malformed, mislabeled,
 * non-conserving, override, or fabricated-substrate data. On failure the panel renders only a
 * calm unavailable banner with no figures.
 */

import { useId, useState } from "react";

export const M344_MILESTONE = "M344" as const;
export const M344_CONTRACT = "aethel.distributed-fabric.m344-foundry-topology-explorer-panel/1" as const;
export const M344_PR_POSITION = "PR 17 of 20 (M328-M347)" as const;

export const FOUNDRY_SCALE_TIERS = ["CELL", "CLUSTER", "GLOBAL"] as const;
export type ScaleTier = (typeof FOUNDRY_SCALE_TIERS)[number];

export const FOUNDRY_TOPOLOGIES = ["ring", "torus_2d", "mesh_3d", "fat_tree", "dragonfly"] as const;
export type FoundryTopologyId = (typeof FOUNDRY_TOPOLOGIES)[number];

export const FOUNDRY_TOPOLOGY_LABELS: Readonly<Record<FoundryTopologyId, string>> = Object.freeze({
  ring: "Ring",
  torus_2d: "2D Torus",
  mesh_3d: "3D Mesh",
  fat_tree: "Fat-Tree",
  dragonfly: "Dragonfly",
});

export const FOUNDRY_COST_TERMS = ["compute", "memory", "network", "coordination", "overhead"] as const;
export type FoundryCostTerm = (typeof FOUNDRY_COST_TERMS)[number];

export const FOUNDRY_EYEBROW = "Distributed Compute Fabric · Virtual Silicon Foundry" as const;
export const FOUNDRY_HEADLINE = "Explore how topology shapes system value as scale grows." as const;
export const FOUNDRY_SUBLINE =
  "Simulated system value, diameter, network cost share, and all_reduce latency for five interconnect topologies at each scale tier." as const;
export const FOUNDRY_SIMULATION_PILL = "SIMULATION_ONLY · Evidence Only" as const;
export const FOUNDRY_CONTAINMENT_LINE = "Virtual Silicon Foundry guidance cannot override CPU_LIVE acceptance" as const;
export const FOUNDRY_DRAWER_LABEL = "Inspect sim-to-real falsification & honesty boundaries" as const;
export const FOUNDRY_FALSIFICATION_NOTE =
  "Live CPU_LIVE runs always govern over simulated rankings. The M337 falsification bridge measured real sim-to-real rank inversions on this host, so a simulated ranking is guidance for the next CPU_LIVE run, never a verdict." as const;
export const FOUNDRY_UNAVAILABLE_TITLE = "Foundry topology explorer unavailable" as const;
export const FOUNDRY_UNAVAILABLE_BODY =
  "The Foundry topology record could not be confirmed as simulation-only evidence, so no topology, value, or latency figures are shown." as const;
export const FOUNDRY_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · RDMA NOT_AVAILABLE · HBM NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board remains "needs real board".' as const;

export const CONSERVATION_TOLERANCE = 1e-12 as const;

export const FABRICATED_SUBSTRATE_LABELS: readonly string[] = Object.freeze([
  "GPU_LIVE",
  "TPU_LIVE",
  "FPGA_LIVE",
  "ASIC_LIVE",
  "RDMA_LIVE",
  "HBM_LIVE",
  "PHYSICAL_CHIP_LIVE",
  "PHYSICAL_SILICON_LIVE",
  "SILICON_LIVE",
  "FOUNDRY_LIVE",
  "HARDWARE_MEASURED",
]);

export type FoundryCostBreakdownView = Readonly<Record<FoundryCostTerm, number>>;

export interface FoundryTopologyRowView {
  readonly topology: FoundryTopologyId;
  readonly provenance: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly nodeCount: number;
  readonly diameterHops: number;
  readonly verifiedUsefulComputation: number;
  readonly costs: FoundryCostBreakdownView;
  readonly declaredTotalCost: number;
  readonly networkCostShare: number;
  readonly systemValue: number;
  readonly simulatedAllReduceLatencyMs: number;
}

export interface FoundryTierView {
  readonly scaleTier: ScaleTier;
  readonly provenance: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly topologies: readonly FoundryTopologyRowView[];
}

export interface FoundryBoundariesView {
  readonly provenance: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly rdmaStatus: "NOT_AVAILABLE";
  readonly hbmStatus: "NOT_AVAILABLE";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
}

export interface FoundryTopologyExplorerViewData {
  readonly contract: typeof M344_CONTRACT;
  readonly provenance: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly tiers: readonly FoundryTierView[];
  readonly boundaries: FoundryBoundariesView;
}

export type FoundryExplorerRejectionCode =
  | "REJECTED_MISSING_DATA"
  | "REJECTED_MALFORMED_DATA"
  | "REJECTED_UNKNOWN_CONTRACT"
  | "REJECTED_PROVENANCE_NOT_SIMULATION_ONLY"
  | "REJECTED_EVIDENCE_ONLY_VIOLATION"
  | "REJECTED_OVERRIDE_FORBIDDEN"
  | "REJECTED_CPU_LIVE_GOVERNANCE_VIOLATION"
  | "REJECTED_FABRICATED_SUBSTRATE"
  | "REJECTED_MISSING_TIER"
  | "REJECTED_MISSING_TOPOLOGY"
  | "REJECTED_DUPLICATE_ENTRY"
  | "REJECTED_UNKNOWN_ENTRY"
  | "REJECTED_MALFORMED_ROW"
  | "REJECTED_NON_FINITE_METRIC"
  | "REJECTED_NEGATIVE_METRIC"
  | "REJECTED_ZERO_TOTAL_COST"
  | "REJECTED_NON_CONSERVED_COSTS"
  | "REJECTED_NON_CONSERVED_SHARES"
  | "REJECTED_VALUE_MISMATCH"
  | "REJECTED_BOUNDARY_DISHONEST";

export type FoundryTopologyExplorerValidation =
  | { readonly ok: true; readonly data: FoundryTopologyExplorerViewData; readonly maxConservationResidual: number }
  | { readonly ok: false; readonly code: FoundryExplorerRejectionCode; readonly detail: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function reject(code: FoundryExplorerRejectionCode, detail: string): FoundryTopologyExplorerValidation {
  return { ok: false, code, detail };
}

/** Deep scan for fabricated live-substrate labels and dishonest containment flags. */
function scanForbiddenClaims(value: unknown, depth: number): FoundryExplorerRejectionCode | null {
  if (depth > 12) return "REJECTED_MALFORMED_DATA";
  if (typeof value === "string") {
    const upper = value.trim().toUpperCase();
    if (FABRICATED_SUBSTRATE_LABELS.includes(upper)) return "REJECTED_FABRICATED_SUBSTRATE";
    return null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = scanForbiddenClaims(item, depth + 1);
      if (hit !== null) return hit;
    }
    return null;
  }
  if (isRecord(value)) {
    for (const key of Object.keys(value)) {
      const child = value[key];
      if (key === "canOverrideCpuGate" && child !== false) return "REJECTED_OVERRIDE_FORBIDDEN";
      if ((key === "evidenceOnly" || key === "virtualSiliconEvidenceOnly") && child !== true) {
        return "REJECTED_EVIDENCE_ONLY_VIOLATION";
      }
      if (key === "cpuLiveAlwaysGoverns" && child !== true) return "REJECTED_CPU_LIVE_GOVERNANCE_VIOLATION";
      if (key === "provenance" && child !== "SIMULATION_ONLY") return "REJECTED_PROVENANCE_NOT_SIMULATION_ONLY";
      if ((key === "gpuTpuStatus" || key === "rdmaStatus" || key === "hbmStatus") && child !== "NOT_AVAILABLE") {
        return "REJECTED_FABRICATED_SUBSTRATE";
      }
      const hit = scanForbiddenClaims(child, depth + 1);
      if (hit !== null) return hit;
    }
  }
  return null;
}

type RowCheck =
  | { readonly ok: true; readonly residual: number }
  | { readonly ok: false; readonly code: FoundryExplorerRejectionCode; readonly detail: string };

function checkRow(row: unknown, where: string): RowCheck {
  if (!isRecord(row)) return { ok: false, code: "REJECTED_MALFORMED_ROW", detail: where + " malformed" };
  if (row.provenance !== "SIMULATION_ONLY") {
    return { ok: false, code: "REJECTED_PROVENANCE_NOT_SIMULATION_ONLY", detail: where + " provenance is not SIMULATION_ONLY" };
  }
  if (row.evidenceOnly !== true) return { ok: false, code: "REJECTED_EVIDENCE_ONLY_VIOLATION", detail: where + " evidenceOnly is not true" };
  if (row.canOverrideCpuGate !== false) return { ok: false, code: "REJECTED_OVERRIDE_FORBIDDEN", detail: where + " canOverrideCpuGate is not false" };

  for (const key of ["nodeCount", "diameterHops"]) {
    const v = row[key];
    if (!isFiniteNumber(v)) return { ok: false, code: "REJECTED_NON_FINITE_METRIC", detail: where + " " + key + " not finite" };
    if (!Number.isInteger(v) || v < 1) return { ok: false, code: "REJECTED_NEGATIVE_METRIC", detail: where + " " + key + " not a positive integer" };
  }

  const costs = row.costs;
  if (!isRecord(costs)) return { ok: false, code: "REJECTED_MALFORMED_ROW", detail: where + " costs missing" };
  let sum = 0;
  for (const term of FOUNDRY_COST_TERMS) {
    const v = costs[term];
    if (!isFiniteNumber(v)) return { ok: false, code: "REJECTED_NON_FINITE_METRIC", detail: where + " " + term + " not finite" };
    if (v < 0) return { ok: false, code: "REJECTED_NEGATIVE_METRIC", detail: where + " " + term + " negative" };
    sum += v;
  }
  if (!isFiniteNumber(row.declaredTotalCost)) return { ok: false, code: "REJECTED_NON_FINITE_METRIC", detail: where + " total not finite" };
  if (row.declaredTotalCost < 0) return { ok: false, code: "REJECTED_NEGATIVE_METRIC", detail: where + " total negative" };
  if (!(sum > 0)) return { ok: false, code: "REJECTED_ZERO_TOTAL_COST", detail: where + " total cost is zero" };
  const residual = Math.abs(sum - row.declaredTotalCost);
  if (!(residual <= CONSERVATION_TOLERANCE * Math.max(1, sum))) {
    return { ok: false, code: "REJECTED_NON_CONSERVED_COSTS", detail: where + " five cost terms do not conserve the declared total" };
  }

  if (!isFiniteNumber(row.networkCostShare)) return { ok: false, code: "REJECTED_NON_FINITE_METRIC", detail: where + " network share not finite" };
  if (row.networkCostShare < 0 || row.networkCostShare > 1) {
    return { ok: false, code: "REJECTED_NON_CONSERVED_SHARES", detail: where + " network share outside [0, 1]" };
  }
  const network = costs.network as number;
  if (Math.abs(row.networkCostShare - network / sum) > CONSERVATION_TOLERANCE) {
    return { ok: false, code: "REJECTED_NON_CONSERVED_SHARES", detail: where + " network share does not equal network cost over total" };
  }
  let shareSum = 0;
  for (const term of FOUNDRY_COST_TERMS) shareSum += (costs[term] as number) / sum;
  if (Math.abs(shareSum - 1) > CONSERVATION_TOLERANCE) {
    return { ok: false, code: "REJECTED_NON_CONSERVED_SHARES", detail: where + " cost shares do not sum to one" };
  }

  if (!isFiniteNumber(row.verifiedUsefulComputation)) {
    return { ok: false, code: "REJECTED_NON_FINITE_METRIC", detail: where + " verified computation not finite" };
  }
  if (row.verifiedUsefulComputation < 0) return { ok: false, code: "REJECTED_NEGATIVE_METRIC", detail: where + " verified computation negative" };
  if (!isFiniteNumber(row.systemValue)) return { ok: false, code: "REJECTED_NON_FINITE_METRIC", detail: where + " system value not finite" };
  if (row.systemValue < 0) return { ok: false, code: "REJECTED_NEGATIVE_METRIC", detail: where + " system value negative" };
  const expected = row.verifiedUsefulComputation / sum;
  if (Math.abs(expected - row.systemValue) > CONSERVATION_TOLERANCE * Math.max(1, Math.abs(expected))) {
    return { ok: false, code: "REJECTED_VALUE_MISMATCH", detail: where + " system value does not equal verified work over total cost" };
  }

  if (!isFiniteNumber(row.simulatedAllReduceLatencyMs)) {
    return { ok: false, code: "REJECTED_NON_FINITE_METRIC", detail: where + " all_reduce latency not finite" };
  }
  if (!(row.simulatedAllReduceLatencyMs > 0)) {
    return { ok: false, code: "REJECTED_NEGATIVE_METRIC", detail: where + " all_reduce latency not positive" };
  }
  return { ok: true, residual };
}

/**
 * Strict, pure, fail-closed validator for Foundry topology explorer view data. Never throws.
 */
export function validateFoundryTopologyExplorerViewData(data: unknown): FoundryTopologyExplorerValidation {
  try {
    if (data === undefined || data === null) return reject("REJECTED_MISSING_DATA", "view data missing");
    if (!isRecord(data)) return reject("REJECTED_MALFORMED_DATA", "view data is not an object");

    const forbidden = scanForbiddenClaims(data, 0);
    if (forbidden !== null) return reject(forbidden, "forbidden provenance, containment, or substrate claim");

    if (data.contract !== M344_CONTRACT) return reject("REJECTED_UNKNOWN_CONTRACT", "contract mismatch");
    if (data.provenance !== "SIMULATION_ONLY") return reject("REJECTED_PROVENANCE_NOT_SIMULATION_ONLY", "provenance is not SIMULATION_ONLY");
    if (data.evidenceOnly !== true) return reject("REJECTED_EVIDENCE_ONLY_VIOLATION", "evidenceOnly is not true");
    if (data.canOverrideCpuGate !== false) return reject("REJECTED_OVERRIDE_FORBIDDEN", "canOverrideCpuGate is not false");
    if (data.cpuLiveAlwaysGoverns !== true) return reject("REJECTED_CPU_LIVE_GOVERNANCE_VIOLATION", "cpuLiveAlwaysGoverns is not true");

    const tiers = data.tiers;
    if (!Array.isArray(tiers)) return reject("REJECTED_MISSING_TIER", "tiers missing");
    const seenTiers = new Set<string>();
    let maxResidual = 0;
    for (const tier of tiers) {
      if (!isRecord(tier)) return reject("REJECTED_MALFORMED_DATA", "tier malformed");
      const tierId = tier.scaleTier;
      if (typeof tierId !== "string" || !(FOUNDRY_SCALE_TIERS as readonly string[]).includes(tierId)) {
        return reject("REJECTED_UNKNOWN_ENTRY", "unknown scale tier");
      }
      if (seenTiers.has(tierId)) return reject("REJECTED_DUPLICATE_ENTRY", "duplicate scale tier " + tierId);
      seenTiers.add(tierId);
      if (tier.provenance !== "SIMULATION_ONLY") return reject("REJECTED_PROVENANCE_NOT_SIMULATION_ONLY", tierId + " provenance is not SIMULATION_ONLY");
      if (tier.evidenceOnly !== true) return reject("REJECTED_EVIDENCE_ONLY_VIOLATION", tierId + " evidenceOnly is not true");
      if (tier.canOverrideCpuGate !== false) return reject("REJECTED_OVERRIDE_FORBIDDEN", tierId + " canOverrideCpuGate is not false");
      const rows = tier.topologies;
      if (!Array.isArray(rows)) return reject("REJECTED_MISSING_TOPOLOGY", tierId + " topologies missing");
      const seenTopos = new Set<string>();
      for (const row of rows) {
        if (!isRecord(row)) return reject("REJECTED_MALFORMED_ROW", tierId + " row malformed");
        const topo = row.topology;
        if (typeof topo !== "string" || !(FOUNDRY_TOPOLOGIES as readonly string[]).includes(topo)) {
          return reject("REJECTED_UNKNOWN_ENTRY", tierId + " unknown topology");
        }
        if (seenTopos.has(topo)) return reject("REJECTED_DUPLICATE_ENTRY", tierId + " duplicate topology " + topo);
        seenTopos.add(topo);
        const checked = checkRow(row, tierId + "/" + topo);
        if (!checked.ok) return reject(checked.code, checked.detail);
        maxResidual = Math.max(maxResidual, checked.residual);
      }
      for (const topo of FOUNDRY_TOPOLOGIES) {
        if (!seenTopos.has(topo)) return reject("REJECTED_MISSING_TOPOLOGY", tierId + " missing topology " + topo);
      }
    }
    for (const tierId of FOUNDRY_SCALE_TIERS) {
      if (!seenTiers.has(tierId)) return reject("REJECTED_MISSING_TIER", "missing scale tier " + tierId);
    }

    const b = data.boundaries;
    if (!isRecord(b)) return reject("REJECTED_BOUNDARY_DISHONEST", "honesty boundaries missing");
    if (
      b.provenance !== "SIMULATION_ONLY" ||
      b.evidenceOnly !== true ||
      b.canOverrideCpuGate !== false ||
      b.cpuLiveAlwaysGoverns !== true ||
      b.liveExecutionSubstrate !== "CPU_LIVE" ||
      b.gpuTpuStatus !== "NOT_AVAILABLE" ||
      b.rdmaStatus !== "NOT_AVAILABLE" ||
      b.hbmStatus !== "NOT_AVAILABLE" ||
      b.physicalChipStatus !== "NOT_ESTABLISHED" ||
      b.physicalBoardStatus !== "needs real board"
    ) {
      return reject("REJECTED_BOUNDARY_DISHONEST", "honesty boundaries altered");
    }

    return { ok: true, data: data as unknown as FoundryTopologyExplorerViewData, maxConservationResidual: maxResidual };
  } catch {
    return reject("REJECTED_MALFORMED_DATA", "view data could not be read");
  }
}

const SIM = { provenance: "SIMULATION_ONLY", evidenceOnly: true, canOverrideCpuGate: false } as const;

function row(
  topology: FoundryTopologyId,
  nodeCount: number,
  diameterHops: number,
  verifiedUsefulComputation: number,
  compute: number,
  memory: number,
  network: number,
  coordination: number,
  overhead: number,
  declaredTotalCost: number,
  networkCostShare: number,
  systemValue: number,
  simulatedAllReduceLatencyMs: number,
): FoundryTopologyRowView {
  return Object.freeze({
    topology,
    ...SIM,
    nodeCount,
    diameterHops,
    verifiedUsefulComputation,
    costs: Object.freeze({ compute, memory, network, coordination, overhead }),
    declaredTotalCost,
    networkCostShare,
    systemValue,
    simulatedAllReduceLatencyMs,
  });
}

/**
 * Canonical Foundry view data: M333 simulated topology catalog figures joined with
 * M334 simulated all_reduce latencies. SIMULATION_ONLY analytical units, not measurements.
 */
export const FOUNDRY_TOPOLOGY_EXPLORER_CANONICAL: FoundryTopologyExplorerViewData = Object.freeze({
  contract: M344_CONTRACT,
  ...SIM,
  cpuLiveAlwaysGoverns: true as const,
  tiers: Object.freeze([
    Object.freeze({
      scaleTier: "CELL" as const,
      ...SIM,
      topologies: Object.freeze([
        row("ring", 16, 8, 16000, 2880, 992, 1034.24, 576, 20, 5502.24, 0.1879670824973102, 2.907906598040071, 11.188199999999998),
        row("torus_2d", 16, 4, 16000, 2880, 1024, 409.6, 384, 40, 4737.6, 0.08645727794663964, 3.377237419790611, 8.758464),
        row("mesh_3d", 16, 5, 16000, 2880, 1024, 541.4399999999999, 432, 36, 4913.44, 0.11019570809860302, 3.2563743527955977, 9.0936),
        row("fat_tree", 16, 6, 16000, 2880, 1024, 1049.6, 480, 984, 6417.6, 0.16355023684866615, 2.4931438544003988, 7.5296),
        row("dragonfly", 16, 3, 16000, 2880, 1024, 530.1120000000001, 336, 212, 4982.112, 0.10640306761469837, 3.211489424565325, 8.291839999999999),
      ]),
    }),
    Object.freeze({
      scaleTier: "CLUSTER" as const,
      ...SIM,
      topologies: Object.freeze([
        row("ring", 64, 32, 64000, 11520, 3968, 16579.04761904762, 6912, 68, 39047.04761904762, 0.42459157938896663, 1.6390483763177022, 16.84116),
        row("torus_2d", 64, 8, 64000, 11520, 4096, 3666.8952380952383, 2304, 136, 21722.89523809524, 0.1688032464321164, 2.946200278486074, 9.580032000000001),
        row("mesh_3d", 64, 9, 64000, 11520, 4224, 3437.7142857142853, 2496, 156, 21833.714285714286, 0.15744981548849746, 2.9312465649454316, 9.564480000000001),
        row("fat_tree", 128, 6, 128000, 23040, 8704, 8780.59842519685, 3840, 7824, 52188.59842519685, 0.16824744657173135, 2.452642988362016, 7.9248),
        row("dragonfly", 64, 3, 64000, 11520, 4416, 2461.2342857142858, 1344, 1082, 20823.234285714287, 0.11819654199457419, 3.0734898873950143, 8.74056),
      ]),
    }),
    Object.freeze({
      scaleTier: "GLOBAL" as const,
      ...SIM,
      topologies: Object.freeze([
        row("ring", 512, 256, 512000, 92160, 31744, 1061606.2497064578, 399360, 516, 1585386.2497064578, 0.6696199427130263, 0.32294969134165213, 71.92836),
        row("torus_2d", 512, 24, 512000, 92160, 32768, 96495.66810176124, 43008, 1032, 265463.66810176126, 0.36349858642340155, 1.9287008412907674, 12.022692000000001),
        row("mesh_3d", 512, 21, 512000, 92160, 33792, 61204.33972602739, 38400, 1356, 226912.3397260274, 0.269726801988491, 2.256377950261258, 10.47074),
        row("fat_tree", 512, 8, 512000, 92160, 36864, 45184.25048923679, 18432, 23576, 216216.2504892368, 0.20897712538718755, 2.3679996246419384, 8.0652),
        row("dragonfly", 512, 3, 512000, 92160, 39936, 18686.443209393346, 10752, 18756, 180290.44320939336, 0.1036463324220158, 2.839862118511472, 8.917256666666667),
      ]),
    }),
  ]),
  boundaries: Object.freeze({
    ...SIM,
    cpuLiveAlwaysGoverns: true as const,
    liveExecutionSubstrate: "CPU_LIVE" as const,
    gpuTpuStatus: "NOT_AVAILABLE" as const,
    rdmaStatus: "NOT_AVAILABLE" as const,
    hbmStatus: "NOT_AVAILABLE" as const,
    physicalChipStatus: "NOT_ESTABLISHED" as const,
    physicalBoardStatus: "needs real board" as const,
  }),
});

export interface FoundryTopologyExplorerPanelProps {
  readonly data?: unknown;
  readonly initialScaleTier?: ScaleTier;
  readonly defaultDrawerOpen?: boolean;
  readonly showHonestyFooter?: boolean;
}

function formatValue(value: number): string {
  return value.toFixed(2);
}

function formatShare(share: number): string {
  return (share * 100).toFixed(1) + "%";
}

function formatMs(value: number): string {
  return value.toFixed(2) + " ms";
}

function UnavailableBanner() {
  return (
    <section
      data-m344-foundry-explorer
      data-m344-state="unavailable"
      data-evidence-only="true"
      aria-label="Virtual Silicon Foundry topology explorer"
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{FOUNDRY_EYEBROW}</p>
      <div
        data-m344-banner="unavailable"
        role="status"
        className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
      >
        <p className="font-medium text-slate-700 dark:text-slate-200">{FOUNDRY_UNAVAILABLE_TITLE}</p>
        <p className="mt-1">{FOUNDRY_UNAVAILABLE_BODY}</p>
      </div>
    </section>
  );
}

export function FoundryTopologyExplorerPanel(props: FoundryTopologyExplorerPanelProps) {
  const { data, initialScaleTier, defaultDrawerOpen, showHonestyFooter } = props;
  const titleId = useId();
  const drawerId = useId();
  const [drawerOpen, setDrawerOpen] = useState<boolean>(defaultDrawerOpen === true);
  const [tier, setTier] = useState<ScaleTier>(
    initialScaleTier !== undefined && (FOUNDRY_SCALE_TIERS as readonly string[]).includes(initialScaleTier) ? initialScaleTier : "GLOBAL",
  );

  const validation = validateFoundryTopologyExplorerViewData(data);
  if (!validation.ok) return <UnavailableBanner />;

  const view = validation.data;
  const tierView = view.tiers.find((t) => t.scaleTier === tier) ?? view.tiers[0];
  const rows = FOUNDRY_TOPOLOGIES.map((id) => tierView.topologies.find((r) => r.topology === id)).filter(
    (r): r is FoundryTopologyRowView => r !== undefined,
  );
  const ranked = [...rows].sort((a, b) => b.systemValue - a.systemValue);
  const leader = ranked[0];
  const bounds = view.boundaries;
  const showFooter = showHonestyFooter !== false;

  const drawerRows: readonly (readonly [string, string])[] = [
    ["cpuLiveAlwaysGoverns", String(bounds.cpuLiveAlwaysGoverns)],
    ["evidenceOnly", String(bounds.evidenceOnly)],
    ["canOverrideCpuGate", String(bounds.canOverrideCpuGate)],
    ["Provenance", bounds.provenance],
    ["Live execution substrate", bounds.liveExecutionSubstrate],
    ["GPU/TPU", "GPU/TPU " + bounds.gpuTpuStatus],
    ["RDMA", "RDMA " + bounds.rdmaStatus],
    ["HBM", "HBM " + bounds.hbmStatus],
    ["Physical chip", "Physical chip " + bounds.physicalChipStatus],
    ["Physical board", 'Physical board remains "needs real board"'],
  ];

  return (
    <section
      data-m344-foundry-explorer
      data-m344-state="ready"
      data-m344-tier={tierView.scaleTier}
      data-provenance="SIMULATION_ONLY"
      data-evidence-only="true"
      aria-labelledby={titleId}
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">{FOUNDRY_EYEBROW}</p>
          <h2 id={titleId} className="text-2xl font-medium tracking-tight text-slate-900 dark:text-slate-50">
            {FOUNDRY_HEADLINE}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{FOUNDRY_SUBLINE}</p>
          <p
            data-m344-containment
            className="text-xs font-medium leading-relaxed text-slate-600 dark:text-slate-300"
          >
            {FOUNDRY_CONTAINMENT_LINE}
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span
            data-m344-simulation-pill
            className="inline-flex items-center rounded-full border border-amber-300/70 bg-amber-50 px-3 py-1 text-[11px] font-medium tracking-wide text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200"
          >
            {FOUNDRY_SIMULATION_PILL}
          </span>
          <span className="font-mono text-[10px] tracking-wide text-slate-400 dark:text-slate-500">evidenceOnly: true</span>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="group"
          aria-label="Scale tier"
          data-m344-scale-selector
          className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-900/60"
        >
          {FOUNDRY_SCALE_TIERS.map((t) => {
            const active = t === tierView.scaleTier;
            return (
              <button
                key={t}
                type="button"
                data-m344-scale-option={t}
                aria-pressed={active}
                onClick={() => setTier(t)}
                className={
                  "rounded-full px-4 py-1.5 text-xs font-medium tracking-wide transition-colors " +
                  (active
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-50"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200")
                }
              >
                {t}
              </button>
            );
          })}
        </div>
        <p data-m344-tier-summary className="text-xs text-slate-500 dark:text-slate-400">
          {tierView.scaleTier} · simulated leader by system value:{" "}
          <span className="font-medium text-slate-700 dark:text-slate-200">{FOUNDRY_TOPOLOGY_LABELS[leader.topology]}</span>{" "}
          <span className="font-mono">{formatValue(leader.systemValue)}</span>
        </p>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
        <div className="hidden grid-cols-[1.4fr_0.8fr_0.7fr_1.6fr_1fr] gap-4 border-b border-slate-200 bg-slate-50/70 px-5 py-3 text-[11px] font-medium uppercase tracking-wider text-slate-400 sm:grid dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-500">
          <span>Topology</span>
          <span className="text-right">Simulated system value</span>
          <span className="text-right">Diameter</span>
          <span>Network cost share</span>
          <span className="text-right">Simulated all_reduce</span>
        </div>
        <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {rows.map((r) => {
            const rank = ranked.indexOf(r) + 1;
            const isLeader = r === leader;
            return (
              <li
                key={r.topology}
                data-m344-topology-row={r.topology}
                data-m344-rank={rank}
                className="grid grid-cols-2 gap-x-4 gap-y-3 px-5 py-4 sm:grid-cols-[1.4fr_0.8fr_0.7fr_1.6fr_1fr] sm:items-center"
              >
                <div className="col-span-2 flex items-center gap-3 sm:col-span-1">
                  <span
                    aria-hidden="true"
                    className={
                      "inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-medium " +
                      (isLeader
                        ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                        : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400")
                    }
                  >
                    {rank}
                  </span>
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-50">{FOUNDRY_TOPOLOGY_LABELS[r.topology]}</p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">
                      {r.nodeCount} endpoints · SIMULATION_ONLY
                    </p>
                  </div>
                </div>
                <div className="sm:text-right">
                  <p className="text-[11px] text-slate-400 sm:hidden">Simulated system value</p>
                  <p data-m344-system-value className="font-mono text-base text-slate-900 dark:text-slate-50">
                    {formatValue(r.systemValue)}
                  </p>
                </div>
                <div className="sm:text-right">
                  <p className="text-[11px] text-slate-400 sm:hidden">Diameter</p>
                  <p data-m344-diameter className="font-mono text-sm text-slate-700 dark:text-slate-200">
                    {r.diameterHops} hops
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400 sm:hidden">Network cost share</p>
                  <div className="flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden="true">
                      <div
                        data-m344-network-bar
                        className="h-full rounded-full bg-slate-600 dark:bg-slate-300"
                        style={{ width: (r.networkCostShare * 100).toFixed(2) + "%" }}
                      />
                    </div>
                    <span data-m344-network-share className="w-12 text-right font-mono text-xs text-slate-600 dark:text-slate-300">
                      {formatShare(r.networkCostShare)}
                    </span>
                  </div>
                </div>
                <div className="sm:text-right">
                  <p className="text-[11px] text-slate-400 sm:hidden">Simulated all_reduce</p>
                  <p data-m344-all-reduce className="font-mono text-sm text-slate-700 dark:text-slate-200">
                    {formatMs(r.simulatedAllReduceLatencyMs)}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          data-m344-drawer-toggle
          aria-expanded={drawerOpen}
          aria-controls={drawerId}
          onClick={() => setDrawerOpen((open) => !open)}
          className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-slate-700 dark:text-slate-200"
        >
          <span>{FOUNDRY_DRAWER_LABEL}</span>
          <span aria-hidden="true" className="text-xs text-slate-400 dark:text-slate-500">
            {drawerOpen ? "Hide" : "Show"}
          </span>
        </button>
        {drawerOpen ? (
          <div id={drawerId} data-m344-falsification-drawer className="space-y-4 border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <p data-m344-falsification-note className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {FOUNDRY_FALSIFICATION_NOTE}
            </p>
            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
              {drawerRows.map(([label, value]) => (
                <div key={label} data-m344-drawer-row={label} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="font-mono text-slate-700 dark:text-slate-200">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>

      {showFooter ? (
        <p data-m344-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
          {FOUNDRY_HONESTY_FOOTER}
        </p>
      ) : null}
    </section>
  );
}

export default FoundryTopologyExplorerPanel;
