/**
 * Read-only static snapshot for the M192 First-Vertical Evidence card
 * (aethel.first-vertical-production-proof/1).
 *
 * Recorded from one controlled CPU_LIVE integration run of
 * runFirstVerticalProductionProof() on the local verification host. Timing-derived
 * values (CPU ms, outcomes/s) are host-dependent measurements from that single
 * controlled run; structural results (bit-exact commits, containment, gates) are
 * re-verified live by scripts/check-m192-first-vertical-production-proof.ts.
 *
 * Browser-safe: zero node: imports, zero network calls, zero runtime side effects.
 */
import {
  ALLOWED_FIRST_VERTICAL_EVIDENCE_ROUTES,
  isFirstVerticalEvidenceRoute,
  verifyFirstVerticalBundle,
  type FirstVerticalEvidenceBundle,
} from "./contract";

export { ALLOWED_FIRST_VERTICAL_EVIDENCE_ROUTES, isFirstVerticalEvidenceRoute };

export const FIRST_VERTICAL_SNAPSHOT_LABEL =
  "Controlled CPU_LIVE integration evidence recorded from one local verification run; not customer production telemetry." as const;

export const FIRST_VERTICAL_EVIDENCE_SNAPSHOT: FirstVerticalEvidenceBundle = {
  "schema": "aethel.first-vertical-production-proof-bundle/1",
  "contract": "aethel.first-vertical-production-proof/1",
  "boundaryStrip": "CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains \"needs real board\".",
  "substrateStatus": {
    "liveCustomerExecutionSubstrate": "CPU_LIVE",
    "gpuTpu": "NOT_AVAILABLE",
    "virtualSilicon": "SIMULATION_ONLY",
    "scp4d": "STUB_ONLY",
    "physicalChip": "NOT_ESTABLISHED",
    "acquisitionGate": "LOCKED (0 of 5)",
    "physicalBoard": "needs real board"
  },
  "interWorkbenchEcosystem": {
    "milestone": "M188",
    "contract": "aethel.inter-workbench-coordination/1",
    "coordinator": "Workspace A",
    "workbenches": [
      {
        "workbenchId": "wb-compute-discovery",
        "role": "COMPUTE_DISCOVERY",
        "substrate": "CPU_LIVE",
        "evidenceOnly": false,
        "manifestVerified": true
      },
      {
        "workbenchId": "wb-execution-optimization",
        "role": "EXECUTION_OPTIMIZATION",
        "substrate": "CPU_LIVE",
        "evidenceOnly": false,
        "manifestVerified": true
      },
      {
        "workbenchId": "wb-independent-verification",
        "role": "INDEPENDENT_VERIFICATION",
        "substrate": "CPU_LIVE",
        "evidenceOnly": false,
        "manifestVerified": true
      },
      {
        "workbenchId": "wb-silicon-architecture",
        "role": "SILICON_ARCHITECTURE",
        "substrate": "SIMULATION_ONLY",
        "evidenceOnly": true,
        "manifestVerified": true
      }
    ],
    "loopStages": [
      "DISCOVER",
      "DELEGATE",
      "EXCHANGE",
      "EXECUTE",
      "VERIFY",
      "MEASURE",
      "LEARN",
      "RECURSE"
    ],
    "familiesExercised": [
      "int-matmul",
      "int-gram",
      "int-sort",
      "modp-convolution",
      "modp-poly-square"
    ],
    "committedLoops": 10,
    "bitExactCommittedLoops": 10,
    "eightStageLoops": 10,
    "siliconAdvisoryLoops": 10,
    "siliconAdvisorySubstrate": "SIMULATION_ONLY",
    "siliconAdvisoryEvidenceOnly": true,
    "replayIdempotent": true,
    "untrustedCallerRejected": true,
    "crossTenantRejected": true,
    "auditChainValid": true,
    "verifiedUsefulOutcomes": 10,
    "totalComputeCostCpuMs": 1164.317,
    "outcomesPerComputeSecond": 8.588726,
    "reconciled": true,
    "unverifiedAdmissions": 0,
    "nonCommittedChargeMs": 0,
    "recursivePriors": [
      {
        "rank": 1,
        "familyId": "int-sort",
        "outcomesPerSec": 200.240288
      },
      {
        "rank": 2,
        "familyId": "modp-poly-square",
        "outcomesPerSec": 59.941258
      },
      {
        "rank": 3,
        "familyId": "modp-convolution",
        "outcomesPerSec": 53.401687
      },
      {
        "rank": 4,
        "familyId": "int-matmul",
        "outcomesPerSec": 17.294156
      },
      {
        "rank": 5,
        "familyId": "int-gram",
        "outcomesPerSec": 15.665387
      }
    ],
    "evidenceBundleSha256": "4e3762a08fe8ee9753ce394b00a47483e2f66bb978d154fa4eac52ea2f15925f"
  },
  "externalOnboarding": {
    "milestone": "M189",
    "contract": "aethel.external-workbench-onboarding/1",
    "honestCandidate": "ext-m192-good",
    "honestCandidateSandboxState": "SANDBOX_PASSED",
    "honestCandidateBitExact": true,
    "honestCandidateDeterministic": true,
    "sandboxReportSigned": true,
    "admissionWithoutApproval": "HUMAN_APPROVAL_REQUIRED",
    "wrongScopeApprovalBlocked": true,
    "admittedState": "ADMITTED_ACTIVE",
    "faultyCandidates": [
      {
        "profile": "CORRUPTED_OUTPUT",
        "state": "SANDBOX_FAILED",
        "failureReasons": [
          "ORACLE_MISMATCH"
        ]
      },
      {
        "profile": "EXECUTION_FAULT",
        "state": "SANDBOX_FAILED",
        "failureReasons": [
          "CANDIDATE_EXECUTION_FAULT"
        ]
      },
      {
        "profile": "EGRESS_ATTEMPT",
        "state": "SANDBOX_FAILED",
        "failureReasons": [
          "EGRESS_ATTEMPT_BLOCKED"
        ]
      },
      {
        "profile": "COMMITMENT_ATTEMPT",
        "state": "SANDBOX_FAILED",
        "failureReasons": [
          "COMMITMENT_ATTEMPT_BLOCKED"
        ]
      }
    ],
    "faultyCandidatesAdmitted": 0,
    "forgedManifestRejected": "INVALID_MANIFEST_SIGNATURE",
    "unsupportedSubstrateRejected": "UNSUPPORTED_SUBSTRATE",
    "revokedTerminal": true,
    "revokedRejectsNewDelegation": true,
    "externalCommunicationsExecuted": 0,
    "externalCommitmentsExecuted": 0,
    "sandboxVerifiedUsefulOutcomes": 2,
    "sandboxCandidateCpuMs": 2302.201,
    "unverifiedAdmissions": 0,
    "badCharges": 0,
    "evidenceBundleSha256": "f0d2f95a8af8db3a971a08b2f8bf82ca5cd572696e551f88fff1111ad14e195b"
  },
  "acquisitionIntelligence": {
    "milestone": "M190",
    "contract": "aethel.acquisition-intelligence/1",
    "round1Discovered": 5,
    "round1BitExactPromoted": 5,
    "provenanceSealed": true,
    "rankingBasisAfterRound1": "LEARNED_VERIFIED_CPU_LIVE_OUTCOMES_PER_SEC",
    "priorsAfterRound1": [
      {
        "rank": 1,
        "familyId": "int-sort",
        "outcomesPerSec": 334.336342
      },
      {
        "rank": 2,
        "familyId": "modp-convolution",
        "outcomesPerSec": 171.49717
      },
      {
        "rank": 3,
        "familyId": "modp-poly-square",
        "outcomesPerSec": 154.043646
      },
      {
        "rank": 4,
        "familyId": "int-matmul",
        "outcomesPerSec": 48.938843
      },
      {
        "rank": 5,
        "familyId": "int-gram",
        "outcomesPerSec": 43.850674
      }
    ],
    "round2QueueOrder": [
      "int-sort",
      "modp-convolution",
      "modp-poly-square",
      "int-matmul",
      "int-gram"
    ],
    "round2FollowsLearnedPriors": true,
    "rejectedValidations": [
      {
        "id": "opp-m192-corrupt",
        "status": "VALIDATED_REJECTED",
        "failureReason": "ORACLE_MISMATCH"
      },
      {
        "id": "opp-m192-fault",
        "status": "VALIDATED_REJECTED",
        "failureReason": "EXECUTION_FAULT"
      }
    ],
    "zeroPriorInflation": true,
    "outreachWithoutApproval": "HUMAN_APPROVAL_REQUIRED",
    "outreachWithForgedApproval": "INVALID_APPROVAL",
    "outreachWithValidApproval": "AUTHORIZED_RECORDED_NOT_EXECUTED",
    "outreachExecuted": false,
    "outboundNetworkCalls": 0,
    "acquisitionGate": "LOCKED (0 of 5)",
    "verifiedUsefulOutcomes": 15,
    "deliveredComputeCostCpuMs": 175.656,
    "reconciledOutcomesPerSec": 85.39418,
    "unverifiedAdmissions": 0,
    "badCharges": 0,
    "evidenceBundleSha256": "c5c673a628af80fef91de0bacdbbc25c8342e926c5abba5aa8ad31e2b3a5c998"
  },
  "commercialProgression": {
    "milestone": "M191",
    "contract": "aethel.commercial-progression/1",
    "mode": "CONTRACT_INVARIANT_VERIFICATION",
    "pipeline": [
      "COMMERCIAL_ENTRY",
      "WORKSPACE_A",
      "WORKBENCH_B",
      "PROOF",
      "ACCEPTANCE",
      "PAID_CONVERSION",
      "RETURN_TO_WORKSPACE_A"
    ],
    "frontDoorVertical": "COMPUTE_SILICON",
    "virtualSiliconRole": "SIMULATION_ONLY evidence-only, attached only in Proof/Acceptance",
    "invariants": [
      {
        "id": "P1",
        "statement": "Engagement starts at COMMERCIAL_ENTRY",
        "held": true,
        "observed": "COMMERCIAL_ENTRY"
      },
      {
        "id": "P2",
        "statement": "Stage skipping is rejected",
        "held": true,
        "observed": "stage=COMMERCIAL_ENTRY"
      },
      {
        "id": "P3",
        "statement": "Virtual Silicon is SIMULATION_ONLY evidence-only and attachable only in Proof/Acceptance",
        "held": true,
        "observed": "atIntake=false cpuLiveClaim=false proofAttach=true"
      },
      {
        "id": "P4",
        "statement": "Strict order Commercial Entry -> Workspace A -> Workbench B -> Proof -> Acceptance",
        "held": true,
        "observed": "COMMERCIAL_ENTRY>WORKSPACE_A>WORKBENCH_B>PROOF>ACCEPTANCE"
      },
      {
        "id": "P5",
        "statement": "External commitment is fail-closed without a valid human approval",
        "held": true,
        "observed": "none=BLOCKED_HUMAN_APPROVAL_REQUIRED forged=BLOCKED_INVALID_APPROVAL"
      },
      {
        "id": "P6",
        "statement": "Valid human approval records authorization without execution and returns to Workspace A",
        "held": true,
        "observed": "AUTHORIZED_RECORDED_NOT_EXECUTED -> RETURN_TO_WORKSPACE_A"
      },
      {
        "id": "P7",
        "statement": "Unverified (corrupted) Workbench B output cannot reach Proof/Acceptance",
        "held": true,
        "observed": "advanced=false"
      },
      {
        "id": "P8",
        "statement": "Acquisition gate stays LOCKED (0 of 5)",
        "held": true,
        "observed": "verified external customer proofs=0"
      },
      {
        "id": "P9",
        "statement": "Compute/Silicon is the front-door vertical; verticals stay separate",
        "held": true,
        "observed": "frontDoor=COMPUTE_SILICON"
      },
      {
        "id": "P10",
        "statement": "Zero external communications and billing writes",
        "held": true,
        "observed": "externalCommunicationsExecuted=0 billingWrites=0"
      }
    ],
    "invariantsHeld": 10,
    "invariantsTotal": 10,
    "verifiedUsefulOutcomes": 0,
    "totalComputeCostCpuMs": 0,
    "externalCommunicationsExecuted": 0,
    "billingWrites": 0,
    "acquisitionGate": "LOCKED (0 of 5)"
  },
  "portfolio": {
    "metricName": "Verified useful outcomes / Total compute cost",
    "unit": "outcomes/s",
    "substrate": "CPU_LIVE",
    "components": [
      {
        "milestone": "M188",
        "verifiedUsefulOutcomes": 10,
        "totalComputeCostCpuMs": 1164.317
      },
      {
        "milestone": "M190",
        "verifiedUsefulOutcomes": 15,
        "totalComputeCostCpuMs": 175.656
      }
    ],
    "verifiedUsefulOutcomes": 25,
    "totalComputeCostCpuMs": 1339.973,
    "outcomesPerComputeSecond": 18.657092,
    "unverifiedAdmissions": 0,
    "nonCommittedCharges": 0,
    "unauthorizedExternalActions": 0
  },
  "bundleSha256": "9da98fc32306156ca06b478e69eab9d8c34bdc321cabcfcf8e7f6a9a6df03dae"
};

export function firstVerticalSnapshotIntegrityOk(): boolean {
  return verifyFirstVerticalBundle(FIRST_VERTICAL_EVIDENCE_SNAPSHOT);
}
