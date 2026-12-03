/**
 * Virtual Silicon V0.2 4D-SCP STUB. Software placeholder only.
 * On a memory miss the stub skips the four face updates and reconstructs them
 * from the vertex-sum residue. This is not the RTL 4D-SCP hardware.
 * It is not wired to a production route. No byte, energy, or bandwidth saving is claimed.
 */
import {
  EDGES,
  FACE_STEPS,
  FACES,
  MODULUS,
  VERTEX_STEPS,
  VERTICES,
  declaredCellCosts,
  type VertexFeatures,
  type VertexState,
} from "./cell";

export const SCP_STUB_LABEL =
  "4D-SCP STUB — bit-exact face-sum skip-and-recovery placeholder. This is not the RTL 4D-SCP hardware.";

export const SCP_STUB_KIND = "bit-exact face-sum skip-and-recovery placeholder";

/** Frozen header for the face-sum compressed form. */
export const FACE_SUM_HEADER = 1;

export const SCP_STUB_ENCODED_INTEGERS = 2;
export const SCP_STUB_RAW_FACE_INTEGERS = 4;

/**
 * Faces skipped on a memory miss, in cell face order.
 * The opposite vertex is the one vertex that face does not contain.
 */
export const SKIPPED_FACE_UPDATES = [
  { face: 0, vertices: [0, 1, 2], opposite: 3, name: "F_012" },
  { face: 1, vertices: [0, 1, 3], opposite: 2, name: "F_013" },
  { face: 2, vertices: [0, 2, 3], opposite: 1, name: "F_023" },
  { face: 3, vertices: [1, 2, 3], opposite: 0, name: "F_123" },
] as const;

export const STUB_OP_LEDGER = [
  "read S0",
  "read S1",
  "read S2",
  "read S3",
  "emit header",
  "add S0+S1",
  "add S2+S3",
  "add pair01+pair23",
  "mask vertex-sum residue",
  "write compressed total",
  "read header",
  "compare header to frozen face-sum code",
] as const;

const RECOVERY_FACE_OPS = [
  "subtract opposite vertex",
  "mask residue",
  "multiply residue by frozen FACE_STEPS",
  "mask face",
  "write face",
] as const;

export const RECOVERY_OP_LEDGER: readonly string[] = [
  "read compressed total",
  ...SKIPPED_FACE_UPDATES.flatMap((row) => RECOVERY_FACE_OPS.map((op) => `${row.name}: ${op}`)),
];

export const SCP_STUB_MISS_OPS = STUB_OP_LEDGER.length;
export const RECOVERY_OPS = 1 + SKIPPED_FACE_UPDATES.length * RECOVERY_FACE_OPS.length;

export const RECOVERY_RULE =
  "On a memory miss, after the four vertex updates and before the outcome fold, Arm G skips every face update. The skipped faces are face 0 on vertices (0, 1, 2) opposite vertex 3, face 1 on vertices (0, 1, 3) opposite vertex 2, face 2 on vertices (0, 2, 3) opposite vertex 1, and face 3 on vertices (1, 2, 3) opposite vertex 0. The reference face update sets an accumulator to 0 and, for FACE_STEPS = 4, replaces it with (accumulator + S_i + S_j + S_k) mod 65536. That result equals (4 * (S_i + S_j + S_k)) mod 65536. The 4D-SCP STUB reads S0, S1, S2, and S3, emits header 1, adds S0+S1, adds S2+S3, adds those pair sums, masks the sum with 65535, and writes that residue as T. It then reads the header and compares it to 1. The compressed form is (header, T). Recovery reads T once. For each skipped face, with opposite vertex v, it subtracts S_v from T, masks with 65535, multiplies by the frozen FACE_STEPS value 4, masks with 65535, and writes the face. Because S_i + S_j + S_k is congruent to T - S_v modulo 65536, the written face equals the skipped update bit for bit. Vertex updates, the six edge messages, and the outcome fold still run. Their operation counts are unchanged.";

export const HIT_RULE =
  "On a memory hit, Arm G performs zero 4D-SCP stub operations and zero recovery operations. It does not encode a compressed form and it does not reconstruct faces. It reuses the stored vertex state and the stored outcome through the same V0 causal verified memory as Arm B. Reused tasks perform zero vertex updates, zero face updates, zero edge messages, and zero outcome folds. The V0 record does not hold faces.";

export const SCOPE_RULE =
  "This test proves one mechanism: the 4D-SCP STUB face-sum skip-and-recovery on a memory miss. It adds no architectural level, no cell type, and no memory system. The cell is the V0 tetrahedral cell. The memory is the V0 causal verified memory.";

export const HARDWARE_GATE_RULE =
  "The hardware translation gate answers yes only when the skip-and-recovery datapath is fixed-width arithmetic modulo 65536, the skipped set is the frozen four faces, and that datapath does not allocate. If the answer is no, hardware_path_verdict is INSUFFICIENT_EVIDENCE. A yes answer emits no RTL and is not a hardware measurement.";

export const ENERGY_ESTIMATES = "not measured — needs real board";

export function skippedFaceOps(): number {
  return declaredCellCosts().faceOps;
}

export function assertSkipTable(): void {
  if (RECOVERY_OP_LEDGER.length !== RECOVERY_OPS) {
    throw new Error("recovery ledger length drifted from the declared recovery operation count");
  }
  if (STUB_OP_LEDGER.length !== SCP_STUB_MISS_OPS) {
    throw new Error("stub ledger length drifted");
  }
  if (SKIPPED_FACE_UPDATES.length !== FACES.length || FACES.length !== 4) {
    throw new Error("the skipped face subset must be the four tetrahedral faces");
  }
  if (FACE_STEPS !== 4 || MODULUS !== 65536) {
    throw new Error("the face-sum identity is frozen at FACE_STEPS = 4 and modulus 65536");
  }
  for (let index = 0; index < FACES.length; index += 1) {
    const face = FACES[index]!;
    const row = SKIPPED_FACE_UPDATES[index]!;
    if (row.face !== index || row.vertices[0] !== face[0] || row.vertices[1] !== face[1] || row.vertices[2] !== face[2]) {
      throw new Error("skipped face table drifted from the cell face list");
    }
    if (row.opposite === face[0] || row.opposite === face[1] || row.opposite === face[2]) {
      throw new Error("opposite vertex lies on its face");
    }
    const ids = [face[0], face[1], face[2], row.opposite];
    const distinct = ids[0] !== ids[1] && ids[0] !== ids[2] && ids[0] !== ids[3]
      && ids[1] !== ids[2] && ids[1] !== ids[3] && ids[2] !== ids[3];
    if (!distinct || ids.some((id) => id < 0 || id > 3)) {
      throw new Error("a face and its opposite vertex must cover the tetrahedron");
    }
  }
  const costs = declaredCellCosts();
  if (costs.faceOps !== 72 || costs.vertexOps !== 136 || costs.outcomeOps !== 21 || costs.computeOps !== 229) {
    throw new Error("declared cell costs drifted from the frozen V0 formulas");
  }
}

export type CompressedFaceSum = {
  readonly header: number;
  readonly total: number;
  readonly ops: number;
};

/** Encode the vertex-sum residue. Count every inspect and arithmetic step in the ledger. */
export function encodeFaceSumStub(state: VertexState): CompressedFaceSum {
  assertSkipTable();
  if (state.length !== 4 || state.some((value) => !Number.isInteger(value) || value < 0 || value >= MODULUS)) {
    throw new Error("4D-SCP stub face-sum input must be four residues modulo 65536");
  }
  let ops = 0;
  const s0 = state[0]!;
  ops += 1;
  const s1 = state[1]!;
  ops += 1;
  const s2 = state[2]!;
  ops += 1;
  const s3 = state[3]!;
  ops += 1;
  const header = FACE_SUM_HEADER;
  ops += 1;
  const pair01 = s0 + s1;
  ops += 1;
  const pair23 = s2 + s3;
  ops += 1;
  const sum = pair01 + pair23;
  ops += 1;
  const total = sum & (MODULUS - 1);
  ops += 1;
  const written = total;
  ops += 1;
  const headerRead = header;
  ops += 1;
  const headerOk = headerRead === FACE_SUM_HEADER;
  ops += 1;
  if (!headerOk) throw new Error("4D-SCP stub face-sum header mismatch");
  if (ops !== SCP_STUB_MISS_OPS || written !== total) {
    throw new Error(`4D-SCP stub counted ${ops} operations, declared ${SCP_STUB_MISS_OPS}`);
  }
  return { header, total: written, ops };
}

export function recoverSkippedFaces(
  state: VertexState,
  total: number,
): { readonly faces: VertexState; readonly ops: number } {
  assertSkipTable();
  if (!Number.isInteger(total) || total < 0 || total >= MODULUS) {
    throw new Error("compressed vertex-sum residue is out of range");
  }
  let ops = 0;
  const compressedTotal = total;
  ops += 1;
  const faces = [0, 0, 0, 0];
  for (let index = 0; index < SKIPPED_FACE_UPDATES.length; index += 1) {
    const opposite = SKIPPED_FACE_UPDATES[index]!.opposite;
    const diff = compressedTotal - state[opposite]!;
    ops += 1;
    const residue = diff & (MODULUS - 1);
    ops += 1;
    const scaled = Math.imul(residue, FACE_STEPS);
    ops += 1;
    const value = scaled & (MODULUS - 1);
    ops += 1;
    faces[index] = value;
    ops += 1;
  }
  if (ops !== RECOVERY_OPS) throw new Error(`face recovery counted ${ops} operations, declared ${RECOVERY_OPS}`);
  return { faces: [faces[0]!, faces[1]!, faces[2]!, faces[3]!], ops };
}

export type MissEvaluation = {
  readonly state: VertexState;
  readonly faces: VertexState;
  readonly outcome: number;
  readonly vertexOps: number;
  readonly faceOps: number;
  readonly outcomeOps: number;
  readonly computeOps: number;
  readonly edgeMessages: number;
  readonly communicationOps: number;
  readonly scpStubOps: number;
  readonly recoveryOps: number;
  readonly computationsAvoided: number;
  readonly compressed: CompressedFaceSum;
};

function assertFeature(features: VertexFeatures): void {
  if (features.length !== 4 || features.some((value) => !Number.isInteger(value) || value < 1 || value > 250)) {
    throw new Error("vertex features must be four integers from 1 through 250");
  }
}

/**
 * Memory-miss evaluation. Vertex updates, edge messages, and the outcome fold
 * match the reference cell. The four face loops do not run.
 */
export function evaluateMemoryMiss(features: VertexFeatures): MissEvaluation {
  assertFeature(features);
  const costs = declaredCellCosts();
  let vertexOps = 0;
  const stateValues = [0, 0, 0, 0];
  for (let vertex = 0; vertex < VERTICES.length; vertex += 1) {
    let local = features[vertex]!;
    vertexOps += 1;
    const coefficient = vertex + 3;
    for (let index = 0; index < VERTEX_STEPS; index += 1) {
      local = (Math.imul(local, coefficient) + features[vertex]! + index) & (MODULUS - 1);
      vertexOps += 4;
    }
    stateValues[vertex] = local;
    vertexOps += 1;
  }
  const state: VertexState = [stateValues[0]!, stateValues[1]!, stateValues[2]!, stateValues[3]!];

  let communicationOps = 0;
  let edgeMessages = 0;
  const edgeSums: number[] = [];
  for (const [left, right] of EDGES) {
    edgeSums.push((state[left]! + state[right]!) & (MODULUS - 1));
    edgeMessages += 1;
    communicationOps += 2;
  }

  const faceOps = 0;
  const compressed = encodeFaceSumStub(state);
  const recovered = recoverSkippedFaces(state, compressed.total);

  let outcomeOps = 0;
  let outcome = 0;
  outcomeOps += 1;
  for (const face of recovered.faces) {
    outcome = (outcome + face) & (MODULUS - 1);
    outcomeOps += 2;
  }
  for (const message of edgeSums) {
    outcome = (outcome + message) & (MODULUS - 1);
    outcomeOps += 2;
  }

  if (vertexOps !== costs.vertexOps) throw new Error("vertex operation count drifted on a skip miss");
  if (faceOps !== 0) throw new Error("a skip miss performed a face update");
  if (outcomeOps !== costs.outcomeOps) throw new Error("outcome operation count drifted on a skip miss");
  if (edgeMessages !== costs.edgeMessages || communicationOps !== costs.communicationOps) {
    throw new Error("edge traffic drifted on a skip miss");
  }
  if (compressed.ops !== SCP_STUB_MISS_OPS || recovered.ops !== RECOVERY_OPS) {
    throw new Error("stub or recovery operation count drifted");
  }
  const computeOps = vertexOps + faceOps + outcomeOps;
  if (computeOps !== costs.vertexOps + costs.outcomeOps) throw new Error("skip-miss computeOps drifted");
  return {
    state,
    faces: recovered.faces,
    outcome,
    vertexOps,
    faceOps,
    outcomeOps,
    computeOps,
    edgeMessages,
    communicationOps,
    scpStubOps: compressed.ops,
    recoveryOps: recovered.ops,
    computationsAvoided: costs.faceOps,
    compressed,
  };
}

export type HardwarePathVerdict = "INSUFFICIENT_EVIDENCE" | "expressible — no RTL emitted";

/**
 * Whether the frozen skip-and-recovery datapath is a finite deterministic RTL fragment.
 * This does not emit RTL. A no answer forces the hardware path to INSUFFICIENT_EVIDENCE.
 */
export function rtlExpressibility(): {
  readonly answer: "yes" | "no";
  readonly justification: string;
  readonly hardwarePathVerdict: HardwarePathVerdict;
  readonly rtlGenerated: false;
} {
  assertSkipTable();
  const fixedWidth = MODULUS === 65536 && (MODULUS & (MODULUS - 1)) === 0;
  const bounded = SKIPPED_FACE_UPDATES.length === 4
    && FACE_STEPS === 4
    && RECOVERY_OPS === 21
    && SCP_STUB_MISS_OPS === 12
    && RECOVERY_OP_LEDGER.length === RECOVERY_OPS
    && STUB_OP_LEDGER.length === SCP_STUB_MISS_OPS;
  const answer = fixedWidth && bounded ? "yes" : "no";
  const justification = answer === "yes"
    ? "The datapath is a fixed sequence of 16-bit adds, one subtraction, masks, and a multiply by the constant 4 over exactly four faces, with frozen bounds and no dynamic allocation."
    : "The datapath is not a fixed-width, bounded, allocation-free fragment, so a hardware path is not evidenced.";
  return {
    answer,
    justification,
    hardwarePathVerdict: answer === "no" ? "INSUFFICIENT_EVIDENCE" : "expressible — no RTL emitted",
    rtlGenerated: false,
  };
}
