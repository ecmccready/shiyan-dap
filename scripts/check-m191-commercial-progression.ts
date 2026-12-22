/**
 * M191 Verification Suite (G1-G8): Commercial Progression Stages & Human-Approval
 * Commitment Gate (aethel.commercial-progression/1).
 *
 *   G1: Stage-machine strictness, tenant isolation, vertical/substrate claims, idempotency, gate LOCKED
 *   G2: Full 7-stage Compute Optimization pipeline with real CPU_LIVE execution + bit-exact oracle
 *   G3: Virtual Silicon evidence-only boundary
 *   G4: Human-approval commitment gate (fail-closed; valid approval recorded, nothing executed)
 *   G5: Vertical separation & acquisition gate honesty
 *   G6: Crash-restart persistence & 1-byte tamper detection
 *   G7: Additive HTTP route handlers (401, 403, 422, idempotent replay, full 7-stage flow)
 *   G8: Sealed-path / banned-term / TS any / honest-scope self-check
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";
import {
  GET as engagementsGetRoute,
  POST as engagementsPostRoute,
} from "../src/app/api/v1/orchestrator/progression/engagements/route";
import { POST as advancePostRoute } from "../src/app/api/v1/orchestrator/progression/advance/route";
import { POST as commitPostRoute } from "../src/app/api/v1/orchestrator/progression/commit/route";
import {
  BOUNDARY_STRIP,
  CUSTOMER_PIPELINE_STAGES,
  CommercialProgressionService,
  ProgressionError,
  createCommercialProgressionRuntime,
  setActiveCommercialProgressionRuntime,
  type CommercialEngagementRecord,
  type ProgressionActor,
} from "../src/lib/commercial-progression";

interface GateResult {
  readonly id: string;
  readonly name: string;
  readonly pass: boolean;
  readonly detail: string;
}

const SIGNING_SECRET = "aethel-m191-ci-verification-secret-2026";
const TENANT_A = "tenant-alpha";
const TENANT_B = "tenant-beta";
const opA: ProgressionActor = { agentId: "workspace-a-operator", tenantId: TENANT_A, role: "OPERATOR" };
const adminA: ProgressionActor = { agentId: "workspace-a-admin", tenantId: TENANT_A, role: "ADMIN" };
const adminB: ProgressionActor = { agentId: "beta-admin", tenantId: TENANT_B, role: "ADMIN" };

function assert(cond: boolean, message: string): void {
  if (!cond) throw new Error("Assertion failed: " + message);
}

async function expectError(fn: () => Promise<unknown>, code: string): Promise<ProgressionError> {
  try {
    await fn();
  } catch (err) {
    if (err instanceof ProgressionError) {
      assert(err.code === code, "Expected error " + code + " but got " + err.code + " (" + err.message + ")");
      return err;
    }
    throw err;
  }
  throw new Error("Expected error " + code + " but call succeeded");
}

function makeReq(
  url: string,
  method: "GET" | "POST",
  token: string | null,
  body?: Record<string, unknown>,
  extra: Record<string, string> = {}
): NextRequest {
  const headers: Record<string, string> = { ...extra };
  if (token) headers.authorization = "Bearer " + token;
  if (body !== undefined) headers["content-type"] = "application/json";
  return new NextRequest(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
}

async function readJson(r: Response): Promise<Record<string, unknown>> {
  return (await r.json()) as Record<string, unknown>;
}

function errCode(body: Record<string, unknown>): string {
  const e = body.error as Record<string, unknown> | undefined;
  return e && typeof e.code === "string" ? e.code : "";
}

function stagesOf(e: CommercialEngagementRecord): string[] {
  return e.stageHistory.map((t) => t.to);
}

/** Drives an engagement from COMMERCIAL_ENTRY to ACCEPTANCE_REVIEW with real CPU_LIVE execution. */
async function driveToAcceptance(
  svc: CommercialProgressionService,
  id: string,
  familyId: string,
  extra: Record<string, unknown> = {}
): Promise<CommercialEngagementRecord> {
  await svc.createEngagement(opA, { engagement: { engagementId: id, ...extra }, idempotencyKey: "create-" + id });
  await svc.advanceToWorkspaceA(opA, { engagementId: id, familyId, repeats: 3, budgetCeilingCpuMs: 60000 });
  await svc.executeWorkbenchB(opA, { engagementId: id });
  return svc.submitForAcceptance(opA, { engagementId: id });
}

async function main(): Promise<void> {
  const gates: GateResult[] = [];
  const summary: string[] = [];
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "aethel-m191-check-"));
  try {
    // -----------------------------------------------------------------------
    // G1
    // -----------------------------------------------------------------------
    {
      const svc = new CommercialProgressionService({ storePath: path.join(tmpRoot, "g1", "store.json"), signingSecret: SIGNING_SECRET });
      await expectError(() => svc.createEngagement(opA, { engagement: { engagementId: "eng-nokey" }, idempotencyKey: "" }), "IDEMPOTENCY_KEY_REQUIRED");
      const c1 = await svc.createEngagement(opA, {
        engagement: { engagementId: "eng-g1", opportunityId: "opp-m190-sample" },
        idempotencyKey: "g1-create",
      });
      assert(c1.httpStatus === 201 && !c1.replayed, "create returns 201");
      assert(c1.engagement.stage === "COMMERCIAL_ENTRY", "enters at COMMERCIAL_ENTRY");
      assert(c1.engagement.vertical === "COMPUTE_SILICON", "default front-door vertical COMPUTE_SILICON");
      assert(c1.engagement.workloadKind === "CONTROLLED_INTERNAL" && c1.engagement.opportunityId === "opp-m190-sample", "kind + opportunity link");
      const rep = await svc.createEngagement(opA, {
        engagement: { engagementId: "eng-g1", opportunityId: "opp-m190-sample" },
        idempotencyKey: "g1-create",
      });
      assert(rep.replayed && rep.engagement.recordSha256 === c1.engagement.recordSha256, "idempotent replay returns same record");
      await expectError(
        () => svc.createEngagement(opA, { engagement: { engagementId: "eng-g1-other" }, idempotencyKey: "g1-create" }),
        "IDEMPOTENCY_CONFLICT"
      );
      await expectError(() => svc.createEngagement(opA, { engagement: { engagementId: "eng-g1" }, idempotencyKey: "g1-dup" }), "ENGAGEMENT_EXISTS");
      await expectError(
        () => svc.createEngagement(opA, { engagement: { engagementId: "eng-tenant", tenantId: TENANT_B }, idempotencyKey: "g1-tenant" }),
        "TENANT_MISMATCH"
      );
      await expectError(
        () => svc.createEngagement(opA, { engagement: { engagementId: "eng-vert", vertical: "FINTECH" }, idempotencyKey: "g1-vert" }),
        "INVALID_VERTICAL"
      );
      for (const claim of ["GPU_LIVE", "SILICON_LIVE", "SIMULATION_ONLY"]) {
        await expectError(
          () => svc.createEngagement(opA, { engagement: { engagementId: "eng-" + claim, substrateClaim: claim }, idempotencyKey: "g1-" + claim }),
          "UNSUPPORTED_SUBSTRATE"
        );
      }
      await expectError(
        () => svc.createEngagement(opA, { engagement: { engagementId: "eng-stage", stage: "PROOF_EVIDENCE" }, idempotencyKey: "g1-stage" }),
        "INVALID_TRANSITION"
      );

      // Stage skipping from COMMERCIAL_ENTRY
      await expectError(() => svc.executeWorkbenchB(opA, { engagementId: "eng-g1" }), "INVALID_TRANSITION");
      await expectError(() => svc.submitForAcceptance(opA, { engagementId: "eng-g1" }), "INVALID_TRANSITION");
      await expectError(() => svc.approvePaidConversionAndReturnToWorkspaceA(opA, { engagementId: "eng-g1" }), "INVALID_TRANSITION");
      // Cross-tenant access
      await expectError(() => svc.advanceToWorkspaceA(adminB, { engagementId: "eng-g1" }), "TENANT_MISMATCH");
      await expectError(() => svc.getEngagement(TENANT_B, "eng-g1"), "TENANT_MISMATCH");
      await expectError(() => svc.getEngagement(TENANT_A, "eng-missing"), "ENGAGEMENT_NOT_FOUND");

      const intake = await svc.advanceToWorkspaceA(opA, { engagementId: "eng-g1", familyId: "int-sort", repeats: 3 });
      assert(intake.stage === "WORKSPACE_A_INTAKE" && intake.declaredComputeScope?.familyId === "int-sort", "intake records declared scope");
      await expectError(() => svc.advanceToWorkspaceA(opA, { engagementId: "eng-g1" }), "INVALID_TRANSITION");
      await expectError(() => svc.submitForAcceptance(opA, { engagementId: "eng-g1" }), "INVALID_TRANSITION");
      await expectError(() => svc.executeWorkbenchB(opA, { engagementId: "eng-g1", vertical: "MEDICARE" }), "VERTICAL_MISMATCH");
      await expectError(() => svc.advanceToWorkspaceA(opA, { engagementId: "eng-g1", familyId: "gpu-kernel" }), "INVALID_TRANSITION");

      // Faulted execution stays at WORKBENCH_B_EXECUTION with 0 verified outcomes, cannot reach acceptance
      await svc.createEngagement(opA, { engagement: { engagementId: "eng-g1-corrupt" }, idempotencyKey: "g1-corrupt" });
      await svc.advanceToWorkspaceA(opA, { engagementId: "eng-g1-corrupt", familyId: "int-gram", repeats: 2 });
      const corrupt = await svc.executeWorkbenchB(opA, { engagementId: "eng-g1-corrupt", faultMode: "CORRUPTED_OUTPUT" });
      assert(corrupt.engagement.stage === "WORKBENCH_B_EXECUTION", "corrupted output does not reach PROOF_EVIDENCE");
      assert(!corrupt.proof.verified && corrupt.proof.verifiedOutcomes === 0 && corrupt.proof.failureReason === "ORACLE_MISMATCH", "corruption rejected by oracle");
      await expectError(() => svc.submitForAcceptance(opA, { engagementId: "eng-g1-corrupt" }), "INVALID_TRANSITION");
      await svc.createEngagement(opA, { engagement: { engagementId: "eng-g1-fault" }, idempotencyKey: "g1-fault" });
      await svc.advanceToWorkspaceA(opA, { engagementId: "eng-g1-fault", familyId: "int-matmul", repeats: 2 });
      const fault = await svc.executeWorkbenchB(opA, { engagementId: "eng-g1-fault", faultMode: "EXECUTION_FAULT" });
      assert(fault.engagement.stage === "WORKBENCH_B_EXECUTION" && fault.proof.failureReason === "EXECUTION_FAULT", "execution fault contained");
      // Budget ceiling
      await svc.createEngagement(opA, { engagement: { engagementId: "eng-g1-budget" }, idempotencyKey: "g1-budget" });
      await svc.advanceToWorkspaceA(opA, { engagementId: "eng-g1-budget", familyId: "int-sort", repeats: 2, budgetCeilingCpuMs: 0.000001 });
      const overBudget = await svc.executeWorkbenchB(opA, { engagementId: "eng-g1-budget" });
      assert(!overBudget.proof.withinBudget && overBudget.proof.failureReason === "BUDGET_EXCEEDED" && overBudget.engagement.stage === "WORKBENCH_B_EXECUTION", "budget ceiling enforced");

      const gate = await svc.getAcquisitionGate();
      assert(gate.gateState === "LOCKED" && gate.verifiedExternalCustomerProofs === 0 && gate.note === "Acquisition gate LOCKED (0 of 5)", "gate LOCKED (0 of 5)");
      const audit = await svc.listAudit(TENANT_A);
      assert(audit.filter((a) => a.eventKind === "TRANSITION_REJECTED").length >= 6, "rejected transitions are audited");
      gates.push({
        id: "G1",
        name: "Stage-Machine Strictness, Isolation, Idempotency & Gate",
        pass: true,
        detail:
          "create -> COMMERCIAL_ENTRY (default COMPUTE_SILICON); idempotent replay + 409 conflict; TENANT_MISMATCH on cross-tenant create/advance/read; INVALID_VERTICAL, GPU_LIVE/SILICON_LIVE/SIMULATION_ONLY substrate claims and caller-declared stage rejected; skips COMMERCIAL_ENTRY->Workbench B / acceptance / paid conversion and WORKSPACE_A_INTAKE->acceptance rejected INVALID_TRANSITION; VERTICAL_MISMATCH rejected; corrupted output, execution fault and budget overrun stay at WORKBENCH_B_EXECUTION with 0 verified outcomes; " +
          gate.note,
      });
    }

    // -----------------------------------------------------------------------
    // G2
    // -----------------------------------------------------------------------
    const g2Store = path.join(tmpRoot, "g2", "store.json");
    {
      const svc = new CommercialProgressionService({ storePath: g2Store, signingSecret: SIGNING_SECRET });
      const families = ["int-matmul", "int-gram", "int-sort", "modp-convolution", "modp-poly-square"];
      const lines: string[] = [];
      for (const fam of families) {
        const id = "eng-g2-" + fam;
        await svc.createEngagement(opA, { engagement: { engagementId: id }, idempotencyKey: "g2-" + id });
        await svc.advanceToWorkspaceA(opA, { engagementId: id, familyId: fam, repeats: 3, budgetCeilingCpuMs: 120000 });
        const ex = await svc.executeWorkbenchB(opA, { engagementId: id }, );
        const p = ex.proof;
        assert(ex.engagement.stage === "PROOF_EVIDENCE", fam + " reaches PROOF_EVIDENCE");
        assert(p.executionSubstrate === "CPU_LIVE" && p.verified && p.bitExact && p.verifiedOutcomes === 3, fam + " bit-exact verified");
        assert(p.expectedSha256 === p.actualSha256 && p.outcomesPerSec > 0 && p.totalComputeCostCpuMs > 0, fam + " oracle digests match");
        assert(stagesOf(ex.engagement).join(">") === "COMMERCIAL_ENTRY>WORKSPACE_A_INTAKE>WORKBENCH_B_EXECUTION>PROOF_EVIDENCE", fam + " stage order");
        const acc = await svc.submitForAcceptance(opA, { engagementId: id });
        assert(acc.stage === "ACCEPTANCE_REVIEW" && acc.acceptanceRecord?.proofSha256 === p.proofSha256, fam + " acceptance review bound to proof");
        const approval = await svc.recordHumanCommitmentApproval(adminA, {
          engagementId: id,
          approvedBy: "human-founder",
          scope: "PAID_CONVERSION",
          proofBundleSha256: p.proofSha256,
        });
        const conv = await svc.approvePaidConversionAndReturnToWorkspaceA(opA, { engagementId: id, approvalId: approval.approval.approvalId });
        assert(conv.engagement.stage === "WORKSPACE_A_ACTIVE_LOOP", fam + " returns to Workspace A");
        assert(
          stagesOf(conv.engagement).join(">") ===
            "COMMERCIAL_ENTRY>WORKSPACE_A_INTAKE>WORKBENCH_B_EXECUTION>PROOF_EVIDENCE>ACCEPTANCE_REVIEW>PAID_CONVERSION_APPROVAL>WORKSPACE_A_ACTIVE_LOOP",
          fam + " full 7-stage pipeline"
        );
        assert(conv.engagement.acceptanceRecord?.customerAcceptanceDecision === "ACCEPTED_WITH_HUMAN_APPROVAL", fam + " acceptance recorded with human approval");
        assert(conv.acquisitionGate.note === "Acquisition gate LOCKED (0 of 5)", fam + " gate stays locked");
        lines.push(fam + " " + String(p.verifiedOutcomes) + " outcomes / " + String(p.totalComputeCostCpuMs) + " CPU ms = " + String(p.outcomesPerSec) + " outcomes/s (" + String(p.selectedStrategyId) + ")");
      }
      // Recursive optimization: Workspace A active loop re-delegates to Workbench B
      const rec = await svc.executeWorkbenchB(opA, { engagementId: "eng-g2-int-sort" });
      assert(rec.engagement.stage === "PROOF_EVIDENCE" && rec.engagement.recursiveOptimizationCycles === 1, "recursive cycle from WORKSPACE_A_ACTIVE_LOOP");
      const bundle = await svc.exportEvidenceBundle();
      assert(bundle.integrityVerified && bundle.verifiedUsefulOutcomes >= 15 && bundle.reconciledOutcomesPerSec > 0, "bundle reconciled");
      assert(bundle.pipelineStages.join(">") === CUSTOMER_PIPELINE_STAGES.join(">"), "pipeline stages exported");
      summary.push("G2 per-family CPU_LIVE: " + lines.join("; "));
      summary.push(
        "G2 reconciled: " + String(bundle.verifiedUsefulOutcomes) + " verified outcomes / " + String(bundle.totalComputeCostCpuMs) + " CPU ms = " + String(bundle.reconciledOutcomesPerSec) + " outcomes/s"
      );
      gates.push({
        id: "G2",
        name: "Full 7-Stage Compute Optimization Pipeline",
        pass: true,
        detail:
          "5/5 CPU_LIVE families traversed COMMERCIAL_ENTRY>WORKSPACE_A_INTAKE>WORKBENCH_B_EXECUTION>PROOF_EVIDENCE>ACCEPTANCE_REVIEW>PAID_CONVERSION_APPROVAL>WORKSPACE_A_ACTIVE_LOOP with bit-exact independent oracle verification; recursive cycle from WORKSPACE_A_ACTIVE_LOOP re-ran Workbench B; reconciled " +
          String(bundle.verifiedUsefulOutcomes) +
          " outcomes / " +
          String(bundle.totalComputeCostCpuMs) +
          " CPU ms = " +
          String(bundle.reconciledOutcomesPerSec) +
          " outcomes/s; gate " +
          bundle.acquisitionGate.note,
      });
    }

    // -----------------------------------------------------------------------
    // G3
    // -----------------------------------------------------------------------
    {
      const svc = new CommercialProgressionService({ storePath: path.join(tmpRoot, "g3", "store.json"), signingSecret: SIGNING_SECRET });
      const id = "eng-g3";
      const vs = { substrate: "SIMULATION_ONLY", evidenceOnly: true, sourceRef: "internal://virtual-silicon/advisory/int-sort" };
      await svc.createEngagement(opA, { engagement: { engagementId: id }, idempotencyKey: "g3" });
      await expectError(() => svc.attachVirtualSiliconEvidence(opA, { engagementId: id, evidence: vs }), "VIRTUAL_SILICON_EVIDENCE_REJECTED");
      await svc.advanceToWorkspaceA(opA, { engagementId: id, familyId: "int-sort", repeats: 3 });
      await expectError(() => svc.attachVirtualSiliconEvidence(opA, { engagementId: id, evidence: vs }), "VIRTUAL_SILICON_EVIDENCE_REJECTED");
      const ex = await svc.executeWorkbenchB(opA, { engagementId: id });
      const proofSha = ex.proof.proofSha256;
      const attached = await svc.attachVirtualSiliconEvidence(opA, { engagementId: id, evidence: vs });
      const attachedVs = attached.virtualSiliconAdvisory;
      assert(attachedVs !== null, "VS evidence present after attachment");
      if (!attachedVs) throw new Error("unreachable");
      assert(attachedVs.substrate === "SIMULATION_ONLY" && attachedVs.evidenceOnly === true, "VS attached at PROOF_EVIDENCE");
      assert(attachedVs.boundCpuLiveProofSha256 === proofSha && attachedVs.substitutesForCpuLiveProof === false, "VS bound to CPU_LIVE proof");
      assert(attached.workbenchExecutionProof?.proofSha256 === proofSha && attached.workbenchExecutionProof.verifiedOutcomes === 3, "VS does not alter CPU_LIVE proof");
      await expectError(
        () => svc.attachVirtualSiliconEvidence(opA, { engagementId: id, evidence: { substrate: "SIMULATION_ONLY", evidenceOnly: false } }),
        "VIRTUAL_SILICON_EVIDENCE_REJECTED"
      );
      await expectError(
        () => svc.attachVirtualSiliconEvidence(opA, { engagementId: id, evidence: { substrate: "CPU_LIVE", evidenceOnly: true } }),
        "VIRTUAL_SILICON_EVIDENCE_REJECTED"
      );
      await expectError(
        () => svc.attachVirtualSiliconEvidence(opA, { engagementId: id, evidence: { substrate: "SILICON_LIVE", evidenceOnly: true } }),
        "VIRTUAL_SILICON_EVIDENCE_REJECTED"
      );
      await expectError(() => svc.attachVirtualSiliconEvidence(opA, { engagementId: id, evidence: { evidenceOnly: true } }), "VIRTUAL_SILICON_EVIDENCE_REJECTED");
      await expectError(
        () => svc.attachVirtualSiliconEvidence(opA, { engagementId: id, evidence: { ...vs, boundCpuLiveProofSha256: "0".repeat(64) } }),
        "VIRTUAL_SILICON_EVIDENCE_REJECTED"
      );
      const acc = await svc.submitForAcceptance(opA, { engagementId: id });
      assert(acc.acceptanceRecord?.virtualSiliconEvidenceSha256 === attachedVs.evidenceSha256, "acceptance references VS as added evidence");
      const atReview = await svc.attachVirtualSiliconEvidence(opA, { engagementId: id, evidence: vs });
      assert(atReview.virtualSiliconAdvisory?.attachedAtStage === "ACCEPTANCE_REVIEW", "VS attaches at ACCEPTANCE_REVIEW");

      // VS never substitutes for CPU_LIVE proof: an unverified execution cannot use VS to reach acceptance
      await svc.createEngagement(opA, { engagement: { engagementId: "eng-g3-bad" }, idempotencyKey: "g3-bad" });
      await svc.advanceToWorkspaceA(opA, { engagementId: "eng-g3-bad", familyId: "int-gram", repeats: 2 });
      await svc.executeWorkbenchB(opA, { engagementId: "eng-g3-bad", faultMode: "CORRUPTED_OUTPUT" });
      await expectError(() => svc.attachVirtualSiliconEvidence(opA, { engagementId: "eng-g3-bad", evidence: vs }), "VIRTUAL_SILICON_EVIDENCE_REJECTED");
      await expectError(() => svc.submitForAcceptance(opA, { engagementId: "eng-g3-bad" }), "INVALID_TRANSITION");
      gates.push({
        id: "G3",
        name: "Virtual Silicon Evidence-Only Boundary",
        pass: true,
        detail:
          "SIMULATION_ONLY evidenceOnly attachment rejected at COMMERCIAL_ENTRY, WORKSPACE_A_INTAKE and unverified WORKBENCH_B_EXECUTION; accepted at PROOF_EVIDENCE and ACCEPTANCE_REVIEW, bound to the CPU_LIVE proofSha256; evidenceOnly:false, CPU_LIVE spoof, SILICON_LIVE, missing substrate and mismatched proof binding rejected; CPU_LIVE proof unchanged; VS never substitutes for CPU_LIVE proof or acceptance",
      });
    }

    // -----------------------------------------------------------------------
    // G4
    // -----------------------------------------------------------------------
    {
      const svc = new CommercialProgressionService({ storePath: path.join(tmpRoot, "g4", "store.json"), signingSecret: SIGNING_SECRET });
      const id = "eng-g4";
      const acc = await driveToAcceptance(svc, id, "int-sort");
      const proofSha = acc.workbenchExecutionProof!.proofSha256;
      const none = await svc.requestExternalCommitment(opA, { engagementId: id, scope: "COMMERCIAL_PROPOSAL" });
      assert(none.decision.code === "HUMAN_APPROVAL_REQUIRED" && !none.decision.authorized && none.decision.executed === false, "proposal without approval blocked");
      await expectError(() => svc.approvePaidConversionAndReturnToWorkspaceA(opA, { engagementId: id }), "HUMAN_APPROVAL_REQUIRED");
      assert((await svc.getEngagement(TENANT_A, id)).stage === "ACCEPTANCE_REVIEW", "blocked conversion leaves stage unchanged");

      await expectError(
        () => svc.recordHumanCommitmentApproval(opA, { engagementId: id, approvedBy: "human", scope: "PAID_CONVERSION", proofBundleSha256: proofSha }),
        "INVALID_APPROVAL"
      );
      await expectError(
        () => svc.recordHumanCommitmentApproval(adminA, { engagementId: id, approvedBy: "human", scope: "PAID_CONVERSION", proofBundleSha256: "f".repeat(64) }),
        "INVALID_APPROVAL"
      );
      await expectError(
        () => svc.recordHumanCommitmentApproval(adminA, { engagementId: id, approvedBy: "human", scope: "PAID_CONVERSION", dealId: "other-deal", proofBundleSha256: proofSha }),
        "INVALID_APPROVAL"
      );
      const paid = (await svc.recordHumanCommitmentApproval(adminA, { engagementId: id, approvedBy: "human-founder", scope: "PAID_CONVERSION", proofBundleSha256: proofSha })).approval;
      const proposal = (await svc.recordHumanCommitmentApproval(adminA, { engagementId: id, approvedBy: "human-founder", scope: "COMMERCIAL_PROPOSAL", proofBundleSha256: proofSha })).approval;

      const forged = await svc.requestExternalCommitment(opA, { engagementId: id, scope: "COMMERCIAL_PROPOSAL", approval: { ...proposal, approvedBy: "attacker" } });
      assert(forged.decision.code === "INVALID_APPROVAL", "forged approval rejected");
      const wrongScope = await svc.requestExternalCommitment(opA, { engagementId: id, scope: "EXTERNAL_COMMUNICATION", approvalId: proposal.approvalId });
      assert(wrongScope.decision.code === "INVALID_APPROVAL", "scope mismatch rejected");
      const mismatchedProof = await svc.requestExternalCommitment(opA, {
        engagementId: id,
        scope: "COMMERCIAL_PROPOSAL",
        approval: { ...proposal, proofBundleSha256: "a".repeat(64) },
      });
      assert(mismatchedProof.decision.code === "INVALID_APPROVAL", "mismatched proof rejected");
      await expectError(() => svc.approvePaidConversionAndReturnToWorkspaceA(opA, { engagementId: id, approvalId: proposal.approvalId }), "INVALID_APPROVAL");
      await expectError(
        () => svc.approvePaidConversionAndReturnToWorkspaceA(opA, { engagementId: id, approval: { ...paid, signature: "0".repeat(64) } }),
        "INVALID_APPROVAL"
      );
      // Approval from another engagement cannot be reused
      const other = await driveToAcceptance(svc, "eng-g4-other", "int-gram");
      const otherApproval = (
        await svc.recordHumanCommitmentApproval(adminA, {
          engagementId: "eng-g4-other",
          approvedBy: "human-founder",
          scope: "PAID_CONVERSION",
          proofBundleSha256: other.workbenchExecutionProof!.proofSha256,
        })
      ).approval;
      await expectError(() => svc.approvePaidConversionAndReturnToWorkspaceA(opA, { engagementId: id, approval: otherApproval }), "INVALID_APPROVAL");

      const okProposal = await svc.requestExternalCommitment(opA, { engagementId: id, scope: "COMMERCIAL_PROPOSAL", approval: proposal });
      assert(okProposal.decision.outcome === "AUTHORIZED_RECORDED_NOT_EXECUTED" && okProposal.decision.executed === false, "valid proposal authorized, not executed");
      const acceptanceCommit = (
        await svc.recordHumanCommitmentApproval(adminA, { engagementId: id, approvedBy: "human-founder", scope: "ACCEPTANCE_COMMITMENT", proofBundleSha256: proofSha })
      ).approval;
      const okAccept = await svc.requestExternalCommitment(opA, { engagementId: id, scope: "ACCEPTANCE_COMMITMENT", approvalId: acceptanceCommit.approvalId });
      assert(okAccept.decision.authorized && okAccept.engagement.acceptanceRecord?.customerAcceptanceDecision === "ACCEPTED_WITH_HUMAN_APPROVAL", "acceptance commitment recorded");
      const conv = await svc.approvePaidConversionAndReturnToWorkspaceA(opA, { engagementId: id, approval: paid });
      assert(conv.engagement.stage === "WORKSPACE_A_ACTIVE_LOOP", "valid paid approval converts and returns to Workspace A");
      await expectError(() => svc.approvePaidConversionAndReturnToWorkspaceA(opA, { engagementId: id, approval: paid }), "INVALID_TRANSITION");
      const bundle = await svc.exportEvidenceBundle();
      assert(bundle.outboundMessagesSent === 0 && bundle.billingWrites === 0 && bundle.stripeCalls === 0, "no outbound comms or billing");
      for (const e of bundle.engagements) for (const d of e.commitmentDecisions) assert(d.executed === false && d.billingWrites === 0 && d.outboundMessagesSent === 0, "decisions never execute");
      gates.push({
        id: "G4",
        name: "Human-Approval Commitment Gate (Fail-Closed)",
        pass: true,
        detail:
          "proposal without approval -> HUMAN_APPROVAL_REQUIRED; paid conversion without approval -> HUMAN_APPROVAL_REQUIRED (stage unchanged); OPERATOR approval, mismatched proofBundleSha256 and wrong dealId rejected; forged, wrong-scope, mismatched-proof, bad-signature and cross-engagement approvals -> INVALID_APPROVAL; valid proposal/acceptance/paid approvals -> AUTHORIZED_RECORDED_NOT_EXECUTED and WORKSPACE_A_ACTIVE_LOOP; 0 outbound messages, 0 billing writes, 0 Stripe calls",
      });
    }

    // -----------------------------------------------------------------------
    // G5
    // -----------------------------------------------------------------------
    {
      const svc = new CommercialProgressionService({ storePath: path.join(tmpRoot, "g5", "store.json"), signingSecret: SIGNING_SECRET });
      const verticals = ["COMPUTE_SILICON", "PHYSICAL_AI_ROBOTICS", "TELEMATICS_GOVERNANCE", "MEDICARE"] as const;
      for (const v of verticals) {
        await driveToAcceptance(svc, "eng-g5-" + v, "int-sort", { vertical: v });
      }
      const compute = await svc.listTenantEngagements(TENANT_A, "COMPUTE_SILICON");
      assert(compute.length === 1 && compute[0].engagementId === "eng-g5-COMPUTE_SILICON", "COMPUTE_SILICON list isolated");
      for (const v of verticals) assert((await svc.listTenantEngagements(TENANT_A, v)).length === 1, v + " isolated");
      await expectError(() => svc.submitForAcceptance(opA, { engagementId: "eng-g5-MEDICARE", vertical: "COMPUTE_SILICON" }), "VERTICAL_MISMATCH");
      const before = await svc.getAcquisitionGate();
      for (const v of verticals) {
        const e = await svc.getEngagement(TENANT_A, "eng-g5-" + v);
        const ap = await svc.recordHumanCommitmentApproval(adminA, {
          engagementId: e.engagementId,
          approvedBy: "human-founder",
          scope: "PAID_CONVERSION",
          proofBundleSha256: e.workbenchExecutionProof!.proofSha256,
        });
        const conv = await svc.approvePaidConversionAndReturnToWorkspaceA(opA, { engagementId: e.engagementId, approvalId: ap.approval.approvalId });
        assert(conv.engagement.vertical === v, "vertical preserved through conversion");
      }
      const after = await svc.getAcquisitionGate();
      assert(before.verifiedExternalCustomerProofs === 0 && after.verifiedExternalCustomerProofs === 0, "controlled internal conversions never increment external proofs");
      assert(after.controlledInternalProofs === 4 && after.note === "Acquisition gate LOCKED (0 of 5)", "internal proofs counted separately; gate locked");
      await expectError(
        () =>
          svc.attestExternalCustomerProof(adminA, {
            engagementId: "eng-g5-COMPUTE_SILICON",
            attestedBy: "human-founder",
            proofSha256: compute[0].workbenchExecutionProof?.proofSha256 ?? "",
            independentExternalCustomer: true,
          }),
        "INVALID_TRANSITION"
      );
      // External customer engagement without human attestation still does not count
      const ext = await driveToAcceptance(svc, "eng-g5-external", "int-gram", { workloadKind: "EXTERNAL_CUSTOMER" });
      const extAp = await svc.recordHumanCommitmentApproval(adminA, {
        engagementId: ext.engagementId,
        approvedBy: "human-founder",
        scope: "PAID_CONVERSION",
        proofBundleSha256: ext.workbenchExecutionProof!.proofSha256,
      });
      await svc.approvePaidConversionAndReturnToWorkspaceA(opA, { engagementId: ext.engagementId, approvalId: extAp.approval.approvalId });
      const unattested = await svc.getAcquisitionGate();
      assert(unattested.verifiedExternalCustomerProofs === 0 && unattested.gateState === "LOCKED", "external engagement without attestation not counted");
      await expectError(
        () =>
          svc.attestExternalCustomerProof(opA, {
            engagementId: ext.engagementId,
            attestedBy: "human-founder",
            proofSha256: ext.workbenchExecutionProof!.proofSha256,
            independentExternalCustomer: true,
          }),
        "INVALID_APPROVAL"
      );
      const attested = await svc.attestExternalCustomerProof(adminA, {
        engagementId: ext.engagementId,
        attestedBy: "human-founder",
        proofSha256: ext.workbenchExecutionProof!.proofSha256,
        independentExternalCustomer: true,
      });
      assert(attested.acquisitionGate.verifiedExternalCustomerProofs === 1 && attested.acquisitionGate.note === "Acquisition gate LOCKED (1 of 5)", "one attested external proof -> 1 of 5, still LOCKED");
      const bundle = await svc.exportEvidenceBundle();
      assert(Object.values(bundle.countsByVertical).every((n) => n >= 1), "all four verticals preserved, none deleted");
      gates.push({
        id: "G5",
        name: "Vertical Separation & Acquisition Gate Honesty",
        pass: true,
        detail:
          "COMPUTE_SILICON, PHYSICAL_AI_ROBOTICS, TELEMATICS_GOVERNANCE and MEDICARE engagements list separately and keep their vertical through conversion; cross-vertical request rejected VERTICAL_MISMATCH; 4 controlled internal human-approved conversions -> controlledInternalProofs 4, verifiedExternalCustomerProofs 0; attesting an internal engagement rejected; external engagement without attestation not counted; ADMIN attestation -> LOCKED (1 of 5); all verticals preserved",
      });
    }

    // -----------------------------------------------------------------------
    // G6
    // -----------------------------------------------------------------------
    {
      const before = await new CommercialProgressionService({ storePath: g2Store, signingSecret: SIGNING_SECRET }).verifyIntegrity();
      const restarted = new CommercialProgressionService({ storePath: g2Store, signingSecret: SIGNING_SECRET });
      const after = await restarted.verifyIntegrity();
      assert(after.storeSha256 === before.storeSha256 && after.auditHeadSha256 === before.auditHeadSha256, "restart hydrates identical sealed state");
      const list = await restarted.listTenantEngagements(TENANT_A);
      assert(list.length === 5 && list.every((e) => e.stage === "WORKSPACE_A_ACTIVE_LOOP" || e.recursiveOptimizationCycles === 1), "engagements survive restart");
      const bundle = await restarted.exportEvidenceBundle();
      assert(bundle.integrityVerified, "bundle integrity");

      const original = fs.readFileSync(g2Store);
      const text = original.toString("utf8");
      const flip = (idx: number): Buffer => {
        const copy = Buffer.from(original);
        copy[idx] = copy[idx] ^ 0x01;
        return copy;
      };
      const auditIdx = text.indexOf('"reason":"') + '"reason":"'.length + 2;
      fs.writeFileSync(g2Store, flip(auditIdx));
      const t1 = await expectError(() => restarted.verifyIntegrity(), "PERSISTENCE_COMMITTED_TAMPER");
      fs.writeFileSync(g2Store, original);
      const engIdx = text.indexOf('"engagementId":"') + '"engagementId":"'.length + 1;
      fs.writeFileSync(g2Store, flip(engIdx));
      await expectError(() => restarted.exportEvidenceBundle(), "PERSISTENCE_COMMITTED_TAMPER");
      fs.writeFileSync(g2Store, original);
      const proofIdx = text.indexOf('"outcomesPerSec":') + '"outcomesPerSec":'.length;
      fs.writeFileSync(g2Store, flip(proofIdx));
      await expectError(() => restarted.listTenantEngagements(TENANT_A), "PERSISTENCE_COMMITTED_TAMPER");
      fs.writeFileSync(g2Store, original);
      const apprIdx = text.indexOf('"approvedBy":"') + '"approvedBy":"'.length + 1;
      fs.writeFileSync(g2Store, flip(apprIdx));
      await expectError(() => restarted.advanceToWorkspaceA(opA, { engagementId: "eng-g2-int-sort" }), "PERSISTENCE_COMMITTED_TAMPER");
      fs.writeFileSync(g2Store, original);
      const restored = await restarted.verifyIntegrity();
      assert(restored.storeSha256 === before.storeSha256, "restored bytes verify");
      gates.push({
        id: "G6",
        name: "Crash-Restart Persistence & 1-Byte Tamper Detection",
        pass: true,
        detail:
          "new service instance hydrated identical sealed state (epoch " +
          String(after.epoch) +
          ", " +
          String(after.engagementCount) +
          " engagements, " +
          String(after.auditEntryCount) +
          " hash-chained audit entries); 1-byte flips in audit reason, engagement id, proof outcomesPerSec and approval approvedBy rejected with " +
          t1.code +
          "; restored bytes verify",
      });
    }

    // -----------------------------------------------------------------------
    // G7
    // -----------------------------------------------------------------------
    {
      const httpStore = path.join(tmpRoot, "http", "store.json");
      const runtime = createCommercialProgressionRuntime({ storePath: httpStore, signingSecret: SIGNING_SECRET });
      setActiveCommercialProgressionRuntime(runtime);
      const alphaOp = runtime.identity.issueToken({ agentId: "workspace-a-operator", tenantId: TENANT_A, role: "OPERATOR", ttlSeconds: 3600 }).token;
      const alphaAdmin = runtime.identity.issueToken({ agentId: "workspace-a-admin", tenantId: TENANT_A, role: "ADMIN", ttlSeconds: 3600 }).token;
      const betaAdmin = runtime.identity.issueToken({ agentId: "beta-admin", tenantId: TENANT_B, role: "ADMIN", ttlSeconds: 3600 }).token;
      const base = "http://localhost/api/v1/orchestrator/progression";
      const id = "eng-http-1";

      for (const [name, res] of [
        ["engagements POST", await engagementsPostRoute(makeReq(base + "/engagements", "POST", null, { engagementId: id }, { "idempotency-key": "h-1" }))],
        ["engagements GET", await engagementsGetRoute(makeReq(base + "/engagements", "GET", null))],
        ["advance", await advancePostRoute(makeReq(base + "/advance", "POST", null, { engagementId: id, action: "WORKSPACE_A_INTAKE" }))],
        ["commit", await commitPostRoute(makeReq(base + "/commit", "POST", null, { engagementId: id }))],
      ] as const) {
        assert(res.status === 401, "Unauthenticated " + name + " must be 401, got " + String(res.status));
      }

      const cross = await engagementsPostRoute(makeReq(base + "/engagements", "POST", betaAdmin, { engagementId: "eng-http-cross", tenantId: TENANT_A }, { "idempotency-key": "h-cross" }));
      assert(cross.status === 403, "Cross-tenant create must be 403, got " + String(cross.status));
      const noKey = await engagementsPostRoute(makeReq(base + "/engagements", "POST", alphaOp, { engagementId: id }));
      assert(noKey.status === 422 && errCode(await readJson(noKey)) === "IDEMPOTENCY_KEY_REQUIRED", "Missing Idempotency-Key must be 422");
      const created = await engagementsPostRoute(makeReq(base + "/engagements", "POST", alphaOp, { engagementId: id }, { "idempotency-key": "h-1" }));
      assert(created.status === 201, "create must be 201, got " + String(created.status));
      const replay = await engagementsPostRoute(makeReq(base + "/engagements", "POST", alphaOp, { engagementId: id }, { "idempotency-key": "h-1" }));
      assert(replay.status === 200 && replay.headers.get("x-idempotency-replayed") === "true", "idempotent replay must be 200 replayed");
      const conflict = await engagementsPostRoute(makeReq(base + "/engagements", "POST", alphaOp, { engagementId: "eng-http-2" }, { "idempotency-key": "h-1" }));
      assert(conflict.status === 409 && errCode(await readJson(conflict)) === "IDEMPOTENCY_CONFLICT", "conflicting reuse must be 409");

      const skip = await advancePostRoute(makeReq(base + "/advance", "POST", alphaOp, { engagementId: id, action: "SUBMIT_ACCEPTANCE" }));
      assert(skip.status === 422 && errCode(await readJson(skip)) === "INVALID_TRANSITION", "HTTP stage skip must be 422");
      const skipExec = await advancePostRoute(makeReq(base + "/advance", "POST", alphaOp, { engagementId: id, action: "WORKBENCH_B_EXECUTION" }));
      assert(skipExec.status === 422, "HTTP Workbench B before intake must be 422");
      const vsEarly = await advancePostRoute(
        makeReq(base + "/advance", "POST", alphaOp, { engagementId: id, action: "ATTACH_VIRTUAL_SILICON", evidence: { substrate: "SIMULATION_ONLY", evidenceOnly: true } })
      );
      assert(vsEarly.status === 422 && errCode(await readJson(vsEarly)) === "VIRTUAL_SILICON_EVIDENCE_REJECTED", "HTTP early VS attach must be 422");

      for (const [name, res] of [
        ["advance", await advancePostRoute(makeReq(base + "/advance", "POST", betaAdmin, { engagementId: id, action: "WORKSPACE_A_INTAKE", tenantId: TENANT_A }))],
        ["advance by id", await advancePostRoute(makeReq(base + "/advance", "POST", betaAdmin, { engagementId: id, action: "WORKSPACE_A_INTAKE" }))],
        ["commit", await commitPostRoute(makeReq(base + "/commit", "POST", betaAdmin, { engagementId: id, tenantId: TENANT_A }))],
        ["commit by id", await commitPostRoute(makeReq(base + "/commit", "POST", betaAdmin, { engagementId: id }))],
        ["get by id", await engagementsGetRoute(makeReq(base + "/engagements?engagementId=" + id, "GET", betaAdmin))],
        ["list tenant", await engagementsGetRoute(makeReq(base + "/engagements?tenantId=" + TENANT_A, "GET", betaAdmin))],
      ] as const) {
        assert(res.status === 403, "Cross-tenant " + name + " must be 403, got " + String(res.status));
      }
      const betaList = await readJson(await engagementsGetRoute(makeReq(base + "/engagements", "GET", betaAdmin)));
      assert((betaList.engagements as unknown[]).length === 0, "beta sees 0 alpha engagements");

      const intake = await advancePostRoute(makeReq(base + "/advance", "POST", alphaOp, { engagementId: id, action: "WORKSPACE_A_INTAKE", familyId: "int-sort", repeats: 3 }));
      assert(intake.status === 200 && ((await readJson(intake)).engagement as Record<string, unknown>).stage === "WORKSPACE_A_INTAKE", "HTTP intake");
      const exec = await advancePostRoute(
        makeReq(base + "/advance", "POST", alphaOp, { engagementId: id, action: "WORKBENCH_B_EXECUTION" }, { "idempotency-key": "h-exec" })
      );
      const execBody = await readJson(exec);
      const execEng = execBody.engagement as Record<string, unknown>;
      const proof = execBody.workbenchExecutionProof as Record<string, unknown>;
      assert(exec.status === 200 && execEng.stage === "PROOF_EVIDENCE" && proof.bitExact === true, "HTTP Workbench B -> PROOF_EVIDENCE");
      const execReplay = await advancePostRoute(
        makeReq(base + "/advance", "POST", alphaOp, { engagementId: id, action: "WORKBENCH_B_EXECUTION" }, { "idempotency-key": "h-exec" })
      );
      assert(execReplay.status === 200 && execReplay.headers.get("x-idempotency-replayed") === "true", "HTTP execution replay");
      const vsOk = await advancePostRoute(
        makeReq(base + "/advance", "POST", alphaOp, { engagementId: id, action: "ATTACH_VIRTUAL_SILICON", evidence: { substrate: "SIMULATION_ONLY", evidenceOnly: true } })
      );
      assert(vsOk.status === 200, "HTTP VS attach at PROOF_EVIDENCE");
      const vsSpoof = await advancePostRoute(
        makeReq(base + "/advance", "POST", alphaOp, { engagementId: id, action: "ATTACH_VIRTUAL_SILICON", evidence: { substrate: "CPU_LIVE", evidenceOnly: true } })
      );
      assert(vsSpoof.status === 422, "HTTP VS CPU_LIVE spoof rejected");
      const submit = await advancePostRoute(makeReq(base + "/advance", "POST", alphaOp, { engagementId: id, action: "SUBMIT_ACCEPTANCE" }));
      assert(submit.status === 200 && ((await readJson(submit)).engagement as Record<string, unknown>).stage === "ACCEPTANCE_REVIEW", "HTTP acceptance review");

      const noApproval = await commitPostRoute(makeReq(base + "/commit", "POST", alphaOp, { engagementId: id, action: "APPROVE_PAID_CONVERSION" }));
      assert(noApproval.status === 403 && errCode(await readJson(noApproval)) === "HUMAN_APPROVAL_REQUIRED", "HTTP conversion without approval 403");
      const commNoApproval = await commitPostRoute(makeReq(base + "/commit", "POST", alphaOp, { engagementId: id, scope: "COMMERCIAL_PROPOSAL" }));
      assert(commNoApproval.status === 403 && errCode(await readJson(commNoApproval)) === "HUMAN_APPROVAL_REQUIRED", "HTTP commitment without approval 403");
      const opApprove = await commitPostRoute(
        makeReq(base + "/commit", "POST", alphaOp, { engagementId: id, action: "RECORD_APPROVAL", approvedBy: "h", scope: "PAID_CONVERSION", proofBundleSha256: proof.proofSha256 })
      );
      assert(opApprove.status === 403, "OPERATOR RECORD_APPROVAL must be 403");
      const approve = await commitPostRoute(
        makeReq(base + "/commit", "POST", alphaAdmin, {
          engagementId: id,
          action: "RECORD_APPROVAL",
          approvedBy: "human-founder",
          scope: "PAID_CONVERSION",
          proofBundleSha256: proof.proofSha256,
        })
      );
      assert(approve.status === 201, "ADMIN approval must be 201, got " + String(approve.status));
      const approval = (await readJson(approve)).approval as Record<string, unknown>;
      const forged = await commitPostRoute(
        makeReq(base + "/commit", "POST", alphaOp, { engagementId: id, action: "APPROVE_PAID_CONVERSION", approval: { ...approval, approvedBy: "attacker" } })
      );
      assert(forged.status === 403 && errCode(await readJson(forged)) === "INVALID_APPROVAL", "HTTP forged approval 403");
      const converted = await commitPostRoute(
        makeReq(base + "/commit", "POST", alphaOp, { engagementId: id, action: "APPROVE_PAID_CONVERSION", approvalId: approval.approvalId })
      );
      const convBody = await readJson(converted);
      assert(converted.status === 200 && (convBody.engagement as Record<string, unknown>).stage === "WORKSPACE_A_ACTIVE_LOOP", "HTTP paid conversion -> WORKSPACE_A_ACTIVE_LOOP");
      assert((convBody.acquisitionGate as Record<string, unknown>).note === "Acquisition gate LOCKED (0 of 5)", "HTTP gate locked");
      const again = await commitPostRoute(
        makeReq(base + "/commit", "POST", alphaOp, { engagementId: id, action: "APPROVE_PAID_CONVERSION", approvalId: approval.approvalId })
      );
      assert(again.status === 422, "HTTP repeat conversion must be 422");
      const listRes = await engagementsGetRoute(makeReq(base + "/engagements?vertical=COMPUTE_SILICON", "GET", alphaOp));
      const listBody = await readJson(listRes);
      assert(listRes.status === 200 && (listBody.engagements as unknown[]).length === 1, "HTTP list by vertical");

      const runtime2 = createCommercialProgressionRuntime({ storePath: httpStore, signingSecret: SIGNING_SECRET });
      setActiveCommercialProgressionRuntime(runtime2);
      const alphaOp2 = runtime2.identity.issueToken({ agentId: "workspace-a-operator", tenantId: TENANT_A, role: "OPERATOR", ttlSeconds: 3600 }).token;
      const list2 = await readJson(await engagementsGetRoute(makeReq(base + "/engagements", "GET", alphaOp2)));
      assert((list2.engagements as Record<string, unknown>[])[0].stage === "WORKSPACE_A_ACTIVE_LOOP", "restarted HTTP runtime preserves stage");
      gates.push({
        id: "G7",
        name: "Additive HTTP Route Handlers",
        pass: true,
        detail:
          "401 unauthenticated on engagements POST/GET, advance, commit; 403 cross-tenant create/advance/commit/read and OPERATOR RECORD_APPROVAL; 422 missing Idempotency-Key, stage skips, early VS attach, VS CPU_LIVE spoof and repeat conversion; 201 create, 200 idempotent replay, 409 conflict; full HTTP 7-stage flow ending WORKSPACE_A_ACTIVE_LOOP; conversion without approval 403 HUMAN_APPROVAL_REQUIRED, forged 403 INVALID_APPROVAL; gate LOCKED (0 of 5); restarted runtime preserves state",
      });
    }

    // -----------------------------------------------------------------------
    // G8
    // -----------------------------------------------------------------------
    {
      const repoRoot = process.cwd();
      const expectedFiles = [
        "src/lib/commercial-progression/contract.ts",
        "src/lib/commercial-progression/engine.ts",
        "src/lib/commercial-progression/http-handlers.ts",
        "src/lib/commercial-progression/index.ts",
        "src/app/api/v1/orchestrator/progression/engagements/route.ts",
        "src/app/api/v1/orchestrator/progression/advance/route.ts",
        "src/app/api/v1/orchestrator/progression/commit/route.ts",
        "scripts/check-m191-commercial-progression.ts",
        "docs/m191-commercial-progression.md",
      ];
      const bannedLayerRe = new RegExp("\\blay" + "er\\b", "i");
      const bannedDiagRe = new RegExp("diag" + "nos", "i");
      const tsAnyRe = new RegExp("(:\\s*an" + "y\\b|<an" + "y>|\\bas\\s+an" + "y\\b)");
      let bannedHits = 0;
      let anyHits = 0;
      for (const rel of expectedFiles) {
        const abs = path.join(repoRoot, rel);
        assert(fs.existsSync(abs), "Expected M191 file missing: " + rel);
        const content = fs.readFileSync(abs, "utf8");
        if (bannedLayerRe.test(content) || bannedDiagRe.test(content)) bannedHits += 1;
        if (rel.endsWith(".ts") && tsAnyRe.test(content)) anyHits += 1;
      }
      if (!isMilestoneRegressionMode()) {
        const status = execSync("git status --porcelain", { cwd: repoRoot, encoding: "utf8" })
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        const modifiedTracked = status.filter((l) => !l.startsWith("??") && !l.startsWith("A ") && !l.endsWith("tsconfig.tsbuildinfo"));
        assert(modifiedTracked.length === 0, "Strictly additive PR must modify 0 tracked files: " + modifiedTracked.join(", "));
        const untracked = status.filter((l) => l.startsWith("??")).map((l) => l.slice(3));
        for (const u of untracked) {
          const allowed =
            u.startsWith("src/lib/commercial-progression/") ||
            u.startsWith("src/app/api/v1/orchestrator/progression/") ||
            expectedFiles.includes(u);
          assert(allowed, "Unexpected untracked path: " + u);
        }
        const diffNames = execSync("git diff --name-status origin/main", { cwd: repoRoot, encoding: "utf8" })
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        assert(diffNames.every((l) => l.startsWith("A")), "Diff vs origin/main must contain only added files: " + diffNames.join(", "));
      }
      assert(bannedHits === 0, "Banned terms found in M191 files");
      assert(anyHits === 0, "TypeScript any found in M191 files");
      assert(BOUNDARY_STRIP.includes("CPU is the sole live customer execution substrate"), "Boundary strip must state CPU_LIVE honesty");
      assert(BOUNDARY_STRIP.includes('Physical board remains "needs real board"'), "Boundary strip must keep physical board honest");
      gates.push({
        id: "G8",
        name: "Sealed-Path, Banned-Term, TS any & Honest-Scope Self-Check",
        pass: true,
        detail: "0 modified/deleted tracked files, only additive files, 0 banned terms, 0 TS any across all 9 M191 files; honest boundary strip intact",
      });
    }

    console.log("=== M191 Commercial Progression Stages & Human-Approval Commitment Gate (G1-G8) ===");
    for (const g of gates) console.log("[" + (g.pass ? "PASS" : "FAIL") + "] " + g.id + " - " + g.name + ": " + g.detail);
    for (const s of summary) console.log(s);
    const passed = gates.filter((g) => g.pass).length;
    console.log("RESULT: " + String(passed) + "/8 PASS");
    if (passed !== 8 || gates.length !== 8) process.exitCode = 1;
  } finally {
    setActiveCommercialProgressionRuntime(null);
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("M191 VERIFICATION FAILED:", err);
  process.exit(1);
});
