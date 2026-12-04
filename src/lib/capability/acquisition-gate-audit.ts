/**
 * Honest audit of the five acquisition-gate conditions on /workbench/conditions.
 * Flags stay unset. Simulated operation counts are not passed in as evidence.
 */
import { evaluateAcquisitionGate, type GateCondition } from "@/lib/trajectory/acquisition-gate";

export const CUSTOMER_SAVINGS_TITLE = "Customer savings & hardware performance";
export const CUSTOMER_SAVINGS_HREF = "/workbench/virtual-silicon#customer-savings";
export const CUSTOMER_SAVINGS_SUMMARY =
  "Measured computational savings and hardware translation evidence from the MET Virtual Silicon fixtures are collected there, including the V0.3 economic proxy and the ECP5 place-and-route estimate, while power needs real board, no live customer billing is claimed, and it is not a physical chip claim.";

const WHY_UNMET: Record<string, string> = {
  non_synthetic_source_observations:
    "The Virtual Silicon fixtures are synthetic software simulations of counted operations. They were not ingested as non-synthetic source observations. The stated criterion says synthetic examples never meet it.",
  reproducible_improvement:
    "V0.2, V0.3, and V0.4 record MET software comparisons of Arm G against Arm B. The stated criterion asks for a real committed log of a paired look-back versus greedy rollout, and it says a synthetic fixture does not meet it. These fixtures are synthetic software-operation records, so the condition stays unmet.",
  independent_review:
    "No independent review of these measurements is in the repository. A software simulation and a place-and-route estimate do not supply one.",
  measured_customer_outcome:
    "Counted software operations are not a measured customer outcome, and a place-and-route estimate is not one either. Simulated savings are not customer revenue, a pilot, a letter of intent, or billing.",
  owner_authorization:
    "No owner authorization is recorded. The stated criterion says authorization is a human decision and telemetry does not grant it.",
};

export type AuditedCondition = GateCondition & {
  why: string;
};

export type AcquisitionGateAuditReport = {
  line: "LOCKED, 0 of 5";
  status: "LOCKED";
  met: 0;
  of: 5;
  conditions: AuditedCondition[];
};

/** The published gate, with every condition left unmet. */
export function auditAcquisitionGate(): AcquisitionGateAuditReport {
  const gate = evaluateAcquisitionGate();
  if (gate.condition_count !== 5 || gate.met_count !== 0 || gate.locked !== true || gate.status_line !== "LOCKED") {
    throw new Error("acquisition gate definition changed; re-audit the stated criteria before displaying a new count");
  }
  const conditions = gate.conditions.map((condition) => {
    const why = WHY_UNMET[condition.key];
    if (!why) throw new Error(`missing audit reason for ${condition.key}`);
    if (condition.met) throw new Error(`${condition.label} was marked met without a new audit`);
    return { ...condition, met: false as const, why };
  });
  return {
    line: "LOCKED, 0 of 5",
    status: "LOCKED",
    met: 0,
    of: 5,
    conditions,
  };
}
