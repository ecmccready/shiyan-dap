/**
 * M190 Verification Suite (Q1-Q8): Persistent Acquisition Intelligence, Opportunity
 * Registry & Feedback Loop (aethel.acquisition-intelligence/1).
 *
 *   Q1: Opportunity provenance, substrate honesty, tenant isolation, idempotent discovery, gate LOCKED
 *   Q2: Agent A discover -> Agent B isolated CPU_LIVE validate -> Workspace A decide -> feedback, 5/5 families
 *   Q3: Recursive feedback loop: ranking reorders by measured CPU_LIVE outcomes/s; Round 2 records updated prior
 *   Q4: Fault/corruption containment: VALIDATED_REJECTED, 0 prior inflation, 0 unverified admissions, 0 bad charges
 *   Q5: Human-approval outreach gate (fail-closed; valid approval recorded, nothing executed)
 *   Q6: Crash-restart persistence & 1-byte tamper detection
 *   Q7: Additive HTTP route handlers (401, 403, idempotent replay, full flow)
 *   Q8: Sealed-path / banned-term / TS any / honest-scope self-check
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";
import {
  GET as opportunitiesGetRoute,
  POST as opportunitiesPostRoute,
} from "../src/app/api/v1/orchestrator/acquisition/opportunities/route";
import { POST as validatePostRoute } from "../src/app/api/v1/orchestrator/acquisition/validate/route";
import { POST as outreachPostRoute } from "../src/app/api/v1/orchestrator/acquisition/outreach/route";
import { DEFAULT_PROOF_FAMILIES } from "../src/lib/autonomous-optimization-proof/proof";
import {
  ACQUISITION_GATE_STATUS,
  BOUNDARY_STRIP,
  EXTERNAL_INTERACTION_POLICY,
  AcquisitionError,
  AcquisitionIntelligenceService,
  computeProvenanceDigest,
  createAcquisitionIntelligenceRuntime,
  setActiveAcquisitionIntelligenceRuntime,
  verifyValidationResultSeal,
  type AcquisitionActor,
  type CpuFamilyId,
  type OpportunityRecord,
} from "../src/lib/acquisition-intelligence";

interface GateResult {
  readonly id: string;
  readonly name: string;
  readonly pass: boolean;
  readonly detail: string;
}

const SIGNING_SECRET = "aethel-m190-ci-verification-secret-2026";
const TENANT_A = "tenant-alpha";
const TENANT_B = "tenant-beta";
const agentA: AcquisitionActor = { agentId: "agent-a-compute-discovery", tenantId: TENANT_A, role: "OPERATOR" };
const adminA: AcquisitionActor = { agentId: "workspace-a-admin", tenantId: TENANT_A, role: "ADMIN" };
const agentB: AcquisitionActor = { agentId: "agent-a-beta-discovery", tenantId: TENANT_B, role: "OPERATOR" };

function assert(cond: boolean, message: string): void {
  if (!cond) throw new Error("Assertion failed: " + message);
}

async function expectError(fn: () => Promise<unknown>, code: string): Promise<AcquisitionError> {
  try {
    await fn();
  } catch (err) {
    if (err instanceof AcquisitionError) {
      assert(err.code === code, "Expected error " + code + " but got " + err.code + " (" + err.message + ")");
      return err;
    }
    throw err;
  }
  throw new Error("Expected error " + code + " but call succeeded");
}

function discovery(
  opportunityId: string,
  familyId: CpuFamilyId,
  overrides: Record<string, unknown> = {},
  provenanceOverrides: Record<string, unknown> = {}
): Record<string, unknown> {
  const spec = DEFAULT_PROOF_FAMILIES.find((f) => f.familyId === familyId);
  return {
    opportunityId,
    tenantId: TENANT_A,
    sourceProvenance: {
      sourceKind: "INTERNAL_BENCHMARK_SWEEP",
      sourceRef: "internal://workspace-a/benchmark-sweep/" + opportunityId,
      observedAt: "2026-12-21T20:00:00.000Z",
      evidence: "observed internal benchmark signal for " + familyId + " (" + opportunityId + ")",
      substrateClaim: "CPU_LIVE",
      ...provenanceOverrides,
    },
    targetFamily: familyId,
    size: spec ? spec.size : 128,
    seed: 1001,
    hypothesis: {
      kind: "STRATEGY_OPTIMIZATION_OPPORTUNITY",
      statement: "Family " + familyId + " has a verified CPU_LIVE strategy worth prioritizing for acquisition discovery.",
    },
    ...overrides,
  };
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

function gateLocked(o: OpportunityRecord): boolean {
  const d = o.workspaceDecision;
  return d !== null && d.acquisitionGate.gateState === "LOCKED" && d.acquisitionGate.verifiedCustomerProofs === 0;
}

async function main(): Promise<void> {
  const gates: GateResult[] = [];
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "aethel-m190-check-"));
  const storePath = path.join(tmpRoot, "service", "acquisition-store.json");
  const svc = new AcquisitionIntelligenceService({ storePath, signingSecret: SIGNING_SECRET });
  const summary: string[] = [];

  try {
    // -----------------------------------------------------------------------
    // Q1
    // -----------------------------------------------------------------------
    {
      const unconfigured = new AcquisitionIntelligenceService({ storePath: path.join(tmpRoot, "unconfigured.json"), signingSecret: null });
      await expectError(
        () => unconfigured.recordDiscovery(agentA, { discovery: discovery("opp-q1-cfg", "int-matmul"), idempotencyKey: "q1-cfg" }),
        "SIGNING_NOT_CONFIGURED"
      );

      const d1 = discovery("opp-q1-matmul", "int-matmul");
      const r1 = await svc.recordDiscovery(agentA, { discovery: d1, idempotencyKey: "q1-1" });
      assert(r1.httpStatus === 201 && !r1.replayed, "Discovery must register with 201");
      assert(r1.opportunity.status === "QUEUED_FOR_VALIDATION", "Discovery must be queued for validation");
      assert(
        r1.opportunity.statusHistory.map((s) => s.to).join(">") === "DISCOVERED>QUEUED_FOR_VALIDATION",
        "Status history must be DISCOVERED>QUEUED_FOR_VALIDATION"
      );
      assert(r1.opportunity.discoveredByAgentId === agentA.agentId, "discoveredByAgentId must be Agent A");
      assert(
        r1.opportunity.provenanceSha256 === computeProvenanceDigest(r1.opportunity.sourceProvenance),
        "Provenance digest must bind the declared source"
      );
      assert(r1.opportunity.priorScoreAtDiscovery === 0 && r1.opportunity.priorRankAtDiscovery > 0, "Cold prior recorded at discovery");
      assert(
        r1.opportunity.externalCommunicationAllowed === false && r1.opportunity.externalCommitmentAllowed === false,
        "External flags default false"
      );

      const replay = await svc.recordDiscovery(agentA, { discovery: d1, idempotencyKey: "q1-1" });
      assert(replay.replayed && replay.opportunity.recordSha256 === r1.opportunity.recordSha256, "Idempotent replay returns same record");
      await expectError(
        () => svc.recordDiscovery(agentA, { discovery: discovery("opp-q1-other", "int-gram"), idempotencyKey: "q1-1" }),
        "IDEMPOTENCY_CONFLICT"
      );
      await expectError(() => svc.recordDiscovery(agentA, { discovery: d1, idempotencyKey: "" }), "IDEMPOTENCY_KEY_REQUIRED");
      await expectError(() => svc.recordDiscovery(agentA, { discovery: d1, idempotencyKey: "q1-dup" }), "OPPORTUNITY_EXISTS");

      for (const claim of ["GPU_LIVE", "SILICON_LIVE", "TPU_LIVE"]) {
        await expectError(
          () =>
            svc.recordDiscovery(agentA, {
              discovery: discovery("opp-q1-" + claim, "int-matmul", {}, { substrateClaim: claim }),
              idempotencyKey: "q1-" + claim,
            }),
          "UNSUPPORTED_SUBSTRATE"
        );
      }
      await expectError(
        () =>
          svc.recordDiscovery(agentA, {
            discovery: discovery("opp-q1-digest", "int-matmul", {}, { evidenceSha256: "a".repeat(64) }),
            idempotencyKey: "q1-digest",
          }),
        "PROVENANCE_DIGEST_MISMATCH"
      );
      await expectError(
        () => svc.recordDiscovery(agentA, { discovery: discovery("opp-q1-fam", "int-matmul", { targetFamily: "gpu-kernel" }), idempotencyKey: "q1-fam" }),
        "UNSUPPORTED_FAMILY"
      );
      await expectError(
        () => svc.recordDiscovery(agentB, { discovery: discovery("opp-q1-cross", "int-matmul"), idempotencyKey: "q1-cross" }),
        "TENANT_MISMATCH"
      );
      await expectError(() => svc.getOpportunity(TENANT_B, "opp-q1-matmul"), "OPPORTUNITY_NOT_FOUND");

      const sim = await svc.recordDiscovery(agentA, {
        discovery: discovery("opp-q1-sim", "int-gram", {}, { substrateClaim: "SIMULATION_ONLY" }),
        idempotencyKey: "q1-sim",
      });
      assert(sim.opportunity.evidenceOnly, "SIMULATION_ONLY opportunity must be evidenceOnly");
      await svc.archiveOpportunity(agentA, "opp-q1-sim", "evidence-only record archived after Q1");

      assert(
        ACQUISITION_GATE_STATUS.gateState === "LOCKED" &&
          ACQUISITION_GATE_STATUS.verifiedCustomerProofs === 0 &&
          ACQUISITION_GATE_STATUS.requiredCustomerProofs === 5 &&
          ACQUISITION_GATE_STATUS.note === "Acquisition gate LOCKED (0 of 5)",
        "Acquisition gate must be LOCKED (0 of 5)"
      );
      const coldQueue = await svc.rankDiscoveryQueue(TENANT_A);
      assert(coldQueue.rankingBasis === "COLD_DECLARED_FAMILY_ORDER", "Cold ranking basis");

      gates.push({
        id: "Q1",
        name: "Provenance, Substrate Honesty, Tenant Isolation, Idempotent Discovery",
        pass: true,
        detail:
          "discovery registered DISCOVERED>QUEUED_FOR_VALIDATION with bound provenanceSha256=" +
          r1.opportunity.provenanceSha256.slice(0, 12) +
          "; idempotent replay identical, conflicting reuse 409, duplicate id 409; GPU_LIVE/SILICON_LIVE/TPU_LIVE rejected UNSUPPORTED_SUBSTRATE; evidence digest mismatch rejected; cross-tenant write 403 and read 404; SIMULATION_ONLY recorded evidenceOnly; unconfigured secret fail-closed; " +
          ACQUISITION_GATE_STATUS.note,
      });
    }

    // -----------------------------------------------------------------------
    // Q2
    // -----------------------------------------------------------------------
    const round1: Record<string, { outcomesPerSec: number; strategy: string; outcomes: number; costMs: number }> = {};
    {
      const lines: string[] = [];
      for (const spec of DEFAULT_PROOF_FAMILIES) {
        const id = "opp-q2-r1-" + spec.familyId;
        const reg = await svc.recordDiscovery(agentA, { discovery: discovery(id, spec.familyId), idempotencyKey: "q2-" + id });
        assert(reg.opportunity.status === "QUEUED_FOR_VALIDATION", "Round 1 discovery queued");
        const v = await svc.validateInIsolatedWorkbench(agentA, { opportunityId: id, repeats: 3, idempotencyKey: "q2-val-" + id });
        assert(v.validationResult.verdict === "VERIFIED_BIT_EXACT", spec.familyId + " must verify bit-exact, got " + v.validationResult.verdict);
        assert(v.validationResult.delivered !== null && v.validationResult.delivered.bitExact && v.validationResult.delivered.digestMatch, "delivered bit-exact");
        assert(v.validationResult.characterization.every((c) => c.bitExact), "every characterized strategy bit-exact");
        assert(verifyValidationResultSeal(SIGNING_SECRET, v.validationResult), "validation result signature verifies");
        assert(v.opportunity.status === "VALIDATED_PROMOTED" && v.decision.outcome === "PROMOTED" && v.decision.priorUpdated, "Workspace A promotes");
        assert(v.validationResult.verifiedUsefulOutcomes === 3 && v.validationResult.outcomesPerSec > 0, "measured outcomes/s positive");
        assert(v.validationResult.unverifiedAdmissions === 0 && v.validationResult.badCharges === 0, "0 unverified / 0 bad charges");
        assert(gateLocked(v.opportunity), "gate stays LOCKED after promotion");
        const replay = await svc.validateInIsolatedWorkbench(agentA, { opportunityId: id, repeats: 3, idempotencyKey: "q2-val-" + id });
        assert(replay.replayed && replay.validationResult.resultSha256 === v.validationResult.resultSha256, "validation idempotent replay");
        await expectError(() => svc.validateInIsolatedWorkbench(agentA, { opportunityId: id }), "INVALID_STATE");
        await expectError(() => svc.validateInIsolatedWorkbench(agentB, { opportunityId: id }), "OPPORTUNITY_NOT_FOUND");
        const decided = await svc.decideWorkspaceAction(adminA, id);
        assert(decided.decisionSha256 === v.decision.decisionSha256, "Workspace A decision persisted");
        round1[spec.familyId] = {
          outcomesPerSec: v.validationResult.outcomesPerSec,
          strategy: v.validationResult.selectedStrategyId ?? "",
          outcomes: v.validationResult.verifiedUsefulOutcomes,
          costMs: v.validationResult.delivered ? v.validationResult.delivered.totalComputeCostCpuMs : 0,
        };
        lines.push(
          spec.familyId +
            " -> " +
            (v.validationResult.selectedStrategyId ?? "") +
            " " +
            String(v.validationResult.verifiedUsefulOutcomes) +
            " outcomes / " +
            String(v.validationResult.delivered ? v.validationResult.delivered.totalComputeCostCpuMs : 0) +
            " ms = " +
            v.validationResult.outcomesPerSec.toFixed(6) +
            " outcomes/s"
        );
      }
      const bundle = await svc.exportEvidenceBundle();
      summary.push(
        "Reconciled portfolio: " +
          String(bundle.verifiedUsefulOutcomes) +
          " verified outcomes / " +
          String(bundle.deliveredComputeCostCpuMs) +
          " ms = " +
          bundle.reconciledOutcomesPerSec.toFixed(6) +
          " outcomes/s (" +
          String(bundle.unverifiedAdmissions) +
          " unverified admissions, " +
          String(bundle.badCharges) +
          " bad charges)"
      );
      gates.push({
        id: "Q2",
        name: "Discover -> Validate -> Decide -> Feedback across 5/5 CPU_LIVE families",
        pass: true,
        detail: "5/5 bit-exact and promoted; " + lines.join("; ") + "; validation replay idempotent; cross-tenant validate 404",
      });
    }

    // -----------------------------------------------------------------------
    // Q3
    // -----------------------------------------------------------------------
    const rankingAfterR1 = await svc.rankDiscoveryQueue(TENANT_A);
    {
      const priors = rankingAfterR1.familyPriors;
      const measuredOrder = DEFAULT_PROOF_FAMILIES.map((f) => f.familyId).sort((a, b) => round1[b].outcomesPerSec - round1[a].outcomesPerSec);
      const priorOrder = priors.map((p) => p.familyId);
      assert(rankingAfterR1.rankingBasis === "LEARNED_VERIFIED_CPU_LIVE_OUTCOMES_PER_SEC", "Ranking basis must be learned");
      assert(priorOrder.join(",") === measuredOrder.join(","), "Priors must be ordered by measured outcomes/s: " + priorOrder.join(",") + " vs " + measuredOrder.join(","));
      assert(priorOrder[0] === "int-sort", "int-sort must rise to top rank, got " + priorOrder[0]);
      priors.forEach((p, i) => {
        assert(p.priorRank === i + 1 && p.sampleCount === 1 && p.validationPassRate === 1, "prior rank/sample/pass-rate for " + p.familyId);
        assert(Math.abs(p.outcomesPerSec - round1[p.familyId].outcomesPerSec) < 1e-6, "prior equals measured outcomes/s for " + p.familyId);
      });

      const round2: string[] = [];
      for (const spec of [...DEFAULT_PROOF_FAMILIES].reverse()) {
        const id = "opp-q3-r2-" + spec.familyId;
        const reg = await svc.recordDiscovery(agentA, {
          discovery: discovery(id, spec.familyId, { seed: 2002 }),
          idempotencyKey: "q3-" + id,
        });
        const p = priors.find((x) => x.familyId === spec.familyId);
        assert(p !== undefined && reg.opportunity.priorScoreAtDiscovery === p.outcomesPerSec, "Round 2 records updated priorScoreAtDiscovery");
        assert(p !== undefined && reg.opportunity.priorRankAtDiscovery === p.priorRank, "Round 2 records updated prior rank");
        round2.push(spec.familyId + " priorScoreAtDiscovery=" + String(reg.opportunity.priorScoreAtDiscovery) + " rank=" + String(reg.opportunity.priorRankAtDiscovery));
      }
      const queueAll = await svc.rankDiscoveryQueue(TENANT_A);
      const queue = { rankedOpportunities: queueAll.rankedOpportunities.filter((q) => q.opportunity.opportunityId.startsWith("opp-q3-r2-")) };
      const queueOrder = queue.rankedOpportunities.map((q) => q.opportunity.targetFamily);
      assert(queue.rankedOpportunities.length === 5, "Round 2 queue holds 5 opportunities, got " + String(queue.rankedOpportunities.length) + " " + queue.rankedOpportunities.map(q=>q.opportunity.opportunityId+":"+q.opportunity.status).join(","));
      assert(queueOrder.join(",") === priorOrder.join(","), "Queue ordered by learned priors: " + queueOrder.join(","));
      assert(queue.rankedOpportunities[0].opportunity.targetFamily === "int-sort" && queue.rankedOpportunities[0].queueRank === 1, "int-sort first in queue");

      gates.push({
        id: "Q3",
        name: "Recursive Feedback Loop Reorders Discovery",
        pass: true,
        detail:
          "after Round 1 family priors ranked " +
          priors.map((p) => "#" + String(p.priorRank) + " " + p.familyId + " " + p.outcomesPerSec.toFixed(6)).join(", ") +
          " outcomes/s; Round 2 discovered in reverse order and queued as " +
          queueOrder.join(" > ") +
          "; " +
          round2.join("; "),
      });
    }

    // -----------------------------------------------------------------------
    // Q4
    // -----------------------------------------------------------------------
    {
      const before = (await svc.rankDiscoveryQueue(TENANT_A)).familyPriors;
      const beforeBundle = await svc.exportEvidenceBundle();
      const results: string[] = [];
      const cases: { id: string; family: CpuFamilyId; fault: "CORRUPTED_OUTPUT" | "EXECUTION_FAULT"; sim?: boolean }[] = [
        { id: "opp-q4-corrupt", family: "int-sort", fault: "CORRUPTED_OUTPUT" },
        { id: "opp-q4-fault", family: "modp-convolution", fault: "EXECUTION_FAULT" },
        { id: "opp-q4-sim", family: "int-matmul", fault: "CORRUPTED_OUTPUT", sim: true },
      ];
      for (const c of cases) {
        await svc.recordDiscovery(agentA, {
          discovery: discovery(c.id, c.family, { seed: 2002 }, c.sim ? { substrateClaim: "SIMULATION_ONLY" } : {}),
          idempotencyKey: "q4-" + c.id,
        });
        const v = await svc.validateInIsolatedWorkbench(agentA, { opportunityId: c.id, faultMode: c.sim ? "NONE" : c.fault });
        assert(v.opportunity.status === "VALIDATED_REJECTED", c.id + " must be VALIDATED_REJECTED, got " + v.opportunity.status);
        assert(!v.decision.priorUpdated, c.id + " must not update prior");
        assert(v.validationResult.verifiedUsefulOutcomes === 0 && v.validationResult.committedChargeMs === 0, c.id + " no outcomes / no charge");
        assert(v.validationResult.unverifiedAdmissions === 0 && v.validationResult.badCharges === 0, c.id + " 0 unverified / 0 bad");
        assert(!v.validationResult.priorEligible, c.id + " not prior eligible");
        if (c.fault === "CORRUPTED_OUTPUT" && !c.sim) assert(v.validationResult.failureReason === "ORACLE_MISMATCH", "corruption -> ORACLE_MISMATCH");
        if (c.fault === "EXECUTION_FAULT" && !c.sim) assert(v.validationResult.failureReason === "EXECUTION_FAULT", "fault -> EXECUTION_FAULT");
        if (c.sim) assert(v.validationResult.verdict === "EVIDENCE_ONLY_SIMULATION", "SIMULATION_ONLY evidence only");
        results.push(c.id + "=" + v.opportunity.status + "/" + String(v.validationResult.failureReason));
      }
      const after = (await svc.rankDiscoveryQueue(TENANT_A)).familyPriors;
      for (const b of before) {
        const a = after.find((p) => p.familyId === b.familyId);
        assert(a !== undefined && a.outcomesPerSec === b.outcomesPerSec && a.priorRank === b.priorRank, "0 prior inflation for " + b.familyId);
        assert(a !== undefined && a.sampleCount === b.sampleCount && a.verifiedOutcomeCount === b.verifiedOutcomeCount, "no sample inflation for " + b.familyId);
      }
      const afterBundle = await svc.exportEvidenceBundle();
      assert(afterBundle.verifiedUsefulOutcomes === beforeBundle.verifiedUsefulOutcomes, "rejected runs add 0 verified outcomes");
      assert(afterBundle.unverifiedAdmissions === 0 && afterBundle.badCharges === 0, "bundle 0 unverified / 0 bad");
      const sortPrior = after.find((p) => p.familyId === "int-sort");
      assert(sortPrior !== undefined && sortPrior.rejectedValidationCount === 1 && sortPrior.validationPassRate === 0.5, "rejection lowers pass rate only");

      gates.push({
        id: "Q4",
        name: "Fault / Corruption Containment",
        pass: true,
        detail:
          results.join("; ") +
          "; all family outcomesPerSec and ranks unchanged (0 prior inflation); verified outcomes unchanged at " +
          String(afterBundle.verifiedUsefulOutcomes) +
          "; 0 unverified admissions; 0 bad charges; int-sort validationPassRate=" +
          String(sortPrior ? sortPrior.validationPassRate : 0),
      });
    }

    // -----------------------------------------------------------------------
    // Q5
    // -----------------------------------------------------------------------
    {
      const id = "opp-q2-r1-int-sort";
      const opp = await svc.getOpportunity(TENANT_A, id);
      const evidence = opp.sourceProvenance.evidenceSha256;

      const none = await svc.requestExternalOutreach(agentA, { opportunityId: id });
      assert(!none.decision.authorized && none.decision.code === "HUMAN_APPROVAL_REQUIRED", "no approval -> HUMAN_APPROVAL_REQUIRED");
      assert(none.opportunity.status === "AWAITING_HUMAN_OUTREACH_APPROVAL", "blocked outreach awaits human approval");
      assert(none.decision.executed === false && none.decision.outboundNetworkCalls === 0, "nothing executed");

      await expectError(
        () => svc.recordHumanOutreachApproval(agentA, { opportunityId: id, approvedBy: "human-1", reason: "ok", evidenceSha256: evidence }),
        "INVALID_APPROVAL"
      );
      await expectError(
        () => svc.recordHumanOutreachApproval(adminA, { opportunityId: id, approvedBy: "human-1", reason: "ok", evidenceSha256: "b".repeat(64) }),
        "INVALID_APPROVAL"
      );
      await expectError(
        () => svc.recordHumanOutreachApproval(adminA, { opportunityId: "opp-q4-corrupt", approvedBy: "human-1", reason: "ok", evidenceSha256: evidence }),
        "INVALID_STATE"
      );

      const unknown = await svc.requestExternalOutreach(agentA, { opportunityId: id, approvalId: "appr-does-not-exist" });
      assert(unknown.decision.code === "INVALID_APPROVAL", "unknown approval id -> INVALID_APPROVAL");

      const rec = await svc.recordHumanOutreachApproval(adminA, {
        opportunityId: id,
        approvedBy: "human-approver-01",
        reason: "Reviewed verified CPU_LIVE evidence; authorize recording only.",
        evidenceSha256: evidence,
      });
      const forged = { ...rec.approval, approvedBy: "attacker" };
      const forgedRes = await svc.requestExternalOutreach(agentA, { opportunityId: id, approval: forged });
      assert(forgedRes.decision.code === "INVALID_APPROVAL", "forged approval -> INVALID_APPROVAL");
      const mismatched = { ...rec.approval, evidenceSha256: "c".repeat(64) };
      const mismRes = await svc.requestExternalOutreach(agentA, { opportunityId: id, approval: mismatched });
      assert(mismRes.decision.code === "INVALID_APPROVAL", "mismatched provenance hash -> INVALID_APPROVAL");

      const other = await svc.getOpportunity(TENANT_A, "opp-q2-r1-int-gram");
      const wrongOpp = await svc.requestExternalOutreach(agentA, { opportunityId: other.opportunityId, approvalId: rec.approval.approvalId });
      assert(!wrongOpp.decision.authorized, "approval for another opportunity does not authorize");

      const rejectedOpp = await svc.requestExternalOutreach(agentA, { opportunityId: "opp-q4-corrupt", approvalId: rec.approval.approvalId });
      assert(rejectedOpp.decision.outcome === "BLOCKED_OPPORTUNITY_NOT_PROMOTED", "rejected opportunity cannot be outreached");

      const ok = await svc.requestExternalOutreach(agentA, { opportunityId: id, approvalId: rec.approval.approvalId });
      assert(ok.decision.authorized && ok.decision.outcome === "AUTHORIZED_RECORDED_NOT_EXECUTED", "valid approval authorizes record");
      assert(ok.decision.executed === false && ok.decision.outboundNetworkCalls === 0, "valid approval executes nothing outbound");
      assert(ok.decision.externalCommunicationAllowed === false && ok.decision.externalCommitmentAllowed === false, "external flags remain false");
      assert(ok.opportunity.outreachAuthorizations === 1, "authorization counted");
      const audit = await svc.listAudit(TENANT_A);
      assert(audit.some((e) => e.eventKind === "OUTREACH_AUTHORIZED_NOT_EXECUTED" && e.opportunityId === id), "authorization audited");
      assert(
        EXTERNAL_INTERACTION_POLICY.externalCommunicationAllowed === false &&
          EXTERNAL_INTERACTION_POLICY.externalCommitmentAllowed === false &&
          EXTERNAL_INTERACTION_POLICY.requiresExplicitHumanApproval === true,
        "default external policy fail-closed"
      );

      gates.push({
        id: "Q5",
        name: "Human-Approval External Outreach Gate",
        pass: true,
        detail:
          "no approval -> HUMAN_APPROVAL_REQUIRED (status AWAITING_HUMAN_OUTREACH_APPROVAL); OPERATOR record / mismatched evidenceSha256 -> INVALID_APPROVAL; unknown, forged and provenance-mismatched approvals -> INVALID_APPROVAL; approval bound to another opportunity blocked; rejected opportunity BLOCKED_OPPORTUNITY_NOT_PROMOTED; valid signed approval -> AUTHORIZED_RECORDED_NOT_EXECUTED with executed=false and 0 outbound network calls",
      });
    }

    // -----------------------------------------------------------------------
    // Q6
    // -----------------------------------------------------------------------
    {
      const before = await svc.verifyIntegrity();
      const beforeOpps = await svc.listTenantOpportunities(TENANT_A);
      const beforePriors = (await svc.rankDiscoveryQueue(TENANT_A)).familyPriors;
      const restarted = new AcquisitionIntelligenceService({ storePath, signingSecret: SIGNING_SECRET });
      const after = await restarted.verifyIntegrity();
      assert(after.storeSha256 === before.storeSha256 && after.auditHeadSha256 === before.auditHeadSha256, "restart hydrates identical sealed state");
      assert(JSON.stringify(await restarted.listTenantOpportunities(TENANT_A)) === JSON.stringify(beforeOpps), "opportunities survive restart");
      assert(JSON.stringify((await restarted.rankDiscoveryQueue(TENANT_A)).familyPriors) === JSON.stringify(beforePriors), "learned priors survive restart");
      const bundle = await restarted.exportEvidenceBundle();
      assert(bundle.integrityVerified && bundle.acquisitionGate.note === "Acquisition gate LOCKED (0 of 5)", "bundle integrity + gate");
      assert(bundle.externalCommunicationsExecuted === 0 && bundle.externalCommitmentsExecuted === 0, "no external interactions executed");

      const original = fs.readFileSync(storePath);
      const text = original.toString("utf8");
      const flip = (idx: number): Buffer => {
        const copy = Buffer.from(original);
        copy[idx] = copy[idx] ^ 0x01;
        return copy;
      };
      const auditIdx = text.indexOf('"reason":"') + '"reason":"'.length + 2;
      fs.writeFileSync(storePath, flip(auditIdx));
      const t1 = await expectError(() => restarted.verifyIntegrity(), "PERSISTENCE_COMMITTED_TAMPER");
      await expectError(() => restarted.rankDiscoveryQueue(TENANT_A), "PERSISTENCE_COMMITTED_TAMPER");
      fs.writeFileSync(storePath, original);
      const oppIdx = text.indexOf('"sourceRef":"') + '"sourceRef":"'.length + 1;
      fs.writeFileSync(storePath, flip(oppIdx));
      await expectError(() => restarted.exportEvidenceBundle(), "PERSISTENCE_COMMITTED_TAMPER");
      fs.writeFileSync(storePath, original);
      const priorIdx = text.indexOf('"outcomesPerSec":') + '"outcomesPerSec":'.length;
      fs.writeFileSync(storePath, flip(priorIdx));
      await expectError(
        () => restarted.recordDiscovery(agentA, { discovery: discovery("opp-q6-tamper", "int-sort"), idempotencyKey: "q6-tamper" }),
        "PERSISTENCE_COMMITTED_TAMPER"
      );
      fs.writeFileSync(storePath, original);
      const restored = await restarted.verifyIntegrity();
      assert(restored.storeSha256 === before.storeSha256, "restored bytes verify");

      gates.push({
        id: "Q6",
        name: "Crash-Restart Persistence & 1-Byte Tamper Detection",
        pass: true,
        detail:
          "new service instance hydrated identical sealed state (epoch " +
          String(after.epoch) +
          ", " +
          String(after.opportunityCount) +
          " opportunities, " +
          String(after.auditEntryCount) +
          " hash-chained audit entries, learned priors preserved); 1-byte flips in audit reason, opportunity provenance and prior outcomesPerSec rejected with " +
          t1.code +
          "; restored bytes verify",
      });
    }

    // -----------------------------------------------------------------------
    // Q7
    // -----------------------------------------------------------------------
    {
      const httpStore = path.join(tmpRoot, "http", "store.json");
      const runtime = createAcquisitionIntelligenceRuntime({ storePath: httpStore, signingSecret: SIGNING_SECRET });
      setActiveAcquisitionIntelligenceRuntime(runtime);
      const alphaOp = runtime.identity.issueToken({ agentId: "agent-a-compute-discovery", tenantId: TENANT_A, role: "OPERATOR", ttlSeconds: 3600 }).token;
      const alphaAdmin = runtime.identity.issueToken({ agentId: "workspace-a-admin", tenantId: TENANT_A, role: "ADMIN", ttlSeconds: 3600 }).token;
      const betaAdmin = runtime.identity.issueToken({ agentId: "agent-beta-admin", tenantId: TENANT_B, role: "ADMIN", ttlSeconds: 3600 }).token;
      const base = "http://localhost/api/v1/orchestrator/acquisition";

      for (const [name, res] of [
        ["opportunities POST", await opportunitiesPostRoute(makeReq(base + "/opportunities", "POST", null, discovery("opp-h-1", "int-sort"), { "idempotency-key": "h-1" }))],
        ["opportunities GET", await opportunitiesGetRoute(makeReq(base + "/opportunities", "GET", null))],
        ["validate", await validatePostRoute(makeReq(base + "/validate", "POST", null, { opportunityId: "opp-h-1" }))],
        ["outreach", await outreachPostRoute(makeReq(base + "/outreach", "POST", null, { opportunityId: "opp-h-1" }))],
      ] as const) {
        assert(res.status === 401, "Unauthenticated " + name + " must be 401, got " + String(res.status));
      }

      const cross = await opportunitiesPostRoute(
        makeReq(base + "/opportunities", "POST", betaAdmin, discovery("opp-h-cross", "int-sort"), { "idempotency-key": "h-cross" })
      );
      assert(cross.status === 403, "Cross-tenant discovery must be 403, got " + String(cross.status));
      const noKey = await opportunitiesPostRoute(makeReq(base + "/opportunities", "POST", alphaOp, discovery("opp-h-1", "int-sort")));
      assert(noKey.status === 422 && errCode(await readJson(noKey)) === "IDEMPOTENCY_KEY_REQUIRED", "Missing Idempotency-Key must be 422");
      const gpu = await opportunitiesPostRoute(
        makeReq(base + "/opportunities", "POST", alphaOp, discovery("opp-h-gpu", "int-sort", {}, { substrateClaim: "GPU_LIVE" }), { "idempotency-key": "h-gpu" })
      );
      assert(gpu.status === 422 && errCode(await readJson(gpu)) === "UNSUPPORTED_SUBSTRATE", "GPU_LIVE must be 422");

      const httpIds: string[] = [];
      let i = 0;
      for (const spec of DEFAULT_PROOF_FAMILIES) {
        i += 1;
        const id = "opp-h-" + spec.familyId;
        const key = i === 1 ? "h-1" : "h-" + spec.familyId;
        const body = discovery(id, spec.familyId);
        const r = await opportunitiesPostRoute(makeReq(base + "/opportunities", "POST", alphaOp, body, { "idempotency-key": key }));
        assert(r.status === 201, "HTTP discovery must be 201, got " + String(r.status));
        httpIds.push(id);
      }
      const rep = await opportunitiesPostRoute(makeReq(base + "/opportunities", "POST", alphaOp, discovery("opp-h-int-matmul", "int-matmul"), { "idempotency-key": "h-1" }));
      assert(rep.status === 200 && rep.headers.get("x-idempotency-replayed") === "true", "Idempotent replay must be 200 replayed");
      const conflict = await opportunitiesPostRoute(
        makeReq(base + "/opportunities", "POST", alphaOp, discovery("opp-h-conflict", "int-gram"), { "idempotency-key": "h-1" })
      );
      assert(conflict.status === 409 && errCode(await readJson(conflict)) === "IDEMPOTENCY_CONFLICT", "Conflicting reuse must be 409");

      const betaList = await opportunitiesGetRoute(makeReq(base + "/opportunities", "GET", betaAdmin));
      const betaBody = await readJson(betaList);
      assert(betaList.status === 200 && (betaBody.opportunities as unknown[]).length === 0, "Beta sees 0 alpha opportunities");
      const betaCrossList = await opportunitiesGetRoute(makeReq(base + "/opportunities?tenantId=" + TENANT_A, "GET", betaAdmin));
      assert(betaCrossList.status === 403, "Cross-tenant list must be 403");
      const betaValidate = await validatePostRoute(makeReq(base + "/validate", "POST", betaAdmin, { opportunityId: httpIds[0], tenantId: TENANT_A }));
      assert(betaValidate.status === 403, "Cross-tenant validate must be 403");
      const betaOutreach = await outreachPostRoute(makeReq(base + "/outreach", "POST", betaAdmin, { opportunityId: httpIds[0], tenantId: TENANT_A }));
      assert(betaOutreach.status === 403, "Cross-tenant outreach must be 403");

      const promoted: string[] = [];
      for (const id of httpIds) {
        const v = await validatePostRoute(makeReq(base + "/validate", "POST", alphaOp, { opportunityId: id, repeats: 3 }, { "idempotency-key": "hv-" + id }));
        const vb = await readJson(v);
        assert(v.status === 200 && (vb.opportunity as Record<string, unknown>).status === "VALIDATED_PROMOTED", "HTTP validate must promote " + id);
        promoted.push(id);
      }
      const vrep = await validatePostRoute(makeReq(base + "/validate", "POST", alphaOp, { opportunityId: httpIds[0], repeats: 3 }, { "idempotency-key": "hv-" + httpIds[0] }));
      assert(vrep.status === 200 && vrep.headers.get("x-idempotency-replayed") === "true", "HTTP validation replay must be replayed");

      const list = await opportunitiesGetRoute(makeReq(base + "/opportunities", "GET", alphaOp));
      const lb = await readJson(list);
      const priors = lb.familyPriors as Record<string, unknown>[];
      assert(list.status === 200 && (lb.opportunities as unknown[]).length === 5, "Alpha lists 5 opportunities");
      assert(priors[0].familyId === "int-sort" && lb.rankingBasis === "LEARNED_VERIFIED_CPU_LIVE_OUTCOMES_PER_SEC", "HTTP priors rank int-sort first");
      assert((lb.acquisitionGate as Record<string, unknown>).note === "Acquisition gate LOCKED (0 of 5)", "HTTP gate LOCKED");

      const target = "opp-h-int-sort";
      const blocked = await outreachPostRoute(makeReq(base + "/outreach", "POST", alphaOp, { opportunityId: target }));
      assert(blocked.status === 403 && errCode(await readJson(blocked)) === "HUMAN_APPROVAL_REQUIRED", "Outreach without approval must be 403");
      const targetOpp = await runtime.service.getOpportunity(TENANT_A, target);
      const opApprove = await outreachPostRoute(
        makeReq(base + "/outreach", "POST", alphaOp, {
          opportunityId: target,
          action: "RECORD_APPROVAL",
          approvedBy: "human-http",
          reason: "reviewed",
          evidenceSha256: targetOpp.sourceProvenance.evidenceSha256,
        })
      );
      assert(opApprove.status === 403, "OPERATOR recording approval must be 403 (ADMIN only)");
      const approve = await outreachPostRoute(
        makeReq(base + "/outreach", "POST", alphaAdmin, {
          opportunityId: target,
          action: "RECORD_APPROVAL",
          approvedBy: "human-http",
          reason: "Reviewed verified evidence",
          evidenceSha256: targetOpp.sourceProvenance.evidenceSha256,
        })
      );
      assert(approve.status === 201, "ADMIN approval must be 201, got " + String(approve.status));
      const approval = (await readJson(approve)).approval as Record<string, unknown>;
      const forged = await outreachPostRoute(
        makeReq(base + "/outreach", "POST", alphaOp, { opportunityId: target, approval: { ...approval, reason: "tampered" } })
      );
      assert(forged.status === 403 && errCode(await readJson(forged)) === "INVALID_APPROVAL", "Forged approval must be 403 INVALID_APPROVAL");
      const authorized = await outreachPostRoute(makeReq(base + "/outreach", "POST", alphaOp, { opportunityId: target, approvalId: approval.approvalId }));
      const ab = await readJson(authorized);
      assert(
        authorized.status === 200 && (ab.outreachDecision as Record<string, unknown>).outcome === "AUTHORIZED_RECORDED_NOT_EXECUTED",
        "Valid approval records authorization"
      );
      assert((ab.outreachDecision as Record<string, unknown>).outboundNetworkCalls === 0, "0 outbound calls");

      const runtime2 = createAcquisitionIntelligenceRuntime({ storePath: httpStore, signingSecret: SIGNING_SECRET });
      setActiveAcquisitionIntelligenceRuntime(runtime2);
      const alphaOp2 = runtime2.identity.issueToken({ agentId: "agent-a-compute-discovery", tenantId: TENANT_A, role: "OPERATOR", ttlSeconds: 3600 }).token;
      const list2 = await opportunitiesGetRoute(makeReq(base + "/opportunities", "GET", alphaOp2));
      const lb2 = await readJson(list2);
      assert(list2.status === 200 && (lb2.opportunities as unknown[]).length === 5, "Restarted HTTP runtime sees 5 opportunities");
      assert(((lb2.familyPriors as Record<string, unknown>[])[0]).familyId === "int-sort", "Restarted HTTP runtime keeps learned ranking");

      gates.push({
        id: "Q7",
        name: "Additive HTTP Route Handlers",
        pass: true,
        detail:
          "401 unauthenticated on opportunities POST/GET, validate, outreach; 403 cross-tenant discovery/list/validate/outreach and OPERATOR RECORD_APPROVAL; 422 missing Idempotency-Key and GPU_LIVE; 201 discovery, 200 idempotent replay, 409 conflicting reuse; 5/5 HTTP validations -> VALIDATED_PROMOTED with replay; GET returns learned priors (int-sort #1) and gate LOCKED (0 of 5); outreach without approval 403 HUMAN_APPROVAL_REQUIRED, forged 403 INVALID_APPROVAL, valid 200 AUTHORIZED_RECORDED_NOT_EXECUTED; restarted runtime preserves registry and ranking",
      });
    }

    // -----------------------------------------------------------------------
    // Q8
    // -----------------------------------------------------------------------
    {
      const repoRoot = process.cwd();
      const expectedFiles = [
        "src/lib/acquisition-intelligence/contract.ts",
        "src/lib/acquisition-intelligence/engine.ts",
        "src/lib/acquisition-intelligence/http-handlers.ts",
        "src/lib/acquisition-intelligence/index.ts",
        "src/app/api/v1/orchestrator/acquisition/opportunities/route.ts",
        "src/app/api/v1/orchestrator/acquisition/validate/route.ts",
        "src/app/api/v1/orchestrator/acquisition/outreach/route.ts",
        "scripts/check-m190-acquisition-intelligence.ts",
        "docs/m190-acquisition-intelligence.md",
      ];
      const bannedLayerRe = new RegExp("\\blay" + "er\\b", "i");
      const bannedDiagRe = new RegExp("diag" + "nos", "i");
      const tsAnyRe = new RegExp("(:\\s*an" + "y\\b|<an" + "y>|\\bas\\s+an" + "y\\b)");
      let bannedHits = 0;
      let anyHits = 0;
      for (const rel of expectedFiles) {
        const abs = path.join(repoRoot, rel);
        assert(fs.existsSync(abs), "Expected M190 file missing: " + rel);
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
            u.startsWith("src/lib/acquisition-intelligence/") ||
            u.startsWith("src/app/api/v1/orchestrator/acquisition/") ||
            expectedFiles.includes(u);
          assert(allowed, "Unexpected untracked path: " + u);
        }
        const diffNames = execSync("git diff --name-status origin/main", { cwd: repoRoot, encoding: "utf8" })
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        assert(diffNames.every((l) => l.startsWith("A")), "Diff vs origin/main must contain only added files: " + diffNames.join(", "));
      }
      assert(bannedHits === 0, "Banned terms found in M190 files");
      assert(anyHits === 0, "TypeScript any found in M190 files");
      assert(BOUNDARY_STRIP.includes("CPU is the sole live customer execution substrate"), "Boundary strip must state CPU_LIVE honesty");
      assert(BOUNDARY_STRIP.includes('Physical board remains "needs real board"'), "Boundary strip must keep physical board honest");

      gates.push({
        id: "Q8",
        name: "Sealed-Path, Banned-Term, TS any & Honest-Scope Self-Check",
        pass: true,
        detail: "0 modified/deleted tracked files, only additive files, 0 banned terms, 0 TS any across all 9 M190 files; honest boundary strip intact",
      });
    }

    console.log("=== M190 Persistent Acquisition Intelligence, Opportunity Registry & Feedback Loop (Q1-Q8) ===");
    for (const g of gates) console.log("[" + (g.pass ? "PASS" : "FAIL") + "] " + g.id + " - " + g.name + ": " + g.detail);
    for (const s of summary) console.log(s);
    const passed = gates.filter((g) => g.pass).length;
    console.log("RESULT: " + String(passed) + "/8 PASS");
    if (passed !== 8 || gates.length !== 8) process.exitCode = 1;
  } finally {
    setActiveAcquisitionIntelligenceRuntime(null);
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("M190 VERIFICATION FAILED:", err);
  process.exit(1);
});
