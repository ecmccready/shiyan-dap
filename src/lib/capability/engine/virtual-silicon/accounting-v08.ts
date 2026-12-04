/**
 * Virtual Silicon V0.8 multiscale ledger.
 * Costs stay split by level and by message type. The total is their sum.
 * This module does not modify V0.7 and does not write Level 4.
 */
import { MODULUS } from "./cell";
import {
  AGGREGATE_EDGE_OPS,
  AGGREGATE_OUTCOME_OPS,
  AGGREGATE_PORT_OPS,
  EDGE_COUNT,
  PORT_COUNT,
  type ResidueHex,
  type ResidueQuad,
  type UnitAccounting,
} from "./tetrahedral-unit-v07";

export const LEVELS = [0, 1, 2] as const;
export type LedgerLevel = (typeof LEVELS)[number];

export const MESSAGE_TYPES = [
  "cell-compute",
  "feature-crossing",
  "publish",
  "parent-read",
  "route",
  "aggregate",
  "probe",
  "verify",
] as const;
export type MessageType = (typeof MESSAGE_TYPES)[number];

export function blankAccounting(): UnitAccounting {
  return {
    vertexOps: 0,
    faceOps: 0,
    outcomeOps: 0,
    localCommunicationOps: 0,
    routeOps: 0,
    directedMessages: 0,
    featureCrossingOps: 0,
    featureCrossings: 0,
    publishOps: 0,
    publishCrossings: 0,
    parentReadOps: 0,
    parentReads: 0,
    aggregationOps: 0,
    aggregations: 0,
    acceptedResidues: 0,
    probeOps: 0,
    verifyOps: 0,
    scpStubOps: 0,
  };
}

export function addAccounting(left: UnitAccounting, right: UnitAccounting): UnitAccounting {
  return {
    vertexOps: left.vertexOps + right.vertexOps,
    faceOps: left.faceOps + right.faceOps,
    outcomeOps: left.outcomeOps + right.outcomeOps,
    localCommunicationOps: left.localCommunicationOps + right.localCommunicationOps,
    routeOps: left.routeOps + right.routeOps,
    directedMessages: left.directedMessages + right.directedMessages,
    featureCrossingOps: left.featureCrossingOps + right.featureCrossingOps,
    featureCrossings: left.featureCrossings + right.featureCrossings,
    publishOps: left.publishOps + right.publishOps,
    publishCrossings: left.publishCrossings + right.publishCrossings,
    parentReadOps: left.parentReadOps + right.parentReadOps,
    parentReads: left.parentReads + right.parentReads,
    aggregationOps: left.aggregationOps + right.aggregationOps,
    aggregations: left.aggregations + right.aggregations,
    acceptedResidues: left.acceptedResidues + right.acceptedResidues,
    probeOps: left.probeOps + right.probeOps,
    verifyOps: left.verifyOps + right.verifyOps,
    scpStubOps: left.scpStubOps + right.scpStubOps,
  };
}

export function subtractAccounting(total: UnitAccounting, part: UnitAccounting): UnitAccounting {
  const keys = Object.keys(blankAccounting()) as (keyof UnitAccounting)[];
  const out: { -readonly [Key in keyof UnitAccounting]: number } = { ...blankAccounting() };
  for (const key of keys) {
    const value = total[key] - part[key];
    if (!Number.isInteger(value) || value < 0) throw new Error(`level ledger went negative on ${key}`);
    out[key] = value;
  }
  return out;
}

export type AggregateSources = {
  readonly ports: readonly number[];
  readonly edgePairs: readonly (readonly [number, number])[];
};

export type AggregateResult = {
  readonly ports: ResidueQuad;
  readonly edges: ResidueHex;
  readonly outcome: number;
  readonly ops: number;
  readonly aggregations: number;
};

function assertResidue(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0 || value >= MODULUS) throw new Error(`${label} is outside 0..65535`);
}

/** Same port, edge, and outcome ledger the V0.7 Level 1 parent uses. Both arms call this for a scale crossing. */
export function aggregateCommitted(sources: AggregateSources, trace: string[], prefix: string): AggregateResult {
  if (sources.ports.length !== PORT_COUNT) throw new Error("aggregation expects four port sources");
  if (sources.edgePairs.length !== EDGE_COUNT) throw new Error("aggregation expects six edge pairs");
  let ops = 0;
  const ports: number[] = [];
  sources.ports.forEach((source, index) => {
    const read = source;
    ops += 1;
    const masked = read & (MODULUS - 1);
    ops += 1;
    ports.push(masked);
    ops += 1;
    trace.push(`${prefix}-port-${index}`);
  });
  const edges: number[] = [];
  sources.edgePairs.forEach((pair, index) => {
    const left = pair[0];
    ops += 1;
    const right = pair[1];
    ops += 1;
    const sum = left + right;
    ops += 1;
    const masked = sum & (MODULUS - 1);
    ops += 1;
    edges.push(masked);
    ops += 1;
    trace.push(`${prefix}-edge-${index}`);
  });
  let outcome = 0;
  ops += 1;
  for (const port of ports) {
    outcome = (outcome + port) & (MODULUS - 1);
    ops += 2;
  }
  for (const edge of edges) {
    outcome = (outcome + edge) & (MODULUS - 1);
    ops += 2;
  }
  trace.push(`${prefix}-outcome`);
  const expected = PORT_COUNT * AGGREGATE_PORT_OPS + EDGE_COUNT * AGGREGATE_EDGE_OPS + AGGREGATE_OUTCOME_OPS;
  if (ops !== expected || ports.length !== 4 || edges.length !== 6) throw new Error("aggregation ledger drifted");
  for (const value of [...ports, ...edges, outcome]) assertResidue(value, "aggregated word");
  return {
    ports: [ports[0]!, ports[1]!, ports[2]!, ports[3]!],
    edges: [edges[0]!, edges[1]!, edges[2]!, edges[3]!, edges[4]!, edges[5]!],
    outcome,
    ops,
    aggregations: PORT_COUNT + EDGE_COUNT + 1,
  };
}

export type MessageRow = {
  readonly type: MessageType;
  readonly level: LedgerLevel;
  readonly count: number;
  readonly ops: number;
};

export function messageRows(
  level: LedgerLevel,
  costs: UnitAccounting,
  counts: { readonly cells: number; readonly probes: number; readonly verifies: number },
): readonly MessageRow[] {
  return [
    {
      type: "cell-compute",
      level,
      count: counts.cells,
      ops: costs.vertexOps + costs.faceOps + costs.outcomeOps + costs.localCommunicationOps + costs.scpStubOps,
    },
    { type: "feature-crossing", level, count: costs.featureCrossings, ops: costs.featureCrossingOps },
    { type: "publish", level, count: costs.publishCrossings, ops: costs.publishOps },
    { type: "parent-read", level, count: costs.parentReads, ops: costs.parentReadOps },
    { type: "route", level, count: costs.directedMessages, ops: costs.routeOps },
    { type: "aggregate", level, count: costs.aggregations, ops: costs.aggregationOps },
    { type: "probe", level, count: counts.probes, ops: costs.probeOps },
    { type: "verify", level, count: counts.verifies, ops: costs.verifyOps },
  ];
}

export function rowsOps(rows: readonly MessageRow[]): number {
  return rows.reduce((sum, row) => sum + row.ops, 0);
}
