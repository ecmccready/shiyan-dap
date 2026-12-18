/**
 * Formal Property Specification & Trace/Monitor Verifier for 4D-SCP.
 * Covers all six required hardware formal properties:
 *  1. P1_READY_VALID_HANDSHAKE
 *  2. P2_NO_DUPLICATE_EMISSIONS
 *  3. P3_EOF_COMPLETION
 *  4. P4_BOUNDED_COMPLETION
 *  5. P5_ERROR_STATE_SAFETY
 *  6. P6_FSD_EDE_EQUIVALENCE
 */
import { hashOf } from "../aethel-v1/sha256";
import { deepFreeze, type Scp4dDesign } from "./oracle";

export type FormalPropertyId =
  | "P1_READY_VALID_HANDSHAKE"
  | "P2_NO_DUPLICATE_EMISSIONS"
  | "P3_EOF_COMPLETION"
  | "P4_BOUNDED_COMPLETION"
  | "P5_ERROR_STATE_SAFETY"
  | "P6_FSD_EDE_EQUIVALENCE";

export interface FormalPropertyDefinition {
  readonly id: FormalPropertyId;
  readonly name: string;
  readonly kind: "safety" | "liveness" | "equivalence";
  readonly statement: string;
}

export interface RtlMonitorObservation {
  readonly programId: string;
  readonly design: Scp4dDesign;
  readonly handshakeViolations: number;
  readonly duplicateEmissionViolations: number;
  readonly eofViolations: number;
  readonly boundedCompletionViolations: number;
  readonly errorSafetyViolations: number;
  readonly cyclesObserved: number;
  readonly maxCycleBound: number;
  readonly evalsObserved: number;
  readonly doneObserved: boolean;
  readonly errObserved: boolean;
  readonly errCodeObserved: number;
  readonly oracleMatch: boolean;
}

export interface FormalPropertyVerdict {
  readonly id: FormalPropertyId;
  readonly name: string;
  readonly kind: "safety" | "liveness" | "equivalence";
  readonly checkedRuns: number;
  readonly violations: number;
  readonly passed: boolean;
}

export interface FormalVerificationReport {
  readonly schema: "aethel.scp4d-formal/1";
  readonly properties: readonly FormalPropertyVerdict[];
  readonly totalRunsChecked: number;
  readonly allPropertiesPassed: boolean;
  readonly reportDigest: string;
}

export const FORMAL_PROPERTY_DEFINITIONS: readonly FormalPropertyDefinition[] = deepFreeze([
  {
    id: "P1_READY_VALID_HANDSHAKE",
    name: "Ready/Valid Input Handshake Integrity",
    kind: "safety",
    statement:
      "Input beats are accepted strictly on clock edges where in_valid && in_ready; in_ready is deasserted during S_CLEAR, active evaluation, cfg_we (EDE), and S_ERR.",
  },
  {
    id: "P2_NO_DUPLICATE_EMISSIONS",
    name: "No Duplicate Element Emissions Per Frame",
    kind: "safety",
    statement:
      "Within any single frame (between reset/prior out_eof and the next out_eof), each element index 0..cfg_D-1 is emitted via out_valid at most once.",
  },
  {
    id: "P3_EOF_COMPLETION",
    name: "Clean EOF Framing and Completion",
    kind: "liveness",
    statement:
      "Every non-error input frame terminated by in_eof produces exactly one active out_eof pulse, and in_last=1 transitions to done=1 without corrupting prior emissions.",
  },
  {
    id: "P4_BOUNDED_COMPLETION",
    name: "Deterministic Bounded Cycle Completion",
    kind: "liveness",
    statement:
      "Every legal program reaches done=1 or err=1 within the analytically proven deterministic cycle bound maxCycleBound(cfg_D, beats, frames, mode_relations).",
  },
  {
    id: "P5_ERROR_STATE_SAFETY",
    name: "Error State Safety and Exact Error Codes",
    kind: "safety",
    statement:
      "Out-of-bounds in_elem (code 1), out-of-bounds active fan_tgt (code 2), or out-of-bounds cfg_src (code 3) latches err=1 with the exact err_code and never asserts done=1 or out_valid=1 afterward.",
  },
  {
    id: "P6_FSD_EDE_EQUIVALENCE",
    name: "FSD vs EDE Per-Frame Semantic Equivalence",
    kind: "equivalence",
    statement:
      "For every legal non-relational program (and every legal relational program without OOB fan targets), scp4d_fsd and scp4d_ede emit identical per-frame (elem, decision) sets and reach identical final decisions.",
  },
]);

export function evaluateFormalPropertyReport(
  observations: readonly RtlMonitorObservation[],
  equivalenceChecked: number,
  equivalenceViolations: number,
): FormalVerificationReport {
  let p1Viol = 0;
  let p2Viol = 0;
  let p3Viol = 0;
  let p4Viol = 0;
  let p5Viol = 0;

  for (const obs of observations) {
    p1Viol += obs.handshakeViolations;
    p2Viol += obs.duplicateEmissionViolations;
    p3Viol += obs.eofViolations;
    p4Viol += obs.boundedCompletionViolations + (obs.cyclesObserved > obs.maxCycleBound ? 1 : 0);
    p5Viol += obs.errorSafetyViolations;
  }

  const runs = observations.length;
  const verdicts: FormalPropertyVerdict[] = [
    {
      id: "P1_READY_VALID_HANDSHAKE",
      name: FORMAL_PROPERTY_DEFINITIONS[0].name,
      kind: "safety",
      checkedRuns: runs,
      violations: p1Viol,
      passed: runs > 0 && p1Viol === 0,
    },
    {
      id: "P2_NO_DUPLICATE_EMISSIONS",
      name: FORMAL_PROPERTY_DEFINITIONS[1].name,
      kind: "safety",
      checkedRuns: runs,
      violations: p2Viol,
      passed: runs > 0 && p2Viol === 0,
    },
    {
      id: "P3_EOF_COMPLETION",
      name: FORMAL_PROPERTY_DEFINITIONS[2].name,
      kind: "liveness",
      checkedRuns: runs,
      violations: p3Viol,
      passed: runs > 0 && p3Viol === 0,
    },
    {
      id: "P4_BOUNDED_COMPLETION",
      name: FORMAL_PROPERTY_DEFINITIONS[3].name,
      kind: "liveness",
      checkedRuns: runs,
      violations: p4Viol,
      passed: runs > 0 && p4Viol === 0,
    },
    {
      id: "P5_ERROR_STATE_SAFETY",
      name: FORMAL_PROPERTY_DEFINITIONS[4].name,
      kind: "safety",
      checkedRuns: runs,
      violations: p5Viol,
      passed: runs > 0 && p5Viol === 0,
    },
    {
      id: "P6_FSD_EDE_EQUIVALENCE",
      name: FORMAL_PROPERTY_DEFINITIONS[5].name,
      kind: "equivalence",
      checkedRuns: equivalenceChecked,
      violations: equivalenceViolations,
      passed: equivalenceChecked > 0 && equivalenceViolations === 0,
    },
  ];

  const allPropertiesPassed = verdicts.every((v) => v.passed);
  const body = {
    schema: "aethel.scp4d-formal/1" as const,
    properties: verdicts,
    totalRunsChecked: runs,
    allPropertiesPassed,
  };
  return deepFreeze({ ...body, reportDigest: hashOf(body) });
}
