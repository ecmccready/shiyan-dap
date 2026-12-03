/**
 * Vectors for the experimental V0.3 face-sum Verilog fragment.
 * Expected faces come from the frozen V0 cell. Recovery must match that cell before a vector is emitted.
 */
import { step, type VertexFeatures, type VertexState } from "./cell";
import { encodeFaceSumStub, recoverSkippedFaces } from "./skip-recovery";
import { MISS_RATE_BINS, RTL_SIM_FEATURE_GRID, buildVirtualSiliconV03Bin } from "./suite-v03";

function hex(value: number): string {
  return value.toString(16).padStart(4, "0");
}

function vectorLine(features: VertexFeatures): string {
  const cell = step(features);
  const compressed = encodeFaceSumStub(cell.state);
  const recovered = recoverSkippedFaces(cell.state, compressed.total);
  if (recovered.faces.join(",") !== cell.faces.join(",")) {
    throw new Error("face-sum recovery drifted from the cell while building RTL vectors");
  }
  const words: number[] = [
    cell.state[0],
    cell.state[1],
    cell.state[2],
    cell.state[3],
    compressed.total,
    cell.faces[0],
    cell.faces[1],
    cell.faces[2],
    cell.faces[3],
  ];
  return words.map(hex).join(" ");
}

export function buildFaceSumVectorText(): { readonly text: string; readonly vectors: number } {
  const lines: string[] = [];
  const seen = new Set<string>();
  const push = (features: VertexFeatures) => {
    const key = features.join(",");
    if (seen.has(key)) return;
    seen.add(key);
    lines.push(vectorLine(features));
  };
  for (const bin of MISS_RATE_BINS) {
    const first = new Set<string>();
    for (const task of buildVirtualSiliconV03Bin(bin)) {
      if (first.has(task.signature)) continue;
      first.add(task.signature);
      push(task.features);
    }
  }
  for (const a of RTL_SIM_FEATURE_GRID) {
    for (const b of RTL_SIM_FEATURE_GRID) {
      for (const c of RTL_SIM_FEATURE_GRID) {
        for (const d of RTL_SIM_FEATURE_GRID) push([a, b, c, d]);
      }
    }
  }
  if (lines.length === 0) throw new Error("RTL vector list is empty");
  return { text: `${lines.join("\n")}\n`, vectors: lines.length };
}

export function residueOf(state: VertexState): number {
  return encodeFaceSumStub(state).total;
}
