"use client";

/**
 * M300 - Calm Visual 4D Tesseract & CELL -> CLUSTER -> GLOBAL Scale Explorer.
 * PR 13 of 20 in the M288-M307 sequential additive rollout (Pass 2: Premium Calm Compute Product UI/UX).
 *
 * A calm, architectural, self-contained "use client" surface that draws the landed M288 4D
 * hypercube (tesseract) as a minimal 2D SVG projection: an outer 3D cube and an inner 3D cube,
 * 16 vertices and 32 edges, with a scale switcher (Cell / Cluster / Global) and a four-axis
 * selector (Compute / Memory / Communication / Synchronization).
 *
 * Browser safety: this component imports only React. The M288 adjacency is reproduced here with
 * the same bit convention (axis 0 is the most significant bit of the vertex id) so the client
 * bundle never pulls in Node built-ins. The verification script cross-checks the reproduced
 * adjacency against the landed M288 module.
 *
 * Honesty: the drawing is SIMULATION_ONLY added evidence (evidenceOnly: true,
 * canOverrideCpuGate: false). It never overrides CPU_LIVE acceptance, and it makes no physical
 * chip, accelerator, or achieved-savings claim.
 */

import { useState } from "react";

export const M300_MILESTONE = "M300" as const;
export const M300_CONTRACT = "aethel.product-studio.multiscale-topology-view/1" as const;
export const M300_PR_POSITION = "PR 13 of 20" as const;

export const MULTISCALE_TOPOLOGY_VIEW_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const SIMULATION_EVIDENCE_BADGE = "SIMULATION_ONLY · Evidence Only" as const;
export const CPU_GATE_CLARITY_LINE = "Does not override CPU_LIVE acceptance" as const;
export const HIDDEN_EVIDENCE_NOTICE =
  "Virtual Silicon evidence hidden — CPU_LIVE gate operates independently" as const;

export const TOPOLOGY_VIEWBOX = "0 0 360 280" as const;
export const TOPOLOGY_VIEWBOX_WIDTH = 360 as const;
export const TOPOLOGY_VIEWBOX_HEIGHT = 280 as const;

export const TOPOLOGY_SCALE_TIERS = Object.freeze(["CELL", "CLUSTER", "GLOBAL"] as const);
export type TopologyScaleTier = (typeof TOPOLOGY_SCALE_TIERS)[number];

/** Same axis order and bit convention as landed M288 (axis 0 = most significant bit). */
export const TOPOLOGY_AXES = Object.freeze(["compute", "memory", "communication", "synchronization"] as const);
export type TopologyAxis = (typeof TOPOLOGY_AXES)[number];
export type TopologyAxisIndex = 0 | 1 | 2 | 3;
export type TopologyBit = 0 | 1;
export type TopologyCoords = readonly [TopologyBit, TopologyBit, TopologyBit, TopologyBit];

export const TOPOLOGY_AXIS_LABELS: Readonly<Record<TopologyAxis, string>> = Object.freeze({
  compute: "Compute",
  memory: "Memory",
  communication: "Communication",
  synchronization: "Synchronization",
});

export const TOPOLOGY_SCALE_LABELS: Readonly<Record<TopologyScaleTier, string>> = Object.freeze({
  CELL: "Cell",
  CLUSTER: "Cluster",
  GLOBAL: "Global",
});

export const VERTEX_COUNT = 16 as const;
export const EDGE_COUNT = 32 as const;
export const BISECTION_WIDTH = 8 as const;
export const CONSERVATION_TOLERANCE = 1e-9 as const;
export const DEFAULT_FOCAL_CELL_ID = 0 as const;

export interface ProjectedTesseractVertex {
  readonly id: number;
  readonly code: string;
  readonly coords: TopologyCoords;
  readonly x: number;
  readonly y: number;
  readonly shell: "outer" | "inner";
}

export interface ProjectedTesseractEdge {
  readonly id: string;
  readonly u: number;
  readonly v: number;
  readonly axis: TopologyAxis;
  readonly axisIndex: TopologyAxisIndex;
}

export interface TesseractProjection2D {
  readonly viewBox: typeof TOPOLOGY_VIEWBOX;
  readonly vertices: readonly ProjectedTesseractVertex[];
  readonly edges: readonly ProjectedTesseractEdge[];
}

export interface ScaleTierVertexGroup {
  readonly id: string;
  readonly label: string;
  readonly vertexIds: readonly number[];
}

export interface ScaleTierViewSummary {
  readonly scaleTier: TopologyScaleTier;
  readonly activeAxis: TopologyAxis;
  readonly description: string;
  readonly groups: readonly ScaleTierVertexGroup[];
  readonly groupCount: number;
  readonly bisectionEdgeIds: readonly string[];
  readonly bisectionWidth: number;
  readonly focalCellId: number | null;
  readonly conservationResidual: number | null;
  readonly conservationStatus: "EXACT_WITHIN_TOLERANCE" | "RESIDUAL_ABOVE_TOLERANCE" | "NOT_SUPPLIED";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly executionSubstrate: "SIMULATION_ONLY";
}

export interface TopologySelection {
  readonly scaleTier: TopologyScaleTier;
  readonly activeAxis: TopologyAxis;
}

export interface MultiscaleTopologyViewProps {
  readonly initialScaleTier?: TopologyScaleTier;
  readonly initialAxis?: TopologyAxis;
  readonly conservationResidual?: number;
  readonly balancedCongestionRatio?: number;
  readonly dimensionOrderedCongestionRatio?: number;
  readonly enabled?: boolean;
  readonly showHonestyFooter?: boolean;
  readonly onSelectionChange?: (next: TopologySelection) => void;
}

function axisBitMask(axisIndex: TopologyAxisIndex): number {
  return 1 << (3 - axisIndex);
}

function coordsOf(id: number): TopologyCoords {
  const bit = (i: number): TopologyBit => (((id >> (3 - i)) & 1) === 1 ? 1 : 0);
  return [bit(0), bit(1), bit(2), bit(3)];
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

const PROJECTION_CENTER_X = 180;
const PROJECTION_CENTER_Y = 140;
const OUTER_SHELL_SCALE = 96;
const INNER_SHELL_SCALE = 48;

/**
 * Deterministic 2D projection of the 4D hypercube: the first three axes form an oblique 3D cube,
 * and the fourth axis (synchronization) places each vertex on the outer or inner shell.
 */
export function projectTesseractVertices2D(): TesseractProjection2D {
  const vertices: ProjectedTesseractVertex[] = [];
  for (let id = 0; id < VERTEX_COUNT; id++) {
    const coords = coordsOf(id);
    const sx = coords[0] === 1 ? 1 : -1;
    const sy = coords[1] === 1 ? 1 : -1;
    const sz = coords[2] === 1 ? 1 : -1;
    const shell: "outer" | "inner" = coords[3] === 0 ? "outer" : "inner";
    const scale = shell === "outer" ? OUTER_SHELL_SCALE : INNER_SHELL_SCALE;
    const x = PROJECTION_CENTER_X + scale * (sx * 0.92 + sz * 0.46);
    const y = PROJECTION_CENTER_Y + scale * (sy * 0.78 - sz * 0.4);
    vertices.push({ id, code: "V" + coords.join(""), coords, x: round3(x), y: round3(y), shell });
  }

  const edges: ProjectedTesseractEdge[] = [];
  for (let u = 0; u < VERTEX_COUNT; u++) {
    for (let ai = 0; ai < 4; ai++) {
      const axisIndex = ai as TopologyAxisIndex;
      const v = u ^ axisBitMask(axisIndex);
      if (u < v) {
        const axis = TOPOLOGY_AXES[axisIndex];
        edges.push({
          id: "E-" + u.toString(2).padStart(4, "0") + "-" + v.toString(2).padStart(4, "0") + "-" + axis,
          u,
          v,
          axis,
          axisIndex,
        });
      }
    }
  }
  edges.sort((a, b) => a.u - b.u || a.v - b.v || a.axisIndex - b.axisIndex);

  return { viewBox: TOPOLOGY_VIEWBOX, vertices, edges };
}

function isScaleTier(value: string): value is TopologyScaleTier {
  return (TOPOLOGY_SCALE_TIERS as readonly string[]).includes(value);
}

function isAxis(value: string): value is TopologyAxis {
  return (TOPOLOGY_AXES as readonly string[]).includes(value);
}

function vertexIdsWhereBit(axisIndex: TopologyAxisIndex, bit: TopologyBit): number[] {
  const mask = axisBitMask(axisIndex);
  const ids: number[] = [];
  for (let id = 0; id < VERTEX_COUNT; id++) {
    if ((((id & mask) !== 0 ? 1 : 0) as TopologyBit) === bit) ids.push(id);
  }
  return ids;
}

/** Calm one-line summary of the active scale tier and axis cut. */
export function summarizeScaleTierView(
  scaleTier: TopologyScaleTier,
  activeAxis: TopologyAxis,
  conservationResidual?: number,
): ScaleTierViewSummary {
  if (!isScaleTier(scaleTier)) throw new RangeError("M300: unknown scale tier " + String(scaleTier));
  if (!isAxis(activeAxis)) throw new RangeError("M300: unknown axis " + String(activeAxis));

  const axisIndex = TOPOLOGY_AXES.indexOf(activeAxis) as TopologyAxisIndex;
  const projection = projectTesseractVertices2D();
  const axisEdges = projection.edges.filter((e) => e.axis === activeAxis);
  const axisLabel = TOPOLOGY_AXIS_LABELS[activeAxis].toLowerCase();

  let groups: ScaleTierVertexGroup[];
  let description: string;
  let bisectionEdgeIds: string[];
  let focalCellId: number | null = null;

  if (scaleTier === "CELL") {
    groups = Array.from({ length: VERTEX_COUNT }, (_, id) => ({
      id: "CELL-" + projection.vertices[id].code,
      label: "Cell " + projection.vertices[id].code,
      vertexIds: [id],
    }));
    focalCellId = DEFAULT_FOCAL_CELL_ID;
    bisectionEdgeIds = [];
    description =
      "Cell view: 16 individual cells, each one vertex of the virtual chip, with " +
      projection.vertices[focalCellId].code +
      " in focus.";
  } else if (scaleTier === "CLUSTER") {
    const low = vertexIdsWhereBit(axisIndex, 0);
    const high = vertexIdsWhereBit(axisIndex, 1);
    groups = [
      { id: "CLUSTER-" + activeAxis + "-0", label: "Cluster " + axisLabel + " = 0", vertexIds: low },
      { id: "CLUSTER-" + activeAxis + "-1", label: "Cluster " + axisLabel + " = 1", vertexIds: high },
    ];
    bisectionEdgeIds = axisEdges.map((e) => e.id);
    description =
      "Cluster view: two complementary 8-cell 3D subcubes split along the " +
      axisLabel +
      " axis and joined by 8 cross-edges.";
  } else {
    groups = [
      {
        id: "GLOBAL-4D",
        label: "Full 4D hypercube",
        vertexIds: Array.from({ length: VERTEX_COUNT }, (_, id) => id),
      },
    ];
    bisectionEdgeIds = axisEdges.map((e) => e.id);
    description =
      "Global view: the full 16-cell 4D hypercube, shown as one balanced whole with the " +
      axisLabel +
      " axis gently marked.";
  }

  let residual: number | null = null;
  let conservationStatus: ScaleTierViewSummary["conservationStatus"] = "NOT_SUPPLIED";
  if (typeof conservationResidual === "number" && Number.isFinite(conservationResidual)) {
    residual = Math.abs(conservationResidual);
    conservationStatus = residual <= CONSERVATION_TOLERANCE ? "EXACT_WITHIN_TOLERANCE" : "RESIDUAL_ABOVE_TOLERANCE";
  }

  return {
    scaleTier,
    activeAxis,
    description,
    groups,
    groupCount: groups.length,
    bisectionEdgeIds,
    bisectionWidth: axisEdges.length,
    focalCellId,
    conservationResidual: residual,
    conservationStatus,
    evidenceOnly: true,
    canOverrideCpuGate: false,
    executionSubstrate: "SIMULATION_ONLY",
  };
}

function formatRatio(value: number): string {
  return value.toFixed(4);
}

function routingNote(balanced?: number, dimensionOrdered?: number): string | null {
  const hasBalanced = typeof balanced === "number" && Number.isFinite(balanced);
  const hasOrdered = typeof dimensionOrdered === "number" && Number.isFinite(dimensionOrdered);
  if (!hasBalanced && !hasOrdered) return null;
  if (hasBalanced && hasOrdered) {
    return (
      "Simulated routing on antipodal traffic: balanced disjoint routing reaches a peak-to-mean congestion of " +
      formatRatio(balanced) +
      ", compared with " +
      formatRatio(dimensionOrdered) +
      " for dimension-ordered routing. Simulated evidence only."
    );
  }
  if (hasBalanced) {
    return "Simulated routing: balanced disjoint routing peak-to-mean congestion " + formatRatio(balanced) + ". Simulated evidence only.";
  }
  return (
    "Simulated routing: dimension-ordered routing peak-to-mean congestion " +
    formatRatio(dimensionOrdered as number) +
    ". Simulated evidence only."
  );
}

const ACCENT = "#4f7cac";
const ACCENT_SOFT = "#9db8d2";

function HonestyFooter({ show }: { readonly show: boolean }) {
  if (!show) return null;
  return (
    <p data-m300-honesty-footer className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
      {MULTISCALE_TOPOLOGY_VIEW_HONESTY_FOOTER}
    </p>
  );
}

const SEGMENT_BASE =
  "rounded-full px-4 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400";

export function MultiscaleTopologyView(props: MultiscaleTopologyViewProps) {
  const {
    initialScaleTier = "CLUSTER",
    initialAxis = "synchronization",
    conservationResidual,
    balancedCongestionRatio,
    dimensionOrderedCongestionRatio,
    enabled = true,
    showHonestyFooter = true,
    onSelectionChange,
  } = props;

  const [scaleTier, setScaleTier] = useState<TopologyScaleTier>(isScaleTier(initialScaleTier) ? initialScaleTier : "CLUSTER");
  const [activeAxis, setActiveAxis] = useState<TopologyAxis>(isAxis(initialAxis) ? initialAxis : "synchronization");

  const showFooter = showHonestyFooter !== false;

  if (enabled === false) {
    return (
      <section
        data-m300-multiscale-topology-view
        data-m300-state="hidden"
        aria-label="Multiscale virtual chip topology"
        className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-950"
      >
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-medium tracking-tight text-slate-800 dark:text-slate-100">Multiscale Virtual Chip Topology</h2>
        </header>
        <p
          role="status"
          data-m300-hidden-notice
          className="rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300"
        >
          {HIDDEN_EVIDENCE_NOTICE}. Virtual Silicon evidence is optional and stays hidden while CPU_LIVE runs independently.
        </p>
        <HonestyFooter show={showFooter} />
      </section>
    );
  }

  const projection = projectTesseractVertices2D();
  const summary = summarizeScaleTierView(scaleTier, activeAxis, conservationResidual);
  const byId = new Map(projection.vertices.map((v) => [v.id, v]));
  const bisection = new Set(summary.bisectionEdgeIds);
  const note = routingNote(balancedCongestionRatio, dimensionOrderedCongestionRatio);

  const selectScale = (next: TopologyScaleTier) => {
    setScaleTier(next);
    onSelectionChange?.({ scaleTier: next, activeAxis });
  };
  const selectAxis = (next: TopologyAxis) => {
    setActiveAxis(next);
    onSelectionChange?.({ scaleTier, activeAxis: next });
  };

  const lowCluster = scaleTier === "CLUSTER" ? new Set(summary.groups[0]?.vertexIds ?? []) : null;

  const conservationLabel =
    summary.conservationStatus === "RESIDUAL_ABOVE_TOLERANCE"
      ? "Residual " + (summary.conservationResidual ?? 0).toExponential(2)
      : "Exact · ≤ 1e-9";

  const ariaLabel =
    "Four-dimensional hypercube projection with 16 vertices and 32 edges. " +
    summary.description +
    " SIMULATION_ONLY evidence only.";

  return (
    <section
      data-m300-multiscale-topology-view
      data-m300-state="visible"
      data-m300-scale-tier={scaleTier}
      data-m300-active-axis={activeAxis}
      data-evidence-only="true"
      data-can-override-cpu-gate="false"
      aria-label="Multiscale virtual chip topology"
      className="space-y-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 dark:border-slate-800 dark:bg-slate-950"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <h2 className="text-xl font-medium tracking-tight text-slate-800 dark:text-slate-100">Multiscale Virtual Chip Topology</h2>
          <p className="max-w-xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">{summary.description}</p>
        </div>
        <span
          data-m300-evidence-pill
          className="inline-flex items-center rounded-full border border-slate-200 px-3 py-1 text-[11px] font-medium tracking-wide text-slate-500 dark:border-slate-700 dark:text-slate-400"
        >
          {SIMULATION_EVIDENCE_BADGE}
        </span>
      </header>

      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <div role="group" aria-label="Scale tier" data-m300-scale-control className="inline-flex rounded-full border border-slate-200 p-1 dark:border-slate-800">
          {TOPOLOGY_SCALE_TIERS.map((tier) => {
            const active = tier === scaleTier;
            return (
              <button
                key={tier}
                type="button"
                aria-pressed={active}
                data-m300-scale-option={tier}
                onClick={() => selectScale(tier)}
                className={
                  SEGMENT_BASE +
                  (active
                    ? " bg-slate-800 text-white dark:bg-slate-100 dark:text-slate-900"
                    : " text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100")
                }
              >
                {TOPOLOGY_SCALE_LABELS[tier]}
              </button>
            );
          })}
        </div>
        <div role="group" aria-label="Axis cut" data-m300-axis-control className="flex flex-wrap gap-2">
          {TOPOLOGY_AXES.map((axis) => {
            const active = axis === activeAxis;
            return (
              <button
                key={axis}
                type="button"
                aria-pressed={active}
                data-m300-axis-option={axis}
                onClick={() => selectAxis(axis)}
                className={
                  "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 " +
                  (active
                    ? "border-transparent text-white"
                    : "border-slate-200 text-slate-500 hover:text-slate-800 dark:border-slate-800 dark:text-slate-400 dark:hover:text-slate-100")
                }
                style={active ? { backgroundColor: ACCENT } : undefined}
              >
                {TOPOLOGY_AXIS_LABELS[axis]}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_220px] lg:items-center">
        <svg
          viewBox={TOPOLOGY_VIEWBOX}
          role="img"
          aria-label={ariaLabel}
          data-m300-topology-svg
          className="h-auto w-full max-w-2xl"
        >
          <g data-m300-edges>
            {projection.edges.map((edge) => {
              const a = byId.get(edge.u);
              const b = byId.get(edge.v);
              if (!a || !b) return null;
              const highlighted = bisection.has(edge.id);
              let stroke = "#cbd5e1";
              let strokeWidth = 1;
              let opacity = 1;
              if (scaleTier === "CELL") {
                stroke = "#e2e8f0";
                opacity = 0.9;
              } else if (scaleTier === "CLUSTER") {
                if (highlighted) {
                  stroke = ACCENT;
                  strokeWidth = 2;
                } else {
                  stroke = "#cbd5e1";
                }
              } else if (highlighted) {
                stroke = ACCENT_SOFT;
                strokeWidth = 1.5;
              }
              return (
                <line
                  key={edge.id}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  opacity={opacity}
                  data-m300-edge={edge.id}
                  data-m300-edge-axis={edge.axis}
                  data-m300-edge-highlight={highlighted ? "true" : "false"}
                />
              );
            })}
          </g>
          <g data-m300-vertices>
            {projection.vertices.map((vertex) => {
              const focal = summary.focalCellId === vertex.id;
              let fill = "#ffffff";
              let stroke = "#475569";
              let radius = vertex.shell === "outer" ? 5 : 4;
              if (scaleTier === "CELL") {
                fill = focal ? ACCENT : "#ffffff";
                stroke = focal ? ACCENT : "#64748b";
                radius = focal ? 7 : 4.5;
              } else if (scaleTier === "CLUSTER" && lowCluster) {
                fill = lowCluster.has(vertex.id) ? "#f8fafc" : "#e2e8f0";
                stroke = "#475569";
              } else if (scaleTier === "GLOBAL") {
                fill = "#f1f5f9";
                stroke = "#334155";
              }
              return (
                <circle
                  key={vertex.id}
                  cx={vertex.x}
                  cy={vertex.y}
                  r={radius}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={focal ? 2 : 1.25}
                  data-m300-vertex={vertex.id}
                  data-m300-vertex-code={vertex.code}
                  data-m300-vertex-shell={vertex.shell}
                  data-m300-vertex-focal={focal ? "true" : "false"}
                />
              );
            })}
          </g>
        </svg>

        <ul data-m300-legend className="space-y-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          <li className="flex items-start gap-2">
            <span aria-hidden="true" className="mt-1 inline-block h-2.5 w-2.5 rounded-full border border-slate-600 bg-white" />
            <span>Each circle is one of 16 virtual cells.</span>
          </li>
          <li className="flex items-start gap-2">
            <span aria-hidden="true" className="mt-1 inline-block h-2.5 w-2.5 rounded-full border border-slate-400 bg-slate-100" />
            <span>The larger outline is the outer cube; the smaller one inside is the inner cube.</span>
          </li>
          <li className="flex items-start gap-2">
            <span aria-hidden="true" className="mt-1.5 inline-block h-0.5 w-4 rounded" style={{ backgroundColor: ACCENT }} />
            <span>
              {scaleTier === "CELL"
                ? "The accent circle marks the cell in focus."
                : scaleTier === "CLUSTER"
                  ? "Accent lines are the 8 cross-edges along the " + TOPOLOGY_AXIS_LABELS[activeAxis].toLowerCase() + " axis."
                  : "Soft accent lines gently mark the " + TOPOLOGY_AXIS_LABELS[activeAxis].toLowerCase() + " axis."}
            </span>
          </li>
        </ul>
      </div>

      <dl data-m300-metric-strip className="grid gap-4 sm:grid-cols-3">
        <div data-m300-metric="vertices" className="rounded-2xl border border-slate-200 px-5 py-4 dark:border-slate-800">
          <dt className="text-[11px] uppercase tracking-wide text-slate-400">Vertices</dt>
          <dd className="mt-1 text-2xl font-light tracking-tight text-slate-800 dark:text-slate-100">16</dd>
        </div>
        <div data-m300-metric="bisection-width" className="rounded-2xl border border-slate-200 px-5 py-4 dark:border-slate-800">
          <dt className="text-[11px] uppercase tracking-wide text-slate-400">Bisection Width</dt>
          <dd className="mt-1 text-2xl font-light tracking-tight text-slate-800 dark:text-slate-100">
            8 <span className="text-sm font-normal text-slate-400">edges</span>
          </dd>
        </div>
        <div data-m300-metric="cost-conservation" className="rounded-2xl border border-slate-200 px-5 py-4 dark:border-slate-800">
          <dt className="text-[11px] uppercase tracking-wide text-slate-400">Cost Conservation</dt>
          <dd className="mt-1 text-2xl font-light tracking-tight text-slate-800 dark:text-slate-100">{conservationLabel}</dd>
        </div>
      </dl>

      {note ? (
        <p data-m300-routing-note className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {note}
        </p>
      ) : null}

      <p data-m300-cpu-clarity className="text-xs text-slate-500 dark:text-slate-400">
        {CPU_GATE_CLARITY_LINE}. This drawing is optional simulated evidence added beside the customer pipeline.
      </p>

      <HonestyFooter show={showFooter} />
    </section>
  );
}

export default MultiscaleTopologyView;
