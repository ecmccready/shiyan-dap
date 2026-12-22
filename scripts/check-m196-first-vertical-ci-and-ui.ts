/**
 * M196 Verification Suite (R1-R8): Proof/Acceptance Multiscale Virtual Silicon
 * Evidence Surface & Unified M188-M195 Regression Gate
 * (aethel.first-vertical-ci-and-ui/1).
 *
 *   R1: Live M188 4-Workbench 8-stage CPU_LIVE coordination
 *   R2: Live M189 external candidate CPU_LIVE sandbox + human-approval admission + faulty containment
 *   R3: Live M190 Agent A -> Agent B -> Workspace A recursive prior ranking + outreach gate
 *   R4: Live M191 7-stage Compute Optimization pipeline + commitment gate + live M194 annex in PROOF_EVIDENCE
 *   R5: Live M193 Instance A -> Instance B cloud handoff + epoch fencing + 1-byte tamper rejection
 *   R6: Live M194 CELL -> CLUSTER -> GLOBAL determinism + 1-byte report tamper rejection (+ M195 if on main)
 *   R7: Snapshot seal integrity & MultiscaleVirtualChipEvidenceCard route-gating / drawers / banned terms
 *   R8: Sealed-path, banned-term, TS any and honest-scope self-check
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_PROOF_FAMILIES } from "../src/lib/autonomous-optimization-proof/proof";
import {
  InterWorkbenchCoordinator,
  verifyAuditChain,
  type CallerPrincipal,
  verifyArtifactEnvelope,
  ALL_COORDINATION_STAGES,
  type LoopExecutionOutcome,
} from "../src/lib/inter-workbench-coordination";
import {
  EXTERNAL_WORKBENCH_MANIFEST_SCHEMA,
  ExternalWorkbenchOnboardingService,
  signManifestPayload,
  type CpuFamilyId as OnboardingFamilyId,
  type ExternalWorkbenchManifestPayload,
  type OnboardingActor,
  type SandboxCandidateProfile,
} from "../src/lib/external-workbench-onboarding";
import { AcquisitionIntelligenceService, type AcquisitionActor } from "../src/lib/acquisition-intelligence";
import { CommercialProgressionService, type ProgressionActor } from "../src/lib/commercial-progression";
import {
  FIRST_VERTICAL_SUBSYSTEMS,
  FirstVerticalCloudStore,
  FirstVerticalInMemorySqlExecutor,
  inspectLocalSealedStore,
  type FirstVerticalSubsystem,
} from "../src/lib/first-vertical-cloud-persistence";
import {
  HARDWARE_PATHWAY_REQUIREMENTS,
  MultiscaleVirtualChipWorkbench,
  deterministicModelProjection,
  sha256Hex as m194Sha256Hex,
  type MultiscaleDifferentiationReport,
} from "../src/lib/multiscale-virtual-chip";
import {
  CommercialProofDossierService,
  type CommercialProofDossier,
} from "../src/lib/commercial-proof-dossier";
import {
  ALLOWED_MULTISCALE_EVIDENCE_ROUTES,
  BOUNDARY_STRIP,
  FIRST_VERTICAL_CI_AND_UI_CONTRACT,
  digestOf,
  isMultiscaleEvidenceRoute,
} from "../src/lib/first-vertical-ci-and-ui/contract";
import {
  MULTISCALE_EVIDENCE_SNAPSHOT,
  multiscaleEvidenceSnapshotIntegrityOk,
} from "../src/lib/first-vertical-ci-and-ui/snapshot";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";

interface GateResult {
  readonly id: string;
  readonly name: string;
  readonly passed: boolean;
  readonly detail: string;
}

const gates: GateResult[] = [];

function recordGate(id: string, name: string, passed: boolean, detail: string): void {
  gates.push({ id, name, passed, detail });
  console.log((passed ? "[PASS] " : "[FAIL] ") + id + " - " + name + ": " + detail);
}

async function attempt(fn: () => Promise<unknown> | unknown): Promise<string> {
  try {
    await fn();
    return "SUCCEEDED";
  } catch (err) {
    if (typeof err === "object" && err !== null && "code" in err && typeof (err as { code: unknown }).code === "string") {
      return (err as { code: string }).code;
    }
    return err instanceof Error ? "THROWN:" + err.message.slice(0, 100) : "THROWN";
  }
}

const ROOT = process.cwd();
const TENANT = "tenant-alpha";
const SECRET = "aethel-m196-ci-verification-secret-2026";
const INSTANCE_A = "instance-a-serverless-01";
const INSTANCE_B = "instance-b-serverless-02";

const M196_FILES = [
  "src/lib/first-vertical-ci-and-ui/contract.ts",
  "src/lib/first-vertical-ci-and-ui/snapshot.ts",
  "src/lib/first-vertical-ci-and-ui/index.ts",
  "src/components/MultiscaleVirtualChipEvidenceCard.tsx",
  "scripts/check-m196-first-vertical-ci-and-ui.ts",
  "docs/m196-first-vertical-ci-and-ui.md",
] as const;

const ALLOWED_CHANGED = new Set<string>([...M196_FILES, "src/app/layout.tsx"]);

const SEALED_PREFIXES = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
  "fixtures/",
  "README.md",
  "package.json",
  "package-lock.json",
  "db/migrations/",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
  "src/lib/inter-workbench-coordination/",
  "src/lib/external-workbench-onboarding/",
  "src/lib/acquisition-intelligence/",
  "src/lib/commercial-progression/",
  "src/lib/first-vertical-production-proof/",
  "src/lib/first-vertical-cloud-persistence/",
  "src/lib/multiscale-virtual-chip/",
  "src/lib/commercial-proof-dossier/",
  "src/components/FirstVerticalEvidenceCard.tsx",
];

function gitLines(args: readonly string[]): string[] {
  return execFileSync("git", [...args], { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

function changedFiles(): string[] {
  const set = new Set<string>();
  for (const p of gitLines(["diff", "--name-only", "origin/main"])) set.add(p);
  for (const p of gitLines(["diff", "--name-only", "--cached", "origin/main"])) set.add(p);
  for (const p of gitLines(["ls-files", "--others", "--exclude-standard"])) set.add(p);
  set.delete("tsconfig.tsbuildinfo");
  return [...set].sort();
}

const coordCaller: CallerPrincipal = {
  callerId: "workspace-a-coordinator",
  role: "COORDINATOR",
  tenantId: TENANT,
  scopes: ["coordination:run", "coordination:read", "coordination:ablate"],
};
const onboardingActor: OnboardingActor = { agentId: "agent-alpha-operator", tenantId: TENANT, role: "OPERATOR" };
const acqAgentA: AcquisitionActor = { agentId: "agent-a-compute-discovery", tenantId: TENANT, role: "OPERATOR" };
const progOp: ProgressionActor = { agentId: "workspace-a-operator", tenantId: TENANT, role: "OPERATOR" };
const progAdmin: ProgressionActor = { agentId: "workspace-a-admin", tenantId: TENANT, role: "ADMIN" };

function discovery(opportunityId: string, familyId: string, size: number, seed: number): Record<string, unknown> {
  return {
    opportunityId,
    tenantId: TENANT,
    sourceProvenance: {
      sourceKind: "INTERNAL_BENCHMARK_SWEEP",
      sourceRef: "internal://workspace-a/benchmark-sweep/" + opportunityId,
      observedAt: "2026-12-22T15:00:00.000Z",
      evidence: "observed internal benchmark signal for " + familyId + " (" + opportunityId + ")",
      substrateClaim: "CPU_LIVE",
    },
    targetFamily: familyId,
    size,
    seed,
    hypothesis: {
      kind: "STRATEGY_OPTIMIZATION_OPPORTUNITY",
      statement: "Family " + familyId + " has a verified CPU_LIVE strategy worth prioritizing for acquisition discovery.",
    },
  };
}

interface HandoffOutcome {
  readonly subsystem: FirstVerticalSubsystem;
  readonly executor: FirstVerticalInMemorySqlExecutor;
  readonly store: FirstVerticalCloudStore;
  readonly passed: boolean;
  readonly detail: string;
}

async function main(): Promise<void> {
  const tmpRoot = mkdtempSync(join(tmpdir(), "aethel-m196-check-"));
  try {
    // R1: live M188
    {
      const coord = new InterWorkbenchCoordinator({ tenantId: TENANT, storeDir: join(tmpRoot, "r1") });
      const manifests = coord.listManifests();
      const loops: LoopExecutionOutcome[] = [];
      for (const spec of DEFAULT_PROOF_FAMILIES) {
        loops.push(
          coord.runCoordinationLoop(coordCaller, {
            idempotencyKey: "m196-r1-" + spec.familyId,
            tenantId: TENANT,
            familyId: spec.familyId,
            size: spec.size,
            seed: 1001,
            repeats: 3,
            includeSiliconAdvisory: true,
          })
        );
      }
      const first = DEFAULT_PROOF_FAMILIES[0];
      const replay = coord.runCoordinationLoop(coordCaller, {
        idempotencyKey: "m196-r1-" + first.familyId,
        tenantId: TENANT,
        familyId: first.familyId,
        size: first.size,
        seed: 1001,
        repeats: 3,
        includeSiliconAdvisory: true,
      });
      const untrusted = coord.runCoordinationLoop(
        { callerId: "ext-untrusted-01", role: "EXTERNAL_UNTRUSTED", tenantId: TENANT, scopes: ["coordination:run"] },
        { idempotencyKey: "m196-r1-untrusted", tenantId: TENANT, familyId: first.familyId, size: first.size, seed: 1001, repeats: 3 }
      );
      const crossTenant = coord.runCoordinationLoop(
        { callerId: "beta-coordinator", role: "COORDINATOR", tenantId: "tenant-beta", scopes: ["coordination:run", "coordination:read"] },
        { idempotencyKey: "m196-r1-cross", tenantId: TENANT, familyId: first.familyId, size: first.size, seed: 1001, repeats: 3 }
      );
      const artifacts = coord.listArtifacts();
      const silicon = artifacts.filter((a) => a.kind === "SILICON_ADVISORY_EVIDENCE");
      const portfolio = coord.buildPortfolioSummary();
      const auditOk = verifyAuditChain(coord.listAuditEntries()).valid;
      const ids = manifests.map((m) => m.workbenchId).sort();
      const committed = loops.filter((l) => l.status === "COMMITTED").length;
      const bitExact = loops.filter((l) => l.status === "COMMITTED" && l.bitExactVerified).length;
      const eight = loops.filter((l) => l.stagesCompleted.join(",") === ALL_COORDINATION_STAGES.join(",")).length;
      const siliconOk = silicon.length === 5 && silicon.every((a) => a.substrate === "SIMULATION_ONLY" && a.evidenceOnly === true);
      const ok =
        ids.length === 4 &&
        committed === 5 &&
        bitExact === 5 &&
        eight === 5 &&
        replay.replayed === true &&
        untrusted.status === "REJECTED_AUTH" &&
        crossTenant.status === "REJECTED_TENANT_ISOLATION" &&
        artifacts.every((a) => verifyArtifactEnvelope(a, TENANT).valid) &&
        siliconOk &&
        auditOk &&
        portfolio.reconciled &&
        portfolio.unverifiedAdmissions === 0 &&
        portfolio.nonCommittedChargeMs === 0;
      recordGate(
        "R1",
        "Live M188 4-Workbench 8-stage CPU_LIVE coordination",
        ok,
        ids.join(",") + "; loops committed " + String(committed) + "/5, bit-exact " + String(bitExact) + "/5, all 8 stages [" +
          ALL_COORDINATION_STAGES.join(">") + "] " + String(eight) + "/5; replay idempotent=" + String(replay.replayed) +
          "; untrusted=" + untrusted.status + "; crossTenant=" + crossTenant.status + "; silicon advisory artifacts " +
          String(silicon.length) + " SIMULATION_ONLY evidenceOnly=" + String(siliconOk) + "; auditChainValid=" + String(auditOk) +
          "; " + String(portfolio.verifiedUsefulOutcomes) + " verified outcomes / " + portfolio.totalComputeCostCpuMs.toFixed(3) +
          " CPU ms = " + portfolio.outcomesPerComputeSecond.toFixed(6) + " outcomes/s; reconciled=" + String(portfolio.reconciled) +
          " unverifiedAdmissions=" + String(portfolio.unverifiedAdmissions) + " nonCommittedChargeMs=" + String(portfolio.nonCommittedChargeMs)
      );
    }

    // R2: live M189
    {
      const svc = new ExternalWorkbenchOnboardingService({ storePath: join(tmpRoot, "r2", "onboarding-store.json"), signingSecret: SECRET, sandboxWallTimeoutMs: 4000 });
      const manifest = (wbId: string, profile: SandboxCandidateProfile): ExternalWorkbenchManifestPayload => ({
        schema: EXTERNAL_WORKBENCH_MANIFEST_SCHEMA,
        workbenchId: wbId,
        providerOrg: "external-provider-" + wbId,
        tenantId: TENANT,
        declaredSubstrateClass: "CPU_LIVE",
        supportedFamilies: ["int-sort", "int-matmul"] as OnboardingFamilyId[],
        evidenceOnly: false,
        candidateProfile: profile,
        resourceLimits: { maxCpuMs: 60000, maxMemoryMb: 256, networkEgress: "DENIED" },
      }) as unknown as ExternalWorkbenchManifestPayload;
      const good = "ext-m196-good";
      const reg = await svc.registerCandidate(onboardingActor, { manifest: signManifestPayload(SECRET, manifest(good, "REFERENCE_CPU_KERNEL")), idempotencyKey: "m196-reg-good" });
      const forged = await attempt(() =>
        svc.registerCandidate(onboardingActor, { manifest: signManifestPayload("wrong-secret-value-0000", manifest("ext-m196-forged", "REFERENCE_CPU_KERNEL")), idempotencyKey: "m196-reg-forged" })
      );
      const unsupported = await attempt(() =>
        svc.registerCandidate(onboardingActor, {
          manifest: signManifestPayload(SECRET, { ...manifest("ext-m196-gpu", "REFERENCE_CPU_KERNEL"), declaredSubstrateClass: "GPU_LIVE" } as unknown as ExternalWorkbenchManifestPayload),
          idempotencyKey: "m196-reg-gpu",
        })
      );
      const val = await svc.runSandboxValidation(onboardingActor, good);
      const noApproval = await attempt(() => svc.decideAdmission(onboardingActor, good));
      await svc.recordHumanApproval(onboardingActor, {
        workbenchId: good,
        approvedBy: "human-founder",
        reason: "Wrong-scope approval must not admit",
        scope: "EXTERNAL_COMMITMENT",
        manifestSha256: val.record.manifest.manifestSha256,
      });
      const wrongScope = await attempt(() => svc.decideAdmission(onboardingActor, good));
      await svc.recordHumanApproval(onboardingActor, {
        workbenchId: good,
        approvedBy: "human-founder",
        reason: "Sandbox evidence reviewed; approve admission",
        scope: "EXTERNAL_WORKBENCH_ADMISSION",
        manifestSha256: val.record.manifest.manifestSha256,
      });
      const adm = await svc.decideAdmission(onboardingActor, good);
      const faulty: SandboxCandidateProfile[] = ["CORRUPTED_OUTPUT", "EXECUTION_FAULT", "EGRESS_ATTEMPT", "COMMITMENT_ATTEMPT"];
      const faultyObs: string[] = [];
      let faultyAdmitted = 0;
      let faultyClean = true;
      for (const profile of faulty) {
        const fid = "ext-m196-" + profile.toLowerCase();
        await svc.registerCandidate(onboardingActor, { manifest: signManifestPayload(SECRET, manifest(fid, profile)), idempotencyKey: "m196-reg-" + fid });
        const fv = await svc.runSandboxValidation(onboardingActor, fid);
        await attempt(() =>
          svc.recordHumanApproval(onboardingActor, {
            workbenchId: fid,
            approvedBy: "human-founder",
            reason: "Attempted approval of failed candidate",
            scope: "EXTERNAL_WORKBENCH_ADMISSION",
            manifestSha256: fv.record.manifest.manifestSha256,
          })
        );
        await attempt(() => svc.decideAdmission(onboardingActor, fid));
        const after = await svc.getRecord(TENANT, fid);
        if (after.state === "ADMITTED_ACTIVE" || after.admittedAt !== null) faultyAdmitted += 1;
        if (fv.record.state !== "SANDBOX_FAILED" || fv.report.unverifiedAdmissions !== 0 || fv.report.badCharges !== 0 || fv.report.committedChargeMs !== 0) faultyClean = false;
        faultyObs.push(profile + "->" + fv.record.state + "(" + fv.report.failureReasons.join("+") + ")");
      }
      const rv = await svc.revokeWorkbench(onboardingActor, good, "provider withdrawn");
      const delegAfter = await svc.authorizeDelegation(onboardingActor, good);
      const revokedReadmit = await attempt(() => svc.decideAdmission(onboardingActor, good));
      const integ = await svc.verifyIntegrity();
      const bitExact = val.report.familyResults.every((f) => f.bitExactOracleVerified);
      const ok =
        reg.record.state === "REGISTERED" &&
        forged !== "SUCCEEDED" &&
        unsupported !== "SUCCEEDED" &&
        val.record.state === "SANDBOX_PASSED" &&
        bitExact &&
        noApproval === "HUMAN_APPROVAL_REQUIRED" &&
        wrongScope === "HUMAN_APPROVAL_REQUIRED" &&
        adm.record.state === "ADMITTED_ACTIVE" &&
        faultyAdmitted === 0 &&
        faultyClean &&
        rv.state === "REVOKED" &&
        !delegAfter.accepted &&
        revokedReadmit === "WORKBENCH_REVOKED" &&
        integ.ok;
      recordGate(
        "R2",
        "Live M189 external candidate CPU_LIVE sandbox + human-approval admission + faulty containment",
        ok,
        good + " registered=" + reg.record.state + " sandbox=" + val.record.state + " bitExact=" + String(bitExact) +
          "; admission without approval=" + noApproval + ", wrong-scope approval=" + wrongScope + ", admitted=" + adm.record.state +
          "; forged manifest=" + forged + ", GPU_LIVE manifest=" + unsupported + "; faulty: " + faultyObs.join(", ") +
          "; faulty admitted=" + String(faultyAdmitted) + "; revoked=" + rv.state + " delegationAfterRevoke=" + String(delegAfter.accepted) +
          " readmitAfterRevoke=" + revokedReadmit + " integrityOk=" + String(integ.ok)
      );
    }

    // R3: live M190
    {
      const svc = new AcquisitionIntelligenceService({ storePath: join(tmpRoot, "r3", "acquisition-store.json"), signingSecret: SECRET });
      const admin: AcquisitionActor = { agentId: "workspace-a-admin", tenantId: TENANT, role: "ADMIN" };
      let promoted = 0;
      let outcomes = 0;
      let costMs = 0;
      let provenance = true;
      let gateLocked = true;
      for (const spec of DEFAULT_PROOF_FAMILIES) {
        const oid = "opp-m196-r1-" + spec.familyId;
        await svc.recordDiscovery(acqAgentA, { discovery: discovery(oid, spec.familyId, spec.size, 1001), idempotencyKey: "m196-" + oid });
        const v = await svc.validateInIsolatedWorkbench(acqAgentA, { opportunityId: oid, repeats: 3, idempotencyKey: "m196-val-" + oid });
        if (v.validationResult.verdict === "VERIFIED_BIT_EXACT" && v.opportunity.status === "VALIDATED_PROMOTED") promoted += 1;
        outcomes += v.validationResult.verifiedUsefulOutcomes;
        costMs += v.validationResult.delivered ? v.validationResult.delivered.totalComputeCostCpuMs : 0;
        if (!/^[0-9a-f]{64}$/.test(v.opportunity.sourceProvenance.evidenceSha256)) provenance = false;
        if (v.decision.acquisitionGate.note !== "Acquisition gate LOCKED (0 of 5)") gateLocked = false;
      }
      const rank1 = await svc.rankDiscoveryQueue(TENANT);
      const order1 = rank1.familyPriors.map((p) => p.familyId);
      const round2: string[] = [];
      let follows = true;
      for (let i = 0; i < order1.length; i += 1) {
        const fam = order1[i];
        const spec = DEFAULT_PROOF_FAMILIES.find((f) => f.familyId === fam);
        const oid = "opp-m196-r2-" + fam;
        const reg = await svc.recordDiscovery(acqAgentA, { discovery: discovery(oid, fam, spec ? spec.size : 128, 2002), idempotencyKey: "m196-" + oid });
        if (reg.opportunity.priorRankAtDiscovery !== i + 1) follows = false;
        round2.push(fam + "#" + String(reg.opportunity.priorRankAtDiscovery));
      }
      let round2Verified = 0;
      for (const fam of order1) {
        const oid = "opp-m196-r2-" + fam;
        const v = await svc.validateInIsolatedWorkbench(acqAgentA, { opportunityId: oid, repeats: 3, idempotencyKey: "m196-val-" + oid });
        if (v.validationResult.verdict === "VERIFIED_BIT_EXACT" && v.opportunity.status === "VALIDATED_PROMOTED") round2Verified += 1;
      }
      if (round2Verified !== order1.length) follows = false;
      const before = (await svc.rankDiscoveryQueue(TENANT)).familyPriors.map((p) => p.familyId + ":" + String(p.sampleCount)).join(",");
      const badId = "opp-m196-corrupt";
      await svc.recordDiscovery(acqAgentA, { discovery: discovery(badId, "int-sort", DEFAULT_PROOF_FAMILIES.find((f) => f.familyId === "int-sort")?.size ?? 128, 3003), idempotencyKey: "m196-" + badId });
      const badV = await svc.validateInIsolatedWorkbench(acqAgentA, { opportunityId: badId, faultMode: "CORRUPTED_OUTPUT" });
      const after = (await svc.rankDiscoveryQueue(TENANT)).familyPriors.map((p) => p.familyId + ":" + String(p.sampleCount)).join(",");
      const noInflation = before === after && badV.opportunity.status !== "VALIDATED_PROMOTED";

      const oid = "opp-m196-r1-int-sort";
      const evidence = (await svc.getOpportunity(TENANT, oid)).sourceProvenance.evidenceSha256;
      const none = await svc.requestExternalOutreach(acqAgentA, { opportunityId: oid });
      const rec = await svc.recordHumanOutreachApproval(admin, {
        opportunityId: oid,
        approvedBy: "human-founder",
        reason: "Reviewed verified CPU_LIVE evidence; authorize recording only.",
        evidenceSha256: evidence,
      });
      const forged = await svc.requestExternalOutreach(acqAgentA, { opportunityId: oid, approval: { ...rec.approval, approvedBy: "attacker" } });
      const valid = await svc.requestExternalOutreach(acqAgentA, { opportunityId: oid, approvalId: rec.approval.approvalId });
      const integ = await svc.verifyIntegrity();
      const ok =
        promoted === 5 &&
        provenance &&
        gateLocked &&
        rank1.rankingBasis === "LEARNED_VERIFIED_CPU_LIVE_OUTCOMES_PER_SEC" &&
        order1[0] === "int-sort" &&
        follows &&
        noInflation &&
        none.decision.code === "HUMAN_APPROVAL_REQUIRED" &&
        forged.decision.code === "INVALID_APPROVAL" &&
        valid.decision.outcome === "AUTHORIZED_RECORDED_NOT_EXECUTED" &&
        valid.decision.executed === false &&
        valid.decision.outboundNetworkCalls === 0 &&
        integ.ok;
      const ops = costMs > 0 ? ((outcomes / (costMs / 1000)).toFixed(6)) : "0";
      recordGate(
        "R3",
        "Live M190 Agent A -> Agent B -> Workspace A recursive priors + fail-closed outreach gate",
        ok,
        "round1 " + String(promoted) + "/5 bit-exact promoted (" + String(outcomes) + " verified outcomes / " + costMs.toFixed(3) +
          " CPU ms = " + ops + " outcomes/s), provenanceSealed=" + String(provenance) + "; learned order " + order1.join(",") +
          "; round2 prior ranks " + round2.join(",") + " follows learned priors=" + String(follows) + "; corrupted validation " +
          badV.opportunity.status + " zeroPriorInflation=" + String(noInflation) + "; outreach none=" + none.decision.code +
          " forged=" + forged.decision.code + " valid=" + valid.decision.outcome + " executed=" + String(valid.decision.executed) +
          " outboundNetworkCalls=" + String(valid.decision.outboundNetworkCalls) + "; Acquisition gate LOCKED (0 of 5)=" + String(gateLocked) +
          " integrityOk=" + String(integ.ok)
      );
    }

    // R4: live M191 pipeline + commitment gate + live M194 annex in PROOF_EVIDENCE
    {
      const svc = new CommercialProgressionService({ storePath: join(tmpRoot, "r4", "progression-store.json"), signingSecret: SECRET });
      const wb = new MultiscaleVirtualChipWorkbench();
      const report = wb.evaluatePortfolio(TENANT);
      const families = ["int-matmul", "int-gram", "int-sort", "modp-convolution", "modp-poly-square"];
      let bitExact = 0;
      let outcomes = 0;
      let costMs = 0;
      const id = "eng-m196-main";
      const skip = await attempt(() => svc.executeWorkbenchB(progOp, { engagementId: id }));
      await svc.createEngagement(progOp, { engagement: { engagementId: id }, idempotencyKey: "m196-create" });
      await svc.advanceToWorkspaceA(progOp, { engagementId: id, familyId: "int-matmul", repeats: 3, budgetCeilingCpuMs: 120000 });
      const ex = await svc.executeWorkbenchB(progOp, { engagementId: id });
      if (ex.proof.bitExact && ex.proof.executionSubstrate === "CPU_LIVE") bitExact += 1;
      outcomes += ex.proof.verifiedOutcomes;
      costMs += ex.proof.totalComputeCostCpuMs;
      const proofSha = ex.proof.proofSha256;
      const annexNoProof = (() => {
        try {
          wb.toProofAcceptanceAnnex(report, {});
          return "SUCCEEDED";
        } catch (err) {
          return typeof err === "object" && err !== null && "code" in err ? String((err as { code: unknown }).code) : "THROWN";
        }
      })();
      const annex = wb.toProofAcceptanceAnnex(report, {
        cpuLiveProofSha256: proofSha,
        cpuLiveProofVerified: ex.proof.verified,
        cpuLiveProofSubstrate: ex.proof.executionSubstrate,
        substrate: "SIMULATION_ONLY",
        evidenceOnly: true,
      });
      const attached = await svc.attachVirtualSiliconEvidence(progOp, { engagementId: id, evidence: annex });
      const annexOk =
        attached.stage === "PROOF_EVIDENCE" &&
        attached.virtualSiliconAdvisory?.substrate === "SIMULATION_ONLY" &&
        attached.virtualSiliconAdvisory?.evidenceOnly === true &&
        attached.virtualSiliconAdvisory?.boundCpuLiveProofSha256 === proofSha &&
        attached.workbenchExecutionProof?.proofSha256 === proofSha &&
        annex.substrate === "SIMULATION_ONLY" &&
        annex.evidenceOnly === true &&
        annex.multiscaleReportSha256 === report.reportSha256;
      const spoof = await attempt(() =>
        svc.attachVirtualSiliconEvidence(progOp, { engagementId: id, evidence: { ...annex, substrate: "CPU_LIVE" } })
      );
      const notEvidence = await attempt(() =>
        svc.attachVirtualSiliconEvidence(progOp, { engagementId: id, evidence: { ...annex, evidenceOnly: false } })
      );
      const acc = await svc.submitForAcceptance(progOp, { engagementId: id });
      const acceptanceCarriesAnnex = acc.acceptanceRecord?.virtualSiliconEvidenceSha256 === attached.virtualSiliconAdvisory?.evidenceSha256;
      const noApproval = await svc.requestExternalCommitment(progOp, { engagementId: id });
      const convNoApproval = await attempt(() => svc.approvePaidConversionAndReturnToWorkspaceA(progOp, { engagementId: id }));
      const fresh = await svc.getEngagement(TENANT, id);
      const approval = await svc.recordHumanCommitmentApproval(progAdmin, {
        engagementId: id,
        approvedBy: "human-founder",
        scope: "PAID_CONVERSION",
        proofBundleSha256: proofSha,
      });
      const conv = await svc.approvePaidConversionAndReturnToWorkspaceA(progOp, { engagementId: id, approvalId: approval.approval.approvalId });
      void conv;
      void fresh;
      const mid = await svc.getEngagement(TENANT, id);
      const decisions = mid.commitmentDecisions;
      const trail = mid.stageHistory.map((t) => t.to).join(">");
      const allDecisionsNotExecuted = decisions.every((d) => d.executed === false && d.outboundMessagesSent === 0 && d.billingWrites === 0);

      for (const fam of families.filter((f) => f !== "int-matmul")) {
        const eid = "eng-m196-" + fam;
        await svc.createEngagement(progOp, { engagement: { engagementId: eid }, idempotencyKey: "m196-" + eid });
        await svc.advanceToWorkspaceA(progOp, { engagementId: eid, familyId: fam, repeats: 3, budgetCeilingCpuMs: 120000 });
        const e = await svc.executeWorkbenchB(progOp, { engagementId: eid });
        if (e.proof.bitExact && e.proof.executionSubstrate === "CPU_LIVE") bitExact += 1;
        outcomes += e.proof.verifiedOutcomes;
        costMs += e.proof.totalComputeCostCpuMs;
        await svc.submitForAcceptance(progOp, { engagementId: eid });
        const ap = await svc.recordHumanCommitmentApproval(progAdmin, {
          engagementId: eid,
          approvedBy: "human-founder",
          scope: "PAID_CONVERSION",
          proofBundleSha256: e.proof.proofSha256,
        });
        const c = await svc.approvePaidConversionAndReturnToWorkspaceA(progOp, { engagementId: eid, approvalId: ap.approval.approvalId });
        if (c.engagement.stage !== "WORKSPACE_A_ACTIVE_LOOP") bitExact = -100;
      }
      const recur = await svc.executeWorkbenchB(progOp, { engagementId: id });
      const recursiveOk = recur.engagement.stage === "PROOF_EVIDENCE" && recur.proof.bitExact;
      const gate = await svc.getAcquisitionGate();
      const bundle = await svc.exportEvidenceBundle();
      const bundleNum = (k: string): number => {
        const v = (bundle as unknown as Record<string, unknown>)[k];
        return typeof v === "number" ? v : 0;
      };
      const trailOk =
        trail === "COMMERCIAL_ENTRY>WORKSPACE_A_INTAKE>WORKBENCH_B_EXECUTION>PROOF_EVIDENCE>ACCEPTANCE_REVIEW>PAID_CONVERSION_APPROVAL>WORKSPACE_A_ACTIVE_LOOP";
      const ok =
        trailOk &&
        skip !== "SUCCEEDED" &&
        bitExact === 5 &&
        annexOk &&
        annexNoProof === "CPU_LIVE_BASELINE_REQUIRED" &&
        spoof === "VIRTUAL_SILICON_EVIDENCE_REJECTED" &&
        notEvidence === "VIRTUAL_SILICON_EVIDENCE_REJECTED" &&
        acceptanceCarriesAnnex &&
        noApproval.decision.outcome === "BLOCKED_HUMAN_APPROVAL_REQUIRED" &&
        noApproval.decision.executed === false &&
        convNoApproval !== "SUCCEEDED" &&
        mid.stage === "WORKSPACE_A_ACTIVE_LOOP" &&
        allDecisionsNotExecuted &&
        recursiveOk &&
        gate.note === "Acquisition gate LOCKED (0 of 5)" &&
        bundleNum("externalCommunicationsExecuted") === 0;
      const ops = costMs > 0 ? (outcomes / (costMs / 1000)).toFixed(6) : "0";
      recordGate(
        "R4",
        "Live M191 7-stage pipeline + commitment gate + live M194 multiscale annex in PROOF_EVIDENCE",
        ok,
        "trail " + trail + "; stage skip=" + skip + "; 5/5 families bit-exact CPU_LIVE Workbench B=" + String(bitExact) +
          "/5 (" + String(outcomes) + " outcomes / " + costMs.toFixed(3) + " CPU ms = " + ops + " outcomes/s); M194 annex attached in PROOF_EVIDENCE=" +
          String(annexOk) + " (SIMULATION_ONLY, evidenceOnly: true, bound " + proofSha.slice(0, 12) + "...), export without proof=" +
          annexNoProof + ", spoof=" + spoof + ", evidenceOnly:false=" + notEvidence + ", carried into ACCEPTANCE_REVIEW=" +
          String(acceptanceCarriesAnnex) + "; commitment without approval=" + noApproval.decision.outcome + " (executed=" +
          String(noApproval.decision.executed) + "), conversion without approval=" + convNoApproval + "; all decisions executed:false=" +
          String(allDecisionsNotExecuted) + "; recursive cycle back from WORKSPACE_A_ACTIVE_LOOP=" + String(recursiveOk) + "; " + gate.note
      );
    }

    // R5: live M193 handoff
    const handoffs: HandoffOutcome[] = [];
    {
      // M188
      {
        const dirA = join(tmpRoot, "m193", "m188", "instance-a");
        const dirB = join(tmpRoot, "m193", "m188", "instance-b-fresh");
        const executor = new FirstVerticalInMemorySqlExecutor();
        const store = new FirstVerticalCloudStore(executor);
        await store.bootstrapSchema();
        const coordA = new InterWorkbenchCoordinator({ tenantId: TENANT, storeDir: dirA });
        const run1: LoopExecutionOutcome[] = [];
        for (const spec of DEFAULT_PROOF_FAMILIES) {
          run1.push(
            coordA.runCoordinationLoop(coordCaller, {
              idempotencyKey: "m196-run1-" + spec.familyId,
              tenantId: TENANT,
              familyId: spec.familyId,
              size: spec.size,
              seed: 1001,
              repeats: 3,
              includeSiliconAdvisory: true,
            })
          );
        }
        const inspectA = inspectLocalSealedStore("M188_COORDINATION", dirA, TENANT);
        const sync = await store.syncFromLocalFileToCloud({
          tenantId: TENANT,
          subsystem: "M188_COORDINATION",
          expectedEpoch: 0,
          instanceId: INSTANCE_A,
          localPath: dirA,
        });
        const hydrated = await new FirstVerticalCloudStore(executor).hydrateLocalFileFromCloud({
          tenantId: TENANT,
          subsystem: "M188_COORDINATION",
          targetPath: dirB,
        });
        const coordB = InterWorkbenchCoordinator.loadFromDisk(dirB);
        const priorsB = coordB.rankOpportunities();
        const auditBefore = coordB.listAuditEntries();
        const run2: LoopExecutionOutcome[] = [];
        for (const spec of DEFAULT_PROOF_FAMILIES) {
          run2.push(
            coordB.runCoordinationLoop(coordCaller, {
              idempotencyKey: "m196-run2-" + spec.familyId,
              tenantId: TENANT,
              familyId: spec.familyId,
              size: spec.size,
              seed: 2002,
              repeats: 3,
              includeSiliconAdvisory: true,
            })
          );
        }
        const auditAfter = coordB.listAuditEntries();
        const warm = run2.filter((r) => r.status === "COMMITTED" && r.bitExactVerified && r.selectionSource === "PERSISTED_BOUNDED_EXPERIENCE").length;
        const syncB = await store.syncFromLocalFileToCloud({
          tenantId: TENANT,
          subsystem: "M188_COORDINATION",
          expectedEpoch: 1,
          instanceId: INSTANCE_B,
          localPath: dirB,
        });
        const passed =
          run1.every((r) => r.status === "COMMITTED" && r.bitExactVerified) &&
          sync.committedEpoch === 1 &&
          sync.sourceStoreSha256 === inspectA.storeSha256 &&
          hydrated.sourceStoreSha256 === inspectA.storeSha256 &&
          priorsB.length === 5 &&
          warm === 5 &&
          auditAfter.length > auditBefore.length &&
          auditAfter[auditBefore.length].prevSha256 === auditBefore[auditBefore.length - 1].entrySha256 &&
          verifyAuditChain(auditAfter).valid &&
          syncB.committedEpoch === 2;
        handoffs.push({
          subsystem: "M188_COORDINATION",
          executor,
          store,
          passed,
          detail: "M188 cold " + String(run1.filter((r) => r.status === "COMMITTED" && r.bitExactVerified).length) +
            "/5 bit-exact on A -> epoch 1 -> B hydrated identical seal, warm " + String(warm) + "/5 bit-exact via PERSISTED_BOUNDED_EXPERIENCE, audit continued -> epoch 2",
        });
      }
      // M189
      {
        const pathA = join(tmpRoot, "m193", "m189", "instance-a", "onboarding-store.json");
        const dirB = join(tmpRoot, "m193", "m189", "instance-b-fresh");
        const executor = new FirstVerticalInMemorySqlExecutor();
        const store = new FirstVerticalCloudStore(executor);
        await store.bootstrapSchema();
        const svcA = new ExternalWorkbenchOnboardingService({ storePath: pathA, signingSecret: SECRET, sandboxWallTimeoutMs: 4000 });
        const wbId = "ext-m196-cpu";
        const payload = {
          schema: EXTERNAL_WORKBENCH_MANIFEST_SCHEMA,
          workbenchId: wbId,
          providerOrg: "external-provider-" + wbId,
          tenantId: TENANT,
          declaredSubstrateClass: "CPU_LIVE",
          supportedFamilies: ["int-sort", "int-matmul"] as OnboardingFamilyId[],
          evidenceOnly: false,
          candidateProfile: "REFERENCE_CPU_KERNEL",
          resourceLimits: { maxCpuMs: 60000, maxMemoryMb: 256, networkEgress: "DENIED" },
        } as unknown as ExternalWorkbenchManifestPayload;
        await svcA.registerCandidate(onboardingActor, { manifest: signManifestPayload(SECRET, payload), idempotencyKey: "m196-reg" });
        const val = await svcA.runSandboxValidation(onboardingActor, wbId);
        await svcA.recordHumanApproval(onboardingActor, {
          workbenchId: wbId,
          approvedBy: "human-founder",
          reason: "Sandbox evidence reviewed; approve admission",
          scope: "EXTERNAL_WORKBENCH_ADMISSION",
          manifestSha256: val.record.manifest.manifestSha256,
        });
        const adm = await svcA.decideAdmission(onboardingActor, wbId);
        const integA = await svcA.verifyIntegrity();
        const sync = await store.syncFromLocalFileToCloud({ tenantId: TENANT, subsystem: "M189_ONBOARDING", expectedEpoch: 0, instanceId: INSTANCE_A, localPath: pathA });
        const hydrated = await new FirstVerticalCloudStore(executor).hydrateLocalFileFromCloud({ tenantId: TENANT, subsystem: "M189_ONBOARDING", targetPath: dirB });
        const svcB = new ExternalWorkbenchOnboardingService({ storePath: join(dirB, "onboarding-store.json"), signingSecret: SECRET, sandboxWallTimeoutMs: 4000 });
        const recB = await svcB.getRecord(TENANT, wbId);
        const integB = await svcB.verifyIntegrity();
        const rv = await svcB.revokeWorkbench(onboardingActor, wbId, "provider withdrawn on Instance B");
        const auditB = await svcB.listAudit(TENANT);
        const syncB = await store.syncFromLocalFileToCloud({ tenantId: TENANT, subsystem: "M189_ONBOARDING", expectedEpoch: 1, instanceId: INSTANCE_B, localPath: dirB });
        const dirA2 = join(tmpRoot, "m193", "m189", "instance-a-return");
        await store.hydrateLocalFileFromCloud({ tenantId: TENANT, subsystem: "M189_ONBOARDING", targetPath: dirA2 });
        const svcA2 = new ExternalWorkbenchOnboardingService({ storePath: join(dirA2, "onboarding-store.json"), signingSecret: SECRET });
        const backState = (await svcA2.getRecord(TENANT, wbId)).state;
        const passed =
          val.record.state === "SANDBOX_PASSED" &&
          val.report.familyResults.every((f) => f.bitExactOracleVerified) &&
          adm.record.state === "ADMITTED_ACTIVE" &&
          sync.committedEpoch === 1 &&
          hydrated.sourceStoreSha256 === integA.storeSha256 &&
          recB.state === "ADMITTED_ACTIVE" &&
          integB.storeSha256 === integA.storeSha256 &&
          rv.state === "REVOKED" &&
          auditB.length > integA.auditEntryCount &&
          auditB[integA.auditEntryCount].prevSha256 === integA.auditHeadSha256 &&
          syncB.committedEpoch === 2 &&
          backState === "REVOKED";
        handoffs.push({
          subsystem: "M189_ONBOARDING",
          executor,
          store,
          passed,
          detail: "M189 sandbox " + val.record.state + " + " + adm.record.state + " on A -> epoch 1 -> B " + recB.state +
            " identical seal, revoked on B -> epoch 2 -> back on A " + backState,
        });
      }
      // M190
      {
        const pathA = join(tmpRoot, "m193", "m190", "instance-a", "acquisition-store.json");
        const dirB = join(tmpRoot, "m193", "m190", "instance-b-fresh");
        const executor = new FirstVerticalInMemorySqlExecutor();
        const store = new FirstVerticalCloudStore(executor);
        await store.bootstrapSchema();
        const svcA = new AcquisitionIntelligenceService({ storePath: pathA, signingSecret: SECRET });
        let promoted = 0;
        let gateLocked = true;
        for (const spec of DEFAULT_PROOF_FAMILIES) {
          const oid = "opp-m196-a-" + spec.familyId;
          await svcA.recordDiscovery(acqAgentA, { discovery: discovery(oid, spec.familyId, spec.size, 1001), idempotencyKey: "m196-" + oid });
          const v = await svcA.validateInIsolatedWorkbench(acqAgentA, { opportunityId: oid, repeats: 3, idempotencyKey: "m196-val-" + oid });
          if (v.validationResult.verdict === "VERIFIED_BIT_EXACT" && v.opportunity.status === "VALIDATED_PROMOTED") promoted += 1;
          if (v.decision.acquisitionGate.note !== "Acquisition gate LOCKED (0 of 5)") gateLocked = false;
        }
        const rankA = await svcA.rankDiscoveryQueue(TENANT);
        const orderA = rankA.familyPriors.map((p) => p.familyId).join(",");
        const integA = await svcA.verifyIntegrity();
        const sync = await store.syncFromLocalFileToCloud({ tenantId: TENANT, subsystem: "M190_ACQUISITION", expectedEpoch: 0, instanceId: INSTANCE_A, localPath: pathA });
        await new FirstVerticalCloudStore(executor).hydrateLocalFileFromCloud({ tenantId: TENANT, subsystem: "M190_ACQUISITION", targetPath: dirB });
        const svcB = new AcquisitionIntelligenceService({ storePath: join(dirB, "acquisition-store.json"), signingSecret: SECRET });
        const integB = await svcB.verifyIntegrity();
        const rankB = await svcB.rankDiscoveryQueue(TENANT);
        const orderB = rankB.familyPriors.map((p) => p.familyId).join(",");
        const oid2 = "opp-m196-b-int-sort";
        await svcB.recordDiscovery(acqAgentA, { discovery: discovery(oid2, "int-sort", DEFAULT_PROOF_FAMILIES.find((f) => f.familyId === "int-sort")?.size ?? 128, 2002), idempotencyKey: "m196-" + oid2 });
        const v2 = await svcB.validateInIsolatedWorkbench(acqAgentA, { opportunityId: oid2, repeats: 3, idempotencyKey: "m196-val-" + oid2 });
        const auditB = await svcB.listAudit(TENANT);
        const syncB = await store.syncFromLocalFileToCloud({ tenantId: TENANT, subsystem: "M190_ACQUISITION", expectedEpoch: 1, instanceId: INSTANCE_B, localPath: dirB });
        const passed =
          promoted === 5 &&
          gateLocked &&
          rankA.familyPriors[0]?.familyId === "int-sort" &&
          sync.committedEpoch === 1 &&
          integB.storeSha256 === integA.storeSha256 &&
          orderB === orderA &&
          v2.validationResult.verdict === "VERIFIED_BIT_EXACT" &&
          v2.decision.acquisitionGate.note === "Acquisition gate LOCKED (0 of 5)" &&
          auditB.length > integA.auditEntryCount &&
          auditB[integA.auditEntryCount].prevSha256 === integA.auditHeadSha256 &&
          syncB.committedEpoch === 2;
        handoffs.push({
          subsystem: "M190_ACQUISITION",
          executor,
          store,
          passed,
          detail: "M190 " + String(promoted) + "/5 promoted on A, learned order " + orderA + " -> epoch 1 -> B identical seal, order " + orderB +
            ", new B validation " + v2.validationResult.verdict + ", audit continued -> epoch 2, " + v2.decision.acquisitionGate.note,
        });
      }
      // M191
      {
        const pathA = join(tmpRoot, "m193", "m191", "instance-a", "progression-store.json");
        const dirB = join(tmpRoot, "m193", "m191", "instance-b-fresh");
        const executor = new FirstVerticalInMemorySqlExecutor();
        const store = new FirstVerticalCloudStore(executor);
        await store.bootstrapSchema();
        const svcA = new CommercialProgressionService({ storePath: pathA, signingSecret: SECRET });
        const families = ["int-matmul", "int-gram", "int-sort", "modp-convolution", "modp-poly-square"];
        let active = 0;
        for (const fam of families) {
          const eid = "eng-m196-h-" + fam;
          await svcA.createEngagement(progOp, { engagement: { engagementId: eid }, idempotencyKey: "m196-" + eid });
          await svcA.advanceToWorkspaceA(progOp, { engagementId: eid, familyId: fam, repeats: 3, budgetCeilingCpuMs: 120000 });
          const e = await svcA.executeWorkbenchB(progOp, { engagementId: eid });
          if (fam === "int-sort") {
            await svcA.attachVirtualSiliconEvidence(progOp, {
              engagementId: eid,
              evidence: { substrate: "SIMULATION_ONLY", evidenceOnly: true, sourceRef: "internal://virtual-silicon/advisory/int-sort" },
            });
          }
          await svcA.submitForAcceptance(progOp, { engagementId: eid });
          const ap = await svcA.recordHumanCommitmentApproval(progAdmin, {
            engagementId: eid,
            approvedBy: "human-founder",
            scope: "PAID_CONVERSION",
            proofBundleSha256: e.proof.proofSha256,
          });
          const c = await svcA.approvePaidConversionAndReturnToWorkspaceA(progOp, { engagementId: eid, approvalId: ap.approval.approvalId });
          if (c.engagement.stage === "WORKSPACE_A_ACTIVE_LOOP" && e.proof.bitExact) active += 1;
        }
        const integA = await svcA.verifyIntegrity();
        const sync = await store.syncFromLocalFileToCloud({ tenantId: TENANT, subsystem: "M191_PROGRESSION", expectedEpoch: 0, instanceId: INSTANCE_A, localPath: pathA });
        const hydrated = await new FirstVerticalCloudStore(executor).hydrateLocalFileFromCloud({ tenantId: TENANT, subsystem: "M191_PROGRESSION", targetPath: dirB });
        const svcB = new CommercialProgressionService({ storePath: join(dirB, "progression-store.json"), signingSecret: SECRET });
        const integB = await svcB.verifyIntegrity();
        let activeB = 0;
        for (const fam of families) {
          if ((await svcB.getEngagement(TENANT, "eng-m196-h-" + fam)).stage === "WORKSPACE_A_ACTIVE_LOOP") activeB += 1;
        }
        const sortB = await svcB.getEngagement(TENANT, "eng-m196-h-int-sort");
        const vsOk = sortB.virtualSiliconAdvisory?.substrate === "SIMULATION_ONLY" && sortB.virtualSiliconAdvisory.evidenceOnly === true;
        const rec = await svcB.executeWorkbenchB(progOp, { engagementId: "eng-m196-h-int-sort" });
        const auditB = await svcB.listAudit(TENANT);
        const syncB = await store.syncFromLocalFileToCloud({ tenantId: TENANT, subsystem: "M191_PROGRESSION", expectedEpoch: 1, instanceId: INSTANCE_B, localPath: dirB });
        const gateB = await svcB.getAcquisitionGate();
        const passed =
          active === 5 &&
          sync.committedEpoch === 1 &&
          hydrated.sourceStoreSha256 === integA.storeSha256 &&
          integB.storeSha256 === integA.storeSha256 &&
          activeB === 5 &&
          vsOk &&
          rec.engagement.stage === "PROOF_EVIDENCE" &&
          rec.proof.bitExact &&
          auditB.length > integA.auditEntryCount &&
          auditB[integA.auditEntryCount].prevSha256 === integA.auditHeadSha256 &&
          syncB.committedEpoch === 2 &&
          gateB.note === "Acquisition gate LOCKED (0 of 5)";
        handoffs.push({
          subsystem: "M191_PROGRESSION",
          executor,
          store,
          passed,
          detail: "M191 " + String(active) + "/5 engagements WORKSPACE_A_ACTIVE_LOOP on A -> epoch 1 -> B " + String(activeB) +
            "/5 identical seal, VS SIMULATION_ONLY preserved=" + String(vsOk) + ", recursive cycle on B " + rec.engagement.stage +
            " bitExact=" + String(rec.proof.bitExact) + " -> epoch 2, " + gateB.note,
        });
      }

      // Epoch fencing per subsystem + 1-byte tamper per subsystem
      const fence: string[] = [];
      const tamper: string[] = [];
      let fenceOk = true;
      let tamperOk = true;
      for (const h of handoffs) {
        const before = h.executor.peekStateRow(TENANT, h.subsystem);
        const stale = await attempt(() =>
          h.store.commitSealedState({ tenantId: TENANT, subsystem: h.subsystem, expectedEpoch: 1, instanceId: INSTANCE_A, statePayload: { stale: true } })
        );
        const after = h.executor.peekStateRow(TENANT, h.subsystem);
        const unchanged = JSON.stringify(before) === JSON.stringify(after) && before !== null && before.epoch === 2;
        const fOk = stale === "OPTIMISTIC_EPOCH_CONFLICT" && unchanged;
        fenceOk = fenceOk && fOk;
        fence.push(h.subsystem + ":" + stale + (unchanged ? "/unchanged" : "/CHANGED"));

        const clean = await h.store.loadSealedState({ tenantId: TENANT, subsystem: h.subsystem });
        const row = h.executor.peekStateRow(TENANT, h.subsystem);
        let t1 = "NO_ROW";
        let t2 = "NO_ROW";
        if (row !== null) {
          const text = JSON.stringify(row.state_json);
          const marker = '"sourceStoreSha256":"';
          const at = text.indexOf(marker) + marker.length;
          const flipped = text[at] === "a" ? "b" : "a";
          const tamperedText = text.slice(0, at) + flipped + text.slice(at + 1);
          h.executor.tamperStateRow(TENANT, h.subsystem, (r) => ({ ...r, state_json: JSON.parse(tamperedText) as unknown }));
          t1 = await attempt(() => h.store.loadSealedState({ tenantId: TENANT, subsystem: h.subsystem }));
          t2 = await attempt(() => h.store.hydrateLocalFileFromCloud({ tenantId: TENANT, subsystem: h.subsystem, targetPath: join(tmpRoot, "tamper", h.subsystem) }));
          h.executor.tamperStateRow(TENANT, h.subsystem, () => row);
        }
        const restored = await h.store.loadSealedState({ tenantId: TENANT, subsystem: h.subsystem });
        const tOk = t1 === "CLOUD_PERSISTENCE_TAMPER" && t2 === "CLOUD_PERSISTENCE_TAMPER" && restored.integrityVerified && restored.stateSha256 === clean.stateSha256;
        tamperOk = tamperOk && tOk;
        tamper.push(h.subsystem + ":load=" + t1 + "/hydrate=" + t2);
      }
      const allSubsystems = FIRST_VERTICAL_SUBSYSTEMS.every((s) => handoffs.some((h) => h.subsystem === s));
      const ok = allSubsystems && handoffs.length === 4 && handoffs.every((h) => h.passed) && fenceOk && tamperOk;
      recordGate(
        "R5",
        "Live M193 Instance A -> Instance B cloud handoff + epoch fencing + 1-byte tamper rejection",
        ok,
        handoffs.map((h) => (h.passed ? "" : "FAILED ") + h.detail).join(" | ") + " | stale writes: " + fence.join(", ") +
          " | tamper: " + tamper.join(", ") + " | backend=deterministic in-memory transactional SQL; Neon DDL not applied"
      );
    }

    // R6
    {
      const wb = new MultiscaleVirtualChipWorkbench();
      const r1 = wb.evaluatePortfolio(TENANT);
      const r2 = wb.evaluatePortfolio(TENANT);
      const p1 = deterministicModelProjection(r1);
      const p2 = deterministicModelProjection(r2);
      const projSha = m194Sha256Hex(p1);
      const snapRows = MULTISCALE_EVIDENCE_SNAPSHOT.multiscaleDifferentiation.rows;
      const rowsMatch = r1.families.length === 5 && r1.families.every((f) => {
        const row = snapRows.find((s) => s.workloadFamily === f.workloadFamily);
        if (!row) return false;
        const cell = f.scales.find((s) => s.scaleTier === "CELL");
        const cl = f.scales.find((s) => s.scaleTier === "CLUSTER");
        const gl = f.scales.find((s) => s.scaleTier === "GLOBAL");
        return (
          cell?.modeledRelativeScalingFactor === row.cellModeledFactor &&
          cl?.modeledRelativeScalingFactor === row.clusterModeledFactor &&
          gl?.modeledRelativeScalingFactor === row.globalModeledFactor &&
          f.differentiation.globalOverClusterModeledFactor === row.globalOverClusterModeledFactor &&
          cell.bottleneckClassification === row.bottleneckByTier.CELL &&
          cl.bottleneckClassification === row.bottleneckByTier.CLUSTER &&
          gl.bottleneckClassification === row.bottleneckByTier.GLOBAL &&
          f.cpuLiveBaseline.bitExact &&
          f.cpuLiveBaseline.verified &&
          f.scales.every((s) => s.substrate === "SIMULATION_ONLY" && s.evidenceOnly === true)
        );
      });
      const globalBelow = r1.families.filter((f) => f.differentiation.globalOverClusterModeledFactor < 1).length;
      const bitExactFamilies = r1.families.filter((f) => f.cpuLiveBaseline.bitExact && f.cpuLiveBaseline.verified).length;

      const clone = JSON.parse(JSON.stringify(r1)) as MultiscaleDifferentiationReport;
      const target = clone.families[0].scales[1];
      const tampered = JSON.parse(JSON.stringify(clone)) as {
        families: { scales: { modeledRelativeScalingFactor: number }[] }[];
      };
      tampered.families[0].scales[1].modeledRelativeScalingFactor = target.modeledRelativeScalingFactor + 0.000001;
      const tamperScaling = wb.verifyReportIntegrity(tampered as unknown as MultiscaleDifferentiationReport);
      const text = JSON.stringify(clone);
      const marker = '"workloadFamily":"int-';
      const at = text.indexOf(marker) + marker.length;
      const flippedText = text.slice(0, at) + (text[at] === "m" ? "n" : "m") + text.slice(at + 1);
      const oneByte = JSON.parse(flippedText) as MultiscaleDifferentiationReport;
      const tamperByte = wb.verifyReportIntegrity(oneByte);
      const annexFromTampered = await attempt(() =>
        wb.toProofAcceptanceAnnex(oneByte, { cpuLiveProofSha256: "a".repeat(64), cpuLiveProofVerified: true, cpuLiveProofSubstrate: "CPU_LIVE" })
      );
      const cleanIntegrity = wb.verifyReportIntegrity(r1);
      const hwMatch =
        HARDWARE_PATHWAY_REQUIREMENTS.length === MULTISCALE_EVIDENCE_SNAPSHOT.hardwarePathway.items.length &&
        HARDWARE_PATHWAY_REQUIREMENTS.every((h, i) => {
          const s = MULTISCALE_EVIDENCE_SNAPSHOT.hardwarePathway.items[i];
          return s.requirementId === h.requirementId && s.requirement === h.requirement && s.status === h.status;
        });

      const m195Present = existsSync(join(ROOT, "src/lib/commercial-proof-dossier"));
      let m195Ok = false;
      let m195Note = "M195 commercial-proof-dossier missing";
      if (m195Present) {
        const dsvc = new CommercialProofDossierService();
        const gen = await dsvc.generateDossier({ tenantId: TENANT, signingSecret: SECRET, includeVirtualSiliconAnnex: true });
        const d = gen.dossier;
        const valid = dsvc.verifyDossier(d, SECRET);
        const tamperedOutcomes = JSON.parse(JSON.stringify(d)) as CommercialProofDossier;
        (tamperedOutcomes.reconciledSummary as { verifiedUsefulOutcomes: number }).verifiedUsefulOutcomes += 1;
        const t1 = dsvc.verifyDossier(tamperedOutcomes, SECRET);
        const wrongSecret = dsvc.verifyDossier(d, "a-different-signing-secret-value");
        const external = await attempt(() => dsvc.generateDossier({ tenantId: TENANT, signingSecret: SECRET, workloadKind: "EXTERNAL_CUSTOMER" }));
        const sum = d.reconciledSummary;
        m195Ok =
          valid.code === "VERIFIED" &&
          d.liveSubsystems.join("+") === "M188+M189+M190+M191" &&
          d.interWorkbenchEvidence.familiesBitExactVerified === 5 &&
          d.onboardingEvidence.admittedState === "ADMITTED_ACTIVE" &&
          d.acquisitionEvidence.round1BitExactPromoted === 5 &&
          d.progressionEvidence.mode === "LIVE_M191_SERVICE" &&
          d.progressionEvidence.familiesCompletedSevenStages === 5 &&
          sum.unverifiedAdmissions === 0 &&
          sum.nonCommittedCharges === 0 &&
          sum.unauthorizedExternalActions === 0 &&
          sum.acquisitionGate.note === "Acquisition gate LOCKED (0 of 5)" &&
          t1.code === "DOSSIER_TAMPER_DETECTED" &&
          wrongSecret.code === "INVALID_DOSSIER_SIGNATURE" &&
          external !== "SUCCEEDED";
        m195Note =
          "live M195 dossier (PR #204 merged): subsystems " + d.liveSubsystems.join("+") + ", M188 " +
          String(d.interWorkbenchEvidence.familiesBitExactVerified) + "/5 bit-exact, M189 " + d.onboardingEvidence.admittedState +
          ", M190 " + String(d.acquisitionEvidence.round1BitExactPromoted) + "/5 promoted, M191 " +
          String(d.progressionEvidence.familiesCompletedSevenStages) + "/5 seven-stage; reconciled " + String(sum.verifiedUsefulOutcomes) +
          " outcomes / " + sum.totalComputeCostCpuMs.toFixed(3) + " CPU ms = " + sum.outcomesPerSec.toFixed(6) +
          " outcomes/s; verify=" + valid.code + "; outcome tamper=" + t1.code + "; wrong secret=" + wrongSecret.code +
          "; EXTERNAL_CUSTOMER dossier=" + external + "; " + sum.acquisitionGate.note;
      }

      const ok =
        p1 === p2 &&
        projSha === MULTISCALE_EVIDENCE_SNAPSHOT.multiscaleDifferentiation.deterministicModelProjectionSha256 &&
        rowsMatch &&
        bitExactFamilies === 5 &&
        r1.multiscaleProfileCount === 15 &&
        cleanIntegrity.ok &&
        tamperScaling.code === "MULTISCALE_REPORT_TAMPER" &&
        tamperByte.code === "MULTISCALE_REPORT_TAMPER" &&
        annexFromTampered === "MULTISCALE_REPORT_TAMPER" &&
        hwMatch &&
        m195Present &&
        m195Ok &&
        MULTISCALE_EVIDENCE_SNAPSHOT.regressionScope.m195Dossier === "LIVE";
      const base = r1.cpuLivePortfolioBaseline;
      recordGate(
        "R6",
        "Live M194 CELL -> CLUSTER -> GLOBAL determinism + 1-byte report tamper rejection + live M195 dossier",
        ok,
        "profiles=" + String(r1.multiscaleProfileCount) + " bit-exact CPU_LIVE baselines " + String(bitExactFamilies) +
          "/5 (" + String(base.verifiedOutcomes) + " outcomes / " + base.totalComputeCostCpuMs.toFixed(3) + " CPU ms = " +
          base.reconciledOutcomesPerSec.toFixed(6) + " outcomes/s); deterministic projection identical across runs=" +
          String(p1 === p2) + " sha=" + projSha.slice(0, 12) + "... matches snapshot=" +
          String(projSha === MULTISCALE_EVIDENCE_SNAPSHOT.multiscaleDifferentiation.deterministicModelProjectionSha256) +
          "; snapshot rows match live factors/bottlenecks=" + String(rowsMatch) + "; GLOBAL below CLUSTER " + String(globalBelow) +
          "/5; clean integrity=" + cleanIntegrity.code + "; scaling tamper=" + tamperScaling.code + "; 1-byte family tamper=" +
          tamperByte.code + "; annex from tampered=" + annexFromTampered + "; hardware checklist matches M194=" + String(hwMatch) +
          "; modeled factors " +
          r1.families.map((f) => f.workloadFamily + " " + f.differentiation.clusterOverCellModeledFactor.toFixed(2) + "/" + f.differentiation.globalOverCellModeledFactor.toFixed(2)).join(", ") +
          "; " + m195Note
      );
    }

    // R7
    {
      const card = readFileSync(join(ROOT, "src/components/MultiscaleVirtualChipEvidenceCard.tsx"), "utf8");
      const snapSrc = readFileSync(join(ROOT, "src/lib/first-vertical-ci-and-ui/snapshot.ts"), "utf8");
      const contractSrc = readFileSync(join(ROOT, "src/lib/first-vertical-ci-and-ui/contract.ts"), "utf8");
      const layout = readFileSync(join(ROOT, "src/app/layout.tsx"), "utf8");
      const drawers = card.split("<CalmDisclosure").length - 1;
      const defaultOpen = /defaultOpen/.test(card);
      const routes = ["/workbench/proof", "/workbench/acceptance"];
      const blocked = ["/", "/workbench/compute-proof", "/workbench", "/workbench/proof/", "/workbench/proof/x", "/pricing", "/workbench/acceptance/"];
      const routeOk =
        ALLOWED_MULTISCALE_EVIDENCE_ROUTES.join(",") === routes.join(",") &&
        routes.every((r) => isMultiscaleEvidenceRoute(r)) &&
        blocked.every((r) => !isMultiscaleEvidenceRoute(r)) &&
        !isMultiscaleEvidenceRoute(null);
      const banned = new RegExp("\\b" + ["la", "yer"].join("") + "\\b|" + ["diag", "nos"].join(""), "i");
      const cardOk =
        card.includes('"use client"') &&
        card.includes("usePathname") &&
        card.includes("if (!isMultiscaleEvidenceRoute(pathname)) return null;") &&
        card.includes('from "@/components/ui/CalmDisclosure"') &&
        drawers === 3 &&
        !defaultOpen &&
        card.includes("Multiscale Differentiation (CELL → CLUSTER → GLOBAL, SIMULATION_ONLY)") &&
        card.includes("Cloud Persistence & Hardware Pathway Readiness (M193 + M194)") &&
        card.includes("Honest Substrate & Scope Boundaries") &&
        !/fetch\(|useEffect|localStorage/.test(card) &&
        !banned.test(card);
      const snapOk =
        multiscaleEvidenceSnapshotIntegrityOk() &&
        MULTISCALE_EVIDENCE_SNAPSHOT.contract === FIRST_VERTICAL_CI_AND_UI_CONTRACT &&
        !/^import[^;]*node:|^import[^;]*runner/m.test(snapSrc + contractSrc) &&
        snapSrc.includes("Controlled internal CPU_LIVE baselines");
      const tamperedSnap = { ...MULTISCALE_EVIDENCE_SNAPSHOT, externalActionsExecuted: 0 as const, boundaryStrip: BOUNDARY_STRIP };
      const { snapshotSha256, ...payload } = tamperedSnap;
      const tamperedPayload = { ...payload, coreValueMetric: "Verified useful outcomes / Total compute cost" as const, externalActionsExecuted: 0 as const };
      const snapTamperRejected = digestOf({ ...tamperedPayload, externalActionsExecuted: 1 }) !== snapshotSha256;
      const mountOk =
        layout.split("<MultiscaleVirtualChipEvidenceCard />").length === 2 &&
        layout.split('import { MultiscaleVirtualChipEvidenceCard } from "@/components/MultiscaleVirtualChipEvidenceCard";').length === 2 &&
        layout.split("<FirstVerticalEvidenceCard />").length === 2;
      const ok = routeOk && cardOk && snapOk && snapTamperRejected && mountOk;
      recordGate(
        "R7",
        "Snapshot seal integrity & MultiscaleVirtualChipEvidenceCard route-gating / 3 closed drawers / banned terms",
        ok,
        "routes=" + ALLOWED_MULTISCALE_EVIDENCE_ROUTES.join(",") + " blocked=" + blocked.filter((r) => !isMultiscaleEvidenceRoute(r)).length + "/" +
          String(blocked.length) + " routeOk=" + String(routeOk) + " drawers=" + String(drawers) + " defaultOpen=" + String(defaultOpen) +
          " cardOk=" + String(cardOk) + " snapshotSealOk=" + String(snapOk) + " snapshotTamperRejected=" + String(snapTamperRejected) +
          " mountedOnce=" + String(mountOk) + " snapshotSha256=" + MULTISCALE_EVIDENCE_SNAPSHOT.snapshotSha256
      );
    }

    // R8
    {
      const missing = M196_FILES.filter((f) => !existsSync(join(ROOT, f)));
      const banned = new RegExp("\\b" + ["la", "yer"].join("") + "\\b|" + ["diag", "nos"].join(""), "i");
      const anyPat = new RegExp(":\\s*" + ["an", "y"].join("") + "\\b|\\bas\\s+" + ["an", "y"].join("") + "\\b|<\\s*" + ["an", "y"].join("") + "\\s*>");
      const bannedHits: string[] = [];
      const anyHits: string[] = [];
      const files = [...M196_FILES, "src/app/layout.tsx"];
      for (const rel of files) {
        if (!existsSync(join(ROOT, rel))) continue;
        readFileSync(join(ROOT, rel), "utf8").split("\n").forEach((line, idx) => {
          if (banned.test(line)) bannedHits.push(rel + ":" + String(idx + 1));
          if (/\.tsx?$/.test(rel) && anyPat.test(line)) anyHits.push(rel + ":" + String(idx + 1));
        });
      }
      const regressionMode = isMilestoneRegressionMode();
      let changed: string[] = [];
      let deletions = 0;
      let gitError = "";
      if (!regressionMode) {
        try {
          changed = changedFiles();
          for (const line of execFileSync("git", ["diff", "--numstat", "origin/main"], { cwd: ROOT, encoding: "utf8" }).split("\n")) {
            const parts = line.split("\t");
            if (parts.length === 3 && parts[0] !== "-" && parts[2] !== "tsconfig.tsbuildinfo") deletions += Number(parts[1]);
          }
        } catch (err) {
          gitError = err instanceof Error ? err.message : String(err);
        }
      }
      const sealed = changed.filter((p) => SEALED_PREFIXES.some((prefix) => p === prefix || p.startsWith(prefix)));
      const unexpected = changed.filter((p) => !ALLOWED_CHANGED.has(p));
      const layout = readFileSync(join(ROOT, "src/app/layout.tsx"), "utf8");
      const layoutMountedOnce =
        layout.split("<MultiscaleVirtualChipEvidenceCard />").length === 2 &&
        layout.split('import { MultiscaleVirtualChipEvidenceCard } from "@/components/MultiscaleVirtualChipEvidenceCard";').length === 2;
      const doc = existsSync(join(ROOT, "docs/m196-first-vertical-ci-and-ui.md")) ? readFileSync(join(ROOT, "docs/m196-first-vertical-ci-and-ui.md"), "utf8") : "";
      const required = [
        "CPU_LIVE",
        "GPU/TPU NOT_AVAILABLE",
        "Virtual Silicon SIMULATION_ONLY",
        "4D-SCP STUB_ONLY",
        "Physical chip NOT_ESTABLISHED",
        "Acquisition gate LOCKED (0 of 5)",
        'Physical board remains "needs real board"',
      ];
      const st = MULTISCALE_EVIDENCE_SNAPSHOT.substrateStatus;
      const statusOk =
        st.liveCustomerExecutionSubstrate === "CPU_LIVE" &&
        st.gpuTpu === "NOT_AVAILABLE" &&
        st.virtualSilicon === "SIMULATION_ONLY" &&
        st.scp4d === "STUB_ONLY" &&
        st.physicalChip === "NOT_ESTABLISHED" &&
        st.acquisitionGate === "LOCKED (0 of 5)" &&
        st.physicalBoard === "needs real board";
      const docOk = required.every((t) => doc.includes(t));
      const claims = /\b(GPU|FPGA|ASIC|silicon) (speedup|acceleration|performance)\b|\bachieved savings\b|\bsavings of\b/i;
      const noClaims = files.every((f) => !existsSync(join(ROOT, f)) || !claims.test(readFileSync(join(ROOT, f), "utf8")));
      const metricOk = MULTISCALE_EVIDENCE_SNAPSHOT.coreValueMetric === "Verified useful outcomes / Total compute cost";
      const contentOk =
        missing.length === 0 &&
        bannedHits.length === 0 &&
        anyHits.length === 0 &&
        layoutMountedOnce &&
        statusOk &&
        docOk &&
        noClaims &&
        metricOk;
      const scopeOk = gitError === "" && sealed.length === 0 && unexpected.length === 0 && deletions === 0;
      const ok = contentOk && (regressionMode || scopeOk);
      recordGate(
        "R8",
        "Sealed-path (0 edits), banned-term (0), TS any (0), honest-scope self-check",
        ok,
        (regressionMode ? "regressionMode=1 prScope=skipped " : "") +
          "missing=" + String(missing.length) + " bannedHits=" + String(bannedHits.length) + (bannedHits.length ? " [" + bannedHits.join(",") + "]" : "") +
          " anyHits=" + String(anyHits.length) + (anyHits.length ? " [" + anyHits.join(",") + "]" : "") + " changed=" + String(changed.length) +
          " [" + changed.join(",") + "] sealedTouches=" + String(sealed.length) + " unexpected=" + String(unexpected.length) +
          " deletions=" + String(deletions) + " layoutMountedOnce=" + String(layoutMountedOnce) + " statusOk=" + String(statusOk) +
          " docOk=" + String(docOk) + " noUnsupportedClaims=" + String(noClaims) + (gitError ? " gitError=" + gitError : "") + " | " + BOUNDARY_STRIP
      );
    }
  } finally {
    rmSync(tmpRoot, { recursive: true, force: true });
  }

  const passed = gates.filter((g) => g.passed).length;
  console.log("M196 " + FIRST_VERTICAL_CI_AND_UI_CONTRACT + ": " + String(passed) + "/" + String(gates.length) + " PASS");
  if (passed !== gates.length || gates.length !== 8) process.exit(1);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
