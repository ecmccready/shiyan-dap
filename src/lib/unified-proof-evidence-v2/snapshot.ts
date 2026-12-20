/**
 * Frozen singleton snapshot for aethel.unified-proof-evidence/2 (M177).
 * Browser-safe, read-only, zero node: imports, zero network calls.
 */
import {
  buildUnifiedProofEvidenceV2Snapshot,
  type UnifiedProofEvidenceV2Snapshot,
} from "./contract";

export const UNIFIED_PROOF_EVIDENCE_V2_SNAPSHOT: Readonly<UnifiedProofEvidenceV2Snapshot> =
  buildUnifiedProofEvidenceV2Snapshot();
