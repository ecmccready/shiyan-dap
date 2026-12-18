/**
 * aethel.tetra-fabric/1 — Deterministic workload partitioning, relational halo routing,
 * canonical result aggregation, and 4-regime benchmark workload generator.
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
} from "./chip-node";
import { deepFreeze, type ChipCount, type TetrahedralTopology } from "./topology";

export type WorkloadRegimeKey = "sparse" | "medium" | "dense" | "relational";

export const ALL_WORKLOAD_REGIMES: readonly WorkloadRegimeKey[] = Object.freeze([
  "sparse",
  "medium",
  "dense",
  "relational",
]);

export interface FabricWorkloadSpec {
  readonly id: string;
  readonly regime: WorkloadRegimeKey;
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

export interface HaloExchangeMessage {
  readonly frameIndex: number;
  readonly srcChip: number;
  readonly dstChip: number;
  readonly globalSrc: number;
  readonly globalTgt: number;
  readonly localTgt: number;
  readonly hops: number;
}

export interface WorkloadPartitionPlan {
  readonly workloadId: string;
  readonly engine: Scp4dEngineKind;
  readonly chipCount: ChipCount;
  readonly cfgD: number;
  readonly frameCount: number;
  readonly shardRanges: readonly ChipShardRange[];
  readonly shardPrograms: readonly ChipShardProgram[];
  readonly haloMessages: readonly HaloExchangeMessage[];
  readonly dispatchBeatCount: number;
  readonly localFanoutEdgeCount: number;
  readonly crossChipFanoutEdgeCount: number;
  readonly planSha256: string;
}

export interface AggregatedFabricOutput {
  readonly decisions: readonly Scp4dDecisionOutput[];
  readonly frameCount: number;
  readonly totalEmissions: number;
  readonly aggregatedDecisionsSha256: string;
}

export function computeShardRanges(cfgD: number, chipCount: ChipCount): readonly ChipShardRange[] {
  const ranges: ChipShardRange[] = [];
  const base = Math.floor(cfgD / chipCount);
  const rem = cfgD % chipCount;
  let cursor = 0;
  for (let chipId = 0; chipId < chipCount; chipId += 1) {
    const shardD = base + (chipId < rem ? 1 : 0);
    ranges.push({
      chipId,
      startElem: cursor,
      endElem: cursor + shardD,
      shardD,
    });
    cursor += shardD;
  }
  return deepFreeze(ranges);
}

export function findOwnerChip(elem: number, shardRanges: readonly ChipShardRange[]): number {
  for (const r of shardRanges) {
    if (elem >= r.startElem && elem < r.endElem) {
      return r.chipId;
    }
  }
  return -1;
}

function splitBeatsIntoFrames(beats: readonly Scp4dInputBeat[]): Scp4dInputBeat[][] {
  const frames: Scp4dInputBeat[][] = [];
  let current: Scp4dInputBeat[] = [];
  for (const beat of beats) {
    current.push(beat);
    if (beat.eof) {
      frames.push(current);
      current = [];
    }
  }
  if (current.length > 0) {
    frames.push(current);
  }
  return frames;
}

export function partitionWorkloadForTopology(
  workload: FabricWorkloadSpec,
  engine: Scp4dEngineKind,
  topology: TetrahedralTopology
): WorkloadPartitionPlan {
  const chipCount = topology.chipCount;
  const shardRanges = computeShardRanges(workload.cfgD, chipCount);
  const fanoutBySrc = new Map<number, readonly number[]>();
  const localFanoutRulesByChip: Scp4dFanoutRule[][] = Array.from({ length: chipCount }, () => []);

  let localFanoutEdgeCount = 0;
  let crossChipFanoutEdgeCount = 0;

  for (const rule of workload.fanoutRules) {
    fanoutBySrc.set(rule.src, rule.targets);
    const srcChip = findOwnerChip(rule.src, shardRanges);
    if (srcChip < 0) continue;
    const srcRange = shardRanges[srcChip];
    const localTargets: number[] = [];
    for (const tgt of rule.targets) {
      const tgtChip = findOwnerChip(tgt, shardRanges);
      if (tgtChip === srcChip) {
        localTargets.push(tgt - srcRange.startElem);
        localFanoutEdgeCount += 1;
      } else if (tgtChip >= 0) {
        crossChipFanoutEdgeCount += 1;
      }
    }
    if (localTargets.length > 0) {
      localFanoutRulesByChip[srcChip].push({
        src: rule.src - srcRange.startElem,
        targets: localTargets,
      });
    }
  }

  const frames = splitBeatsIntoFrames(workload.beats);
  const localBeatsByChip: Scp4dInputBeat[][] = Array.from({ length: chipCount }, () => []);
  const haloMessages: HaloExchangeMessage[] = [];
  const currentCode = new Int32Array(workload.cfgD);
  let dispatchBeatCount = 0;

  for (let frameIdx = 0; frameIdx < frames.length; frameIdx += 1) {
    const frameBeats = frames[frameIdx];
    const isFinalFrame = frameIdx === frames.length - 1;
    const perChipFrameBeats: Scp4dInputBeat[][] = Array.from({ length: chipCount }, () => []);
    const touchedInFrame = new Set<number>();

    for (const beat of frameBeats) {
      const owner = findOwnerChip(beat.elem, shardRanges);
      if (owner < 0) continue;
      const range = shardRanges[owner];
      const localElem = beat.elem - range.startElem;
      if (beat.event) {
        currentCode[beat.elem] = beat.code | 0;
        touchedInFrame.add(beat.elem);
      }
      perChipFrameBeats[owner].push({
        elem: localElem,
        code: beat.code | 0,
        event: beat.event,
        eof: false,
        last: false,
      });
      dispatchBeatCount += 1;

      // Cross-chip relational halo routing when modeRelations is active
      if (workload.modeRelations && beat.event) {
        const targets = fanoutBySrc.get(beat.elem);
        if (targets) {
          for (const tgt of targets) {
            const tgtOwner = findOwnerChip(tgt, shardRanges);
            if (tgtOwner >= 0 && tgtOwner !== owner) {
              const tgtRange = shardRanges[tgtOwner];
              const localTgt = tgt - tgtRange.startElem;
              const hops = topology.hopDistanceMatrix[owner][tgtOwner];
              haloMessages.push({
                frameIndex: frameIdx,
                srcChip: owner,
                dstChip: tgtOwner,
                globalSrc: beat.elem,
                globalTgt: tgt,
                localTgt,
                hops,
              });
              // For EDE, trigger dirty evaluation of cross-chip target without altering its code
              if (engine === "EDE" && !touchedInFrame.has(tgt)) {
                touchedInFrame.add(tgt);
                perChipFrameBeats[tgtOwner].push({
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
      }
    }

    // Seal frame boundary deterministically on every chip
    for (let chipId = 0; chipId < chipCount; chipId += 1) {
      const chipFrameBeats = perChipFrameBeats[chipId];
      if (chipFrameBeats.length === 0) {
        localBeatsByChip[chipId].push({
          elem: 0,
          code: 0,
          event: false,
          eof: true,
          last: isFinalFrame,
        });
      } else {
        for (let i = 0; i < chipFrameBeats.length; i += 1) {
          const isLastInFrame = i === chipFrameBeats.length - 1;
          localBeatsByChip[chipId].push({
            ...chipFrameBeats[i],
            eof: isLastInFrame,
            last: isFinalFrame && isLastInFrame,
          });
        }
      }
    }
  }

  const shardPrograms: ChipShardProgram[] = shardRanges.map((shardRange) => ({
    programId: workload.id,
    engine,
    shardRange,
    threshold: workload.threshold,
    modeRelations: workload.modeRelations,
    localFanoutRules: localFanoutRulesByChip[shardRange.chipId],
    localBeats: localBeatsByChip[shardRange.chipId],
  }));

  const core = {
    workloadId: workload.id,
    engine,
    chipCount,
    cfgD: workload.cfgD,
    frameCount: frames.length,
    shardRanges,
    shardPrograms,
    haloMessages,
    dispatchBeatCount,
    localFanoutEdgeCount,
    crossChipFanoutEdgeCount,
  };

  return deepFreeze({
    ...core,
    planSha256: hashOf(core),
  });
}

export function aggregateChipDecisions(
  reports: readonly ChipShardExecutionReport[],
  frameCount: number
): AggregatedFabricOutput {
  const globalDecisions: Scp4dDecisionOutput[] = [];
  for (const report of reports) {
    const startElem = report.shardRange.startElem;
    for (const dec of report.decisions) {
      globalDecisions.push({
        frameIndex: dec.frameIndex,
        elem: startElem + dec.elem,
        decision: dec.decision,
      });
    }
  }
  globalDecisions.sort((a, b) =>
    a.frameIndex !== b.frameIndex ? a.frameIndex - b.frameIndex : a.elem - b.elem
  );
  return deepFreeze({
    decisions: globalDecisions,
    frameCount,
    totalEmissions: globalDecisions.length,
    aggregatedDecisionsSha256: hashOf(globalDecisions),
  });
}

export function toIndependentOracleProgram(workload: FabricWorkloadSpec): Scp4dProgram {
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
    category: `tetrahedral_fabric_${workload.regime}`,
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

export function buildCanonicalFourRegimeSuite(): readonly FabricWorkloadSpec[] {
  const specs: FabricWorkloadSpec[] = [];

  // 1. Sparse (~6.25% churn, D=64, 8 frames)
  {
    const seed = 8101;
    const rng = createMulberry32(seed);
    const cfgD = 64;
    const frames = 8;
    const beats: Scp4dInputBeat[] = [];
    for (let f = 0; f < frames; f += 1) {
      const k = 4;
      for (let i = 0; i < k; i += 1) {
        const elem = (f * 7 + i * 13) % cfgD;
        const code = (f + i) % 2 === 0 ? 50 : -50;
        beats.push({
          elem,
          code,
          event: true,
          eof: i === k - 1,
          last: f === frames - 1 && i === k - 1,
        });
      }
      void rng();
    }
    specs.push({
      id: "tetra_regime_sparse",
      regime: "sparse",
      label: "Sparse Temporal (~6.25% churn, D=64, 8 frames)",
      description: "Low-churn sparse temporal stream where EDE excels and small chip counts avoid interconnect overhead",
      seed,
      cfgD,
      frames,
      expectedChurnFraction: 4 / cfgD,
      threshold: 0,
      modeRelations: false,
      fanoutRules: [],
      beats,
    });
  }

  // 2. Medium (~34.4% churn, D=64, 8 frames)
  {
    const seed = 8102;
    const rng = createMulberry32(seed);
    const cfgD = 64;
    const frames = 8;
    const k = 22;
    const beats: Scp4dInputBeat[] = [];
    for (let f = 0; f < frames; f += 1) {
      for (let i = 0; i < k; i += 1) {
        const elem = (f * 11 + i * 3) % cfgD;
        const code = rng() < 0.5 ? 25 : -25;
        beats.push({
          elem,
          code,
          event: true,
          eof: i === k - 1,
          last: f === frames - 1 && i === k - 1,
        });
      }
    }
    specs.push({
      id: "tetra_regime_medium",
      regime: "medium",
      label: "Medium Density (~34.4% churn, D=64, 8 frames)",
      description: "Moderate-churn stream balancing parallel compute scaling against tetrahedral interconnect cost",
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

  // 3. Dense (100% churn, D=64, 6 frames)
  {
    const seed = 8103;
    const cfgD = 64;
    const frames = 6;
    const beats: Scp4dInputBeat[] = [];
    for (let f = 0; f < frames; f += 1) {
      for (let elem = 0; elem < cfgD; elem += 1) {
        const code = (f + elem) % 2 === 0 ? 100 : -100;
        beats.push({
          elem,
          code,
          event: true,
          eof: elem === cfgD - 1,
          last: f === frames - 1 && elem === cfgD - 1,
        });
      }
    }
    specs.push({
      id: "tetra_regime_dense",
      regime: "dense",
      label: "Dense High-Churn (100% churn, D=64, 6 frames)",
      description: "Full-dimension churn where FSD outperforms EDE and multi-chip FSD parallelizes scan work",
      seed,
      cfgD,
      frames,
      expectedChurnFraction: 1.0,
      threshold: 0,
      modeRelations: false,
      fanoutRules: [],
      beats,
    });
  }

  // 4. Relational (modeRelations=true, FAN=4 cross-shard fanout, ~40.6% churn, D=64, 6 frames)
  {
    const seed = 8104;
    const rng = createMulberry32(seed);
    const cfgD = 64;
    const frames = 6;
    const fanoutRules: Scp4dFanoutRule[] = [];
    for (let src = 0; src < cfgD; src += 1) {
      fanoutRules.push({
        src,
        targets: [
          (src + 1) % cfgD,
          (src + 8) % cfgD,
          (src + 17) % cfgD,
          (src + 33) % cfgD,
        ],
      });
    }
    const beats: Scp4dInputBeat[] = [];
    const k = 26;
    for (let f = 0; f < frames; f += 1) {
      for (let i = 0; i < k; i += 1) {
        const elem = (f * 5 + i * 2) % cfgD;
        const code = rng() < 0.5 ? 40 : -40;
        beats.push({
          elem,
          code,
          event: true,
          eof: i === k - 1,
          last: f === frames - 1 && i === k - 1,
        });
      }
    }
    specs.push({
      id: "tetra_regime_relational",
      regime: "relational",
      label: "Relational Fanout (modeRelations=true, FAN=4, ~40.6% churn, D=64, 6 frames)",
      description: "Cross-shard relational fanout stream exposing real interconnect halo traffic and FSD vs EDE tradeoffs",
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
