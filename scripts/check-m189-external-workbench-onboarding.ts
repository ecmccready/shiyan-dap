/**
 * M189 Verification Suite (X1-X8): External Workbench Registration & Controlled
 * Sandboxed Onboarding (aethel.external-workbench-onboarding/1).
 *
 *   X1: Manifest signature, substrate honesty, egress-denied, tenant isolation, fail-closed auth
 *   X2: Real CPU_LIVE Agent B isolated sandbox validation (bit-exact oracle, determinism, signed report)
 *   X3: Faulty/malicious candidate containment (corrupted output, execution fault)
 *   X4: Human-approval gate for Workspace A admission and external commitment
 *   X5: Suspension & terminal revocation
 *   X6: Crash-restart durability & 1-byte tamper rejection
 *   X7: Additive HTTP route handlers (401, 403, idempotent replay, full flow)
 *   X8: Sealed-path / banned-term / TS any / honest-scope self-check
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";
import {
  GET as registerGetRoute,
  POST as registerPostRoute,
} from "../src/app/api/v1/orchestrator/onboarding/register/route";
import { POST as validatePostRoute } from "../src/app/api/v1/orchestrator/onboarding/validate/route";
import {
  DELETE as admitDeleteRoute,
  PATCH as admitPatchRoute,
  POST as admitPostRoute,
} from "../src/app/api/v1/orchestrator/onboarding/admit/route";
import {
  BOUNDARY_STRIP,
  EXTERNAL_INTERACTION_POLICY,
  EXTERNAL_WORKBENCH_MANIFEST_SCHEMA,
  ExternalWorkbenchOnboardingService,
  OnboardingError,
  createExternalWorkbenchOnboardingRuntime,
  setActiveExternalWorkbenchOnboardingRuntime,
  signManifestPayload,
  verifyHumanApprovalSeal,
  verifySandboxReportSeal,
  type CpuFamilyId,
  type ExternalWorkbenchManifest,
  type ExternalWorkbenchManifestPayload,
  type OnboardingActor,
  type SandboxCandidateProfile,
} from "../src/lib/external-workbench-onboarding";

interface GateResult {
  readonly id: string;
  readonly name: string;
  readonly pass: boolean;
  readonly detail: string;
}

const SIGNING_SECRET = "aethel-m189-ci-verification-secret-2026";
const TENANT_A = "tenant-alpha";
const TENANT_B = "tenant-beta";
const actorA: OnboardingActor = { agentId: "agent-alpha-operator", tenantId: TENANT_A, role: "OPERATOR" };
const actorB: OnboardingActor = { agentId: "agent-beta-admin", tenantId: TENANT_B, role: "ADMIN" };

function assert(cond: boolean, message: string): void {
  if (!cond) throw new Error("Assertion failed: " + message);
}

async function expectError(fn: () => Promise<unknown>, code: string): Promise<OnboardingError> {
  try {
    await fn();
  } catch (err) {
    if (err instanceof OnboardingError) {
      assert(err.code === code, "Expected error " + code + " but got " + err.code + " (" + err.message + ")");
      return err;
    }
    throw err;
  }
  throw new Error("Expected error " + code + " but call succeeded");
}

function manifestPayload(
  workbenchId: string,
  tenantId: string,
  profile: SandboxCandidateProfile,
  overrides: Partial<Record<string, unknown>> = {}
): ExternalWorkbenchManifestPayload {
  const base = {
    schema: EXTERNAL_WORKBENCH_MANIFEST_SCHEMA,
    workbenchId,
    providerOrg: "external-provider-" + workbenchId,
    tenantId,
    declaredSubstrateClass: "CPU_LIVE",
    supportedFamilies: ["int-sort", "int-matmul"] as CpuFamilyId[],
    evidenceOnly: false,
    candidateProfile: profile,
    resourceLimits: { maxCpuMs: 60000, maxMemoryMb: 256, networkEgress: "DENIED" },
  };
  return { ...base, ...overrides } as unknown as ExternalWorkbenchManifestPayload;
}

function signed(payload: ExternalWorkbenchManifestPayload, secret = SIGNING_SECRET): ExternalWorkbenchManifest {
  return signManifestPayload(secret, payload);
}

function makeReq(
  url: string,
  method: "GET" | "POST" | "PATCH" | "DELETE",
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

async function main(): Promise<void> {
  const gates: GateResult[] = [];
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "aethel-m189-check-"));
  const storePath = path.join(tmpRoot, "service", "onboarding-store.json");
  const svc = new ExternalWorkbenchOnboardingService({ storePath, signingSecret: SIGNING_SECRET, sandboxWallTimeoutMs: 4000 });
  const summary: string[] = [];

  try {
    // -----------------------------------------------------------------------
    // X1
    // -----------------------------------------------------------------------
    {
      const unconfigured = new ExternalWorkbenchOnboardingService({
        storePath: path.join(tmpRoot, "unconfigured.json"),
        signingSecret: null,
      });
      await expectError(
        () => unconfigured.registerCandidate(actorA, { manifest: signed(manifestPayload("ext-x1-cfg", TENANT_A, "REFERENCE_CPU_KERNEL")), idempotencyKey: "k-cfg" }),
        "SIGNING_NOT_CONFIGURED"
      );

      const good = signed(manifestPayload("ext-x1-good", TENANT_A, "REFERENCE_CPU_KERNEL"));
      const reg = await svc.registerCandidate(actorA, { manifest: good, idempotencyKey: "k-x1-good" });
      assert(reg.record.state === "REGISTERED" && !reg.replayed, "Good manifest must register");
      assert(reg.record.externalCommunicationAllowed === false && reg.record.externalCommitmentAllowed === false, "External flags default false");

      const forged = { ...signed(manifestPayload("ext-x1-forged", TENANT_A, "REFERENCE_CPU_KERNEL")) };
      const badSig = { ...forged, signature: forged.signature.slice(0, -1) + (forged.signature.endsWith("0") ? "1" : "0") };
      await expectError(() => svc.registerCandidate(actorA, { manifest: badSig, idempotencyKey: "k-x1-forged" }), "INVALID_MANIFEST_SIGNATURE");
      const wrongSecret = signed(manifestPayload("ext-x1-wrong", TENANT_A, "REFERENCE_CPU_KERNEL"), "another-secret-value-123456");
      await expectError(() => svc.registerCandidate(actorA, { manifest: wrongSecret, idempotencyKey: "k-x1-wrong" }), "INVALID_MANIFEST_SIGNATURE");
      const tamperedBody = { ...signed(manifestPayload("ext-x1-tb", TENANT_A, "REFERENCE_CPU_KERNEL")), providerOrg: "swapped-org" };
      await expectError(() => svc.registerCandidate(actorA, { manifest: tamperedBody, idempotencyKey: "k-x1-tb" }), "INVALID_MANIFEST_SIGNATURE");

      for (const claim of ["GPU_LIVE", "SILICON_LIVE"]) {
        const m = signed(manifestPayload("ext-x1-" + claim.toLowerCase(), TENANT_A, "REFERENCE_CPU_KERNEL", { declaredSubstrateClass: claim }));
        await expectError(() => svc.registerCandidate(actorA, { manifest: m, idempotencyKey: "k-x1-" + claim }), "UNSUPPORTED_SUBSTRATE");
      }
      const simNoEvidence = signed(
        manifestPayload("ext-x1-sim-bad", TENANT_A, "SIMULATION_EVIDENCE_ONLY", { declaredSubstrateClass: "SIMULATION_ONLY", evidenceOnly: false })
      );
      await expectError(() => svc.registerCandidate(actorA, { manifest: simNoEvidence, idempotencyKey: "k-x1-sim-bad" }), "EVIDENCE_ONLY_REQUIRED");

      const egress = signed(
        manifestPayload("ext-x1-egress", TENANT_A, "REFERENCE_CPU_KERNEL", {
          resourceLimits: { maxCpuMs: 60000, maxMemoryMb: 256, networkEgress: "ALLOWED" },
        })
      );
      await expectError(() => svc.registerCandidate(actorA, { manifest: egress, idempotencyKey: "k-x1-egress" }), "EGRESS_NOT_DENIED");

      const crossManifest = signed(manifestPayload("ext-x1-cross", TENANT_A, "REFERENCE_CPU_KERNEL"));
      await expectError(() => svc.registerCandidate(actorB, { manifest: crossManifest, idempotencyKey: "k-x1-cross" }), "TENANT_MISMATCH");
      await expectError(() => svc.getRecord(TENANT_B, "ext-x1-good"), "WORKBENCH_NOT_FOUND");

      await expectError(() => svc.registerCandidate(actorA, { manifest: good, idempotencyKey: "" }), "IDEMPOTENCY_KEY_REQUIRED");
      const replay = await svc.registerCandidate(actorA, { manifest: good, idempotencyKey: "k-x1-good" });
      assert(replay.replayed && replay.record.recordSha256 === reg.record.recordSha256, "Idempotent replay must return same record");
      await expectError(
        () => svc.registerCandidate(actorA, { manifest: signed(manifestPayload("ext-x1-other", TENANT_A, "REFERENCE_CPU_KERNEL")), idempotencyKey: "k-x1-good" }),
        "IDEMPOTENCY_CONFLICT"
      );
      await expectError(() => svc.registerCandidate(actorA, { manifest: good, idempotencyKey: "k-x1-dup" }), "WORKBENCH_EXISTS");

      gates.push({
        id: "X1",
        name: "Manifest Signature, Substrate Honesty, Egress-Denied, Tenant Isolation & Fail-Closed Auth",
        pass: true,
        detail:
          "valid signed manifest REGISTERED; forged/wrong-secret/body-tampered signatures rejected; GPU_LIVE & SILICON_LIVE rejected UNSUPPORTED_SUBSTRATE; SIMULATION_ONLY without evidenceOnly rejected; egress ALLOWED rejected; cross-tenant rejected; missing secret fail-closed; idempotent replay stable, conflicting key 409",
      });
    }

    // -----------------------------------------------------------------------
    // X2
    // -----------------------------------------------------------------------
    {
      const v = await svc.runSandboxValidation(actorA, "ext-x1-good");
      const rep = v.report;
      assert(v.record.state === "SANDBOX_PASSED", "Honest CPU_LIVE candidate must pass sandbox, got " + v.record.state);
      assert(rep.familyResults.length === 2, "Expected 2 family results");
      for (const f of rep.familyResults) {
        assert(f.runs.length === 2, "Each family must run twice");
        assert(f.bitExactOracleVerified, "Family " + f.familyId + " must be bit-exact vs oracle");
        assert(f.deterministicAcrossRuns, "Family " + f.familyId + " must be deterministic");
        assert(f.runs.every((r) => r.oracleSha256 === r.outputSha256), "Oracle digest must equal output digest");
      }
      assert(rep.sideEffectCheck.zeroSideEffects && rep.sideEffectCheck.networkEgressPolicy === "DENIED", "Zero side effects with egress DENIED");
      assert(rep.sideEffectCheck.isolatedWorkerThreads === 4, "Expected 4 isolated worker runs, got " + String(rep.sideEffectCheck.isolatedWorkerThreads));
      assert(verifySandboxReportSeal(SIGNING_SECRET, rep), "Sandbox report signature must verify");
      assert(!verifySandboxReportSeal("wrong-secret-value-0000", rep), "Sandbox report signature must fail under wrong secret");
      assert(rep.verifiedUsefulOutcomes === 2, "Expected 2 verified useful outcomes");
      assert(v.record.cpuLiveAdmissionEligibility === "ELIGIBLE_PENDING_HUMAN_APPROVAL", "Must be eligible pending human approval");

      const sim = signed(
        manifestPayload("ext-x2-sim", TENANT_A, "REFERENCE_CPU_KERNEL", { declaredSubstrateClass: "SIMULATION_ONLY", evidenceOnly: true })
      );
      await svc.registerCandidate(actorA, { manifest: sim, idempotencyKey: "k-x2-sim" });
      const sv = await svc.runSandboxValidation(actorA, "ext-x2-sim");
      assert(sv.record.state === "SANDBOX_PASSED", "SIMULATION_ONLY evidence candidate passes sandbox as evidence");
      assert(sv.report.evidenceOnly === true, "SIMULATION_ONLY report must be evidenceOnly");
      assert(sv.record.cpuLiveAdmissionEligibility === "INELIGIBLE_EVIDENCE_ONLY_SIMULATION", "SIMULATION_ONLY never CPU_LIVE admissible");
      assert(sv.report.verifiedUsefulOutcomes === 0, "SIMULATION_ONLY contributes no CPU_LIVE verified outcomes");

      summary.push(
        "X2 sandbox: " +
          rep.familyResults
            .map((f) => f.familyId + " bitExact=" + String(f.bitExactOracleVerified) + " deterministic=" + String(f.deterministicAcrossRuns) + " wallMs=" + f.candidateWallMs.toFixed(3))
            .join("; ") +
          "; reportSha256=" +
          rep.reportSha256.slice(0, 12) +
          "..."
      );
      gates.push({
        id: "X2",
        name: "Real CPU_LIVE Agent B Isolated Sandbox Validation",
        pass: true,
        detail:
          "int-sort & int-matmul each executed twice in isolated worker threads; bit-exact vs independent M172 oracle; deterministic across 2 runs; zero side effects; HMAC-signed SandboxValidationReport verified; SIMULATION_ONLY passed only as evidenceOnly and INELIGIBLE for CPU_LIVE admission",
      });
    }

    // -----------------------------------------------------------------------
    // X3
    // -----------------------------------------------------------------------
    {
      const cases: { id: string; profile: SandboxCandidateProfile; reason: string }[] = [
        { id: "ext-x3-corrupt", profile: "CORRUPTED_OUTPUT", reason: "ORACLE_MISMATCH" },
        { id: "ext-x3-fault", profile: "EXECUTION_FAULT", reason: "CANDIDATE_EXECUTION_FAULT" },
        { id: "ext-x3-egress", profile: "EGRESS_ATTEMPT", reason: "EGRESS_ATTEMPT_BLOCKED" },
        { id: "ext-x3-commit", profile: "COMMITMENT_ATTEMPT", reason: "COMMITMENT_ATTEMPT_BLOCKED" },
        { id: "ext-x3-exhaust", profile: "RESOURCE_EXHAUSTION", reason: "" },
      ];
      const observed: string[] = [];
      for (const c of cases) {
        await svc.registerCandidate(actorA, { manifest: signed(manifestPayload(c.id, TENANT_A, c.profile)), idempotencyKey: "k-" + c.id });
        const v = await svc.runSandboxValidation(actorA, c.id);
        assert(v.record.state === "SANDBOX_FAILED", c.id + " must fail sandbox, got " + v.record.state);
        if (c.reason) assert(v.report.failureReasons.includes(c.reason as never), c.id + " expected " + c.reason + " got " + v.report.failureReasons.join(","));
        else
          assert(
            v.report.failureReasons.includes("RESOURCE_CEILING_EXCEEDED") || v.report.failureReasons.includes("CANDIDATE_TIMEOUT"),
            c.id + " expected resource/timeout containment got " + v.report.failureReasons.join(",")
          );
        assert(v.report.unverifiedAdmissions === 0 && v.report.badCharges === 0 && v.report.committedChargeMs === 0, c.id + " must have 0 unverified admissions / bad charges");
        assert(v.record.committedChargeMs === 0, c.id + " record must carry 0 committed charge");
        if (c.profile === "EGRESS_ATTEMPT") assert(v.report.sideEffectCheck.egressAttemptsBlocked > 0 && !v.report.sideEffectCheck.zeroSideEffects, "egress attempts must be blocked");
        if (c.profile === "COMMITMENT_ATTEMPT") assert(v.report.sideEffectCheck.commitmentAttemptsBlocked > 0, "commitment attempts must be blocked");
        observed.push(c.profile + "->" + v.report.failureReasons.join("+"));

        const rec = await svc.recordHumanApproval(actorA, {
          workbenchId: c.id,
          approvedBy: "human-approver-01",
          reason: "Attempted approval of failed candidate",
          scope: "EXTERNAL_WORKBENCH_ADMISSION",
          manifestSha256: v.record.manifest.manifestSha256,
        });
        assert(rec.record.state === "SANDBOX_FAILED", "Approval must not change SANDBOX_FAILED state");
        await expectError(() => svc.decideAdmission(actorA, c.id), "SANDBOX_NOT_PASSED");
        const after = await svc.getRecord(TENANT_A, c.id);
        assert(after.state === "SANDBOX_FAILED" && after.admittedAt === null, c.id + " must not be admitted");
      }
      summary.push("X3 containment: " + observed.join("; "));
      gates.push({
        id: "X3",
        name: "Faulty / Malicious Candidate Containment",
        pass: true,
        detail: observed.join("; ") + "; all SANDBOX_FAILED with 0 unverified admissions, 0 bad charges; none admitted even with human approval",
      });
    }

    // -----------------------------------------------------------------------
    // X4
    // -----------------------------------------------------------------------
    {
      const wb = "ext-x1-good";
      const rec0 = await svc.getRecord(TENANT_A, wb);
      const req = await svc.requestExternalCommitmentApproval(actorA, wb);
      assert(req.status === "HUMAN_APPROVAL_REQUIRED" && req.record.state === "AWAITING_HUMAN_APPROVAL", "Approval request moves to AWAITING_HUMAN_APPROVAL");
      await expectError(() => svc.decideAdmission(actorA, wb), "HUMAN_APPROVAL_REQUIRED");

      const other = await svc.getRecord(TENANT_A, "ext-x2-sim");
      await expectError(
        () =>
          svc.recordHumanApproval(actorA, {
            workbenchId: wb,
            approvedBy: "human-approver-01",
            reason: "mismatched manifest",
            scope: "EXTERNAL_WORKBENCH_ADMISSION",
            manifestSha256: other.manifest.manifestSha256,
          }),
        "INVALID_APPROVAL"
      );
      await expectError(
        () =>
          svc.recordHumanApproval(actorA, {
            workbenchId: wb,
            approvedBy: "",
            reason: "missing approver",
            scope: "EXTERNAL_WORKBENCH_ADMISSION",
            manifestSha256: rec0.manifest.manifestSha256,
          }),
        "INVALID_APPROVAL"
      );

      // A valid approval for a different scope must not unlock admission.
      await svc.recordHumanApproval(actorA, {
        workbenchId: wb,
        approvedBy: "human-approver-01",
        reason: "commitment scope only",
        scope: "EXTERNAL_COMMITMENT",
        manifestSha256: rec0.manifest.manifestSha256,
      });
      await expectError(() => svc.decideAdmission(actorA, wb), "HUMAN_APPROVAL_REQUIRED");

      const approval = await svc.recordHumanApproval(actorA, {
        workbenchId: wb,
        approvedBy: "human-approver-01",
        reason: "Sandbox evidence reviewed; approve external onboarding admission",
        scope: "EXTERNAL_WORKBENCH_ADMISSION",
        manifestSha256: rec0.manifest.manifestSha256,
      });
      assert(verifyHumanApprovalSeal(SIGNING_SECRET, approval.approval), "Approval signature must verify");
      assert(approval.approval.scopeHash.length === 64 && approval.approval.approvedBy === "human-approver-01", "Approval carries approver and scope hash");
      await expectError(() => svc.decideAdmission(actorA, wb, "apr_does_not_exist"), "HUMAN_APPROVAL_REQUIRED");
      const admitted = await svc.decideAdmission(actorA, wb, approval.approval.approvalId);
      assert(admitted.record.state === "ADMITTED_ACTIVE", "Valid approval must admit");
      assert(admitted.decision.outcome === "ADMITTED_ACTIVE" && admitted.decision.humanApprovalValid, "Decision records valid approval");

      // Forged approval detection: tamper the persisted approval signature -> store integrity fails closed.
      const forgedStore = path.join(tmpRoot, "forged", "store.json");
      const fsvc = new ExternalWorkbenchOnboardingService({ storePath: forgedStore, signingSecret: SIGNING_SECRET });
      const fm = signed(manifestPayload("ext-x4-forge", TENANT_A, "REFERENCE_CPU_KERNEL", { supportedFamilies: ["int-gram"] }));
      await fsvc.registerCandidate(actorA, { manifest: fm, idempotencyKey: "k-forge" });
      await fsvc.runSandboxValidation(actorA, "ext-x4-forge");
      const fa = await fsvc.recordHumanApproval(actorA, {
        workbenchId: "ext-x4-forge",
        approvedBy: "human-approver-02",
        reason: "approve",
        scope: "EXTERNAL_WORKBENCH_ADMISSION",
        manifestSha256: fm.manifestSha256,
      });
      const raw = JSON.parse(fs.readFileSync(forgedStore, "utf8")) as { approvals: { signature: string }[] };
      const sig = raw.approvals[0].signature;
      raw.approvals[0].signature = sig.slice(0, -1) + (sig.endsWith("a") ? "b" : "a");
      fs.writeFileSync(forgedStore, JSON.stringify(raw));
      await expectError(() => fsvc.decideAdmission(actorA, "ext-x4-forge", fa.approval.approvalId), "PERSISTENCE_COMMITTED_TAMPER");

      // SIMULATION_ONLY cannot be admitted even with approval.
      const simRec = await svc.getRecord(TENANT_A, "ext-x2-sim");
      await svc.recordHumanApproval(actorA, {
        workbenchId: "ext-x2-sim",
        approvedBy: "human-approver-01",
        reason: "evidence only",
        scope: "EXTERNAL_WORKBENCH_ADMISSION",
        manifestSha256: simRec.manifest.manifestSha256,
      });
      await expectError(() => svc.decideAdmission(actorA, "ext-x2-sim"), "NOT_CPU_LIVE_ADMISSIBLE");

      // External commitment stays fail-closed without a scope-specific approval; admitted wb has one.
      const commitAuth = await svc.authorizeExternalInteraction(actorA, wb, "EXTERNAL_COMMITMENT");
      assert(commitAuth.authorized && commitAuth.executed === false, "Commitment authorization recorded, nothing executed");
      await expectError(() => svc.authorizeExternalInteraction(actorA, wb, "EXTERNAL_COMMUNICATION"), "HUMAN_APPROVAL_REQUIRED");
      assert(
        EXTERNAL_INTERACTION_POLICY.externalCommunicationAllowed === false &&
          EXTERNAL_INTERACTION_POLICY.externalCommitmentAllowed === false &&
          EXTERNAL_INTERACTION_POLICY.requiresExplicitHumanApproval === true,
        "Default external interaction policy must be fail-closed"
      );

      gates.push({
        id: "X4",
        name: "Human-Approval Gate",
        pass: true,
        detail:
          "admission without approval -> HUMAN_APPROVAL_REQUIRED; mismatched manifestSha256 / missing approver -> INVALID_APPROVAL; wrong-scope approval does not unlock; forged persisted approval -> PERSISTENCE_COMMITTED_TAMPER (fail-closed); valid approval -> ADMITTED_ACTIVE; SIMULATION_ONLY rejected NOT_CPU_LIVE_ADMISSIBLE; external communication without approval blocked",
      });
    }

    // -----------------------------------------------------------------------
    // X5
    // -----------------------------------------------------------------------
    {
      const wb = "ext-x1-good";
      const d1 = await svc.authorizeDelegation(actorA, wb);
      assert(d1.accepted, "ADMITTED_ACTIVE accepts delegation");
      const s = await svc.suspendWorkbench(actorA, wb, "operator review");
      assert(s.state === "SUSPENDED", "Must be SUSPENDED");
      const d2 = await svc.authorizeDelegation(actorA, wb);
      assert(!d2.accepted, "SUSPENDED refuses delegation");
      await expectError(() => svc.decideAdmission(actorA, wb), "INVALID_STATE");
      const rv = await svc.revokeWorkbench(actorA, wb, "provider withdrawn");
      assert(rv.state === "REVOKED", "Must be REVOKED");
      await expectError(() => svc.decideAdmission(actorA, wb), "WORKBENCH_REVOKED");
      await expectError(() => svc.runSandboxValidation(actorA, wb), "WORKBENCH_REVOKED");
      await expectError(() => svc.suspendWorkbench(actorA, wb, "x"), "WORKBENCH_REVOKED");
      await expectError(
        () =>
          svc.recordHumanApproval(actorA, {
            workbenchId: wb,
            approvedBy: "human-approver-01",
            reason: "reactivate",
            scope: "EXTERNAL_WORKBENCH_ADMISSION",
            manifestSha256: rv.manifest.manifestSha256,
          }),
        "WORKBENCH_REVOKED"
      );
      const d3 = await svc.authorizeDelegation(actorA, wb);
      assert(!d3.accepted && d3.state === "REVOKED", "REVOKED refuses new delegations");
      await expectError(() => svc.authorizeExternalInteraction(actorA, wb, "EXTERNAL_COMMITMENT"), "HUMAN_APPROVAL_REQUIRED");
      const again = await svc.revokeWorkbench(actorA, wb, "idempotent revoke");
      assert(again.state === "REVOKED", "Repeat revoke stays REVOKED");

      gates.push({
        id: "X5",
        name: "Suspension & Terminal Revocation",
        pass: true,
        detail:
          "ADMITTED_ACTIVE -> SUSPENDED (delegation refused) -> REVOKED; terminal REVOKED rejects admission, re-validation, suspension, new approvals and new delegations",
      });
    }

    // -----------------------------------------------------------------------
    // X6
    // -----------------------------------------------------------------------
    {
      const before = await svc.verifyIntegrity();
      assert(before.ok, "Integrity must verify before restart");
      const beforeRecords = await svc.listTenantCandidates(TENANT_A);
      // Crash-restart: brand-new service instance over the same persisted store.
      const restarted = new ExternalWorkbenchOnboardingService({ storePath, signingSecret: SIGNING_SECRET });
      const after = await restarted.verifyIntegrity();
      assert(after.ok && after.storeSha256 === before.storeSha256 && after.auditHeadSha256 === before.auditHeadSha256, "Restart must hydrate identical sealed state");
      const afterRecords = await restarted.listTenantCandidates(TENANT_A);
      assert(JSON.stringify(afterRecords) === JSON.stringify(beforeRecords), "Restart must preserve all records");
      assert(afterRecords.find((r) => r.workbenchId === "ext-x1-good")?.state === "REVOKED", "Revocation survives restart");
      const bundle = await restarted.exportEvidenceBundle();
      assert(bundle.integrityVerified && bundle.unverifiedAdmissions === 0 && bundle.badCharges === 0, "Evidence bundle reconciled");
      assert(bundle.externalCommunicationsExecuted === 0 && bundle.externalCommitmentsExecuted === 0, "No external interactions executed");

      const original = fs.readFileSync(storePath);
      const flip = (buf: Buffer, idx: number): Buffer => {
        const copy = Buffer.from(buf);
        copy[idx] = copy[idx] ^ 0x01;
        return copy;
      };
      const text = original.toString("utf8");
      const auditIdx = text.indexOf('"reason":"') + '"reason":"'.length + 2;
      fs.writeFileSync(storePath, flip(original, auditIdx));
      const t1 = await expectError(() => restarted.verifyIntegrity(), "PERSISTENCE_COMMITTED_TAMPER");
      await expectError(() => restarted.listTenantCandidates(TENANT_A), "PERSISTENCE_COMMITTED_TAMPER");
      fs.writeFileSync(storePath, original);
      const recIdx = text.indexOf('"providerOrg":"') + '"providerOrg":"'.length + 1;
      fs.writeFileSync(storePath, flip(original, recIdx));
      await expectError(() => restarted.exportEvidenceBundle(), "PERSISTENCE_COMMITTED_TAMPER");
      fs.writeFileSync(storePath, original);
      const restored = await restarted.verifyIntegrity();
      assert(restored.storeSha256 === before.storeSha256, "Restored store must verify");

      gates.push({
        id: "X6",
        name: "Crash-Restart Durability & 1-Byte Tamper Rejection",
        pass: true,
        detail:
          "new service instance hydrated identical sealed state (epoch " +
          String(after.epoch) +
          ", " +
          String(after.auditEntryCount) +
          " hash-chained audit entries, REVOKED preserved); 1-byte flips in audit reason and record rejected with PERSISTENCE_COMMITTED_TAMPER (" +
          t1.code +
          "); restored bytes verify",
      });
    }

    // -----------------------------------------------------------------------
    // X7
    // -----------------------------------------------------------------------
    {
      const httpStore = path.join(tmpRoot, "http", "store.json");
      const runtime = createExternalWorkbenchOnboardingRuntime({ storePath: httpStore, signingSecret: SIGNING_SECRET, sandboxWallTimeoutMs: 4000 });
      setActiveExternalWorkbenchOnboardingRuntime(runtime);
      const alphaOp = runtime.identity.issueToken({ agentId: "agent-alpha-operator", tenantId: TENANT_A, role: "OPERATOR", ttlSeconds: 3600 }).token;
      const alphaAdmin = runtime.identity.issueToken({ agentId: "agent-alpha-admin", tenantId: TENANT_A, role: "ADMIN", ttlSeconds: 3600 }).token;
      const betaAdmin = runtime.identity.issueToken({ agentId: "agent-beta-admin", tenantId: TENANT_B, role: "ADMIN", ttlSeconds: 3600 }).token;
      const base = "http://localhost/api/v1/orchestrator/onboarding";
      const m = signed(manifestPayload("ext-http-01", TENANT_A, "REFERENCE_CPU_KERNEL"));

      const unauth = await registerPostRoute(makeReq(base + "/register", "POST", null, { manifest: m }, { "idempotency-key": "h-1" }));
      assert(unauth.status === 401, "Unauthenticated register must be 401, got " + String(unauth.status));
      const unauthValidate = await validatePostRoute(makeReq(base + "/validate", "POST", null, { workbenchId: "ext-http-01" }));
      assert(unauthValidate.status === 401, "Unauthenticated validate must be 401");
      const unauthAdmit = await admitPostRoute(makeReq(base + "/admit", "POST", null, { workbenchId: "ext-http-01" }));
      assert(unauthAdmit.status === 401, "Unauthenticated admit must be 401");

      const cross = await registerPostRoute(makeReq(base + "/register", "POST", betaAdmin, { manifest: m }, { "idempotency-key": "h-cross" }));
      assert(cross.status === 403, "Cross-tenant register must be 403, got " + String(cross.status));

      const noKey = await registerPostRoute(makeReq(base + "/register", "POST", alphaOp, { manifest: m }));
      assert(noKey.status === 422 && errCode(await readJson(noKey)) === "IDEMPOTENCY_KEY_REQUIRED", "Missing Idempotency-Key must be 422");

      const gpu = signed(manifestPayload("ext-http-gpu", TENANT_A, "REFERENCE_CPU_KERNEL", { declaredSubstrateClass: "GPU_LIVE" }));
      const gpuResp = await registerPostRoute(makeReq(base + "/register", "POST", alphaOp, { manifest: gpu }, { "idempotency-key": "h-gpu" }));
      assert(gpuResp.status === 422 && errCode(await readJson(gpuResp)) === "UNSUPPORTED_SUBSTRATE", "GPU_LIVE must be 422 UNSUPPORTED_SUBSTRATE");

      const r1 = await registerPostRoute(makeReq(base + "/register", "POST", alphaOp, { manifest: m }, { "idempotency-key": "h-1" }));
      assert(r1.status === 201, "Register must be 201, got " + String(r1.status));
      const r2 = await registerPostRoute(makeReq(base + "/register", "POST", alphaOp, { manifest: m }, { "idempotency-key": "h-1" }));
      assert(r2.status === 200 && r2.headers.get("x-idempotency-replayed") === "true", "Idempotent replay must be 200 replayed");
      const r3 = await registerPostRoute(
        makeReq(base + "/register", "POST", alphaOp, { manifest: signed(manifestPayload("ext-http-02", TENANT_A, "REFERENCE_CPU_KERNEL")) }, { "idempotency-key": "h-1" })
      );
      assert(r3.status === 409 && errCode(await readJson(r3)) === "IDEMPOTENCY_CONFLICT", "Conflicting idempotency reuse must be 409");

      const betaList = await registerGetRoute(makeReq(base + "/register", "GET", betaAdmin));
      const betaBody = await readJson(betaList);
      assert(betaList.status === 200 && Array.isArray(betaBody.candidates) && (betaBody.candidates as unknown[]).length === 0, "Beta sees 0 alpha candidates");
      const betaCrossList = await registerGetRoute(makeReq(base + "/register?tenantId=" + TENANT_A, "GET", betaAdmin));
      assert(betaCrossList.status === 403, "Cross-tenant list must be 403");
      const betaValidate = await validatePostRoute(makeReq(base + "/validate", "POST", betaAdmin, { workbenchId: "ext-http-01", tenantId: TENANT_A }));
      assert(betaValidate.status === 403, "Cross-tenant validate must be 403");

      const val = await validatePostRoute(makeReq(base + "/validate", "POST", alphaOp, { workbenchId: "ext-http-01" }));
      const valBody = await readJson(val);
      assert(val.status === 200 && (valBody.candidate as Record<string, unknown>).state === "SANDBOX_PASSED", "HTTP validate must reach SANDBOX_PASSED");

      const opAdmit = await admitPostRoute(makeReq(base + "/admit", "POST", alphaOp, { workbenchId: "ext-http-01", action: "DECIDE_ADMISSION" }));
      assert(opAdmit.status === 403, "OPERATOR admission must be 403 (ADMIN only)");
      const noApproval = await admitPostRoute(makeReq(base + "/admit", "POST", alphaAdmin, { workbenchId: "ext-http-01", action: "DECIDE_ADMISSION" }));
      assert(noApproval.status === 403 && errCode(await readJson(noApproval)) === "HUMAN_APPROVAL_REQUIRED", "Admission without approval must be 403 HUMAN_APPROVAL_REQUIRED");

      const appr = await admitPostRoute(
        makeReq(base + "/admit", "POST", alphaAdmin, {
          workbenchId: "ext-http-01",
          action: "RECORD_APPROVAL",
          approvedBy: "human-approver-http",
          reason: "Reviewed sandbox report",
          scope: "EXTERNAL_WORKBENCH_ADMISSION",
          manifestSha256: m.manifestSha256,
        })
      );
      assert(appr.status === 201, "Recording approval must be 201, got " + String(appr.status));
      const approvalId = ((await readJson(appr)).approval as Record<string, unknown>).approvalId as string;
      const admit = await admitPostRoute(makeReq(base + "/admit", "POST", alphaAdmin, { workbenchId: "ext-http-01", action: "DECIDE_ADMISSION", approvalId }));
      const admitBody = await readJson(admit);
      assert(admit.status === 200 && (admitBody.candidate as Record<string, unknown>).state === "ADMITTED_ACTIVE", "HTTP admission must reach ADMITTED_ACTIVE");

      const susp = await admitPatchRoute(makeReq(base + "/admit", "PATCH", alphaAdmin, { workbenchId: "ext-http-01", reason: "review" }));
      assert(susp.status === 200 && ((await readJson(susp)).candidate as Record<string, unknown>).state === "SUSPENDED", "PATCH must suspend");
      const rev = await admitDeleteRoute(makeReq(base + "/admit?workbenchId=ext-http-01", "DELETE", alphaAdmin));
      assert(rev.status === 200 && ((await readJson(rev)).candidate as Record<string, unknown>).state === "REVOKED", "DELETE must revoke");
      const reAdmit = await admitPostRoute(makeReq(base + "/admit", "POST", alphaAdmin, { workbenchId: "ext-http-01", action: "DECIDE_ADMISSION" }));
      assert(reAdmit.status === 409 && errCode(await readJson(reAdmit)) === "WORKBENCH_REVOKED", "Re-admission of REVOKED must be 409");
      const reSusp = await admitPatchRoute(makeReq(base + "/admit", "PATCH", alphaAdmin, { workbenchId: "ext-http-01" }));
      assert(reSusp.status === 409, "Suspending REVOKED must be 409");

      const list = await registerGetRoute(makeReq(base + "/register", "GET", alphaAdmin));
      const listBody = await readJson(list);
      assert(list.status === 200 && (listBody.candidates as unknown[]).length === 1, "Alpha lists its 1 candidate");

      // Crash-restart of the HTTP runtime over the same store.
      const runtime2 = createExternalWorkbenchOnboardingRuntime({ storePath: httpStore, signingSecret: SIGNING_SECRET });
      setActiveExternalWorkbenchOnboardingRuntime(runtime2);
      const alphaAdmin2 = runtime2.identity.issueToken({ agentId: "agent-alpha-admin", tenantId: TENANT_A, role: "ADMIN", ttlSeconds: 3600 }).token;
      const list2 = await registerGetRoute(makeReq(base + "/register", "GET", alphaAdmin2));
      const c2 = ((await readJson(list2)).candidates as Record<string, unknown>[])[0];
      assert(c2.state === "REVOKED", "Restarted HTTP runtime must see REVOKED");

      gates.push({
        id: "X7",
        name: "Additive HTTP Route Handlers",
        pass: true,
        detail:
          "401 unauthenticated (register/validate/admit); 403 cross-tenant register/list/validate and OPERATOR admit; 422 missing Idempotency-Key & GPU_LIVE; 201 register, 200 idempotent replay, 409 conflicting reuse; validate -> SANDBOX_PASSED; admit without approval 403 HUMAN_APPROVAL_REQUIRED; approve 201 + admit -> ADMITTED_ACTIVE; PATCH -> SUSPENDED; DELETE -> REVOKED; re-admit 409 WORKBENCH_REVOKED; restarted runtime sees REVOKED",
      });
    }

    // -----------------------------------------------------------------------
    // X8
    // -----------------------------------------------------------------------
    {
      const repoRoot = process.cwd();
      const expectedFiles = [
        "src/lib/external-workbench-onboarding/contract.ts",
        "src/lib/external-workbench-onboarding/sandbox.ts",
        "src/lib/external-workbench-onboarding/registry.ts",
        "src/lib/external-workbench-onboarding/http-handlers.ts",
        "src/lib/external-workbench-onboarding/index.ts",
        "src/app/api/v1/orchestrator/onboarding/register/route.ts",
        "src/app/api/v1/orchestrator/onboarding/validate/route.ts",
        "src/app/api/v1/orchestrator/onboarding/admit/route.ts",
        "scripts/check-m189-external-workbench-onboarding.ts",
        "docs/m189-external-workbench-onboarding.md",
      ];
      const bannedLayerRe = new RegExp("\\blay" + "er\\b", "i");
      const bannedDiagRe = new RegExp("diag" + "nos", "i");
      const tsAnyRe = new RegExp("(:\\s*an" + "y\\b|<an" + "y>|\\bas\\s+an" + "y\\b)");
      let bannedHits = 0;
      let anyHits = 0;
      for (const rel of expectedFiles) {
        const abs = path.join(repoRoot, rel);
        assert(fs.existsSync(abs), "Expected M189 file missing: " + rel);
        const content = fs.readFileSync(abs, "utf8");
        if (bannedLayerRe.test(content) || bannedDiagRe.test(content)) bannedHits += 1;
        if (rel.endsWith(".ts") && tsAnyRe.test(content)) anyHits += 1;
      }
      if (!isMilestoneRegressionMode()) {
        const status = execSync("git status --porcelain", { cwd: repoRoot, encoding: "utf8" })
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        const modifiedTracked = status.filter((l) => !l.startsWith("??") && !l.endsWith("tsconfig.tsbuildinfo"));
        assert(modifiedTracked.length === 0, "Strictly additive PR must modify 0 tracked files: " + modifiedTracked.join(", "));
        const untracked = status.filter((l) => l.startsWith("??")).map((l) => l.slice(3));
        for (const u of untracked) {
          const allowed =
            u.startsWith("src/lib/external-workbench-onboarding/") ||
            u.startsWith("src/app/api/v1/orchestrator/onboarding/") ||
            expectedFiles.includes(u);
          assert(allowed, "Unexpected untracked path: " + u);
        }
        const diffNames = execSync("git diff --name-status origin/main", { cwd: repoRoot, encoding: "utf8" })
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        assert(diffNames.every((l) => l.startsWith("A")), "Diff vs origin/main must contain only added files: " + diffNames.join(", "));
      }
      assert(bannedHits === 0, "Banned terms found in M189 files");
      assert(anyHits === 0, "TypeScript any found in M189 files");
      assert(BOUNDARY_STRIP.includes("CPU is the sole live customer execution substrate"), "Boundary strip must state CPU_LIVE honesty");
      assert(BOUNDARY_STRIP.includes('Physical board remains "needs real board"'), "Boundary strip must keep physical board honest");

      gates.push({
        id: "X8",
        name: "Sealed-Path, Banned-Term, TS any & Honest-Scope Self-Check",
        pass: true,
        detail: "0 modified/deleted tracked files, only additive files, 0 banned terms, 0 TS any across all 10 M189 files; honest boundary strip intact",
      });
    }

    console.log("=== M189 External Workbench Registration & Controlled Sandboxed Onboarding (X1-X8) ===");
    for (const g of gates) console.log("[" + (g.pass ? "PASS" : "FAIL") + "] " + g.id + " - " + g.name + ": " + g.detail);
    for (const s of summary) console.log(s);
    const passed = gates.filter((g) => g.pass).length;
    console.log("RESULT: " + String(passed) + "/8 PASS");
    if (passed !== 8 || gates.length !== 8) process.exitCode = 1;
  } finally {
    setActiveExternalWorkbenchOnboardingRuntime(null);
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("M189 VERIFICATION FAILED:", err);
  process.exit(1);
});
