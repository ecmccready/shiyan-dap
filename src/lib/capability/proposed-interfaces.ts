/**
 * Interfaces for the Aethel Node Capability & Evidence Standard v1.0.
 * CapabilityEvaluator and ImprovementGate are implemented for Self-improvement only,
 * in src/lib/capability/self-improvement-evaluator.ts.
 * CapabilityRegistry, CapabilityEvidence, TransferGate, AutonomyPolicy, and ReliabilityGate
 * are proposed and unimplemented.
 * This file has no runtime wiring. Do not import it from a production route or from src/lib/level4.
 * The capability framework evaluates and governs the existing machinery. It does not replace the Level 4 plant or the ROE.
 */

/** Intended responsibility: record each capability as its own entry. */
export interface CapabilityRegistry {
  readonly kind: "CapabilityRegistry";
}

/**
 * Judge one capability against its own evidence requirement.
 * Implemented for Self-improvement only.
 */
export interface CapabilityEvaluator<TInput, TReport> {
  readonly kind: "CapabilityEvaluator";
  readonly capability: "Self-improvement";
  readonly version: string;
  evaluate(input: TInput): TReport;
}

/** Intended responsibility: attach one result to one capability and one rung of the evidence ladder. */
export interface CapabilityEvidence {
  readonly kind: "CapabilityEvidence";
}

/**
 * Retain a candidate only when a measured comparison shows improvement and the other recorded checks do not degrade.
 * Implemented for Self-improvement only. It does not fold the five capabilities into one number.
 */
export interface ImprovementGate<TReport extends { readonly verdict: "RETAINED" | "REJECTED"; readonly reason: string }> {
  readonly kind: "ImprovementGate";
  readonly capability: "Self-improvement";
  retain(report: TReport): boolean;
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
