/**
 * aethel.v15-virtual-sufficiency/1 — Software-defined 4D-SCP Virtual Chip.
 *
 * Satisfies the 6 functional pillars directly in pure TypeScript:
 *   - Execution: executes scp4d_fsd and scp4d_ede workloads
 *   - State: exposes observable, immutable, SHA-256-sealed internal state snapshots
 *   - Input/Output: bit-exact outputs matching the independent computational contract
 *   - Feedback: deterministic measurable output deltas under state perturbations
 *   - Persistence: canonical JSON checkpoint serialization, SHA-256 integrity verification,
 *     tamper rejection, and cold-restart resumption into a fresh chip instance
 *   - Verification: feeds structured results into Gates G1-G7
 *
 * Pure TypeScript, zero Node-only imports, zero physical-board dependencies.
 */
import { hashOf } from "../aethel-v1/sha256";
import {
  toInt32,
  type Scp4dDesign,
  type Scp4dEmission,
  type Scp4dFanConfig,
  type Scp4dProgram,
  type Scp4dStreamBeat,
} from "../scp4d-hw-proof/oracle";
import { deepFreeze } from "./contract";

export const V15_CHECKPOINT_SCHEMA = "aethel.v15-chip-checkpoint/1" as const;

export interface V15ChipStateSnapshot {
  readonly schema: typeof V15_CHECKPOINT_SCHEMA;
  readonly engine: Scp4dDesign;
  readonly cfgD: number;
  readonly threshold: number;
  readonly modeRelations: boolean;
  readonly fanConfigs: readonly Scp4dFanConfig[];
  readonly codes: readonly number[];
  readonly decisions: readonly (0 | 1)[];
  readonly activeFlags: readonly (0 | 1)[];
  readonly dirtyQueue: readonly number[];
  readonly frameIndex: number;
  readonly beatsProcessed: number;
  readonly totalEvals: number;
  readonly totalCycles: number;
  readonly emissions: readonly Scp4dEmission[];
  readonly done: boolean;
  readonly err: boolean;
  readonly errCode: 0 | 1 | 2 | 3;
  readonly stateSha256: string;
}

export interface V15SealedCheckpoint {
  readonly schema: typeof V15_CHECKPOINT_SCHEMA;
  readonly state: V15ChipStateSnapshot;
  readonly checkpointSha256: string;
}

export type V15RestoreOutcome =
  | { readonly ok: true; readonly chip: VirtualScp4dChip; readonly stateSha256: string }
  | { readonly ok: false; readonly reason: string };

export interface V15FeedbackProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly design: Scp4dDesign;
  readonly baselineOutputSha256: string;
  readonly perturbedOutputSha256: string;
  readonly outputChanged: boolean;
  readonly decisionDeltaCount: number;
  readonly finalCodeDeltaCount: number;
  readonly baselineMatchesOracle: boolean;
  readonly perturbedMatchesOracle: boolean;
  readonly passed: boolean;
}

export class VirtualScp4dChip {
  private readonly engine: Scp4dDesign;
  private readonly cfgD: number;
  private readonly threshold: number;
  private readonly modeRelations: boolean;
  private readonly fanConfigs: readonly Scp4dFanConfig[];
  private readonly fanMap: Map<number, readonly number[]>;

  private codes: number[];
  private decisions: (0 | 1)[];
  private activeFlags: (0 | 1)[];
  private dirtyQueue: number[];
  private dirtySet: Set<number>;
  private frameIndex: number;
  private beatsProcessed: number;
  private totalEvals: number;
  private totalCycles: number;
  private emissions: Scp4dEmission[];
  private done: boolean;
  private err: boolean;
  private errCode: 0 | 1 | 2 | 3;

  constructor(config: {
    readonly engine: Scp4dDesign;
    readonly cfgD: number;
    readonly threshold: number;
    readonly modeRelations: boolean;
    readonly fanConfigs: readonly Scp4dFanConfig[];
  }) {
    this.engine = config.engine;
    this.cfgD = config.cfgD;
    this.threshold = toInt32(config.threshold);
    this.modeRelations = config.modeRelations;
    this.fanConfigs = config.fanConfigs.map((fc) => ({
      src: fc.src,
      targets: [...fc.targets],
      validMask: fc.validMask,
    }));
    this.fanMap = new Map<number, readonly number[]>();

    this.codes = new Array<number>(config.cfgD).fill(0);
    this.decisions = new Array<0 | 1>(config.cfgD).fill(0);
    this.activeFlags = new Array<0 | 1>(config.cfgD).fill(0);
    this.dirtyQueue = [];
    this.dirtySet = new Set<number>();
    this.frameIndex = 0;
    this.beatsProcessed = 0;
    this.totalEvals = 0;
    this.totalCycles = config.cfgD;
    this.emissions = [];
    this.done = false;
    this.err = false;
    this.errCode = 0;

    if (this.engine === "EDE") {
      for (const fc of this.fanConfigs) {
        if (fc.src < 0 || fc.src >= this.cfgD) {
          this.err = true;
          this.errCode = 3;
          break;
        }
        const activeTargets: number[] = [];
        for (let i = 0; i < fc.targets.length && i < 4; i += 1) {
          if (((fc.validMask >> i) & 1) === 1) {
            activeTargets.push(fc.targets[i]);
          }
        }
        this.fanMap.set(fc.src, activeTargets);
      }
    }
  }

  public stepBeat(beat: Scp4dStreamBeat): void {
    if (this.done || this.err) {
      return;
    }

    this.beatsProcessed += 1;
    this.totalCycles += 1;

    if (beat.isEvent) {
      if (beat.elem < 0 || beat.elem >= this.cfgD) {
        this.err = true;
        this.errCode = 1;
        return;
      }

      this.codes[beat.elem] = toInt32(beat.code);
      this.activeFlags[beat.elem] = 1;

      if (this.engine === "EDE") {
        this.totalCycles += 2;
        if (!this.dirtySet.has(beat.elem)) {
          this.dirtySet.add(beat.elem);
          this.dirtyQueue.push(beat.elem);
        }
        if (this.modeRelations) {
          const targets = this.fanMap.get(beat.elem) ?? [];
          for (const tgt of targets) {
            if (tgt < 0 || tgt >= this.cfgD) {
              this.err = true;
              this.errCode = 2;
              return;
            }
            this.totalCycles += 3;
            if (!this.dirtySet.has(tgt)) {
              this.dirtySet.add(tgt);
              this.dirtyQueue.push(tgt);
            }
          }
        }
      }
    }

    if (beat.isEof) {
      if (this.engine === "FSD") {
        for (let elem = 0; elem < this.cfgD; elem += 1) {
          const nd: 0 | 1 = this.codes[elem] > this.threshold ? 1 : 0;
          if (nd !== this.decisions[elem]) {
            this.decisions[elem] = nd;
            this.emissions.push(
              Object.freeze({
                frameIndex: this.frameIndex,
                elem,
                decision: nd,
              }),
            );
          }
          this.totalEvals += 1;
          this.totalCycles += 2;
        }
      } else {
        for (const elem of this.dirtyQueue) {
          const nd: 0 | 1 = this.codes[elem] > this.threshold ? 1 : 0;
          if (nd !== this.decisions[elem]) {
            this.decisions[elem] = nd;
            this.emissions.push(
              Object.freeze({
                frameIndex: this.frameIndex,
                elem,
                decision: nd,
              }),
            );
          }
          this.totalEvals += 1;
          this.totalCycles += 3;
        }
        this.dirtyQueue = [];
        this.dirtySet.clear();
      }

      this.frameIndex += 1;
      this.totalCycles += 1;

      if (beat.isLast) {
        this.done = true;
      }
    }
  }

  public runBeats(beats: readonly Scp4dStreamBeat[]): V15ChipStateSnapshot {
    for (const beat of beats) {
      this.stepBeat(beat);
      if (this.done || this.err) {
        break;
      }
    }
    return this.snapshot();
  }

  public snapshot(): V15ChipStateSnapshot {
    const body = {
      schema: V15_CHECKPOINT_SCHEMA,
      engine: this.engine,
      cfgD: this.cfgD,
      threshold: this.threshold,
      modeRelations: this.modeRelations,
      fanConfigs: this.fanConfigs.map((fc) => ({
        src: fc.src,
        targets: [...fc.targets],
        validMask: fc.validMask,
      })),
      codes: [...this.codes],
      decisions: [...this.decisions],
      activeFlags: [...this.activeFlags],
      dirtyQueue: [...this.dirtyQueue],
      frameIndex: this.frameIndex,
      beatsProcessed: this.beatsProcessed,
      totalEvals: this.totalEvals,
      totalCycles: this.totalCycles,
      emissions: this.emissions.map((e) => ({
        frameIndex: e.frameIndex,
        elem: e.elem,
        decision: e.decision,
      })),
      done: this.done,
      err: this.err,
      errCode: this.errCode,
    };

    return deepFreeze({
      ...body,
      stateSha256: hashOf(body),
    });
  }

  public serializeCheckpoint(): string {
    const snap = this.snapshot();
    const sealed: V15SealedCheckpoint = {
      schema: V15_CHECKPOINT_SCHEMA,
      state: snap,
      checkpointSha256: hashOf(snap),
    };
    return JSON.stringify(sealed);
  }

  public static fromProgram(engine: Scp4dDesign, program: Scp4dProgram): VirtualScp4dChip {
    return new VirtualScp4dChip({
      engine,
      cfgD: program.cfgD,
      threshold: program.threshold,
      modeRelations: program.modeRelations,
      fanConfigs: program.fanConfigs,
    });
  }

  public static restoreFromCheckpoint(serializedJson: string): V15RestoreOutcome {
    let parsed: unknown;
    try {
      parsed = JSON.parse(serializedJson);
    } catch {
      return Object.freeze({ ok: false, reason: "INVALID_CHECKPOINT_JSON" });
    }

    if (!parsed || typeof parsed !== "object") {
      return Object.freeze({ ok: false, reason: "INVALID_CHECKPOINT_OBJECT" });
    }

    const record = parsed as Record<string, unknown>;
    if (record.schema !== V15_CHECKPOINT_SCHEMA) {
      return Object.freeze({ ok: false, reason: "SCHEMA_MISMATCH" });
    }
    if (typeof record.checkpointSha256 !== "string" || !record.state || typeof record.state !== "object") {
      return Object.freeze({ ok: false, reason: "MISSING_CHECKPOINT_FIELDS" });
    }

    const state = record.state as V15ChipStateSnapshot;
    const expectedCheckpointHash = hashOf(state);
    if (expectedCheckpointHash !== record.checkpointSha256) {
      return Object.freeze({ ok: false, reason: "CHECKPOINT_TAMPER_DETECTED" });
    }

    const stateBody = {
      schema: state.schema,
      engine: state.engine,
      cfgD: state.cfgD,
      threshold: state.threshold,
      modeRelations: state.modeRelations,
      fanConfigs: state.fanConfigs,
      codes: state.codes,
      decisions: state.decisions,
      activeFlags: state.activeFlags,
      dirtyQueue: state.dirtyQueue,
      frameIndex: state.frameIndex,
      beatsProcessed: state.beatsProcessed,
      totalEvals: state.totalEvals,
      totalCycles: state.totalCycles,
      emissions: state.emissions,
      done: state.done,
      err: state.err,
      errCode: state.errCode,
    };
    if (hashOf(stateBody) !== state.stateSha256) {
      return Object.freeze({ ok: false, reason: "STATE_DIGEST_TAMPER_DETECTED" });
    }

    const restored = new VirtualScp4dChip({
      engine: state.engine,
      cfgD: state.cfgD,
      threshold: state.threshold,
      modeRelations: state.modeRelations,
      fanConfigs: state.fanConfigs,
    });

    restored.codes = [...state.codes];
    restored.decisions = [...state.decisions];
    restored.activeFlags = [...state.activeFlags];
    restored.dirtyQueue = [...state.dirtyQueue];
    restored.dirtySet = new Set<number>(state.dirtyQueue);
    restored.frameIndex = state.frameIndex;
    restored.beatsProcessed = state.beatsProcessed;
    restored.totalEvals = state.totalEvals;
    restored.totalCycles = state.totalCycles;
    restored.emissions = state.emissions.map((e) =>
      Object.freeze({ frameIndex: e.frameIndex, elem: e.elem, decision: e.decision }),
    );
    restored.done = state.done;
    restored.err = state.err;
    restored.errCode = state.errCode;

    const restoredSnap = restored.snapshot();
    if (restoredSnap.stateSha256 !== state.stateSha256) {
      return Object.freeze({ ok: false, reason: "RESTORED_STATE_HASH_MISMATCH" });
    }

    return Object.freeze({
      ok: true,
      chip: restored,
      stateSha256: restoredSnap.stateSha256,
    });
  }
}

export function canonicalizeEmissions(emissions: readonly Scp4dEmission[]): readonly Scp4dEmission[] {
  return [...emissions]
    .sort((a, b) => (a.frameIndex !== b.frameIndex ? a.frameIndex - b.frameIndex : a.elem - b.elem))
    .map((e) => Object.freeze({ frameIndex: e.frameIndex, elem: e.elem, decision: e.decision }));
}

export function digestCanonicalEmissions(emissions: readonly Scp4dEmission[]): string {
  return hashOf(canonicalizeEmissions(emissions));
}
