/**
 * Aethel Node v1.0 — human-in-the-loop governance gate. Customer commitments, spending approvals and production deployment
 * always require an explicit human sign-off bound to the exact proposal (by SHA-256). Agents produce proposals and evidence
 * only; an agent can never author an approval, and an approval for one proposal or action never authorizes another.
 */
import { hashOf } from "./sha256";

export type GovernedAction = "customer-commitment" | "spend-approval" | "production-deployment";
export const GOVERNED_ACTIONS: readonly GovernedAction[] = ["customer-commitment", "spend-approval", "production-deployment"];

export type Proposal = {
  readonly proposalId: string;
  readonly action: GovernedAction;
  readonly objectiveId: string;
  readonly proposedBy: `agent:${"A" | "B" | "C" | "D"}`;
  readonly summary: string;
  readonly humanApprovalRequired: true;
};

export type HumanApproval = {
  readonly approverKind: "human";
  readonly approverId: string;
  readonly action: GovernedAction;
  readonly proposalHash: string;
  readonly approvedAtIso: string;
};

export type GateDecision = { readonly allowed: boolean; readonly reason: string; readonly proposalHash: string };

export function proposalHash(p: Proposal): string {
  return hashOf(p);
}

export function authorize(p: Proposal, approval: HumanApproval | null): GateDecision {
  const h = proposalHash(p);
  if (p.humanApprovalRequired !== true) return { allowed: false, reason: "proposal does not declare humanApprovalRequired", proposalHash: h };
  if (!approval) return { allowed: false, reason: "blocked: no human sign-off", proposalHash: h };
  if (approval.approverKind !== "human" || /^agent:/i.test(approval.approverId) || approval.approverId.trim() === "") return { allowed: false, reason: "blocked: approval not authored by a human", proposalHash: h };
  if (approval.action !== p.action) return { allowed: false, reason: "blocked: approval is for a different action", proposalHash: h };
  if (approval.proposalHash !== h) return { allowed: false, reason: "blocked: approval is bound to a different proposal", proposalHash: h };
  if (Number.isNaN(Date.parse(approval.approvedAtIso))) return { allowed: false, reason: "blocked: approval has no valid timestamp", proposalHash: h };
  return { allowed: true, reason: "human sign-off verified", proposalHash: h };
}
