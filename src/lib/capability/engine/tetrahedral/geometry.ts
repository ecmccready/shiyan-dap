/**
 * Exact tetrahedral directions for the experimental software cell.
 * Read-only with respect to the Level 4 plant. This file does not simulate RTL.
 */
import { sha256Text, stableJson } from "../hash";

export const TOLERANCE = 1e-12;

export type Vec3 = readonly [number, number, number];

export const VECTOR_IDS = ["v1", "v2", "v3", "v4"] as const;
export type VectorId = (typeof VECTOR_IDS)[number];

/** Raw tetrahedral vectors. ||v_i|| = sqrt(3) before normalization. */
export const RAW: Record<VectorId, Vec3> = {
  v1: [1, 1, 1],
  v2: [1, -1, -1],
  v3: [-1, 1, -1],
  v4: [-1, -1, 1],
};

const SQRT3 = Math.sqrt(3);

function divideBySqrt3(v: Vec3): Vec3 {
  return [v[0] / SQRT3, v[1] / SQRT3, v[2] / SQRT3];
}

/** v_i / ||v_i||, with ||v_i|| = sqrt(3). */
export const NORMALIZED: Record<VectorId, Vec3> = {
  v1: divideBySqrt3(RAW.v1),
  v2: divideBySqrt3(RAW.v2),
  v3: divideBySqrt3(RAW.v3),
  v4: divideBySqrt3(RAW.v4),
};

export const PAIR_DOT_TARGET = -1 / 3;
export const ANGLE_DEGREES = (Math.acos(PAIR_DOT_TARGET) * 180) / Math.PI;

export const NORMALIZATION_LABEL = "v_i / ||v_i|| with ||v_i|| = sqrt(3)";

/** Counts arithmetic operations and comparisons. Verification checks use `verify`. */
export class OpCounter {
  base = 0;
  verification = 0;
  /** Inter-cell routing and coordination. Not part of `base` or `verification`. */
  coordination = 0;

  add(n = 1): void {
    if (!Number.isInteger(n) || n < 0) throw new Error("operation count must be a non-negative integer");
    this.base += n;
  }

  verify(n = 1): void {
    if (!Number.isInteger(n) || n < 0) throw new Error("verification count must be a non-negative integer");
    this.verification += n;
  }

  coordinate(n = 1): void {
    if (!Number.isInteger(n) || n < 0) throw new Error("coordination count must be a non-negative integer");
    this.coordination += n;
  }
}

export function dot(a: Vec3, b: Vec3, ops?: OpCounter): number {
  ops?.add(5);
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function add3(a: Vec3, b: Vec3, ops?: OpCounter): Vec3 {
  ops?.add(3);
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function sum3(vectors: readonly Vec3[], ops?: OpCounter): Vec3 {
  let acc: Vec3 = [0, 0, 0];
  for (const vector of vectors) acc = add3(acc, vector, ops);
  return acc;
}

export function norm(a: Vec3, ops?: OpCounter): number {
  const squared = dot(a, a, ops);
  ops?.add(1);
  return Math.sqrt(squared);
}

/** Projection of `a` onto a direction. The tetrahedral directions passed here are already unit length. */
export function projectOnto(a: Vec3, direction: Vec3, ops?: OpCounter): Vec3 {
  const scale = dot(a, direction, ops);
  ops?.add(3);
  return [scale * direction[0], scale * direction[1], scale * direction[2]];
}

export function cosine(a: Vec3, b: Vec3, ops?: OpCounter): number | null {
  const na = norm(a, ops);
  const nb = norm(b, ops);
  ops?.add(2);
  if (na < TOLERANCE || nb < TOLERANCE) return null;
  const product = dot(a, b, ops);
  ops?.add(2);
  return product / (na * nb);
}

export function balanceNorm(vectors: readonly Vec3[], ops?: OpCounter): number {
  return norm(sum3(vectors, ops), ops);
}

export function pairIds(): readonly (readonly [VectorId, VectorId])[] {
  const pairs: Array<[VectorId, VectorId]> = [];
  for (let i = 0; i < VECTOR_IDS.length; i += 1) {
    for (let j = i + 1; j < VECTOR_IDS.length; j += 1) {
      pairs.push([VECTOR_IDS[i]!, VECTOR_IDS[j]!]);
    }
  }
  return pairs;
}

export function normalizedPayload(): { normalization: string; v1: Vec3; v2: Vec3; v3: Vec3; v4: Vec3 } {
  return {
    normalization: NORMALIZATION_LABEL,
    v1: [NORMALIZED.v1[0], NORMALIZED.v1[1], NORMALIZED.v1[2]],
    v2: [NORMALIZED.v2[0], NORMALIZED.v2[1], NORMALIZED.v2[2]],
    v3: [NORMALIZED.v3[0], NORMALIZED.v3[1], NORMALIZED.v3[2]],
    v4: [NORMALIZED.v4[0], NORMALIZED.v4[1], NORMALIZED.v4[2]],
  };
}

export function vectorSha256(): string {
  return sha256Text(stableJson(normalizedPayload()));
}

export type PairMeasurement = {
  readonly a: VectorId;
  readonly b: VectorId;
  readonly dot: number;
  readonly within_tolerance: boolean;
  readonly angle_degrees: number;
  readonly angle_within_tolerance: boolean;
};

export type GeometryReport = {
  readonly tolerance: number;
  readonly raw: Record<VectorId, Vec3>;
  readonly normalized: Record<VectorId, Vec3>;
  readonly raw_norm: Record<VectorId, number>;
  readonly norm: Record<VectorId, number>;
  readonly norms_are_one: boolean;
  readonly raw_sum: Vec3;
  readonly normalized_sum: Vec3;
  readonly zero_sum: boolean;
  readonly pairwise_dot_target: number;
  readonly pairwise_dots: readonly PairMeasurement[];
  readonly pairwise_dots_match_target: boolean;
  readonly pairwise_matrix: readonly (readonly number[])[];
  readonly angle_degrees_target: number;
  readonly angle_degrees: number;
  readonly equal_pairwise_angle: boolean;
  readonly vector_sha256: string;
  readonly normalization: string;
  readonly operations: number;
  readonly pass: boolean;
};

function near(value: number, target: number): boolean {
  return Math.abs(value - target) <= TOLERANCE;
}

export function verifyGeometry(): GeometryReport {
  const ops = new OpCounter();
  const rawNorm = {} as Record<VectorId, number>;
  const unitNorm = {} as Record<VectorId, number>;
  for (const id of VECTOR_IDS) {
    rawNorm[id] = norm(RAW[id], ops);
    unitNorm[id] = norm(NORMALIZED[id], ops);
  }
  const rawSum = sum3(VECTOR_IDS.map((id) => RAW[id]), ops);
  const normalizedSum = sum3(VECTOR_IDS.map((id) => NORMALIZED[id]), ops);
  const matrix: number[][] = [];
  for (const rowId of VECTOR_IDS) {
    const row: number[] = [];
    for (const colId of VECTOR_IDS) row.push(dot(NORMALIZED[rowId], NORMALIZED[colId], ops));
    matrix.push(row);
  }
  const pairs: PairMeasurement[] = pairIds().map(([a, b]) => {
    const value = dot(NORMALIZED[a], NORMALIZED[b], ops);
    ops.add(1);
    const degrees = (Math.acos(value) * 180) / Math.PI;
    return {
      a,
      b,
      dot: value,
      within_tolerance: near(value, PAIR_DOT_TARGET),
      angle_degrees: degrees,
      angle_within_tolerance: near(degrees, ANGLE_DEGREES),
    };
  });
  const normsAreOne = VECTOR_IDS.every((id) => near(unitNorm[id], 1));
  const zeroSum = near(normalizedSum[0], 0) && near(normalizedSum[1], 0) && near(normalizedSum[2], 0)
    && rawSum[0] === 0 && rawSum[1] === 0 && rawSum[2] === 0;
  const dotsMatch = pairs.length === 6 && pairs.every((pair) => pair.within_tolerance);
  const equalAngle = pairs.every((pair) => pair.angle_within_tolerance);
  const pass = normsAreOne && zeroSum && dotsMatch && equalAngle && near(ANGLE_DEGREES, 109.47122063449069);
  return {
    tolerance: TOLERANCE,
    raw: RAW,
    normalized: NORMALIZED,
    raw_norm: rawNorm,
    norm: unitNorm,
    norms_are_one: normsAreOne,
    raw_sum: rawSum,
    normalized_sum: normalizedSum,
    zero_sum: zeroSum,
    pairwise_dot_target: PAIR_DOT_TARGET,
    pairwise_dots: pairs,
    pairwise_dots_match_target: dotsMatch,
    pairwise_matrix: matrix,
    angle_degrees_target: ANGLE_DEGREES,
    angle_degrees: ANGLE_DEGREES,
    equal_pairwise_angle: equalAngle,
    vector_sha256: vectorSha256(),
    normalization: NORMALIZATION_LABEL,
    operations: ops.base,
    pass,
  };
}
