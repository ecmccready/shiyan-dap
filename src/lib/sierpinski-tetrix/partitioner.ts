/**
 * aethel.tetrix-fabric/1 — Deterministic recursive base-4 partitioning, shortest-path relational
 * halo routing, canonical aggregation, and the 4-regime tetrix benchmark suite (D = 256).
 *
 * Chips are addressed by base-4 vertex addresses (v_1..v_d); chip id = base-4 value of its address.
 * The D-space is split into 4 contiguous blocks per address digit, so chip c owns block c.
 * With D = 256 every chip at d = 3 (64 chips) owns exactly 4 elements.
 *
 * Pure TypeScript, zero Node-only imports, zero DB writes, zero API routes.
 */
import { hashOf } from "../aethel-v1/sha256";
import type {
  Scp4dDecisionOutput,
  Scp4dFanoutRule,
  Scp4dInputBeat,
} from "../software-models/scp4d-processor";
import { createMulberry32 } from "../scp4d-hw-proof/differential";
import type { Scp4dFanConfig, Scp4dProgram, Scp4dStreamBeat } from "../scp4d-hw-proof/oracle";
import type {
  ChipShardExecutionReport,
  ChipShardProgram,
  ChipShardRange,
  Scp4dEngineKind,
} from "../tetrahedral-fabric";
import {
  addressOfChip,
  deepFreeze,
  type TetrixArchitecture,
  type TetrixDepth,
  type TetrixTopology,
} from "./topology";

export type TetrixRegimeKey = "sparse" | "medium" | "dense" | "relational";

export const ALL_TETRIX_REGIMES: readonly TetrixRegimeKey[] = Object.freeze([
  "sparse",
  "medium",
  "dense",
  "relational",
]);

export interface TetrixWorkloadSpec {
  readonly id: string;
  readonly regime: TetrixRegimeKey;
  readonly label: string;
  readonly description: string;
  readonly seed: number;
  readonly cfgD: number;
  readonly frames: number;
  readonly expectedChurnFraction: number;
  readonly threshold: number;
  readonly modeRelations: boolean;
  readonly fanoutRules: readonly Scp4dFanoutRule[];
  readonly beats: readonly Scp4dInputBeat[];
}

export interface TetrixHaloMessage {
  readonly frameIndex: number;
  readonly srcChip: number;
  readonly dstChip: number;
  readonly globalSrc: number;
  readonly globalTgt: number;
  readonly hops: number;
  readonly path: readonly number[];
  readonly hubsOnPath: number;
  readonly crossesTopBisection: boolean;
}

export interface TetrixShardDescriptor {
  readonly chipId: number;
  readonly base4Address: readonly number[];
  readonly range: ChipShardRange;
}

export interface TetrixPartitionPlan {
  readonly workloadId: string;
  readonly engine: Scp4dEngineKind;
  readonly architecture: TetrixArchitecture;
  readonly depth: TetrixDepth;
  readonly chipCount: number;
  readonly cfgD: number;
  readonly frameCount: number;
  readonly shards: readonly TetrixShardDescriptor[];
  readonly shardRanges: readonly ChipShardRange[];
  readonly shardPrograms: readonly ChipShardProgram[];
  readonly haloMessages: readonly TetrixHaloMessage[];
  readonly dispatchBeatCount: number;
  readonly minShardD: number;
  readonly maxShardD: number;
  readonly emptyShardCount: number;
  readonly planSha256: string;
}

export interface TetrixAggregatedOutput {
  readonly decisions: readonly Scp4dDecisionOutput[];
  readonly frameCount: number;
  readonly totalEmissions: number;
  readonly aggregatedDecisionsSha256: string;
}

/** Recursive base-4 partition of [0, cfgD) into 4^depth contiguous blocks. */
export function computeTetrixShardRanges(cfgD: number, depth: TetrixDepth): readonly ChipShardRange[] {
  const chipCount = 4 ** depth;
  const ranges: ChipShardRange[] = [];
  const base = Math.floor(cfgD / chipCount);
  const rem = cfgD % chipCount;
  let cursor = 0;
  for (let chipId = 0; chipId < chipCount; chipId += 1) {
    const shardD = base + (chipId < rem ? 1 : 0);
    ranges.push({ chipId, startElem: cursor, endElem: cursor + shardD, shardD });
    cursor += shardD;
  }
  return deepFreeze(ranges);
}

export function findOwnerChip(elem: number, ranges: readonly ChipShardRange[]): number {
  let lo = 0;
  let hi = ranges.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const r = ranges[mid];
    if (elem < r.startElem) hi = mid - 1;
    else if (elem >= r.endElem) lo = mid + 1;
    else return r.chipId;
  }
  return -1;
}

function adjacency(topology: TetrixTopology): number[][] {
  const n = topology.properties.nodeCount;
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const l of topology.links) {
    adj[l.from].push(l.to);
    adj[l.to].push(l.from);
  }
  for (const list of adj) list.sort((a, b) => a - b);
  return adj;
}

/** Deterministic shortest path (BFS, neighbours visited in ascending node id). */
export function shortestPath(adj: readonly (readonly number[])[], from: number, to: number): number[] {
  if (from === to) return [from];
  const prev = new Array<number>(adj.length).fill(-1);
  const seen = new Array<boolean>(adj.length).fill(false);
  seen[from] = true;
  const queue: number[] = [from];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head];
    head += 1;
    for (const nb of adj[cur]) {
      if (seen[nb]) continue;
      seen[nb] = true;
      prev[nb] = cur;
      if (nb === to) {
        const path: number[] = [to];
        let p = cur;
        while (p !== from) {
          path.push(p);
          p = prev[p];
        }
        path.push(from);
        return path.reverse();
      }
      queue.push(nb);
    }
  }
  return [];
}

export function buildAdjacency(topology: TetrixTopology): number[][] {
  return adjacency(topology);
}

function splitFrames(beats: readonly Scp4dInputBeat[]): Scp4dInputBeat[][] {
  const frames: Scp4dInputBeat[][] = [];
  let current: Scp4dInputBeat[] = [];
  for (const beat of beats) {
    current.push(beat);
    if (beat.eof) {
      frames.push(current);
      current = [];
    }
  }
  if (current.length > 0) frames.push(current);
  return frames;
}

function topSide(chip: number, depth: number): number {
  if (depth === 0) return 0;
  const first = addressOfChip(chip, depth)[0];
  return first === 0 || first === 1 ? 0 : 1;
}

export function partitionTetrixWorkload(
  workload: TetrixWorkloadSpec,
  engine: Scp4dEngineKind,
  topology: TetrixTopology
): TetrixPartitionPlan {
  const { depth, architecture } = topology;
  const chipCount = topology.properties.chipCount;
  const shardRanges = computeTetrixShardRanges(workload.cfgD, depth);
  const adj = adjacency(topology);

  const fanoutBySrc = new Map<number, readonly number[]>();
  const localFanout: Scp4dFanoutRule[][] = Array.from({ length: chipCount }, () => []);
  for (const rule of workload.fanoutRules) {
    fanoutBySrc.set(rule.src, rule.targets);
    const srcChip = findOwnerChip(rule.src, shardRanges);
    if (srcChip < 0) continue;
    const localTargets = rule.targets
      .filter((t) => findOwnerChip(t, shardRanges) === srcChip)
      .map((t) => t - shardRanges[srcChip].startElem);
    if (localTargets.length > 0) {
      localFanout[srcChip].push({ src: rule.src - shardRanges[srcChip].startElem, targets: localTargets });
    }
  }

  const frames = splitFrames(workload.beats);
  const localBeats: Scp4dInputBeat[][] = Array.from({ length: chipCount }, () => []);
  const haloMessages: TetrixHaloMessage[] = [];
  const currentCode = new Int32Array(workload.cfgD);
  const pathCache = new Map<string, number[]>();
  let dispatchBeatCount = 0;

  for (let f = 0; f < frames.length; f += 1) {
    const isFinal = f === frames.length - 1;
    const perChip: Scp4dInputBeat[][] = Array.from({ length: chipCount }, () => []);
    const touched = new Set<number>();
    for (const beat of frames[f]) {
      const owner = findOwnerChip(beat.elem, shardRanges);
      if (owner < 0) continue;
      const range = shardRanges[owner];
      if (beat.event) {
        currentCode[beat.elem] = beat.code | 0;
        touched.add(beat.elem);
      }
      perChip[owner].push({
        elem: beat.elem - range.startElem,
        code: beat.code | 0,
        event: beat.event,
        eof: false,
        last: false,
      });
      dispatchBeatCount += 1;

      if (workload.modeRelations && beat.event) {
        const targets = fanoutBySrc.get(beat.elem);
        if (!targets) continue;
        for (const tgt of targets) {
          const tgtOwner = findOwnerChip(tgt, shardRanges);
          if (tgtOwner < 0 || tgtOwner === owner) continue;
          const key = `${owner}>${tgtOwner}`;
          let path = pathCache.get(key);
          if (!path) {
            path = shortestPath(adj, owner, tgtOwner);
            pathCache.set(key, path);
          }
          const localTgt = tgt - shardRanges[tgtOwner].startElem;
          haloMessages.push({
            frameIndex: f,
            srcChip: owner,
            dstChip: tgtOwner,
            globalSrc: beat.elem,
            globalTgt: tgt,
            hops: path.length - 1,
            path,
            hubsOnPath: path.filter((n) => n >= chipCount).length,
            crossesTopBisection: topSide(owner, depth) !== topSide(tgtOwner, depth),
          });
          if (engine === "EDE" && !touched.has(tgt)) {
            touched.add(tgt);
            perChip[tgtOwner].push({
              elem: localTgt,
              code: currentCode[tgt] | 0,
              event: true,
              eof: false,
              last: false,
            });
          }
        }
      }
    }
    for (let c = 0; c < chipCount; c += 1) {
      const fb = perChip[c];
      if (fb.length === 0) {
        localBeats[c].push({ elem: 0, code: 0, event: false, eof: true, last: isFinal });
      } else {
        fb.forEach((b, i) => {
          const lastInFrame = i === fb.length - 1;
          localBeats[c].push({ ...b, eof: lastInFrame, last: isFinal && lastInFrame });
        });
      }
    }
  }

  const shardPrograms: ChipShardProgram[] = shardRanges.map((shardRange) => ({
    programId: workload.id,
    engine,
    shardRange,
    threshold: workload.threshold,
    modeRelations: workload.modeRelations,
    localFanoutRules: localFanout[shardRange.chipId],
    localBeats: localBeats[shardRange.chipId],
  }));

  const shards: TetrixShardDescriptor[] = shardRanges.map((range) => ({
    chipId: range.chipId,
    base4Address: addressOfChip(range.chipId, depth),
    range,
  }));
  const shardDs = shardRanges.map((r) => r.shardD);

  const core = {
    workloadId: workload.id,
    engine,
    architecture,
    depth,
    chipCount,
    cfgD: workload.cfgD,
    frameCount: frames.length,
    shards,
    shardRanges,
    shardPrograms,
    haloMessages,
    dispatchBeatCount,
    minShardD: Math.min(...shardDs),
    maxShardD: Math.max(...shardDs),
    emptyShardCount: shardDs.filter((x) => x === 0).length,
  };
  return deepFreeze({ ...core, planSha256: hashOf(core) });
}

export function aggregateTetrixDecisions(
  reports: readonly ChipShardExecutionReport[],
  frameCount: number
): TetrixAggregatedOutput {
  const out: Scp4dDecisionOutput[] = [];
  for (const r of reports) {
    for (const d of r.decisions) {
      out.push({ frameIndex: d.frameIndex, elem: r.shardRange.startElem + d.elem, decision: d.decision });
    }
  }
  out.sort((a, b) => (a.frameIndex !== b.frameIndex ? a.frameIndex - b.frameIndex : a.elem - b.elem));
  return deepFreeze({
    decisions: out,
    frameCount,
    totalEmissions: out.length,
    aggregatedDecisionsSha256: hashOf(out),
  });
}

export function toTetrixOracleProgram(workload: TetrixWorkloadSpec): Scp4dProgram {
  const fanConfigs: Scp4dFanConfig[] = workload.fanoutRules.map((rule) => {
    const targets = [0, 0, 0, 0];
    let validMask = 0;
    for (let i = 0; i < Math.min(4, rule.targets.length); i += 1) {
      targets[i] = rule.targets[i];
      validMask |= 1 << i;
    }
    return { src: rule.src, targets, validMask };
  });
  const beats: Scp4dStreamBeat[] = workload.beats.map((b) => ({
    elem: b.elem,
    code: b.code,
    isEvent: b.event,
    isEof: b.eof,
    isLast: b.last,
  }));
  return deepFreeze({
    id: workload.id,
    category: `sierpinski_tetrix_${workload.regime}`,
    description: workload.description,
    addrW: 8,
    fan: 4,
    cfgD: workload.cfgD,
    threshold: workload.threshold,
    modeRelations: workload.modeRelations,
    fanConfigs,
    beats,
  });
}

const TETRIX_D = 256;
const TETRIX_FRAMES = 8;

function pushFrame(
  beats: Scp4dInputBeat[],
  elems: readonly number[],
  codeOf: (i: number) => number,
  isFinalFrame: boolean
): void {
  elems.forEach((elem, i) => {
    beats.push({
      elem,
      code: codeOf(i),
      event: true,
      eof: i === elems.length - 1,
      last: isFinalFrame && i === elems.length - 1,
    });
  });
}

/** 4-regime suite at D = 256 (full aethel.scp4d-sw/1 depth), 8 frames, same churn fractions as aethel.tetra-fabric/1. */
export function buildTetrixFourRegimeSuite(): readonly TetrixWorkloadSpec[] {
  const specs: TetrixWorkloadSpec[] = [];
  const cfgD = TETRIX_D;
  const frames = TETRIX_FRAMES;

  {
    const seed = 9101;
    const k = 16;
    const beats: Scp4dInputBeat[] = [];
    for (let f = 0; f < frames; f += 1) {
      const elems = Array.from({ length: k }, (_, i) => (f * 29 + i * 53) % cfgD);
      pushFrame(beats, elems, (i) => ((f + i) % 2 === 0 ? 50 : -50), f === frames - 1);
    }
    specs.push({
      id: "tetrix_regime_sparse",
      regime: "sparse",
      label: "Sparse Temporal (~6.25% churn, D=256, 8 frames)",
      description: "Low-churn sparse stream; EDE favoured, interconnect overhead dominates deep recursion",
      seed,
      cfgD,
      frames,
      expectedChurnFraction: k / cfgD,
      threshold: 0,
      modeRelations: false,
      fanoutRules: [],
      beats,
    });
  }

  {
    const seed = 9102;
    const rng = createMulberry32(seed);
    const k = 88;
    const beats: Scp4dInputBeat[] = [];
    for (let f = 0; f < frames; f += 1) {
      const elems = Array.from({ length: k }, (_, i) => (f * 43 + i * 3) % cfgD);
      pushFrame(beats, elems, () => (rng() < 0.5 ? 25 : -25), f === frames - 1);
    }
    specs.push({
      id: "tetrix_regime_medium",
      regime: "medium",
      label: "Medium Density (~34.4% churn, D=256, 8 frames)",
      description: "Moderate churn balancing shard parallelism against recursive interconnect cost",
      seed,
      cfgD,
      frames,
      expectedChurnFraction: k / cfgD,
      threshold: 0,
      modeRelations: false,
      fanoutRules: [],
      beats,
    });
  }

  {
    const seed = 9103;
    const beats: Scp4dInputBeat[] = [];
    for (let f = 0; f < frames; f += 1) {
      const elems = Array.from({ length: cfgD }, (_, e) => e);
      pushFrame(beats, elems, (e) => ((f + e) % 2 === 0 ? 100 : -100), f === frames - 1);
    }
    specs.push({
      id: "tetrix_regime_dense",
      regime: "dense",
      label: "Dense High-Churn (100% churn, D=256, 8 frames)",
      description: "Full-dimension churn where shard parallelism is largest",
      seed,
      cfgD,
      frames,
      expectedChurnFraction: 1,
      threshold: 0,
      modeRelations: false,
      fanoutRules: [],
      beats,
    });
  }

  {
    const seed = 9104;
    const rng = createMulberry32(seed);
    const k = 104;
    const fanoutRules: Scp4dFanoutRule[] = [];
    for (let src = 0; src < cfgD; src += 1) {
      fanoutRules.push({
        src,
        targets: [(src + 1) % cfgD, (src + 8) % cfgD, (src + 65) % cfgD, (src + 131) % cfgD],
      });
    }
    const beats: Scp4dInputBeat[] = [];
    for (let f = 0; f < frames; f += 1) {
      const elems = Array.from({ length: k }, (_, i) => (f * 21 + i * 2) % cfgD);
      pushFrame(beats, elems, () => (rng() < 0.5 ? 40 : -40), f === frames - 1);
    }
    specs.push({
      id: "tetrix_regime_relational",
      regime: "relational",
      label: "Relational Fanout (modeRelations=true, FAN=4, ~40.6% churn, D=256, 8 frames)",
      description: "Cross-shard relational fanout exposing real routed halo traffic across the tetrix",
      seed,
      cfgD,
      frames,
      expectedChurnFraction: k / cfgD,
      threshold: 0,
      modeRelations: true,
      fanoutRules,
      beats,
    });
  }

  return deepFreeze(specs);
}
