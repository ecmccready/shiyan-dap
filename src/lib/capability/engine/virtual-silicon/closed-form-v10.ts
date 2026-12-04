/**
 * Virtual Silicon V1.0 fairness reference: the V0 cell evaluated with the same closed forms the V1.0 admission chain
 * and the V1.0 write path use. Vertex: S_v = (A_v * f_v + K_v) mod 65536 (proved over 1..250 in V0.9).
 * Faces: face = 4 * (T - S_opposite) mod 65536 with T = S0 + S1 + S2 + S3 (the V0.2 face-sum identity).
 * Outcome and edge messages use the V0 rule unchanged. Software operation counts only. Not used by any hierarchical arm.
 */
import { MODULUS, type VertexFeatures, type VertexState } from "./cell";
import { VERTEX_AFFINE } from "./self-memory-v09";
import { SKIPPED_FACE_UPDATES } from "./skip-recovery";

/** Per vertex: load f, multiply, add K, mask, write S. */
export const CLOSED_VERTEX_OPS = 4 * 5;
/** T: 3 adds and 1 mask. Per face: subtract, mask, multiply by 4, mask, write. */
export const CLOSED_FACE_OPS = 4 + 4 * 5;

export const CLOSED_FORM_RULE =
  `Fairness arm (flat + same formulas): the flat protocol with every cell's two inner loops replaced by the closed forms that V1.0 uses to admit loaded records and to derive stored faces. Vertex loop: ${CLOSED_VERTEX_OPS} operations per cell instead of 136. Face loop: ${CLOSED_FACE_OPS} instead of 72. Outcome, edge messages, fold, feature crossings, publish, routes, and aggregation are the flat ledger unchanged, because the words they consume are identical (checked bit-exact on every cell against the pure V0 reference).`;

function mask(value: number): number {
  return value & (MODULUS - 1);
}

export function closedFormCell(features: VertexFeatures): { readonly state: VertexState; readonly faces: VertexState; readonly vertexOps: number; readonly faceOps: number } {
  let vertexOps = 0;
  const state = [0, 0, 0, 0];
  for (let vertex = 0; vertex < 4; vertex += 1) {
    const f = features[vertex]!;
    vertexOps += 1;
    const product = Math.imul(VERTEX_AFFINE[vertex]!.a, f);
    vertexOps += 1;
    const sum = product + VERTEX_AFFINE[vertex]!.k;
    vertexOps += 1;
    const value = mask(sum);
    vertexOps += 1;
    state[vertex] = value;
    vertexOps += 1;
  }
  let faceOps = 0;
  const total = mask(state[0]! + state[1]! + state[2]! + state[3]!);
  faceOps += 4;
  const faces = [0, 0, 0, 0];
  for (const row of SKIPPED_FACE_UPDATES) {
    const diff = total - state[row.opposite]!;
    faceOps += 1;
    const masked = mask(diff);
    faceOps += 1;
    const times = masked * 4;
    faceOps += 1;
    const value = mask(times);
    faceOps += 1;
    faces[row.face] = value;
    faceOps += 1;
  }
  if (vertexOps !== CLOSED_VERTEX_OPS || faceOps !== CLOSED_FACE_OPS) throw new Error("closed-form ledger drifted");
  return { state: [state[0]!, state[1]!, state[2]!, state[3]!], faces: [faces[0]!, faces[1]!, faces[2]!, faces[3]!], vertexOps, faceOps };
}
