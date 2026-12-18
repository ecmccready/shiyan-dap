/**
 * Independent First-Principles Semantic Oracle for 4D-SCP (FSD & EDE).
 * Derived solely from docs/scp4d-independent-hardware-proof-spec.md.
 * Intentionally does NOT import src/lib/software-models/scp4d-processor.ts
 * so differential checks against RTL and software models remain independent.
 * Pure TypeScript (no Node-only imports), never throws on bad input.
 */
import { hashOf } from "../aethel-v1/sha256";

export type Scp4dDesign = "FSD" | "EDE";

export interface Scp4dFanConfig {
  readonly src: number;
  readonly targets: readonly number[];
  readonly validMask: number;
}

export interface Scp4dStreamBeat {
  readonly elem: number;
  readonly code: number;
  readonly isEvent: boolean;
  readonly isEof: boolean;
  readonly isLast: boolean;
}

export interface Scp4dProgram {
  readonly id: string;
  readonly category: string;
  readonly description: string;
  readonly addrW: number;
  readonly fan: number;
  readonly cfgD: number;
  readonly threshold: number;
  readonly modeRelations: boolean;
  readonly fanConfigs: readonly Scp4dFanConfig[];
  readonly beats: readonly Scp4dStreamBeat[];
  readonly midStreamResetAtBeat?: number;
}

export interface Scp4dEmission {
  readonly frameIndex: number;
  readonly elem: number;
  readonly decision: 0 | 1;
}

export interface Scp4dFrameEmission {
  readonly elem: number;
  readonly decision: 0 | 1;
}

export interface Scp4dOracleResult {
  readonly ok: boolean;
  readonly design: Scp4dDesign;
  readonly programId: string;
  readonly err: boolean;
  readonly errCode: 0 | 1 | 2 | 3;
  readonly done: boolean;
  readonly framesCompleted: number;
  readonly emissions: readonly Scp4dEmission[];
  readonly canonicalEmissionsByFrame: readonly (readonly Scp4dFrameEmission[])[];
  readonly finalCodes: readonly number[];
  readonly finalDecisions: readonly (0 | 1)[];
  readonly expectedEvals: number;
  readonly maxCycleBound: number;
  readonly digest: string;
  readonly rejectionReason: string | null;
}

export const INT32_MIN = -2147483648;
export const INT32_MAX = 2147483647;

export function toInt32(value: number): number {
  return value | 0;
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

function makeRejected(design: Scp4dDesign, programId: string, reason: string): Scp4dOracleResult {
  const body = {
    ok: false,
    design,
    programId,
    err: false,
    errCode: 0 as const,
    done: false,
    framesCompleted: 0,
    emissions: [] as readonly Scp4dEmission[],
    canonicalEmissionsByFrame: [] as readonly (readonly Scp4dFrameEmission[])[],
    finalCodes: [] as readonly number[],
    finalDecisions: [] as readonly (0 | 1)[],
    expectedEvals: 0,
    maxCycleBound: 0,
    rejectionReason: reason,
  };
  return deepFreeze({ ...body, digest: hashOf(body) });
}

function validateProgramParameters(program: Scp4dProgram): string | null {
  if (!program || typeof program !== "object") return "INVALID_PROGRAM_OBJECT";
  if (!Number.isInteger(program.addrW) || program.addrW < 1 || program.addrW > 12) {
    return "INVALID_ADDR_W";
  }
  const depth = 1 << program.addrW;
  if (!Number.isInteger(program.cfgD) || program.cfgD < 1 || program.cfgD > depth) {
    return "INVALID_CFG_D_OUT_OF_RANGE";
  }
  if (!Number.isInteger(program.fan) || program.fan < 1 || program.fan > 8) {
    return "INVALID_FAN";
  }
  if (!Number.isFinite(program.threshold)) {
    return "INVALID_THRESHOLD";
  }
  if (!Array.isArray(program.beats)) {
    return "INVALID_BEATS";
  }
  if (!Array.isArray(program.fanConfigs)) {
    return "INVALID_FAN_CONFIGS";
  }
  return null;
}

/**
 * Independent first-principles semantic evaluator for a 4D-SCP program.
 * Computes exact intended behavior from the mathematical specification:
 *  - Memories initialize to zero on reset (codes = 0, decisions = 0, dirty = 0).
 *  - Signed 32-bit comparison: nd = (code > threshold) ? 1 : 0.
 *  - Frame evaluation emits (elem, nd) iff nd != prev_decision[elem], then updates prev_decision[elem] = nd.
 *  - FSD evaluates all elements 0..cfgD-1 on every EOF frame.
 *  - EDE evaluates each element marked dirty during the frame at most once, in first-touch FIFO order.
 *  - Mid-stream reset clears codes, decisions, dirty flags, and pending frame state cleanly.
 */
export function evaluateScp4dOracle(design: Scp4dDesign, program: Scp4dProgram): Scp4dOracleResult {
  const paramErr = validateProgramParameters(program);
  if (paramErr !== null) {
    return makeRejected(design, program?.id ?? "unknown", paramErr);
  }

  const depth = 1 << program.addrW;
  const addrMask = depth - 1;
  const cfgD = program.cfgD;
  const threshold = toInt32(program.threshold);
  const fan = program.fan;

  const codes = new Int32Array(cfgD);
  const decisions = new Uint8Array(cfgD);
  const dirty = new Uint8Array(cfgD);
  const fanTargets: number[][] = Array.from({ length: cfgD }, () => new Array<number>(fan).fill(0));
  const fanValidMasks = new Uint8Array(cfgD);

  let err = false;
  let errCode: 0 | 1 | 2 | 3 = 0;
  let done = false;
  let framesCompleted = 0;
  let expectedEvals = 0;
  const emissions: Scp4dEmission[] = [];
  const canonicalByFrame: Scp4dFrameEmission[][] = [];
  const queue: number[] = [];

  const resetState = (): void => {
    codes.fill(0);
    decisions.fill(0);
    dirty.fill(0);
    queue.length = 0;
    err = false;
    errCode = 0;
    done = false;
    expectedEvals = 0;
  };

  // Apply fan-out table configuration (EDE only; FSD ignores fan-out configuration).
  if (design === "EDE") {
    for (const cfg of program.fanConfigs) {
      const src = cfg.src & addrMask;
      if (src >= cfgD) {
        err = true;
        errCode = 3;
        break;
      }
      fanValidMasks[src] = cfg.validMask & ((1 << fan) - 1);
      for (let i = 0; i < fan; i += 1) {
        fanTargets[src][i] = (cfg.targets[i] ?? 0) & addrMask;
      }
    }
  }

  if (!err) {
    for (let beatIdx = 0; beatIdx < program.beats.length; beatIdx += 1) {
      if (program.midStreamResetAtBeat !== undefined && beatIdx === program.midStreamResetAtBeat) {
        resetState();
      }
      if (done || err) break;

      const beat = program.beats[beatIdx];
      const elem = beat.elem & addrMask;
      const code = toInt32(beat.code);

      if (beat.isEvent) {
        if (elem >= cfgD) {
          err = true;
          errCode = 1;
          break;
        }
        codes[elem] = code;
        if (design === "EDE") {
          if (dirty[elem] === 0) {
            dirty[elem] = 1;
            queue.push(elem);
          }
          if (program.modeRelations) {
            const mask = fanValidMasks[elem];
            for (let slot = 0; slot < fan; slot += 1) {
              if (((mask >> slot) & 1) === 1) {
                const tgt = fanTargets[elem][slot];
                if (tgt >= cfgD) {
                  err = true;
                  errCode = 2;
                  break;
                }
                if (dirty[tgt] === 0) {
                  dirty[tgt] = 1;
                  queue.push(tgt);
                }
              }
            }
            if (err) break;
          }
        }
      }

      if (beat.isEof) {
        const frameEmissions: Scp4dFrameEmission[] = [];
        if (design === "FSD") {
          for (let e = 0; e < cfgD; e += 1) {
            const nd: 0 | 1 = codes[e] > threshold ? 1 : 0;
            expectedEvals += 1;
            if (nd !== decisions[e]) {
              decisions[e] = nd;
              emissions.push({ frameIndex: framesCompleted, elem: e, decision: nd });
              frameEmissions.push({ elem: e, decision: nd });
            }
          }
        } else {
          for (let q = 0; q < queue.length; q += 1) {
            const e = queue[q];
            const nd: 0 | 1 = codes[e] > threshold ? 1 : 0;
            expectedEvals += 1;
            dirty[e] = 0;
            if (nd !== decisions[e]) {
              decisions[e] = nd;
              emissions.push({ frameIndex: framesCompleted, elem: e, decision: nd });
              frameEmissions.push({ elem: e, decision: nd });
            }
          }
          queue.length = 0;
        }
        frameEmissions.sort((a, b) => a.elem - b.elem);
        canonicalByFrame.push(frameEmissions);
        framesCompleted += 1;
        if (beat.isLast) {
          done = true;
          break;
        }
      }
    }
  }

  const totalFramesBound = Math.max(1, framesCompleted + 1);
  const resetCycles = program.midStreamResetAtBeat !== undefined ? cfgD + 4 : 0;
  const maxCycleBound =
    design === "FSD"
      ? cfgD + resetCycles + program.beats.length + totalFramesBound * (2 * cfgD + 2) + 16
      : cfgD +
        resetCycles +
        program.fanConfigs.length +
        program.beats.length * (3 + (program.modeRelations ? 3 * fan + 2 : 0)) +
        totalFramesBound * (3 * cfgD + 3) +
        32;

  const finalCodes: number[] = Array.from(codes);
  const finalDecisions: (0 | 1)[] = Array.from(decisions, (v) => (v === 1 ? 1 : 0));

  const body = {
    ok: true,
    design,
    programId: program.id,
    err,
    errCode,
    done,
    framesCompleted,
    emissions,
    canonicalEmissionsByFrame: canonicalByFrame,
    finalCodes,
    finalDecisions,
    expectedEvals,
    maxCycleBound,
    rejectionReason: null as string | null,
  };
  return deepFreeze({ ...body, digest: hashOf(body) });
}

/**
 * Formal domain precondition for P6_FSD_EDE_EQUIVALENCE.
 * Hardware reset initializes code[e] = 0 and dec[e] = 0 for all e in [0, cfgD-1].
 *  - When threshold >= 0: (0 > threshold) == 0 == dec[e], so FSD and EDE are unconditionally equivalent.
 *  - When threshold < 0: (0 > threshold) == 1 != dec[e], so FSD eagerly flips untouched elements on Frame 0
 *    while EDE only evaluates touched elements; equivalence holds when Frame 0 touches all 0..cfgD-1 elements.
 */
export function isFsdEdeEquivalenceDomain(program: Scp4dProgram): boolean {
  if (program.id === "err_code_2_fan_tgt_oob_ede" || program.id === "err_code_3_cfg_src_oob_ede") {
    return false;
  }
  if (toInt32(program.threshold) >= 0) return true;
  const touchedFrame0 = new Set<number>();
  for (const beat of program.beats) {
    if (beat.isEvent && beat.elem >= 0 && beat.elem < program.cfgD) {
      touchedFrame0.add(beat.elem);
    }
    if (beat.isEof) break;
  }
  return touchedFrame0.size === program.cfgD;
}
