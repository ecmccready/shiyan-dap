/**
 * aethel.convergence/1 — Software-native autonomous convergence foundation.
 *
 * Pure TypeScript, zero DB writes, zero API routes, zero Level 4 coupling.
 * CPU is the sole live customer execution substrate.
 */
export const CONVERGENCE_CONTRACT_VERSION = "aethel.convergence/1" as const;

export const CONVERGENCE_BOUNDARY_STATEMENT =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export {
  checkStructuralInvariants,
  computeBaselineReference,
  expectedOutputLength,
  runTamperedProbeSuite,
  verifyWithBarrierNode,
  type BarrierFailureReason,
  type BarrierVerificationResult,
  type TamperedProbeCase,
  type TamperedProbeSuiteResult,
} from "./barrier-node";

export {
  CrossWorkloadMemory,
  buildMemoryDescriptor,
  buildStructuralSignature,
  formatContextKey,
  type ArmMemoryStats,
  type MemoryContextDescriptor,
  type MemoryContextSnapshot,
  type MemoryObservationInput,
  type TransferPriorHint,
} from "./memory";

export {
  DEFAULT_DECISION_POLICY,
  selectExecutionArm,
  type ArmDecision,
  type CandidateArmScore,
  type DecisionPolicy,
  type DecisionReason,
} from "./decision-engine";

export {
  GENESIS_TRACE_HASH,
  runConvergenceBatch,
  runConvergenceStep,
  summarizeConvergenceBatch,
  type ConvergenceBatchSummary,
  type ConvergenceStepRequest,
  type ConvergenceTraceEntry,
  type ExecutionSubstrate,
} from "./loop";

export {
  CONVERGENCE_EVIDENCE_BOUNDARY_STATEMENT,
  CONVERGENCE_EVIDENCE_CONTRACT_VERSION,
  CONVERGENCE_EVIDENCE_LABELS,
  CONVERGENCE_EVIDENCE_SUBSTRATE,
  DEFAULT_CONVERGENCE_EVIDENCE_OPTIONS,
  composeConvergenceEvidence,
  recomputeConvergenceEvidenceSha256,
  type ConvergenceEvidenceBundle,
  type ConvergenceEvidenceOptions,
  type ConvergenceEvidenceOutcome,
  type ConvergenceEvidenceRejection,
  type ConvergenceEvidenceSuccess,
  type ConvergenceFamilyEvidenceRow,
} from "./evidence";
