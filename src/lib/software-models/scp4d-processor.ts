/**
 * aethel.scp4d-sw/1 — Functional software processor implementation of core 4D-SCP operations.
 *
 * Grounded directly in sealed read-only RTL semantics:
 *   - hw/scp4d/rtl/scp4d_fsd.v (full-scan decision baseline, K1-ref)
 *   - hw/scp4d/rtl/scp4d_ede.v (event-driven decision engine, K1, temporal & relational fan-out)
 *
 * Emits cycle-exact and bit-exact outputs, resource counts, canonical state hashes, and
 * structured golden vectors for independent RTL co-simulation via Icarus Verilog (iverilog/vvp).
 *
 * Pure TypeScript, zero Node-only imports, zero DB writes, zero API routes.
 * FUNCTIONAL_SOFTWARE_PROCESSOR is strictly distinct from physically validated silicon;
 * physical chip remains NOT_ESTABLISHED and physical board remains "needs real board".
 */
import { hashOf } from "../aethel-v1/sha256";

export const SCP4D_SW_CONTRACT_VERSION = "aethel.scp4d-sw/1" as const;
export const SCP4D_SW_COMPONENT_STATUS = "FUNCTIONAL_SOFTWARE_PROCESSOR" as const;
export const SCP4D_SW_PHYSICAL_STATUS = "NOT_ESTABLISHED" as const;
export const SCP4D_SW_PHYSICAL_BOARD_NOTE = "needs real board" as const;

export const SCP4D_ADDR_W = 8 as const;
export const SCP4D_DEPTH = 256 as const;
export const SCP4D_FAN = 4 as const;

export type Scp4dRtlModuleId = "scp4d_fsd" | "scp4d_ede";

export interface Scp4dFanoutRule {
  readonly src: number;
  readonly targets: readonly number[];
}

export interface Scp4dInputBeat {
  readonly elem: number;
  readonly code: number;
  readonly event: boolean;
  readonly eof: boolean;
  readonly last: boolean;
}

export interface Scp4dDecisionOutput {
  readonly frameIndex: number;
  readonly elem: number;
  readonly decision: 0 | 1;
}

export interface Scp4dProgramSpec {
  readonly id: string;
  readonly rtlModule: Scp4dRtlModuleId;
  readonly rtlSourcePath: string;
  readonly cfgD: number;
  readonly threshold: number;
  readonly modeRelations: boolean;
  readonly fanoutRules: readonly Scp4dFanoutRule[];
  readonly beats: readonly Scp4dInputBeat[];
}

export interface Scp4dExecutionResult {
  readonly ok: true;
  readonly contractVersion: typeof SCP4D_SW_CONTRACT_VERSION;
  readonly componentStatus: typeof SCP4D_SW_COMPONENT_STATUS;
  readonly physicalSiliconStatus: typeof SCP4D_SW_PHYSICAL_STATUS;
  readonly physicalBoardNote: typeof SCP4D_SW_PHYSICAL_BOARD_NOTE;
  readonly programId: string;
  readonly rtlModule: Scp4dRtlModuleId;
  readonly rtlSourcePath: string;
  readonly decisions: readonly Scp4dDecisionOutput[];
  readonly eofCount: number;
  readonly evals: number;
  readonly cycles: number;
  readonly done: boolean;
  readonly err: boolean;
  readonly errCode: number;
  readonly stateHash: string;
}

export interface Scp4dExecutionRejection {
  readonly ok: false;
  readonly contractVersion: typeof SCP4D_SW_CONTRACT_VERSION;
  readonly componentStatus: typeof SCP4D_SW_COMPONENT_STATUS;
  readonly physicalSiliconStatus: typeof SCP4D_SW_PHYSICAL_STATUS;
  readonly physicalBoardNote: typeof SCP4D_SW_PHYSICAL_BOARD_NOTE;
  readonly reason: string;
}

export type Scp4dExecutionOutcome = Scp4dExecutionResult | Scp4dExecutionRejection;

export interface Scp4dGoldenVector {
  readonly vectorId: string;
  readonly program: Scp4dProgramSpec;
  readonly expected: Scp4dExecutionResult;
  readonly vectorSha256: string;
}

export interface Scp4dSemanticReferenceResult {
  readonly decisions: readonly Scp4dDecisionOutput[];
  readonly err: boolean;
  readonly errCode: number;
}

function rejectScp4d(reason: string): Scp4dExecutionRejection {
  return Object.freeze({
    ok: false as const,
    contractVersion: SCP4D_SW_CONTRACT_VERSION,
    componentStatus: SCP4D_SW_COMPONENT_STATUS,
    physicalSiliconStatus: SCP4D_SW_PHYSICAL_STATUS,
    physicalBoardNote: SCP4D_SW_PHYSICAL_BOARD_NOTE,
    reason,
  });
}

function validateProgram(spec: Scp4dProgramSpec): string | null {
  if (!spec || typeof spec !== "object") return "invalid_program";
  if (spec.rtlModule !== "scp4d_fsd" && spec.rtlModule !== "scp4d_ede") {
    return "unsupported_rtl_module";
  }
  if (!Number.isInteger(spec.cfgD) || spec.cfgD < 1 || spec.cfgD > SCP4D_DEPTH) {
    return "invalid_cfg_d";
  }
  if (!Number.isInteger(spec.threshold)) {
    return "invalid_threshold";
  }
  if (!Array.isArray(spec.beats) || spec.beats.length === 0) {
    return "empty_beats";
  }
  return null;
}

function runFsdModel(spec: Scp4dProgramSpec): Scp4dExecutionResult {
  const S_CLEAR = 0;
  const S_IDLE = 1;
  const S_WAIT = 2;
  const S_SCAN = 3;
  const S_EOF = 4;
  const S_ERR = 5;

  const cfgD = spec.cfgD;
  const threshold = spec.threshold | 0;
  const codeM = new Int32Array(SCP4D_DEPTH);
  const decM = new Uint8Array(SCP4D_DEPTH);

  let state = S_CLEAR;
  let clr = 0;
  let scan = 0;
  let raddr = 0;
  let codeQ = 0;
  let decQ = 0;
  let lastPend = false;
  let done = false;
  let err = false;
  let errCode = 0;
  let evals = 0;
  let cycles = 0;

  let beatIdx = 0;
  let frameIndex = 0;
  let eofCount = 0;
  const decisions: Scp4dDecisionOutput[] = [];

  const maxTicks = 50000;
  for (let tick = 0; tick < maxTicks && !done && !err; tick += 1) {
    const inReady = state === S_IDLE;
    const hasBeat = beatIdx < spec.beats.length;
    const inValid = inReady && hasBeat;
    const beat = inValid ? spec.beats[beatIdx] : null;

    // Sample current synchronous RAM outputs and combinational compare before posedge updates
    const prevCodeQ = codeQ;
    const prevDecQ = decQ;
    const nd = prevCodeQ > threshold ? 1 : 0;
    const nextCodeQ = codeM[raddr & 0xff];
    const nextDecQ = decM[raddr & 0xff];

    if (!done && !err && (state !== S_IDLE || inValid)) {
      cycles += 1;
    }

    // Memory writes scheduled at this posedge
    if (state === S_CLEAR) {
      codeM[clr & 0xff] = 0;
      decM[clr & 0xff] = 0;
    } else if (state === S_IDLE && inValid && beat && beat.event && beat.elem < cfgD) {
      codeM[beat.elem & 0xff] = beat.code | 0;
    }
    if (state === S_SCAN) {
      decM[scan & 0xff] = nd;
    }

    // Update registered RAM read outputs
    codeQ = nextCodeQ;
    decQ = nextDecQ;

    // FSM transitions
    if (state === S_CLEAR) {
      if (clr === cfgD - 1) state = S_IDLE;
      else clr += 1;
    } else if (state === S_IDLE) {
      if (inValid && beat) {
        beatIdx += 1;
        if (beat.event && beat.elem >= cfgD) {
          err = true;
          errCode = 1;
          state = S_ERR;
        } else {
          lastPend = beat.last;
          if (beat.eof) {
            scan = 0;
            raddr = 0;
            state = S_WAIT;
          }
        }
      } else if (!hasBeat) {
        break;
      }
    } else if (state === S_WAIT) {
      state = S_SCAN;
    } else if (state === S_SCAN) {
      if (nd !== prevDecQ) {
        decisions.push(
          Object.freeze({
            frameIndex,
            elem: scan & 0xff,
            decision: nd as 0 | 1,
          })
        );
      }
      evals += 1;
      if (scan === cfgD - 1) {
        state = S_EOF;
      } else {
        scan += 1;
        raddr = (scan + 0) & 0xff;
        state = S_WAIT;
      }
    } else if (state === S_EOF) {
      eofCount += 1;
      frameIndex += 1;
      if (lastPend) {
        done = true;
      } else {
        state = S_IDLE;
      }
    }
  }

  const frozenDecisions = Object.freeze(decisions);
  const stateHash = hashOf({
    programId: spec.id,
    rtlModule: spec.rtlModule,
    cfgD,
    threshold,
    decisions: frozenDecisions,
    eofCount,
    evals,
    cycles,
    done,
    err,
    errCode,
  });

  return Object.freeze({
    ok: true as const,
    contractVersion: SCP4D_SW_CONTRACT_VERSION,
    componentStatus: SCP4D_SW_COMPONENT_STATUS,
    physicalSiliconStatus: SCP4D_SW_PHYSICAL_STATUS,
    physicalBoardNote: SCP4D_SW_PHYSICAL_BOARD_NOTE,
    programId: spec.id,
    rtlModule: spec.rtlModule,
    rtlSourcePath: spec.rtlSourcePath,
    decisions: frozenDecisions,
    eofCount,
    evals,
    cycles,
    done,
    err,
    errCode,
    stateHash,
  });
}

function runEdeModel(spec: Scp4dProgramSpec): Scp4dExecutionResult {
  const S_CLEAR = 0;
  const S_IDLE = 1;
  const S_IN_WAIT = 2;
  const S_IN_USE = 3;
  const S_FAN_SET = 4;
  const S_FAN_WAIT = 5;
  const S_FAN_USE = 6;
  const S_EV_SET = 7;
  const S_EV_WAIT = 8;
  const S_EV_USE = 9;
  const S_EOF = 10;
  const S_ERR = 11;

  const cfgD = spec.cfgD;
  const threshold = spec.threshold | 0;
  const modeRelations = spec.modeRelations;

  const codeM = new Int32Array(SCP4D_DEPTH);
  const decM = new Uint8Array(SCP4D_DEPTH);
  const dirtyM = new Uint8Array(SCP4D_DEPTH);
  const fanTgtM: number[][] = Array.from({ length: SCP4D_DEPTH }, () => [0, 0, 0, 0]);
  const fanVldM: number[][] = Array.from({ length: SCP4D_DEPTH }, () => [0, 0, 0, 0]);
  const queue = new Uint8Array(SCP4D_DEPTH);

  let state = S_CLEAR;
  let clr = 0;
  let head = 0;
  let tail = 0;
  let raddr = 0;
  let fanRaddr = 0;
  let codeQ = 0;
  let decQ = 0;
  let dirtyQ = 0;
  let fanTgtQ = [0, 0, 0, 0];
  let fanVldQ = [0, 0, 0, 0];
  let fanWord = [0, 0, 0, 0];
  let fanBits = [0, 0, 0, 0];
  let holdElem = 0;
  let holdTgt = 0;
  let holdCode = 0;
  let fanI = 0;
  let eofPend = false;
  let lastPend = false;
  let done = false;
  let err = false;
  let errCode = 0;
  let evals = 0;
  let cycles = 0;

  let cfgIdx = 0;
  let beatIdx = 0;
  let frameIndex = 0;
  let eofCount = 0;
  const decisions: Scp4dDecisionOutput[] = [];

  const maxTicks = 50000;
  for (let tick = 0; tick < maxTicks && !done && !err; tick += 1) {
    const cfgWe = state === S_IDLE && cfgIdx < spec.fanoutRules.length;
    const cfgRule = cfgWe ? spec.fanoutRules[cfgIdx] : null;
    const inReady = state === S_IDLE && !cfgWe;
    const hasBeat = beatIdx < spec.beats.length;
    const inValid = inReady && hasBeat;
    const beat = inValid ? spec.beats[beatIdx] : null;

    // Sample current registered outputs & next BRAM reads
    const prevCodeQ = codeQ;
    const prevDecQ = decQ;
    const prevDirtyQ = dirtyQ;
    const prevFanTgtQ = fanTgtQ;
    const prevFanVldQ = fanVldQ;
    const nd = prevCodeQ > threshold ? 1 : 0;

    const nextCodeQ = codeM[raddr & 0xff];
    const nextDecQ = decM[raddr & 0xff];
    const nextDirtyQ = dirtyM[raddr & 0xff];
    const nextFanTgtQ = [...fanTgtM[fanRaddr & 0xff]];
    const nextFanVldQ = [...fanVldM[fanRaddr & 0xff]];

    if (!done && !err && (state !== S_IDLE || (inValid && !cfgWe))) {
      cycles += 1;
    }

    // Synchronous BRAM writes at posedge
    if (state === S_CLEAR) {
      codeM[clr & 0xff] = 0;
      decM[clr & 0xff] = 0;
      dirtyM[clr & 0xff] = 0;
    } else {
      if (state === S_IN_USE) {
        codeM[holdElem & 0xff] = holdCode | 0;
        if (!prevDirtyQ) dirtyM[holdElem & 0xff] = 1;
      } else if (state === S_FAN_USE) {
        if (!prevDirtyQ) dirtyM[holdTgt & 0xff] = 1;
      } else if (state === S_EV_USE) {
        decM[holdElem & 0xff] = nd;
        dirtyM[holdElem & 0xff] = 0;
      }
      if (state === S_IDLE && cfgWe && cfgRule && cfgRule.src < cfgD) {
        const tgts = [0, 0, 0, 0];
        const vlds = [0, 0, 0, 0];
        for (let k = 0; k < Math.min(SCP4D_FAN, cfgRule.targets.length); k += 1) {
          tgts[k] = cfgRule.targets[k] & 0xff;
          vlds[k] = 1;
        }
        fanTgtM[cfgRule.src & 0xff] = tgts;
        fanVldM[cfgRule.src & 0xff] = vlds;
      }
    }

    // Update registered BRAM outputs
    codeQ = nextCodeQ;
    decQ = nextDecQ;
    dirtyQ = nextDirtyQ;
    fanTgtQ = nextFanTgtQ;
    fanVldQ = nextFanVldQ;

    // FSM transitions
    if (state === S_CLEAR) {
      if (clr === cfgD - 1) state = S_IDLE;
      else clr += 1;
    } else if (state === S_IDLE) {
      if (cfgWe && cfgRule) {
        cfgIdx += 1;
        if (cfgRule.src >= cfgD) {
          err = true;
          errCode = 3;
          state = S_ERR;
        }
      } else if (inValid && beat) {
        beatIdx += 1;
        if (beat.event && beat.elem >= cfgD) {
          err = true;
          errCode = 1;
          state = S_ERR;
        } else {
          eofPend = beat.eof;
          lastPend = beat.last;
          if (beat.event) {
            holdElem = beat.elem & 0xff;
            holdCode = beat.code | 0;
            raddr = beat.elem & 0xff;
            fanRaddr = beat.elem & 0xff;
            state = S_IN_WAIT;
          } else if (beat.eof) {
            state = S_EV_SET;
          }
        }
      } else if (!hasBeat) {
        break;
      }
    } else if (state === S_IN_WAIT) {
      state = S_IN_USE;
    } else if (state === S_IN_USE) {
      fanWord = prevFanTgtQ;
      fanBits = prevFanVldQ;
      fanI = 0;
      if (!prevDirtyQ) {
        queue[tail & 0xff] = holdElem & 0xff;
        tail += 1;
      }
      if (modeRelations) state = S_FAN_SET;
      else if (eofPend) state = S_EV_SET;
      else state = S_IDLE;
    } else if (state === S_FAN_SET) {
      const tgt = fanWord[fanI] & 0xff;
      const slotVld = fanBits[fanI] === 1;
      if (slotVld) {
        if (tgt >= cfgD) {
          err = true;
          errCode = 2;
          state = S_ERR;
        } else {
          holdTgt = tgt;
          raddr = tgt;
          state = S_FAN_WAIT;
        }
      } else if (fanI === SCP4D_FAN - 1) {
        if (eofPend) state = S_EV_SET;
        else state = S_IDLE;
      } else {
        fanI += 1;
      }
    } else if (state === S_FAN_WAIT) {
      state = S_FAN_USE;
    } else if (state === S_FAN_USE) {
      if (!prevDirtyQ) {
        queue[tail & 0xff] = holdTgt & 0xff;
        tail += 1;
      }
      if (fanI === SCP4D_FAN - 1) {
        if (eofPend) state = S_EV_SET;
        else state = S_IDLE;
      } else {
        fanI += 1;
        state = S_FAN_SET;
      }
    } else if (state === S_EV_SET) {
      if (head === tail) {
        eofCount += 1;
        frameIndex += 1;
        head = 0;
        tail = 0;
        if (lastPend) done = true;
        else state = S_IDLE;
      } else {
        const qe = queue[head & 0xff];
        holdElem = qe;
        raddr = qe;
        head += 1;
        state = S_EV_WAIT;
      }
    } else if (state === S_EV_WAIT) {
      state = S_EV_USE;
    } else if (state === S_EV_USE) {
      if (nd !== prevDecQ) {
        decisions.push(
          Object.freeze({
            frameIndex,
            elem: holdElem & 0xff,
            decision: nd as 0 | 1,
          })
        );
      }
      evals += 1;
      if (head === tail) state = S_EOF;
      else state = S_EV_SET;
    } else if (state === S_EOF) {
      if (!done) {
        eofCount += 1;
        frameIndex += 1;
        head = 0;
        tail = 0;
        if (lastPend) done = true;
        else state = S_IDLE;
      }
    }
  }

  const frozenDecisions = Object.freeze(decisions);
  const stateHash = hashOf({
    programId: spec.id,
    rtlModule: spec.rtlModule,
    cfgD,
    threshold,
    modeRelations,
    decisions: frozenDecisions,
    eofCount,
    evals,
    cycles,
    done,
    err,
    errCode,
  });

  return Object.freeze({
    ok: true as const,
    contractVersion: SCP4D_SW_CONTRACT_VERSION,
    componentStatus: SCP4D_SW_COMPONENT_STATUS,
    physicalSiliconStatus: SCP4D_SW_PHYSICAL_STATUS,
    physicalBoardNote: SCP4D_SW_PHYSICAL_BOARD_NOTE,
    programId: spec.id,
    rtlModule: spec.rtlModule,
    rtlSourcePath: spec.rtlSourcePath,
    decisions: frozenDecisions,
    eofCount,
    evals,
    cycles,
    done,
    err,
    errCode,
    stateHash,
  });
}

/**
 * Execute a 4D-SCP program on the FUNCTIONAL_SOFTWARE_PROCESSOR model.
 * Never throws on invalid input; returns a deeply frozen rejection object instead.
 */
export function executeScp4dProgram(spec: Scp4dProgramSpec): Scp4dExecutionOutcome {
  const errReason = validateProgram(spec);
  if (errReason !== null) {
    return rejectScp4d(errReason);
  }
  return spec.rtlModule === "scp4d_fsd" ? runFsdModel(spec) : runEdeModel(spec);
}

/**
 * Independent semantic reference (non-cycle-machine) for 4D-SCP decision transitions.
 * Used to cross-validate the cycle-exact software processor independently of FSM internals.
 */
export function computeScp4dSemanticReference(spec: Scp4dProgramSpec): Scp4dSemanticReferenceResult {
  const cfgD = spec.cfgD;
  const threshold = spec.threshold | 0;
  const codes = new Int32Array(cfgD);
  const prevDec = new Uint8Array(cfgD);
  const fanMap = new Map<number, readonly number[]>();

  if (spec.rtlModule === "scp4d_ede") {
    for (const rule of spec.fanoutRules) {
      if (rule.src >= cfgD) {
        return Object.freeze({ decisions: Object.freeze([]), err: true, errCode: 3 });
      }
      fanMap.set(rule.src, rule.targets.slice(0, SCP4D_FAN));
    }
  }

  const decisions: Scp4dDecisionOutput[] = [];
  let frameIndex = 0;
  let dirtyOrder: number[] = [];
  const dirtySet = new Set<number>();

  for (const beat of spec.beats) {
    if (beat.event) {
      if (beat.elem >= cfgD) {
        return Object.freeze({ decisions: Object.freeze(decisions), err: true, errCode: 1 });
      }
      codes[beat.elem] = beat.code | 0;
      if (!dirtySet.has(beat.elem)) {
        dirtySet.add(beat.elem);
        dirtyOrder.push(beat.elem);
      }
      if (spec.rtlModule === "scp4d_ede" && spec.modeRelations) {
        const tgts = fanMap.get(beat.elem) ?? [];
        for (const t of tgts) {
          if (t >= cfgD) {
            return Object.freeze({ decisions: Object.freeze(decisions), err: true, errCode: 2 });
          }
          if (!dirtySet.has(t)) {
            dirtySet.add(t);
            dirtyOrder.push(t);
          }
        }
      }
    }

    if (beat.eof) {
      const evalList =
        spec.rtlModule === "scp4d_fsd"
          ? Array.from({ length: cfgD }, (_, idx) => idx)
          : dirtyOrder;
      for (const idx of evalList) {
        const nd = (codes[idx] > threshold ? 1 : 0) as 0 | 1;
        if (nd !== prevDec[idx]) {
          prevDec[idx] = nd;
          decisions.push(Object.freeze({ frameIndex, elem: idx, decision: nd }));
        }
      }
      dirtyOrder = [];
      dirtySet.clear();
      frameIndex += 1;
      if (beat.last) break;
    }
  }

  return Object.freeze({
    decisions: Object.freeze(decisions),
    err: false,
    errCode: 0,
  });
}

/**
 * Deterministic golden-vector suite covering both sealed RTL modules
 * (hw/scp4d/rtl/scp4d_fsd.v and hw/scp4d/rtl/scp4d_ede.v), temporal vs. relational fan-out,
 * signed negative thresholds, and hardware bounds error codes.
 */
export function buildScp4dGoldenVectors(): readonly Scp4dGoldenVector[] {
  const sparseBeats: readonly Scp4dInputBeat[] = Object.freeze([
    Object.freeze({ elem: 2, code: 145, event: true, eof: false, last: false }),
    Object.freeze({ elem: 9, code: 101, event: true, eof: true, last: false }),
    Object.freeze({ elem: 2, code: 40, event: true, eof: false, last: false }),
    Object.freeze({ elem: 14, code: 250, event: true, eof: true, last: false }),
    Object.freeze({ elem: 9, code: 100, event: true, eof: false, last: false }),
    Object.freeze({ elem: 5, code: 180, event: true, eof: true, last: true }),
  ]);

  const programs: readonly Scp4dProgramSpec[] = [
    Object.freeze({
      id: "fsd_sparse_frames",
      rtlModule: "scp4d_fsd" as const,
      rtlSourcePath: "hw/scp4d/rtl/scp4d_fsd.v",
      cfgD: 16,
      threshold: 100,
      modeRelations: false,
      fanoutRules: Object.freeze([]),
      beats: sparseBeats,
    }),
    Object.freeze({
      id: "ede_temporal_sparse",
      rtlModule: "scp4d_ede" as const,
      rtlSourcePath: "hw/scp4d/rtl/scp4d_ede.v",
      cfgD: 16,
      threshold: 100,
      modeRelations: false,
      fanoutRules: Object.freeze([]),
      beats: sparseBeats,
    }),
    Object.freeze({
      id: "ede_relational_fanout",
      rtlModule: "scp4d_ede" as const,
      rtlSourcePath: "hw/scp4d/rtl/scp4d_ede.v",
      cfgD: 16,
      threshold: 50,
      modeRelations: true,
      fanoutRules: Object.freeze([
        Object.freeze({ src: 1, targets: Object.freeze([3, 7]) }),
        Object.freeze({ src: 3, targets: Object.freeze([11]) }),
      ]),
      beats: Object.freeze([
        Object.freeze({ elem: 3, code: 80, event: true, eof: false, last: false }),
        Object.freeze({ elem: 1, code: 90, event: true, eof: true, last: false }),
        Object.freeze({ elem: 1, code: 10, event: true, eof: false, last: false }),
        Object.freeze({ elem: 7, code: 75, event: true, eof: true, last: true }),
      ]),
    }),
    Object.freeze({
      id: "ede_negative_signed_threshold",
      rtlModule: "scp4d_ede" as const,
      rtlSourcePath: "hw/scp4d/rtl/scp4d_ede.v",
      cfgD: 8,
      threshold: -25,
      modeRelations: false,
      fanoutRules: Object.freeze([]),
      beats: Object.freeze([
        Object.freeze({ elem: 0, code: -10, event: true, eof: false, last: false }),
        Object.freeze({ elem: 4, code: -25, event: true, eof: true, last: false }),
        Object.freeze({ elem: 0, code: -30, event: true, eof: false, last: false }),
        Object.freeze({ elem: 4, code: 0, event: true, eof: true, last: true }),
      ]),
    }),
    Object.freeze({
      id: "fsd_bounds_err_code_1",
      rtlModule: "scp4d_fsd" as const,
      rtlSourcePath: "hw/scp4d/rtl/scp4d_fsd.v",
      cfgD: 8,
      threshold: 10,
      modeRelations: false,
      fanoutRules: Object.freeze([]),
      beats: Object.freeze([
        Object.freeze({ elem: 9, code: 55, event: true, eof: true, last: true }),
      ]),
    }),
    Object.freeze({
      id: "ede_bounds_err_code_2",
      rtlModule: "scp4d_ede" as const,
      rtlSourcePath: "hw/scp4d/rtl/scp4d_ede.v",
      cfgD: 8,
      threshold: 10,
      modeRelations: true,
      fanoutRules: Object.freeze([
        Object.freeze({ src: 2, targets: Object.freeze([10]) }),
      ]),
      beats: Object.freeze([
        Object.freeze({ elem: 2, code: 55, event: true, eof: true, last: true }),
      ]),
    }),
  ];

  const vectors: Scp4dGoldenVector[] = [];
  for (const program of programs) {
    const out = executeScp4dProgram(program);
    if (!out.ok) {
      throw new Error("Unexpected golden vector build failure: " + out.reason);
    }
    const vectorSha256 = hashOf({
      vectorId: program.id,
      program,
      expected: out,
    });
    vectors.push(
      Object.freeze({
        vectorId: program.id,
        program,
        expected: out,
        vectorSha256,
      })
    );
  }
  return Object.freeze(vectors);
}
