/**
 * Virtual Silicon V0 tetrahedral cell. Software simulation only.
 * One cell: 4 vertices, 6 undirected edges, 4 triangular faces, integer state.
 * This module does not write Level 4, does not claim a physical chip, and does not import RTL.
 */
export const MODULUS = 65536;

export const VERTICES = [0, 1, 2, 3] as const;
export const VERTEX_NAMES = ["V_0", "V_1", "V_2", "V_3"] as const;

/** Undirected edges of K4, the complete graph on the four vertices. */
export const EDGES = [
  [0, 1],
  [0, 2],
  [0, 3],
  [1, 2],
  [1, 3],
  [2, 3],
] as const;

/** The four triangular faces. */
export const FACES = [
  [0, 1, 2],
  [0, 1, 3],
  [0, 2, 3],
  [1, 2, 3],
] as const;

/** Pre-registered inner-loop lengths. Frozen before the benchmark runs. */
export const VERTEX_STEPS = 8;
export const FACE_STEPS = 4;

export type VertexFeatures = readonly [number, number, number, number];
export type VertexState = readonly [number, number, number, number];

export type GeometrySummary = {
  readonly vertices: 4;
  readonly edges: 6;
  readonly faces: 4;
  readonly euler: 2;
  readonly vertexNames: readonly ["V_0", "V_1", "V_2", "V_3"];
  readonly edgesList: readonly (readonly [number, number])[];
  readonly facesList: readonly (readonly [number, number, number])[];
};

export function eulerCharacteristic(): number {
  return VERTICES.length - EDGES.length + FACES.length;
}

export function geometrySummary(): GeometrySummary {
  assertTetrahedralGeometry();
  return {
    vertices: 4,
    edges: 6,
    faces: 4,
    euler: 2,
    vertexNames: VERTEX_NAMES,
    edgesList: EDGES.map((edge) => [edge[0], edge[1]] as const),
    facesList: FACES.map((face) => [face[0], face[1], face[2]] as const),
  };
}

export function assertTetrahedralGeometry(): void {
  if (VERTICES.length !== 4 || VERTEX_NAMES.length !== 4) {
    throw new Error("a tetrahedral cell has 4 vertices");
  }
  for (let index = 0; index < VERTEX_NAMES.length; index += 1) {
    if (VERTEX_NAMES[index] !== `V_${index}`) throw new Error("vertex names must be V_0 through V_3");
    if (VERTICES[index] !== index) throw new Error("vertex index drifted");
  }
  const edgeKeys = new Set<string>();
  for (const [a, b] of EDGES) {
    if (!Number.isInteger(a) || !Number.isInteger(b) || a === b || a < 0 || b < 0 || a > 3 || b > 3) {
      throw new Error("edge endpoints must be two distinct vertices");
    }
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (edgeKeys.has(key)) throw new Error("duplicate undirected edge");
    edgeKeys.add(key);
  }
  if (edgeKeys.size !== 6) throw new Error("a tetrahedral cell has 6 undirected edges");
  if ([...edgeKeys].sort().join(",") !== "0-1,0-2,0-3,1-2,1-3,2-3") {
    throw new Error("edge set drifted from (0,1), (0,2), (0,3), (1,2), (1,3), (2,3)");
  }
  const faceKeys = new Set<string>();
  for (const face of FACES) {
    if (new Set(face).size !== 3 || face.some((vertex) => vertex < 0 || vertex > 3)) {
      throw new Error("a face must be three distinct vertices");
    }
    const key = [...face].sort((left, right) => left - right).join("-");
    if (faceKeys.has(key)) throw new Error("duplicate face");
    faceKeys.add(key);
  }
  if (faceKeys.size !== 4) throw new Error("a tetrahedral cell has 4 faces");
  if (eulerCharacteristic() !== 2) throw new Error("Euler characteristic V - E + F must be 2");
}

export type DeclaredCellCosts = {
  readonly vertexOps: number;
  readonly faceOps: number;
  readonly outcomeOps: number;
  readonly computeOps: number;
  readonly edgeMessages: number;
  readonly communicationOps: number;
};

/**
 * Closed form for one full cell evaluation.
 * Vertex: load the feature, VERTEX_STEPS of (multiply, add feature, add step, mask), write S_i.
 * Face: init, FACE_STEPS of (add, add, add, mask), write the face value.
 * Outcome: init, then each face and each edge message is added and masked.
 * Each edge message is one undirected exchange: one add and one mask, counted as communicationOps.
 */
export function declaredCellCosts(): DeclaredCellCosts {
  assertTetrahedralGeometry();
  const vertexOps = VERTICES.length * (1 + VERTEX_STEPS * 4 + 1);
  const faceOps = FACES.length * (1 + FACE_STEPS * 4 + 1);
  const outcomeOps = 1 + FACES.length * 2 + EDGES.length * 2;
  return {
    vertexOps,
    faceOps,
    outcomeOps,
    computeOps: vertexOps + faceOps + outcomeOps,
    edgeMessages: EDGES.length,
    communicationOps: EDGES.length * 2,
  };
}

export type CellStep = {
  readonly state: VertexState;
  readonly faces: VertexState;
  readonly outcome: number;
  readonly computeOps: number;
  readonly vertexOps: number;
  readonly faceOps: number;
  readonly outcomeOps: number;
  readonly edgeMessages: number;
  readonly communicationOps: number;
};

function assertFeature(features: VertexFeatures): void {
  if (features.length !== 4 || features.some((value) => !Number.isInteger(value) || value < 1 || value > 250)) {
    throw new Error("vertex features must be four integers from 1 through 250");
  }
}

/**
 * Deterministic integer update. S_i is the local state of this task.
 * The same features always produce the same state and outcome.
 * The state is not a running accumulator across tasks.
 */
export function step(features: VertexFeatures): CellStep {
  assertFeature(features);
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

  let communicationOps = 0;
  let edgeMessages = 0;
  const edgeSums: number[] = [];
  for (const [left, right] of EDGES) {
    edgeSums.push((stateValues[left]! + stateValues[right]!) & (MODULUS - 1));
    edgeMessages += 1;
    communicationOps += 2;
  }

  let faceOps = 0;
  const faceValues = [0, 0, 0, 0];
  for (let face = 0; face < FACES.length; face += 1) {
    const [i, j, k] = FACES[face]!;
    let acc = 0;
    faceOps += 1;
    for (let index = 0; index < FACE_STEPS; index += 1) {
      acc = (acc + stateValues[i]! + stateValues[j]! + stateValues[k]!) & (MODULUS - 1);
      faceOps += 4;
    }
    faceValues[face] = acc;
    faceOps += 1;
  }

  let outcomeOps = 0;
  let outcome = 0;
  outcomeOps += 1;
  for (const face of faceValues) {
    outcome = (outcome + face) & (MODULUS - 1);
    outcomeOps += 2;
  }
  for (const message of edgeSums) {
    outcome = (outcome + message) & (MODULUS - 1);
    outcomeOps += 2;
  }

  const declared = declaredCellCosts();
  if (
    vertexOps !== declared.vertexOps
    || faceOps !== declared.faceOps
    || outcomeOps !== declared.outcomeOps
    || edgeMessages !== declared.edgeMessages
    || communicationOps !== declared.communicationOps
  ) {
    throw new Error("cell step counters drifted from the declared cost formula");
  }
  const computeOps = vertexOps + faceOps + outcomeOps;
  return {
    state: [stateValues[0]!, stateValues[1]!, stateValues[2]!, stateValues[3]!],
    faces: [faceValues[0]!, faceValues[1]!, faceValues[2]!, faceValues[3]!],
    outcome,
    computeOps,
    vertexOps,
    faceOps,
    outcomeOps,
    edgeMessages,
    communicationOps,
  };
}
