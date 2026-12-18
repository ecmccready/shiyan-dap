/**
 * aethel.vs-exec/1 — Executable CPU-native Virtual Silicon state machine.
 *
 * Moves Virtual Silicon from architectural simulation toward a deterministic,
 * CPU-native executable state machine with explicit register file, program counter,
 * instruction execution, resource accounting, and canonical state-transition hashing.
 *
 * Pure TypeScript, zero Node-only imports, zero DB writes, zero API routes.
 * SOFTWARE_EXECUTABLE is strictly distinct from physically validated silicon;
 * physical chip remains NOT_ESTABLISHED and physical board remains "needs real board".
 */
import { hashOf, sha256Typed } from "../aethel-v1/sha256";
import type { FamilyId, WorkloadInput } from "../aethel-v1/types";
import { FAMILY_IDS } from "../aethel-v1/workloads";

export const VS_EXEC_CONTRACT_VERSION = "aethel.vs-exec/1" as const;
export const VS_EXEC_COMPONENT_STATUS = "SOFTWARE_EXECUTABLE" as const;
export const VS_EXEC_PHYSICAL_STATUS = "NOT_ESTABLISHED" as const;
export const VS_EXEC_PHYSICAL_BOARD_NOTE = "needs real board" as const;

export const VS_MODP_PRIME = 16777213 as const;

export type VsOpcode =
  | "LOAD"
  | "STORE"
  | "MAC32"
  | "MODP_MAC"
  | "CMP_SWAP"
  | "BARRIER_COMMIT"
  | "HALT";

export interface VsArchitecturalState {
  readonly registers: readonly number[];
  readonly pc: number;
  readonly cycleCount: number;
  readonly instructionCount: number;
  readonly memoryReads: number;
  readonly memoryWrites: number;
  readonly barrierChecks: number;
  readonly opcodeCounts: Readonly<Record<VsOpcode, number>>;
  readonly stateHash: string;
}

export interface VsExecutionRequest {
  readonly family: FamilyId;
  readonly input: WorkloadInput;
  readonly seed: number;
}

export interface VsExecutionSuccess {
  readonly ok: true;
  readonly contractVersion: typeof VS_EXEC_CONTRACT_VERSION;
  readonly componentStatus: typeof VS_EXEC_COMPONENT_STATUS;
  readonly physicalSiliconStatus: typeof VS_EXEC_PHYSICAL_STATUS;
  readonly physicalBoardNote: typeof VS_EXEC_PHYSICAL_BOARD_NOTE;
  readonly family: FamilyId;
  readonly seed: number;
  readonly outputLength: number;
  readonly outputSha256: string;
  readonly output: Int32Array;
  readonly finalState: VsArchitecturalState;
  readonly traceSha256: string;
  readonly elapsedMs: number;
}

export interface VsExecutionRejection {
  readonly ok: false;
  readonly contractVersion: typeof VS_EXEC_CONTRACT_VERSION;
  readonly componentStatus: typeof VS_EXEC_COMPONENT_STATUS;
  readonly physicalSiliconStatus: typeof VS_EXEC_PHYSICAL_STATUS;
  readonly physicalBoardNote: typeof VS_EXEC_PHYSICAL_BOARD_NOTE;
  readonly reason: string;
}

export type VsExecutionOutcome = VsExecutionSuccess | VsExecutionRejection;

interface MutableVsMachine {
  regs: Int32Array;
  pc: number;
  cycleCount: number;
  instructionCount: number;
  memoryReads: number;
  memoryWrites: number;
  barrierChecks: number;
  opcodeCounts: Record<VsOpcode, number>;
  checkpoints: string[];
}

function nowMs(): number {
  return typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
}

function createMachine(seed: number): MutableVsMachine {
  const regs = new Int32Array(16);
  regs[0] = seed | 0;
  return {
    regs,
    pc: 0,
    cycleCount: 0,
    instructionCount: 0,
    memoryReads: 0,
    memoryWrites: 0,
    barrierChecks: 0,
    opcodeCounts: {
      LOAD: 0,
      STORE: 0,
      MAC32: 0,
      MODP_MAC: 0,
      CMP_SWAP: 0,
      BARRIER_COMMIT: 0,
      HALT: 0,
    },
    checkpoints: [],
  };
}

function recordOp(m: MutableVsMachine, op: VsOpcode, cycles: number, count = 1): void {
  m.opcodeCounts[op] += count;
  m.instructionCount += count;
  m.cycleCount += cycles * count;
  m.pc = (m.pc + count) >>> 0;
}

function checkpointState(m: MutableVsMachine, tag: string): string {
  const snap = {
    tag,
    pc: m.pc,
    cycleCount: m.cycleCount,
    instructionCount: m.instructionCount,
    memoryReads: m.memoryReads,
    memoryWrites: m.memoryWrites,
    barrierChecks: m.barrierChecks,
    registers: Array.from(m.regs),
  };
  const h = hashOf(snap);
  m.checkpoints.push(h);
  return h;
}

function execMatmul(m: MutableVsMachine, n: number, a: Int32Array, b: Int32Array): Int32Array {
  const c = new Int32Array(n * n);
  m.regs[1] = n | 0;
  checkpointState(m, "matmul_init");
  for (let i = 0; i < n; i += 1) {
    const ai = i * n;
    for (let j = 0; j < n; j += 1) {
      let acc = 0;
      for (let k = 0; k < n; k += 1) {
        const av = a[ai + k];
        const bv = b[k * n + j];
        acc = (acc + Math.imul(av, bv)) | 0;
      }
      m.memoryReads += 2 * n;
      recordOp(m, "LOAD", 1, 2 * n);
      recordOp(m, "MAC32", 2, n);
      c[ai + j] = acc;
      m.memoryWrites += 1;
      recordOp(m, "STORE", 1, 1);
      m.regs[2] = acc;
      m.regs[3] = (i * n + j) | 0;
    }
  }
  return c;
}

function execGram(m: MutableVsMachine, n: number, a: Int32Array): Int32Array {
  const c = new Int32Array(n * n);
  m.regs[1] = n | 0;
  checkpointState(m, "gram_init");
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      let acc = 0;
      for (let k = 0; k < n; k += 1) {
        const kn = k * n;
        acc = (acc + Math.imul(a[kn + i], a[kn + j])) | 0;
      }
      m.memoryReads += 2 * n;
      recordOp(m, "LOAD", 1, 2 * n);
      recordOp(m, "MAC32", 2, n);
      c[i * n + j] = acc;
      m.memoryWrites += 1;
      recordOp(m, "STORE", 1, 1);
      m.regs[2] = acc;
      m.regs[3] = (i * n + j) | 0;
    }
  }
  return c;
}

function execSort(m: MutableVsMachine, data: Int32Array): Int32Array {
  const n = data.length;
  m.regs[1] = n | 0;
  checkpointState(m, "sort_init");
  // Deterministic bottom-up merge sort with explicit memory & comparison accounting
  let src = new Int32Array(n);
  for (let i = 0; i < n; i += 1) {
    src[i] = data[i];
  }
  m.memoryReads += n;
  m.memoryWrites += n;
  recordOp(m, "LOAD", 1, n);
  recordOp(m, "STORE", 1, n);

  let dst = new Int32Array(n);
  let cmpCount = 0;
  let moves = 0;
  for (let width = 1; width < n; width <<= 1) {
    for (let left = 0; left < n; left += width << 1) {
      const mid = Math.min(left + width, n);
      const right = Math.min(left + (width << 1), n);
      let i = left;
      let j = mid;
      let k = left;
      while (i < mid && j < right) {
        cmpCount += 1;
        if (src[i] <= src[j]) {
          dst[k++] = src[i++];
        } else {
          dst[k++] = src[j++];
        }
        moves += 1;
      }
      while (i < mid) {
        dst[k++] = src[i++];
        moves += 1;
      }
      while (j < right) {
        dst[k++] = src[j++];
        moves += 1;
      }
    }
    const tmp = src;
    src = dst;
    dst = tmp;
  }
  m.memoryReads += moves;
  m.memoryWrites += moves;
  recordOp(m, "LOAD", 1, moves);
  recordOp(m, "CMP_SWAP", 2, cmpCount);
  recordOp(m, "STORE", 1, moves);
  if (n > 0) {
    m.regs[2] = src[0];
    m.regs[3] = src[n - 1];
  }
  return src;
}

function execModpConv(m: MutableVsMachine, a: Int32Array, b: Int32Array): Int32Array {
  const n = a.length;
  const outLen = Math.max(0, n + b.length - 1);
  const out = new Int32Array(outLen);
  const p = VS_MODP_PRIME;
  m.regs[1] = n | 0;
  m.regs[4] = p;
  checkpointState(m, "modp_conv_init");
  const acc = new Float64Array(outLen);
  for (let i = 0; i < n; i += 1) {
    const ai = ((a[i] % p) + p) % p;
    for (let j = 0; j < b.length; j += 1) {
      const bj = ((b[j] % p) + p) % p;
      acc[i + j] = (acc[i + j] + ai * bj) % p;
    }
    m.memoryReads += b.length + 1;
    recordOp(m, "LOAD", 1, b.length + 1);
    recordOp(m, "MODP_MAC", 3, b.length);
  }
  for (let k = 0; k < outLen; k += 1) {
    out[k] = acc[k] | 0;
  }
  m.memoryWrites += outLen;
  recordOp(m, "STORE", 1, outLen);
  if (outLen > 0) {
    m.regs[2] = out[0];
    m.regs[3] = out[outLen - 1];
  }
  return out;
}

function deepFreezeRejection(reason: string): VsExecutionRejection {
  return Object.freeze({
    ok: false as const,
    contractVersion: VS_EXEC_CONTRACT_VERSION,
    componentStatus: VS_EXEC_COMPONENT_STATUS,
    physicalSiliconStatus: VS_EXEC_PHYSICAL_STATUS,
    physicalBoardNote: VS_EXEC_PHYSICAL_BOARD_NOTE,
    reason,
  });
}

/**
 * Execute one integer workload on the CPU-native SOFTWARE_EXECUTABLE Virtual Silicon machine.
 * Never throws on invalid input; returns a deeply frozen rejection object instead.
 */
export function executeVirtualSiliconWorkload(req: VsExecutionRequest): VsExecutionOutcome {
  if (!req || typeof req !== "object") {
    return deepFreezeRejection("invalid_request");
  }
  if (!(FAMILY_IDS as readonly string[]).includes(req.family)) {
    return deepFreezeRejection("unsupported_family");
  }
  if (!Number.isInteger(req.seed)) {
    return deepFreezeRejection("invalid_seed");
  }
  if (!req.input || typeof req.input !== "object") {
    return deepFreezeRejection("invalid_input");
  }

  const t0 = nowMs();
  const machine = createMachine(req.seed);
  let output: Int32Array;

  if (req.family === "int-matmul") {
    if (req.input.kind !== "matrix-pair" || req.input.n <= 0) {
      return deepFreezeRejection("invalid_matrix_pair_input");
    }
    const expect = req.input.n * req.input.n;
    if (req.input.a.length !== expect || req.input.b.length !== expect) {
      return deepFreezeRejection("matrix_pair_dimension_mismatch");
    }
    output = execMatmul(machine, req.input.n, req.input.a, req.input.b);
  } else if (req.family === "int-gram") {
    if (req.input.kind !== "matrix" || req.input.n <= 0) {
      return deepFreezeRejection("invalid_matrix_input");
    }
    const expect = req.input.n * req.input.n;
    if (req.input.a.length !== expect) {
      return deepFreezeRejection("matrix_dimension_mismatch");
    }
    output = execGram(machine, req.input.n, req.input.a);
  } else if (req.family === "int-sort") {
    if (req.input.kind !== "vector") {
      return deepFreezeRejection("invalid_vector_input");
    }
    output = execSort(machine, req.input.data);
  } else if (req.family === "modp-convolution") {
    if (req.input.kind !== "poly-pair" || req.input.a.length <= 0 || req.input.b.length <= 0) {
      return deepFreezeRejection("invalid_poly_pair_input");
    }
    output = execModpConv(machine, req.input.a, req.input.b);
  } else {
    // modp-poly-square
    if (req.input.kind !== "poly" || req.input.a.length <= 0) {
      return deepFreezeRejection("invalid_poly_input");
    }
    output = execModpConv(machine, req.input.a, req.input.a);
  }

  // Barrier commit & halt
  machine.barrierChecks += 1;
  recordOp(machine, "BARRIER_COMMIT", 4, 1);
  const outputSha256 = sha256Typed(output);
  machine.regs[14] = output.length | 0;
  machine.regs[15] = 1;
  recordOp(machine, "HALT", 1, 1);
  const stateHash = checkpointState(machine, "halt");
  const traceSha256 = hashOf({
    contractVersion: VS_EXEC_CONTRACT_VERSION,
    family: req.family,
    seed: req.seed,
    outputSha256,
    checkpoints: machine.checkpoints,
  });
  const elapsedMs = Math.max(0.0001, Number((nowMs() - t0).toFixed(4)));

  const finalState: VsArchitecturalState = Object.freeze({
    registers: Object.freeze(Array.from(machine.regs)),
    pc: machine.pc,
    cycleCount: machine.cycleCount,
    instructionCount: machine.instructionCount,
    memoryReads: machine.memoryReads,
    memoryWrites: machine.memoryWrites,
    barrierChecks: machine.barrierChecks,
    opcodeCounts: Object.freeze({ ...machine.opcodeCounts }),
    stateHash,
  });

  return Object.freeze({
    ok: true as const,
    contractVersion: VS_EXEC_CONTRACT_VERSION,
    componentStatus: VS_EXEC_COMPONENT_STATUS,
    physicalSiliconStatus: VS_EXEC_PHYSICAL_STATUS,
    physicalBoardNote: VS_EXEC_PHYSICAL_BOARD_NOTE,
    family: req.family,
    seed: req.seed,
    outputLength: output.length,
    outputSha256,
    output,
    finalState,
    traceSha256,
    elapsedMs,
  });
}
