import type { CandidateSpec, MatrixWorkload, PlaneWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { materializeMatrixCandidate } from "../src/lib/optimization-intelligence-plane/m687-engines";
import { llmCommand, matrixCommand } from "../src/lib/optimization-intelligence-plane/m687-runtime";

export function materializeCandidateForVerify(workload: PlaneWorkload, candidate: CandidateSpec): CandidateSpec {
  if (workload.family === "small_matrix_kernel") {
    return materializeMatrixCandidate(workload as MatrixWorkload, candidate);
  }
  return candidate;
}

export { llmCommand, matrixCommand };
