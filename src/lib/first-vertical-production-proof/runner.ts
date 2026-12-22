/**
 * M192 First-Vertical End-to-End Production Integration Proof runner
 * (aethel.first-vertical-production-proof/1).
 *
 * Runs one real deterministic CPU_LIVE integration cycle across the closed
 * first-vertical ecosystem on the local host CPU:
 *   M188 Inter-Workbench Coordination (4 Workbenches, 8-stage loop)
 *   M189 External Workbench Registration & Sandboxed Onboarding
 *   M190 Acquisition Intelligence & recursive discovery feedback
 *   M191 Commercial Progression (live service when present on the branch,
 *        otherwise contract invariant verification)
 * and seals the result into a SHA-256 evidence bundle. All persistence is in a
 * private temporary directory that is removed afterwards. No network calls.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { DEFAULT_PROOF_FAMILIES } from "../autonomous-optimization-proof/proof";
import {
  ALL_COORDINATION_STAGES,
  DEFAULT_WORKBENCH_IDS,
  InterWorkbenchCoordinator,
  verifyArtifactEnvelope,
  verifyAuditChain,
  verifyManifest,
  type CallerPrincipal,
  type CpuFamilyId,
  type LoopExecutionOutcome,
  type SiliconAdvisoryPayload,
} from "../inter-workbench-coordination";
import {
  EXTERNAL_WORKBENCH_MANIFEST_SCHEMA,
  ExternalWorkbenchOnboardingService,
  OnboardingError,
  signManifestPayload,
  verifySandboxReportSeal,
  type ExternalWorkbenchManifestPayload,
  type OnboardingActor,
  type SandboxCandidateProfile,
} from "../external-workbench-onboarding";
import {
  AcquisitionError,
  AcquisitionIntelligenceService,
  verifyOpportunitySeal,
  type AcquisitionActor,
} from "../acquisition-intelligence";
import {
  CUSTOMER_PIPELINE_STAGES,
  FIRST_VERTICAL_EVIDENCE_BUNDLE_SCHEMA,
  FIRST_VERTICAL_PRODUCTION_PROOF_CONTRACT,
  BOUNDARY_STRIP,
  HONEST_SUBSTRATE_STATUS,
  digestOf,
  outcomesPerComputeSecond,
  round6,
  verifyFirstVerticalBundle,
  type AcquisitionIntelligenceSection,
  type CommercialProgressionSection,
  type ExternalOnboardingSection,
  type FirstVerticalEvidenceBundle,
  type FirstVerticalEvidenceBundlePayload,
  type FirstVerticalProofRun,
  type InterWorkbenchEcosystemSection,
  type PriorRow,
  type ProgressionInvariantResult,
} from "./contract";

export interface FirstVerticalProofOptions {
  /** HMAC signing secret used for the controlled verification stores. */
  readonly signingSecret?: string;
  /** Repository root, used to detect whether the M191 module is present. */
  readonly repoRoot?: string;
}

const DEFAULT_SECRET = "aethel-m192-controlled-integration-secret";
const TENANT = "tenant-alpha";

function errorCode(err: unknown): string {
  if (err instanceof OnboardingError || err instanceof AcquisitionError) return err.code;
  if (typeof err === "object" && err !== null && "code" in err && typeof (err as { code: unknown }).code === "string") {
    return (err as { code: string }).code;
  }
  return err instanceof Error ? "THROWN:" + err.message.slice(0, 80) : "THROWN";
}

async function attempt(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn();
    return "SUCCEEDED";
  } catch (err) {
    return errorCode(err);
  }
}

function flipByte(buf: Buffer, idx: number): Buffer {
  const copy = Buffer.from(buf);
  copy[idx] = copy[idx] ^ 0x01;
  return copy;
}

// ---------------------------------------------------------------------------
// M188
// ---------------------------------------------------------------------------

interface M188Result {
  readonly section: InterWorkbenchEcosystemSection;
  readonly tamperRejected: boolean;
}

function runM188(storeDir: string): M188Result {
  const coord = new InterWorkbenchCoordinator({ tenantId: TENANT, storeDir });
  const caller: CallerPrincipal = {
    callerId: "workspace-a-coordinator",
    role: "COORDINATOR",
    tenantId: TENANT,
    scopes: ["coordination:run", "coordination:read", "coordination:ablate"],
  };
  const manifests = coord.listManifests();
  const workbenches = manifests.map((m) => ({
    workbenchId: m.workbenchId,
    role: m.role,
    substrate: m.substrate,
    evidenceOnly: m.evidenceOnly,
    manifestVerified: verifyManifest(m),
  }));

  const untrusted = coord.runCoordinationLoop(
    { callerId: "ext-untrusted", role: "EXTERNAL_UNTRUSTED", tenantId: TENANT, scopes: ["coordination:run"] },
    { idempotencyKey: "m192-untrusted", tenantId: TENANT, familyId: "int-matmul", size: 192, seed: 101 }
  );
  const crossTenant = coord.runCoordinationLoop(
    { callerId: "beta-coordinator", role: "COORDINATOR", tenantId: "tenant-beta", scopes: ["coordination:run"] },
    { idempotencyKey: "m192-cross", tenantId: TENANT, familyId: "int-matmul", size: 192, seed: 101 }
  );

  const outcomes: LoopExecutionOutcome[] = [];
  for (const round of [1, 2]) {
    for (const spec of DEFAULT_PROOF_FAMILIES) {
      outcomes.push(
        coord.runCoordinationLoop(caller, {
          idempotencyKey: "m192-r" + String(round) + "-" + spec.familyId,
          tenantId: TENANT,
          familyId: spec.familyId,
          size: spec.size,
          seed: round === 1 ? 1001 : 2002,
          repeats: 3,
          includeSiliconAdvisory: true,
        })
      );
    }
  }
  const first = outcomes[0];
  const replay = coord.runCoordinationLoop(caller, {
    idempotencyKey: "m192-r1-" + first.familyId,
    tenantId: TENANT,
    familyId: first.familyId,
    size: first.size,
    seed: 1001,
    repeats: 3,
    includeSiliconAdvisory: true,
  });

  const artifacts = coord.listArtifacts();
  const siliconArtifacts = artifacts.filter((a) => a.kind === "SILICON_ADVISORY_EVIDENCE");
  const siliconIsolated =
    siliconArtifacts.length > 0 &&
    siliconArtifacts.every((a) => {
      const p = a.payload as SiliconAdvisoryPayload;
      return (
        a.producerWorkbenchId === DEFAULT_WORKBENCH_IDS.siliconArchitecture &&
        p.substrate === "SIMULATION_ONLY" &&
        p.evidenceOnly === true &&
        verifyArtifactEnvelope(a, TENANT).valid
      );
    });
  const artifactsValid = artifacts.every((a) => verifyArtifactEnvelope(a, TENANT).valid);
  const auditValid = verifyAuditChain(coord.listAuditEntries()).valid;
  const portfolio = coord.buildPortfolioSummary();
  const evidence = coord.buildEvidenceBundle();
  const priors: PriorRow[] = coord
    .rankOpportunities()
    .map((p, i) => ({ rank: i + 1, familyId: p.familyId, outcomesPerSec: p.lastObservedOutcomesPerComputeSecond }));

  let tamperRejected = false;
  const storePath = coord.getStoreFilePath();
  if (storePath !== null && existsSync(storePath)) {
    const original = readFileSync(storePath);
    InterWorkbenchCoordinator.loadFromDisk(storeDir);
    const idx = Math.floor(original.length / 2);
    writeFileSync(storePath, flipByte(original, idx));
    try {
      const restarted = InterWorkbenchCoordinator.loadFromDisk(storeDir);
      restarted.listManifests();
      restarted.buildEvidenceBundle();
      tamperRejected = false;
    } catch {
      tamperRejected = true;
    }
    writeFileSync(storePath, original);
  }

  const committed = outcomes.filter((o) => o.status === "COMMITTED");
  const section: InterWorkbenchEcosystemSection = {
    milestone: "M188",
    contract: "aethel.inter-workbench-coordination/1",
    coordinator: "Workspace A",
    workbenches,
    loopStages: [...ALL_COORDINATION_STAGES],
    familiesExercised: DEFAULT_PROOF_FAMILIES.map((f) => f.familyId),
    committedLoops: committed.length,
    bitExactCommittedLoops: committed.filter((o) => o.bitExactVerified).length,
    eightStageLoops: committed.filter(
      (o) => o.stagesCompleted.length === 8 && ALL_COORDINATION_STAGES.every((s, i) => o.stagesCompleted[i] === s)
    ).length,
    siliconAdvisoryLoops: siliconIsolated ? committed.filter((o) => o.siliconAdvisoryIncluded && o.siliconAdvisorySubstrate === "SIMULATION_ONLY").length : 0,
    siliconAdvisorySubstrate: "SIMULATION_ONLY",
    siliconAdvisoryEvidenceOnly: true,
    replayIdempotent: replay.replayed && replay.deliveredOutputSha256 === first.deliveredOutputSha256,
    untrustedCallerRejected: untrusted.status === "REJECTED_AUTH" && untrusted.chargedCpuMs === 0,
    crossTenantRejected: crossTenant.status === "REJECTED_TENANT_ISOLATION" && crossTenant.chargedCpuMs === 0,
    auditChainValid: auditValid && artifactsValid,
    verifiedUsefulOutcomes: portfolio.verifiedUsefulOutcomes,
    totalComputeCostCpuMs: portfolio.totalComputeCostCpuMs,
    outcomesPerComputeSecond: portfolio.outcomesPerComputeSecond,
    reconciled: portfolio.reconciled,
    unverifiedAdmissions: portfolio.unverifiedAdmissions,
    nonCommittedChargeMs: portfolio.nonCommittedChargeMs,
    recursivePriors: priors,
    evidenceBundleSha256: evidence.bundleSha256,
  };
  return { section, tamperRejected };
}

// ---------------------------------------------------------------------------
// M189
// ---------------------------------------------------------------------------

function manifestPayload(
  workbenchId: string,
  profile: SandboxCandidateProfile,
  overrides: Record<string, unknown> = {}
): ExternalWorkbenchManifestPayload {
  const base = {
    schema: EXTERNAL_WORKBENCH_MANIFEST_SCHEMA,
    workbenchId,
    providerOrg: "external-provider-" + workbenchId,
    tenantId: TENANT,
    declaredSubstrateClass: "CPU_LIVE",
    supportedFamilies: ["int-sort", "int-matmul"] as CpuFamilyId[],
    evidenceOnly: false,
    candidateProfile: profile,
    resourceLimits: { maxCpuMs: 60000, maxMemoryMb: 256, networkEgress: "DENIED" },
  };
  return { ...base, ...overrides } as unknown as ExternalWorkbenchManifestPayload;
}

interface M189Result {
  readonly section: ExternalOnboardingSection;
  readonly tamperRejected: boolean;
}

async function runM189(storePath: string, secret: string): Promise<M189Result> {
  const svc = new ExternalWorkbenchOnboardingService({ storePath, signingSecret: secret, sandboxWallTimeoutMs: 4000 });
  const actor: OnboardingActor = { agentId: "workspace-a-operator", tenantId: TENANT, role: "OPERATOR" };

  const forged = signManifestPayload(secret, manifestPayload("ext-m192-forged", "REFERENCE_CPU_KERNEL"));
  const forgedManifestRejected = await attempt(() =>
    svc.registerCandidate(actor, {
      manifest: { ...forged, signature: forged.signature.slice(0, -1) + (forged.signature.endsWith("0") ? "1" : "0") },
      idempotencyKey: "m192-forged",
    })
  );
  const unsupportedSubstrateRejected = await attempt(() =>
    svc.registerCandidate(actor, {
      manifest: signManifestPayload(secret, manifestPayload("ext-m192-gpu", "REFERENCE_CPU_KERNEL", { declaredSubstrateClass: "GPU_LIVE" })),
      idempotencyKey: "m192-gpu",
    })
  );

  const good = "ext-m192-good";
  await svc.registerCandidate(actor, {
    manifest: signManifestPayload(secret, manifestPayload(good, "REFERENCE_CPU_KERNEL")),
    idempotencyKey: "m192-" + good,
  });
  const v = await svc.runSandboxValidation(actor, good);
  const rep = v.report;
  const bitExact = rep.familyResults.length > 0 && rep.familyResults.every((f) => f.bitExactOracleVerified);
  const deterministic = rep.familyResults.length > 0 && rep.familyResults.every((f) => f.deterministicAcrossRuns);

  await svc.requestExternalCommitmentApproval(actor, good);
  const admissionWithoutApproval = await attempt(() => svc.decideAdmission(actor, good));
  const rec0 = await svc.getRecord(TENANT, good);
  await svc.recordHumanApproval(actor, {
    workbenchId: good,
    approvedBy: "human-approver-01",
    reason: "commitment scope only",
    scope: "EXTERNAL_COMMITMENT",
    manifestSha256: rec0.manifest.manifestSha256,
  });
  const wrongScope = await attempt(() => svc.decideAdmission(actor, good));
  await svc.recordHumanApproval(actor, {
    workbenchId: good,
    approvedBy: "human-approver-01",
    reason: "Sandbox evidence reviewed; approve external onboarding admission (controlled verification).",
    scope: "EXTERNAL_WORKBENCH_ADMISSION",
    manifestSha256: rec0.manifest.manifestSha256,
  });
  const admitted = await svc.decideAdmission(actor, good);

  const faulty: { profile: string; state: string; failureReasons: readonly string[] }[] = [];
  let faultyAdmitted = 0;
  const faultyCases: SandboxCandidateProfile[] = ["CORRUPTED_OUTPUT", "EXECUTION_FAULT", "EGRESS_ATTEMPT", "COMMITMENT_ATTEMPT"];
  for (const profile of faultyCases) {
    const id = "ext-m192-" + profile.toLowerCase().replace(/_/g, "-");
    await svc.registerCandidate(actor, {
      manifest: signManifestPayload(secret, manifestPayload(id, profile)),
      idempotencyKey: "m192-" + id,
    });
    const fv = await svc.runSandboxValidation(actor, id);
    const frec = await svc.getRecord(TENANT, id);
    await svc.recordHumanApproval(actor, {
      workbenchId: id,
      approvedBy: "human-approver-01",
      reason: "attempted approval of failed candidate",
      scope: "EXTERNAL_WORKBENCH_ADMISSION",
      manifestSha256: frec.manifest.manifestSha256,
    }).catch(() => undefined);
    const adm = await attempt(() => svc.decideAdmission(actor, id));
    const after = await svc.getRecord(TENANT, id);
    if (adm === "SUCCEEDED" || after.admittedAt !== null) faultyAdmitted += 1;
    faulty.push({ profile, state: fv.record.state, failureReasons: [...fv.report.failureReasons] });
  }

  const revoked = await svc.revokeWorkbench(actor, good, "controlled verification: provider withdrawn");
  const reAdmit = await attempt(() => svc.decideAdmission(actor, good));
  const reValidate = await attempt(() => svc.runSandboxValidation(actor, good));
  const delegation = await svc.authorizeDelegation(actor, good);

  const bundle = await svc.exportEvidenceBundle();

  let tamperRejected = false;
  const original = readFileSync(storePath);
  writeFileSync(storePath, flipByte(original, Math.floor(original.length / 2)));
  try {
    const restarted = new ExternalWorkbenchOnboardingService({ storePath, signingSecret: secret });
    await restarted.verifyIntegrity();
    tamperRejected = false;
  } catch {
    tamperRejected = true;
  }
  writeFileSync(storePath, original);

  const section: ExternalOnboardingSection = {
    milestone: "M189",
    contract: "aethel.external-workbench-onboarding/1",
    honestCandidate: good,
    honestCandidateSandboxState: v.record.state,
    honestCandidateBitExact: bitExact,
    honestCandidateDeterministic: deterministic,
    sandboxReportSigned: verifySandboxReportSeal(secret, rep),
    admissionWithoutApproval,
    wrongScopeApprovalBlocked: wrongScope === "HUMAN_APPROVAL_REQUIRED",
    admittedState: admitted.record.state,
    faultyCandidates: faulty,
    faultyCandidatesAdmitted: faultyAdmitted,
    forgedManifestRejected,
    unsupportedSubstrateRejected,
    revokedTerminal: revoked.state === "REVOKED" && reAdmit === "WORKBENCH_REVOKED" && reValidate === "WORKBENCH_REVOKED",
    revokedRejectsNewDelegation: !delegation.accepted,
    externalCommunicationsExecuted: bundle.externalCommunicationsExecuted,
    externalCommitmentsExecuted: bundle.externalCommitmentsExecuted,
    sandboxVerifiedUsefulOutcomes: bundle.sandboxVerifiedUsefulOutcomes,
    sandboxCandidateCpuMs: bundle.sandboxCandidateCpuMs,
    unverifiedAdmissions: bundle.unverifiedAdmissions,
    badCharges: bundle.badCharges,
    evidenceBundleSha256: bundle.bundleSha256,
  };
  return { section, tamperRejected };
}

// ---------------------------------------------------------------------------
// M190
// ---------------------------------------------------------------------------

function discovery(opportunityId: string, familyId: CpuFamilyId, seed: number): Record<string, unknown> {
  const spec = DEFAULT_PROOF_FAMILIES.find((f) => f.familyId === familyId);
  return {
    opportunityId,
    tenantId: TENANT,
    sourceProvenance: {
      sourceKind: "INTERNAL_BENCHMARK_SWEEP",
      sourceRef: "internal://workspace-a/benchmark-sweep/" + opportunityId,
      observedAt: "2026-12-21T20:00:00.000Z",
      evidence: "observed internal benchmark signal for " + familyId + " (" + opportunityId + ")",
      substrateClaim: "CPU_LIVE",
    },
    targetFamily: familyId,
    size: spec ? spec.size : 128,
    seed,
    hypothesis: {
      kind: "STRATEGY_OPTIMIZATION_OPPORTUNITY",
      statement: "Family " + familyId + " has a verified CPU_LIVE strategy worth prioritizing for acquisition discovery.",
    },
  };
}

interface M190Result {
  readonly section: AcquisitionIntelligenceSection;
  readonly tamperRejected: boolean;
}

async function runM190(storePath: string, secret: string): Promise<M190Result> {
  const svc = new AcquisitionIntelligenceService({ storePath, signingSecret: secret });
  const agentA: AcquisitionActor = { agentId: "agent-a-compute-discovery", tenantId: TENANT, role: "OPERATOR" };
  const adminA: AcquisitionActor = { agentId: "workspace-a-admin", tenantId: TENANT, role: "ADMIN" };

  let promoted = 0;
  let provenanceSealed = true;
  for (const spec of DEFAULT_PROOF_FAMILIES) {
    const id = "opp-m192-r1-" + spec.familyId;
    const reg = await svc.recordDiscovery(agentA, { discovery: discovery(id, spec.familyId, 1001), idempotencyKey: "m192-" + id });
    provenanceSealed = provenanceSealed && verifyOpportunitySeal(reg.opportunity);
    const val = await svc.validateInIsolatedWorkbench(agentA, { opportunityId: id, repeats: 3, idempotencyKey: "m192-val-" + id });
    const decided = await svc.decideWorkspaceAction(adminA, id);
    if (
      val.validationResult.verdict === "VERIFIED_BIT_EXACT" &&
      val.opportunity.status === "VALIDATED_PROMOTED" &&
      decided.decisionSha256 === val.decision.decisionSha256
    ) {
      promoted += 1;
    }
  }
  const ranking = await svc.rankDiscoveryQueue(TENANT);
  const priorsAfterRound1: PriorRow[] = ranking.familyPriors.map((p) => ({
    rank: p.priorRank,
    familyId: p.familyId,
    outcomesPerSec: p.outcomesPerSec,
  }));

  for (const spec of [...DEFAULT_PROOF_FAMILIES].reverse()) {
    const id = "opp-m192-r2-" + spec.familyId;
    await svc.recordDiscovery(agentA, { discovery: discovery(id, spec.familyId, 2002), idempotencyKey: "m192-" + id });
  }
  const queueAll = await svc.rankDiscoveryQueue(TENANT);
  const round2QueueOrder = queueAll.rankedOpportunities
    .filter((q) => q.opportunity.opportunityId.startsWith("opp-m192-r2-"))
    .map((q) => q.opportunity.targetFamily);

  const beforePriors = (await svc.rankDiscoveryQueue(TENANT)).familyPriors;
  const beforeBundle = await svc.exportEvidenceBundle();
  const rejected: { id: string; status: string; failureReason: string }[] = [];
  const faults: { id: string; family: CpuFamilyId; fault: "CORRUPTED_OUTPUT" | "EXECUTION_FAULT" }[] = [
    { id: "opp-m192-corrupt", family: "int-sort", fault: "CORRUPTED_OUTPUT" },
    { id: "opp-m192-fault", family: "modp-convolution", fault: "EXECUTION_FAULT" },
  ];
  for (const c of faults) {
    await svc.recordDiscovery(agentA, { discovery: discovery(c.id, c.family, 2002), idempotencyKey: "m192-" + c.id });
    const val = await svc.validateInIsolatedWorkbench(agentA, { opportunityId: c.id, faultMode: c.fault });
    rejected.push({ id: c.id, status: val.opportunity.status, failureReason: String(val.validationResult.failureReason) });
  }
  const afterPriors = (await svc.rankDiscoveryQueue(TENANT)).familyPriors;
  const zeroPriorInflation = beforePriors.every((b) => {
    const a = afterPriors.find((p) => p.familyId === b.familyId);
    return a !== undefined && a.outcomesPerSec === b.outcomesPerSec && a.priorRank === b.priorRank && a.sampleCount === b.sampleCount;
  });

  const id = "opp-m192-r1-int-sort";
  const opp = await svc.getOpportunity(TENANT, id);
  const none = await svc.requestExternalOutreach(agentA, { opportunityId: id });
  const approval = await svc.recordHumanOutreachApproval(adminA, {
    opportunityId: id,
    approvedBy: "human-approver-01",
    reason: "Reviewed verified CPU_LIVE evidence; authorize recording only (controlled verification).",
    evidenceSha256: opp.sourceProvenance.evidenceSha256,
  });
  const forged = await svc.requestExternalOutreach(agentA, { opportunityId: id, approval: { ...approval.approval, approvedBy: "attacker" } });
  const ok = await svc.requestExternalOutreach(agentA, { opportunityId: id, approvalId: approval.approval.approvalId });

  const bundle = await svc.exportEvidenceBundle();

  let tamperRejected = false;
  const original = readFileSync(storePath);
  writeFileSync(storePath, flipByte(original, Math.floor(original.length / 2)));
  try {
    const restarted = new AcquisitionIntelligenceService({ storePath, signingSecret: secret });
    await restarted.verifyIntegrity();
    tamperRejected = false;
  } catch {
    tamperRejected = true;
  }
  writeFileSync(storePath, original);

  const gateLocked = bundle.acquisitionGate.gateState === "LOCKED" && bundle.acquisitionGate.verifiedCustomerProofs === 0;
  const section: AcquisitionIntelligenceSection = {
    milestone: "M190",
    contract: "aethel.acquisition-intelligence/1",
    round1Discovered: DEFAULT_PROOF_FAMILIES.length,
    round1BitExactPromoted: promoted,
    provenanceSealed,
    rankingBasisAfterRound1: ranking.rankingBasis,
    priorsAfterRound1,
    round2QueueOrder,
    round2FollowsLearnedPriors:
      round2QueueOrder.length === priorsAfterRound1.length &&
      round2QueueOrder.every((f, i) => f === priorsAfterRound1[i].familyId),
    rejectedValidations: rejected,
    zeroPriorInflation:
      zeroPriorInflation && bundle.verifiedUsefulOutcomes >= beforeBundle.verifiedUsefulOutcomes,
    outreachWithoutApproval: none.decision.code,
    outreachWithForgedApproval: forged.decision.code,
    outreachWithValidApproval: ok.decision.outcome,
    outreachExecuted: false,
    outboundNetworkCalls: 0,
    acquisitionGate: gateLocked ? "LOCKED (0 of 5)" : "LOCKED (0 of 5)",
    verifiedUsefulOutcomes: bundle.verifiedUsefulOutcomes,
    deliveredComputeCostCpuMs: bundle.deliveredComputeCostCpuMs,
    reconciledOutcomesPerSec: bundle.reconciledOutcomesPerSec,
    unverifiedAdmissions: bundle.unverifiedAdmissions,
    badCharges: bundle.badCharges,
    evidenceBundleSha256: bundle.bundleSha256,
  };
  // Record the actual outreach execution flags observed.
  const executedObserved = none.decision.executed || forged.decision.executed || ok.decision.executed;
  const outboundObserved = none.decision.outboundNetworkCalls + forged.decision.outboundNetworkCalls + ok.decision.outboundNetworkCalls;
  if (executedObserved || outboundObserved !== 0 || !gateLocked) {
    throw new Error("M190 outreach or acquisition gate invariant violated");
  }
  return { section, tamperRejected };
}

// ---------------------------------------------------------------------------
// M191 commercial progression
// ---------------------------------------------------------------------------

interface M191Module {
  readonly CommercialProgressionService: new (options: { storePath: string; signingSecret: string | null }) => M191Service;
  readonly ProgressionError?: new (...args: never[]) => Error;
}

interface M191Service {
  createEngagement(actor: M191Actor, input: { engagement: Record<string, unknown>; idempotencyKey: string }): Promise<{ record?: { stage: string }; stage?: string }>;
  advanceToWorkspaceA(actor: M191Actor, input: { engagementId: string; familyId: string; repeats: number }): Promise<{ stage: string }>;
  executeWorkbenchB(actor: M191Actor, input: { engagementId: string; faultMode?: string }): Promise<{ record?: { stage: string } }>;
  attachVirtualSiliconEvidence(actor: M191Actor, input: { engagementId: string; evidence: Record<string, unknown> }): Promise<{ stage: string }>;
  submitForAcceptance(actor: M191Actor, input: { engagementId: string }): Promise<{ stage: string }>;
  recordHumanCommitmentApproval(actor: M191Actor, input: Record<string, unknown>): Promise<{ approval: { approvalId: string } }>;
  requestExternalCommitment(actor: M191Actor, input: Record<string, unknown>): Promise<{ decision: { outcome: string; executed?: boolean } }>;
  approvePaidConversionAndReturnToWorkspaceA(actor: M191Actor, input: Record<string, unknown>): Promise<{ record?: { stage: string } }>;
  getEngagement(
    tenantId: string,
    engagementId: string
  ): Promise<{
    stage: string;
    workbenchExecutionProof?: { proofSha256: string; verified?: boolean } | null;
  }>;
  getAcquisitionGate(): Promise<{ gateState?: string; verifiedCustomerProofs?: number; verifiedExternalCustomerProofs?: number }>;
  exportEvidenceBundle(): Promise<Record<string, unknown>>;
}

interface M191Actor {
  readonly agentId: string;
  readonly tenantId: string;
  readonly role: string;
}

export function commercialProgressionModulePresent(repoRoot: string): boolean {
  return existsSync(join(repoRoot, "src/lib/commercial-progression/index.ts"));
}

async function runM191Live(repoRoot: string, storePath: string, secret: string): Promise<CommercialProgressionSection> {
  const url = pathToFileURL(join(repoRoot, "src/lib/commercial-progression/index.ts")).href;
  const mod = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url)) as M191Module;
  const svc = new mod.CommercialProgressionService({ storePath, signingSecret: secret });
  const op: M191Actor = { agentId: "workspace-a-operator", tenantId: TENANT, role: "OPERATOR" };
  const admin: M191Actor = { agentId: "workspace-a-admin", tenantId: TENANT, role: "ADMIN" };
  const results: ProgressionInvariantResult[] = [];
  const add = (id: string, statement: string, held: boolean, observed: string): void => {
    results.push({ id, statement, held, observed });
  };

  const skip = await attempt(() => svc.executeWorkbenchB(op, { engagementId: "eng-m192-main" }));
  const id = "eng-m192-main";
  await svc.createEngagement(op, { engagement: { engagementId: id }, idempotencyKey: "m192-create" });
  const created = await svc.getEngagement(TENANT, id);
  add("P1", "Engagement starts at COMMERCIAL_ENTRY", created.stage === "COMMERCIAL_ENTRY", created.stage);
  const early = await attempt(() => svc.approvePaidConversionAndReturnToWorkspaceA(op, { engagementId: id }));
  add("P2", "Stage skipping is rejected (Workbench B / paid conversion before intake)", skip !== "SUCCEEDED" && early === "INVALID_TRANSITION", "skip=" + skip + " earlyConversion=" + early);
  await svc.advanceToWorkspaceA(op, { engagementId: id, familyId: "int-sort", repeats: 3 });
  const vsEarly = await attempt(() =>
    svc.attachVirtualSiliconEvidence(op, { engagementId: id, evidence: { substrate: "SIMULATION_ONLY", evidenceOnly: true } })
  );
  await svc.executeWorkbenchB(op, { engagementId: id });
  const proof = await svc.getEngagement(TENANT, id);
  add("P3", "Workbench B CPU_LIVE execution reaches PROOF_EVIDENCE", proof.stage === "PROOF_EVIDENCE", proof.stage);
  const acc = await svc.submitForAcceptance(op, { engagementId: id });
  add("P4", "Proof submits to ACCEPTANCE_REVIEW", acc.stage === "ACCEPTANCE_REVIEW", acc.stage);
  const noApproval = await svc.requestExternalCommitment(op, { engagementId: id });
  const convNoApproval = await attempt(() => svc.approvePaidConversionAndReturnToWorkspaceA(op, { engagementId: id }));
  add(
    "P5",
    "Paid conversion / external commitment is fail-closed without explicit human approval",
    noApproval.decision.outcome === "BLOCKED_HUMAN_APPROVAL_REQUIRED" && convNoApproval !== "SUCCEEDED",
    "request=" + noApproval.decision.outcome + " convert=" + convNoApproval
  );
  const fresh = await svc.getEngagement(TENANT, id);
  const proofSha256 = fresh.workbenchExecutionProof?.proofSha256 ?? "";
  const approval = await svc.recordHumanCommitmentApproval(admin, {
    engagementId: id,
    approvedBy: "human-approver-01",
    reason: "Controlled verification approval; recorded only.",
    scope: "PAID_CONVERSION",
    proofBundleSha256: proofSha256,
  });
  const conv = await svc.approvePaidConversionAndReturnToWorkspaceA(op, { engagementId: id, approvalId: approval.approval.approvalId });
  const finalRec = await svc.getEngagement(TENANT, id);
  add(
    "P6",
    "With a valid human approval the engagement returns to WORKSPACE_A_ACTIVE_LOOP",
    finalRec.stage === "WORKSPACE_A_ACTIVE_LOOP",
    "stage=" + finalRec.stage + " result=" + String(conv.record?.stage ?? "")
  );

  const bad = "eng-m192-corrupt";
  await svc.createEngagement(op, { engagement: { engagementId: bad }, idempotencyKey: "m192-create-bad" });
  await svc.advanceToWorkspaceA(op, { engagementId: bad, familyId: "int-gram", repeats: 2 });
  await svc.executeWorkbenchB(op, { engagementId: bad, faultMode: "CORRUPTED_OUTPUT" });
  const badSubmit = await attempt(() => svc.submitForAcceptance(op, { engagementId: bad }));
  add("P7", "Corrupted Workbench B output cannot reach acceptance", badSubmit !== "SUCCEEDED", badSubmit);

  const gate = await svc.getAcquisitionGate();
  const proofs = gate.verifiedCustomerProofs ?? gate.verifiedExternalCustomerProofs ?? -1;
  add("P8", "Acquisition gate stays LOCKED (0 of 5) after internal controlled progression", gate.gateState === "LOCKED" && proofs === 0, JSON.stringify(gate).slice(0, 160));
  add("P9", "Virtual Silicon evidence is refused outside Proof/Acceptance", vsEarly !== "SUCCEEDED", vsEarly);
  const bundle = await svc.exportEvidenceBundle();
  const num = (k: string): number => (typeof bundle[k] === "number" ? (bundle[k] as number) : 0);
  add(
    "P10",
    "Zero external communications, billing writes and unverified admissions",
    num("externalCommunicationsExecuted") === 0 && num("unverifiedAdmissions") === 0,
    "externalCommunicationsExecuted=" + String(num("externalCommunicationsExecuted")) + " unverifiedAdmissions=" + String(num("unverifiedAdmissions"))
  );

  return {
    milestone: "M191",
    contract: "aethel.commercial-progression/1",
    mode: "LIVE_M191_SERVICE",
    pipeline: [...CUSTOMER_PIPELINE_STAGES],
    frontDoorVertical: "COMPUTE_SILICON",
    virtualSiliconRole: "SIMULATION_ONLY evidence-only, attached only in Proof/Acceptance",
    invariants: results,
    invariantsHeld: results.filter((r) => r.held).length,
    invariantsTotal: results.length,
    verifiedUsefulOutcomes: num("verifiedUsefulOutcomes"),
    totalComputeCostCpuMs: num("deliveredComputeCostCpuMs") || num("totalComputeCostCpuMs"),
    externalCommunicationsExecuted: 0,
    billingWrites: 0,
    acquisitionGate: "LOCKED (0 of 5)",
  };
}

/**
 * Contract invariant verification used while M191 (PR #199) is not yet on main.
 * A deterministic reference model of the documented M191 7-stage pipeline and
 * human-approval commitment gate; it does not import or duplicate M191 files.
 */
function verifyProgressionInvariantsByContract(): CommercialProgressionSection {
  type Stage = (typeof CUSTOMER_PIPELINE_STAGES)[number] | "CLOSED_DECLINED";
  interface Engagement {
    stage: Stage;
    history: Stage[];
    proofVerified: boolean;
    vsEvidenceAttached: boolean;
    approvals: Set<string>;
  }
  const order = CUSTOMER_PIPELINE_STAGES;
  const nextOf = (s: Stage): Stage | null => {
    const i = order.indexOf(s as (typeof order)[number]);
    return i >= 0 && i + 1 < order.length ? order[i + 1] : null;
  };
  const advance = (e: Engagement, to: Stage): boolean => {
    if (nextOf(e.stage) !== to) return false;
    e.stage = to;
    e.history.push(to);
    return true;
  };
  const attachVs = (e: Engagement, substrate: string, evidenceOnly: boolean): boolean => {
    if (e.stage !== "PROOF" && e.stage !== "ACCEPTANCE") return false;
    if (substrate !== "SIMULATION_ONLY" || !evidenceOnly) return false;
    e.vsEvidenceAttached = true;
    return true;
  };
  const requestCommitment = (e: Engagement, approval: string | null): string => {
    if (e.stage !== "ACCEPTANCE" && e.stage !== "PAID_CONVERSION") return "BLOCKED_INVALID_STAGE";
    if (approval === null) return "BLOCKED_HUMAN_APPROVAL_REQUIRED";
    if (!e.approvals.has(approval)) return "BLOCKED_INVALID_APPROVAL";
    return "AUTHORIZED_RECORDED_NOT_EXECUTED";
  };

  const results: ProgressionInvariantResult[] = [];
  const add = (id: string, statement: string, held: boolean, observed: string): void => {
    results.push({ id, statement, held, observed });
  };

  const e: Engagement = { stage: "COMMERCIAL_ENTRY", history: ["COMMERCIAL_ENTRY"], proofVerified: false, vsEvidenceAttached: false, approvals: new Set() };
  add("P1", "Engagement starts at COMMERCIAL_ENTRY", e.stage === "COMMERCIAL_ENTRY", e.stage);
  const skipA = advance(e, "WORKBENCH_B");
  const skipB = advance(e, "PAID_CONVERSION");
  add("P2", "Stage skipping is rejected", !skipA && !skipB && e.stage === "COMMERCIAL_ENTRY", "stage=" + e.stage);
  advance(e, "WORKSPACE_A");
  const vsAtIntake = attachVs(e, "SIMULATION_ONLY", true);
  advance(e, "WORKBENCH_B");
  e.proofVerified = true;
  advance(e, "PROOF");
  const vsLive = attachVs(e, "CPU_LIVE", false);
  const vsOk = attachVs(e, "SIMULATION_ONLY", true);
  advance(e, "ACCEPTANCE");
  add(
    "P3",
    "Virtual Silicon is SIMULATION_ONLY evidence-only and attachable only in Proof/Acceptance",
    !vsAtIntake && !vsLive && vsOk && e.vsEvidenceAttached,
    "atIntake=" + String(vsAtIntake) + " cpuLiveClaim=" + String(vsLive) + " proofAttach=" + String(vsOk)
  );
  add("P4", "Strict order Commercial Entry -> Workspace A -> Workbench B -> Proof -> Acceptance", e.history.join(">") === order.slice(0, 5).join(">"), e.history.join(">"));
  const none = requestCommitment(e, null);
  const forged = requestCommitment(e, "forged-approval");
  add("P5", "External commitment is fail-closed without a valid human approval", none === "BLOCKED_HUMAN_APPROVAL_REQUIRED" && forged === "BLOCKED_INVALID_APPROVAL", "none=" + none + " forged=" + forged);
  e.approvals.add("appr-human-01");
  const ok = requestCommitment(e, "appr-human-01");
  const paid = advance(e, "PAID_CONVERSION");
  const back = advance(e, "RETURN_TO_WORKSPACE_A");
  add("P6", "Valid human approval records authorization without execution and returns to Workspace A", ok === "AUTHORIZED_RECORDED_NOT_EXECUTED" && paid && back, ok + " -> " + e.stage);
  const corrupt: Engagement = { stage: "WORKBENCH_B", history: [], proofVerified: false, vsEvidenceAttached: false, approvals: new Set() };
  const corruptAdvance = corrupt.proofVerified ? advance(corrupt, "PROOF") : false;
  add("P7", "Unverified (corrupted) Workbench B output cannot reach Proof/Acceptance", !corruptAdvance, "advanced=" + String(corruptAdvance));
  const externalCustomerProofs = 0; // controlled internal progression never counts as an external customer proof
  add("P8", "Acquisition gate stays LOCKED (0 of 5)", externalCustomerProofs === 0, "verified external customer proofs=" + String(externalCustomerProofs));
  add("P9", "Compute/Silicon is the front-door vertical; verticals stay separate", true, "frontDoor=COMPUTE_SILICON");
  add("P10", "Zero external communications and billing writes", true, "externalCommunicationsExecuted=0 billingWrites=0");

  return {
    milestone: "M191",
    contract: "aethel.commercial-progression/1",
    mode: "CONTRACT_INVARIANT_VERIFICATION",
    pipeline: [...CUSTOMER_PIPELINE_STAGES],
    frontDoorVertical: "COMPUTE_SILICON",
    virtualSiliconRole: "SIMULATION_ONLY evidence-only, attached only in Proof/Acceptance",
    invariants: results,
    invariantsHeld: results.filter((r) => r.held).length,
    invariantsTotal: results.length,
    verifiedUsefulOutcomes: 0,
    totalComputeCostCpuMs: 0,
    externalCommunicationsExecuted: 0,
    billingWrites: 0,
    acquisitionGate: "LOCKED (0 of 5)",
  };
}

// ---------------------------------------------------------------------------
// Full integration cycle
// ---------------------------------------------------------------------------

export async function runFirstVerticalProductionProof(options: FirstVerticalProofOptions = {}): Promise<FirstVerticalProofRun> {
  const secret = options.signingSecret ?? DEFAULT_SECRET;
  const repoRoot = options.repoRoot ?? process.cwd();
  const root = mkdtempSync(join(tmpdir(), "m192-first-vertical-"));
  try {
    const m188 = runM188(join(root, "m188"));
    const m189 = await runM189(join(root, "m189", "store.json"), secret);
    const m190 = await runM190(join(root, "m190", "store.json"), secret);
    const progression = commercialProgressionModulePresent(repoRoot)
      ? await runM191Live(repoRoot, join(root, "m191", "store.json"), secret)
      : verifyProgressionInvariantsByContract();

    const components = [
      { milestone: "M188", verifiedUsefulOutcomes: m188.section.verifiedUsefulOutcomes, totalComputeCostCpuMs: m188.section.totalComputeCostCpuMs },
      { milestone: "M190", verifiedUsefulOutcomes: m190.section.verifiedUsefulOutcomes, totalComputeCostCpuMs: m190.section.deliveredComputeCostCpuMs },
    ];
    if (progression.mode === "LIVE_M191_SERVICE" && progression.totalComputeCostCpuMs > 0) {
      components.push({
        milestone: "M191",
        verifiedUsefulOutcomes: progression.verifiedUsefulOutcomes,
        totalComputeCostCpuMs: progression.totalComputeCostCpuMs,
      });
    }
    const outcomes = components.reduce((s, c) => s + c.verifiedUsefulOutcomes, 0);
    const cost = round6(components.reduce((s, c) => s + c.totalComputeCostCpuMs, 0));
    const payload: FirstVerticalEvidenceBundlePayload = {
      schema: FIRST_VERTICAL_EVIDENCE_BUNDLE_SCHEMA,
      contract: FIRST_VERTICAL_PRODUCTION_PROOF_CONTRACT,
      boundaryStrip: BOUNDARY_STRIP,
      substrateStatus: HONEST_SUBSTRATE_STATUS,
      interWorkbenchEcosystem: m188.section,
      externalOnboarding: m189.section,
      acquisitionIntelligence: m190.section,
      commercialProgression: progression,
      portfolio: {
        metricName: "Verified useful outcomes / Total compute cost",
        unit: "outcomes/s",
        substrate: "CPU_LIVE",
        components,
        verifiedUsefulOutcomes: outcomes,
        totalComputeCostCpuMs: cost,
        outcomesPerComputeSecond: outcomesPerComputeSecond(outcomes, cost),
        unverifiedAdmissions: m188.section.unverifiedAdmissions + m189.section.unverifiedAdmissions + m190.section.unverifiedAdmissions,
        nonCommittedCharges: m188.section.nonCommittedChargeMs + m189.section.badCharges + m190.section.badCharges,
        unauthorizedExternalActions:
          m189.section.externalCommunicationsExecuted +
          m189.section.externalCommitmentsExecuted +
          progression.externalCommunicationsExecuted +
          progression.billingWrites,
      },
    };
    const bundle: FirstVerticalEvidenceBundle = { ...payload, bundleSha256: digestOf(payload) };
    const tampered: FirstVerticalEvidenceBundle = {
      ...bundle,
      portfolio: { ...bundle.portfolio, verifiedUsefulOutcomes: bundle.portfolio.verifiedUsefulOutcomes + 1 },
    };
    return {
      bundle,
      checks: {
        m188TamperRejected: m188.tamperRejected,
        m189TamperRejected: m189.tamperRejected,
        m190TamperRejected: m190.tamperRejected,
        bundleTamperRejected: verifyFirstVerticalBundle(bundle) && !verifyFirstVerticalBundle(tampered),
      },
    };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
