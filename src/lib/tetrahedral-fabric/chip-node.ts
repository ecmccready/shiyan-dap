/**
 * aethel.tetra-fabric/1 — Isolated virtual-chip execution node with private state & memory boundary.
 *
 * Each ChipNode owns its own private state, private memory accounting, and deterministic
 * execution invocation of aethel.scp4d-sw/1 (scp4d_fsd or scp4d_ede).
 * No mutable state is shared between ChipNode instances.
 *
 * Pure TypeScript, zero Node-only imports, zero DB writes, zero API routes.
 */
import { hashOf } from "../aethel-v1/sha256";
import {
  SCP4D_DEPTH,
  SCP4D_FAN,
  executeScp4dProgram,
  type Scp4dDecisionOutput,
  type Scp4dFanoutRule,
  type Scp4dInputBeat,
  type Scp4dProgramSpec,
  type Scp4dRtlModuleId,
} from "../software-models/scp4d-processor";
import { deepFreeze } from "./topology";

export type Scp4dEngineKind = "FSD" | "EDE";

export type ChipFaultMode = "none" | "crash" | "drop_shard" | "corrupt_decision_bit";

export interface ChipFaultInjection {
  readonly chipId: number;
  readonly mode: ChipFaultMode;
  readonly targetFrame?: number;
}

export interface ChipShardRange {
  readonly chipId: number;
  readonly startElem: number;
  readonly endElem: number;
  readonly shardD: number;
}

export interface ChipShardProgram {
  readonly programId: string;
  readonly engine: Scp4dEngineKind;
  readonly shardRange: ChipShardRange;
  readonly threshold: number;
  readonly modeRelations: boolean;
  readonly localFanoutRules: readonly Scp4dFanoutRule[];
  readonly localBeats: readonly Scp4dInputBeat[];
}

export interface ChipPrivateStateSnapshot {
  readonly chipId: number;
  readonly quarantined: boolean;
  readonly executionCount: number;
  readonly shardRange: ChipShardRange;
  readonly privateMemoryBytes: number;
  readonly codeShadowSha256: string;
  readonly decisionShadowSha256: string;
  readonly privateStateSha256: string;
}

export interface ChipShardExecutionReport {
  readonly chipId: number;
  readonly engine: Scp4dEngineKind;
  readonly shardRange: ChipShardRange;
  readonly ok: boolean;
  readonly faulted: boolean;
  readonly faultMode: ChipFaultMode;
  readonly faultReason: string | null;
  readonly decisions: readonly Scp4dDecisionOutput[];
  readonly eofCount: number;
  readonly evals: number;
  readonly cycles: number;
  readonly cpuMs: number;
  readonly privateMemoryBytes: number;
  readonly processorStateHash: string;
  readonly privateStateSnapshot: ChipPrivateStateSnapshot;
}

function engineToRtlModule(engine: Scp4dEngineKind): {
  readonly rtlModule: Scp4dRtlModuleId;
  readonly rtlSourcePath: string;
} {
  if (engine === "FSD") {
    return { rtlModule: "scp4d_fsd", rtlSourcePath: "hw/scp4d/rtl/scp4d_fsd.v" };
  }
  return { rtlModule: "scp4d_ede", rtlSourcePath: "hw/scp4d/rtl/scp4d_ede.v" };
}

function computePrivateMemoryBytes(engine: Scp4dEngineKind): number {
  // codeM (256 x 4B int32) + decM (256 x 1B)
  const baseBytes = SCP4D_DEPTH * 4 + SCP4D_DEPTH * 1;
  if (engine === "FSD") return baseBytes;
  // EDE adds dirtyM (256B) + queue (256B) + fanTgtM (256 x 4B) + fanVldM (256 x 4B)
  return baseBytes + SCP4D_DEPTH * 2 + SCP4D_DEPTH * SCP4D_FAN * 2;
}

export class VirtualChipNode {
  readonly chipId: number;
  readonly shardRange: ChipShardRange;
  private readonly privateCodeShadow: Int32Array;
  private readonly privateDecisionShadow: Uint8Array;
  private quarantined: boolean;
  private executionCount: number;
  private privateMemoryBytes: number;

  constructor(shardRange: ChipShardRange) {
    this.chipId = shardRange.chipId;
    this.shardRange = Object.freeze({ ...shardRange });
    this.privateCodeShadow = new Int32Array(SCP4D_DEPTH);
    this.privateDecisionShadow = new Uint8Array(SCP4D_DEPTH);
    this.quarantined = false;
    this.executionCount = 0;
    this.privateMemoryBytes = SCP4D_DEPTH * 5;
  }

  isQuarantined(): boolean {
    return this.quarantined;
  }

  quarantine(): void {
    this.quarantined = true;
  }

  snapshotPrivateState(): ChipPrivateStateSnapshot {
    const codeSlice = Array.from(this.privateCodeShadow.subarray(0, this.shardRange.shardD));
    const decSlice = Array.from(this.privateDecisionShadow.subarray(0, this.shardRange.shardD));
    const codeShadowSha256 = hashOf(codeSlice);
    const decisionShadowSha256 = hashOf(decSlice);
    const core = {
      chipId: this.chipId,
      quarantined: this.quarantined,
      executionCount: this.executionCount,
      shardRange: this.shardRange,
      privateMemoryBytes: this.privateMemoryBytes,
      codeShadowSha256,
      decisionShadowSha256,
    };
    return deepFreeze({
      ...core,
      privateStateSha256: hashOf(core),
    });
  }

  executeShard(
    shardProgram: ChipShardProgram,
    faultInjection?: ChipFaultInjection
  ): ChipShardExecutionReport {
    const t0 = performance.now();
    this.privateMemoryBytes = computePrivateMemoryBytes(shardProgram.engine);
    const activeFault: ChipFaultMode =
      faultInjection && faultInjection.chipId === this.chipId ? faultInjection.mode : "none";

    if (this.quarantined) {
      const cpuMs = Math.max(0, performance.now() - t0);
      return deepFreeze({
        chipId: this.chipId,
        engine: shardProgram.engine,
        shardRange: shardProgram.shardRange,
        ok: false,
        faulted: true,
        faultMode: "crash",
        faultReason: "chip_quarantined",
        decisions: [],
        eofCount: 0,
        evals: 0,
        cycles: 0,
        cpuMs,
        privateMemoryBytes: this.privateMemoryBytes,
        processorStateHash: hashOf({ chipId: this.chipId, status: "quarantined" }),
        privateStateSnapshot: this.snapshotPrivateState(),
      });
    }

    if (activeFault === "crash") {
      const cpuMs = Math.max(0, performance.now() - t0);
      return deepFreeze({
        chipId: this.chipId,
        engine: shardProgram.engine,
        shardRange: shardProgram.shardRange,
        ok: false,
        faulted: true,
        faultMode: "crash",
        faultReason: "injected_chip_crash",
        decisions: [],
        eofCount: 0,
        evals: 0,
        cycles: 0,
        cpuMs,
        privateMemoryBytes: this.privateMemoryBytes,
        processorStateHash: hashOf({ chipId: this.chipId, status: "injected_chip_crash" }),
        privateStateSnapshot: this.snapshotPrivateState(),
      });
    }

    if (activeFault === "drop_shard") {
      const cpuMs = Math.max(0, performance.now() - t0);
      return deepFreeze({
        chipId: this.chipId,
        engine: shardProgram.engine,
        shardRange: shardProgram.shardRange,
        ok: false,
        faulted: true,
        faultMode: "drop_shard",
        faultReason: "injected_dropped_shard",
        decisions: [],
        eofCount: 0,
        evals: 0,
        cycles: 0,
        cpuMs,
        privateMemoryBytes: this.privateMemoryBytes,
        processorStateHash: hashOf({ chipId: this.chipId, status: "injected_dropped_shard" }),
        privateStateSnapshot: this.snapshotPrivateState(),
      });
    }

    const rtlMeta = engineToRtlModule(shardProgram.engine);
    const spec: Scp4dProgramSpec = {
      id: `${shardProgram.programId}#chip-${this.chipId}`,
      rtlModule: rtlMeta.rtlModule,
      rtlSourcePath: rtlMeta.rtlSourcePath,
      cfgD: shardProgram.shardRange.shardD,
      threshold: shardProgram.threshold | 0,
      modeRelations: shardProgram.modeRelations,
      fanoutRules: shardProgram.localFanoutRules,
      beats: shardProgram.localBeats,
    };

    const outcome = executeScp4dProgram(spec);
    const cpuMs = Math.max(0, performance.now() - t0);

    if (!outcome.ok) {
      return deepFreeze({
        chipId: this.chipId,
        engine: shardProgram.engine,
        shardRange: shardProgram.shardRange,
        ok: false,
        faulted: true,
        faultMode: "crash",
        faultReason: `processor_rejected:${outcome.reason}`,
        decisions: [],
        eofCount: 0,
        evals: 0,
        cycles: 0,
        cpuMs,
        privateMemoryBytes: this.privateMemoryBytes,
        processorStateHash: hashOf({ chipId: this.chipId, rejected: outcome.reason }),
        privateStateSnapshot: this.snapshotPrivateState(),
      });
    }

    // Update strictly private per-chip shadows for isolation verification
    this.privateCodeShadow.fill(0);
    this.privateDecisionShadow.fill(0);
    for (const beat of shardProgram.localBeats) {
      if (beat.event && beat.elem >= 0 && beat.elem < shardProgram.shardRange.shardD) {
        this.privateCodeShadow[beat.elem] = beat.code | 0;
      }
    }
    for (const dec of outcome.decisions) {
      if (dec.elem >= 0 && dec.elem < shardProgram.shardRange.shardD) {
        this.privateDecisionShadow[dec.elem] = dec.decision;
      }
    }
    this.executionCount += 1;

    let emittedDecisions: Scp4dDecisionOutput[] = outcome.decisions.map((d) => ({ ...d }));
    if (activeFault === "corrupt_decision_bit") {
      if (emittedDecisions.length > 0) {
        const targetIdx =
          faultInjection?.targetFrame !== undefined
            ? emittedDecisions.findIndex((d) => d.frameIndex === faultInjection.targetFrame)
            : 0;
        const flipIdx = targetIdx >= 0 ? targetIdx : 0;
        const target = emittedDecisions[flipIdx];
        emittedDecisions = emittedDecisions.map((d, idx) =>
          idx === flipIdx ? { ...d, decision: (target.decision === 1 ? 0 : 1) as 0 | 1 } : d
        );
      } else {
        emittedDecisions = [{ frameIndex: 0, elem: 0, decision: 1 }];
      }
    }

    return deepFreeze({
      chipId: this.chipId,
      engine: shardProgram.engine,
      shardRange: shardProgram.shardRange,
      ok: !outcome.err,
      faulted: outcome.err,
      faultMode: activeFault,
      faultReason: outcome.err ? `processor_err_code_${outcome.errCode}` : null,
      decisions: emittedDecisions,
      eofCount: outcome.eofCount,
      evals: outcome.evals,
      cycles: outcome.cycles,
      cpuMs,
      privateMemoryBytes: this.privateMemoryBytes,
      processorStateHash: outcome.stateHash,
      privateStateSnapshot: this.snapshotPrivateState(),
    });
  }
}
