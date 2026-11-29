/**
 * Proposed interfaces for the Aethel Node Capability & Evidence Standard v1.0.
 * These interfaces are proposed and unimplemented.
 * This file has no runtime wiring. Do not import it from a production route or from src/lib/level4.
 * The capability framework evaluates and governs the existing machinery. It does not replace the Level 4 plant or the ROE.
 */

/** Intended responsibility: record each capability as its own entry. */
export interface CapabilityRegistry {
  readonly kind: "CapabilityRegistry";
}

/** Intended responsibility: judge one capability against its own evidence requirement. */
export interface CapabilityEvaluator {
  readonly kind: "CapabilityEvaluator";
}

/** Intended responsibility: attach one result to one capability and one rung of the evidence ladder. */
export interface CapabilityEvidence {
  readonly kind: "CapabilityEvidence";
}

/** Intended responsibility: retain a candidate only when a measured comparison shows improvement and the other capabilities do not degrade. */
export interface ImprovementGate {
  readonly kind: "ImprovementGate";
}

/** Intended responsibility: accept a method in a new domain only after an independent check in that domain. */
export interface TransferGate {
  readonly kind: "TransferGate";
}

/** Intended responsibility: require a traceable plan, named permissions, and a verifiable outcome before a multi-step run. */
export interface AutonomyPolicy {
  readonly kind: "AutonomyPolicy";
}

/** Intended responsibility: refuse to present an unverified result as fact, and require uncertainty to be named. */
export interface ReliabilityGate {
  readonly kind: "ReliabilityGate";
}
