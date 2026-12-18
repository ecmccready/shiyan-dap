/**
 * aethel.model-xval/1 — Independently testable software models and cross-validation engine.
 *
 * Pure TypeScript, zero Node-only imports, zero DB writes, zero API routes, zero UI coupling.
 */
export {
  VS_EXEC_COMPONENT_STATUS,
  VS_EXEC_CONTRACT_VERSION,
  VS_EXEC_PHYSICAL_BOARD_NOTE,
  VS_EXEC_PHYSICAL_STATUS,
  VS_MODP_PRIME,
  executeVirtualSiliconWorkload,
  type VsArchitecturalState,
  type VsExecutionOutcome,
  type VsExecutionRejection,
  type VsExecutionRequest,
  type VsExecutionSuccess,
  type VsOpcode,
} from "./virtual-silicon-exec";

export {
  SCP4D_ADDR_W,
  SCP4D_DEPTH,
  SCP4D_FAN,
  SCP4D_SW_COMPONENT_STATUS,
  SCP4D_SW_CONTRACT_VERSION,
  SCP4D_SW_PHYSICAL_BOARD_NOTE,
  SCP4D_SW_PHYSICAL_STATUS,
  buildScp4dGoldenVectors,
  computeScp4dSemanticReference,
  executeScp4dProgram,
  type Scp4dDecisionOutput,
  type Scp4dExecutionOutcome,
  type Scp4dExecutionRejection,
  type Scp4dExecutionResult,
  type Scp4dFanoutRule,
  type Scp4dGoldenVector,
  type Scp4dInputBeat,
  type Scp4dProgramSpec,
  type Scp4dRtlModuleId,
  type Scp4dSemanticReferenceResult,
} from "./scp4d-processor";

export {
  DEFAULT_CROSS_VALIDATION_OPTIONS,
  MODEL_XVAL_BOUNDARY_STATEMENT,
  MODEL_XVAL_CONTRACT_VERSION,
  MODEL_XVAL_LABELS,
  recomputeCrossValidationCertificateSha256,
  runSoftwareModelCrossValidation,
  serializeCrossValidationCertificate,
  type ConvergenceCrossValidationSummary,
  type CrossValidationCertificate,
  type CrossValidationCertificatePayload,
  type CrossValidationOptions,
  type CrossValidationOutcome,
  type CrossValidationRejection,
  type CrossValidationSuccess,
  type FamilyCrossValidationRow,
  type Scp4dCrossValidationRow,
  type Scp4dEquivalenceProof,
} from "./cross-validator";
