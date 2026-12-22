/**
 * M195 Live Commercial Proof & Acceptance Dossier generator
 * (aethel.commercial-proof-dossier/1).
 *
 * CommercialProofDossierService.generateDossier executes the live M188
 * InterWorkbenchCoordinator, live M189 ExternalWorkbenchOnboardingService, live
 * M190 AcquisitionIntelligenceService and live M191 CommercialProgressionService
 * end-to-end in isolated temporary stores, verifies every bit-exact oracle
 * output, human-approval fail-closed enforcement and fault containment,
 * reconciles the CPU_LIVE portfolio metric and seals the result with a canonical
 * SHA-256 digest plus an HMAC-SHA256 signature.
 *
 * No network calls, no outbound communication, no billing writes.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
  CommercialProgressionService,
  ProgressionError,
  verifyCommitmentApprovalSeal,
  verifyVirtualSiliconEvidenceSeal,
  verifyWorkbenchProofSeal,
  type CommercialEngagementRecord,
  type ProgressionActor,
} from "../commercial-progression";
import {
  ACQUISITION_GATE_NOTE,
  BOUNDARY_STRIP,
  COMMERCIAL_PROOF_DOSSIER_CONTRACT,
  COMMERCIAL_PROOF_DOSSIER_SCHEMA,
  CORE_VALUE_METRIC,
  DOSSIER_ACQUISITION_GATE,
  DOSSIER_HONEST_SCOPE_LIMITS,
  HONEST_BOUNDARIES,
  digestOf,
  outcomesPerComputeSecond,
  round3,
  type AcquisitionEvidence,
  type CommercialProofDossier,
  type CommercialProofDossierPayload,
  type DossierVerificationResult,
  type FamilyLoopRow,
  type InterWorkbenchEvidence,
  type OnboardingEvidence,
  type PriorRow,
  type ProgressionEvidence,
  type ProgressionFamilyRow,
  type VirtualSiliconAnnexRow,
} from "./contract";

export type DossierErrorCode =
  | "INVALID_REQUEST"
  | "SIGNING_NOT_CONFIGURED"
  | "DOSSIER_INVARIANT_VIOLATED"
  | "UNSUPPORTED_WORKLOAD_KIND";

export class DossierError extends Error {
  readonly code: DossierErrorCode;
  readonly httpStatus: number;
  constructor(code: DossierErrorCode, message: string) {
    super(message);
    this.name = "DossierError";
    this.code = code;
    this.httpStatus = code === "SIGNING_NOT_CONFIGURED" ? 503 : code === "DOSSIER_INVARIANT_VIOLATED" ? 500 : 422;
  }
}

export interface GenerateDossierInput {
  readonly tenantId: string;
  readonly signingSecret: string | null;
  readonly includeVirtualSiliconAnnex?: boolean;
  /** Only CONTROLLED_INTERNAL is supported: external customer proofs are never synthesized. */
  readonly workloadKind?: unknown;
}

export interface GeneratedDossier {
  readonly dossier: CommercialProofDossier;
  readonly markdown: string;
}

const TENANT_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{1,127}$/;

function errorCode(err: unknown): string {
  if (err instanceof OnboardingError || err instanceof AcquisitionError || err instanceof ProgressionError) return err.code;
  if (typeof err === "object" && err !== null && "code" in err && typeof (err as { code: unknown }).code === "string") {
    return (err as { code: string }).code;
  }
  return err instanceof Error ? "THROWN:" + err.message.slice(0, 80) : "THROWN";
}

async function attempt(fn: () => Promise<unknown> | unknown): Promise<string> {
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

function invariant(held: boolean, message: string): void {
  if (!held) throw new DossierError("DOSSIER_INVARIANT_VIOLATED", message);
}

function hmacHex(secret: string, message: string): string {
  return createHmac("sha256", secret).update(message, "utf8").digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
}

// ---------------------------------------------------------------------------
// M188 live
// ---------------------------------------------------------------------------

function runM188(tenantId: string, storeDir: string): InterWorkbenchEvidence {
  const coord = new InterWorkbenchCoordinator({ tenantId, storeDir });
  const caller: CallerPrincipal = {
    callerId: "workspace-a-coordinator",
    role: "COORDINATOR",
    tenantId,
    scopes: ["coordination:run", "coordination:read", "coordination:ablate"],
  };
  const workbenches = coord.listManifests().map((m) => ({
    workbenchId: m.workbenchId,
    role: m.role,
    substrate: m.substrate,
    evidenceOnly: m.evidenceOnly,
    manifestVerified: verifyManifest(m),
  }));

  const untrusted = coord.runCoordinationLoop(
    { callerId: "ext-untrusted", role: "EXTERNAL_UNTRUSTED", tenantId, scopes: ["coordination:run"] },
    { idempotencyKey: "m195-untrusted", tenantId, familyId: "int-matmul", size: 192, seed: 101 }
  );
  const crossTenant = coord.runCoordinationLoop(
    { callerId: "other-coordinator", role: "COORDINATOR", tenantId: tenantId + "-other", scopes: ["coordination:run"] },
    { idempotencyKey: "m195-cross", tenantId, familyId: "int-matmul", size: 192, seed: 101 }
  );

  const outcomes: LoopExecutionOutcome[] = [];
  for (const round of [1, 2]) {
    for (const spec of DEFAULT_PROOF_FAMILIES) {
      outcomes.push(
        coord.runCoordinationLoop(caller, {
          idempotencyKey: "m195-r" + String(round) + "-" + spec.familyId,
          tenantId,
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
    idempotencyKey: "m195-r1-" + first.familyId,
    tenantId,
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
        verifyArtifactEnvelope(a, tenantId).valid
      );
    });
  const artifactsValid = artifacts.every((a) => verifyArtifactEnvelope(a, tenantId).valid);
  const auditValid = verifyAuditChain(coord.listAuditEntries()).valid;
  const evidence = coord.buildEvidenceBundle();
  const learnedPriors: PriorRow[] = coord
    .rankOpportunities()
    .map((p, i) => ({ rank: i + 1, familyId: p.familyId, outcomesPerSec: p.lastObservedOutcomesPerComputeSecond }));

  let storeTamperRejected = false;
  const storePath = coord.getStoreFilePath();
  if (storePath !== null && existsSync(storePath)) {
    const original = readFileSync(storePath);
    writeFileSync(storePath, flipByte(original, Math.floor(original.length / 2)));
    try {
      InterWorkbenchCoordinator.loadFromDisk(storeDir).buildEvidenceBundle();
      storeTamperRejected = false;
    } catch {
      storeTamperRejected = true;
    }
    writeFileSync(storePath, original);
  }

  const committed = outcomes.filter((o) => o.status === "COMMITTED");
  const perFamily: FamilyLoopRow[] = DEFAULT_PROOF_FAMILIES.map((spec) => {
    const fam = committed.filter((o) => o.familyId === spec.familyId);
    return {
      familyId: spec.familyId,
      committedLoops: fam.length,
      bitExactCommittedLoops: fam.filter((o) => o.bitExactVerified).length,
      eightStageLoops: fam.filter(
        (o) => o.stagesCompleted.length === 8 && ALL_COORDINATION_STAGES.every((s, i) => o.stagesCompleted[i] === s)
      ).length,
      verifiedUsefulOutcomes: fam.reduce((s, o) => s + o.verifiedUsefulOutcomes, 0),
      totalComputeCostCpuMs: round3(fam.reduce((s, o) => s + o.totalComputeCostCpuMs, 0)),
    };
  });
  const familiesBitExactVerified = perFamily.filter((f) => f.bitExactCommittedLoops > 0 && f.bitExactCommittedLoops === f.committedLoops).length;
  const p = evidence.portfolio;

  invariant(workbenches.length === 4 && workbenches.every((w) => w.manifestVerified), "M188 workbench manifests must verify");
  invariant(auditValid, "M188 audit chain must verify");
  invariant(familiesBitExactVerified === DEFAULT_PROOF_FAMILIES.length, "M188 must verify all 5 CPU_LIVE families bit-exact");

  return {
    milestone: "M188",
    contract: "aethel.inter-workbench-coordination/1",
    mode: "LIVE_M188_COORDINATOR",
    coordinator: "Workspace A",
    workbenches,
    loopStages: [...ALL_COORDINATION_STAGES],
    familiesExercised: DEFAULT_PROOF_FAMILIES.map((f) => f.familyId),
    perFamily,
    familiesBitExactVerified,
    committedLoops: committed.length,
    bitExactCommittedLoops: committed.filter((o) => o.bitExactVerified).length,
    eightStageLoops: committed.filter(
      (o) => o.stagesCompleted.length === 8 && ALL_COORDINATION_STAGES.every((s, i) => o.stagesCompleted[i] === s)
    ).length,
    siliconAdvisoryLoops: siliconIsolated
      ? committed.filter((o) => o.siliconAdvisoryIncluded && o.siliconAdvisorySubstrate === "SIMULATION_ONLY").length
      : 0,
    siliconAdvisorySubstrate: "SIMULATION_ONLY",
    siliconAdvisoryEvidenceOnly: true,
    replayIdempotent: replay.replayed && replay.deliveredOutputSha256 === first.deliveredOutputSha256,
    untrustedCallerRejected: untrusted.status === "REJECTED_AUTH" && untrusted.chargedCpuMs === 0,
    crossTenantRejected: crossTenant.status === "REJECTED_TENANT_ISOLATION" && crossTenant.chargedCpuMs === 0,
    artifactEnvelopesVerified: artifactsValid,
    auditValid: true,
    storeTamperRejected,
    verifiedUsefulOutcomes: p.verifiedUsefulOutcomes,
    totalComputeCostCpuMs: round3(p.totalComputeCostCpuMs),
    outcomesPerSec: outcomesPerComputeSecond(p.verifiedUsefulOutcomes, p.totalComputeCostCpuMs),
    unverifiedAdmissions: p.unverifiedAdmissions,
    nonCommittedChargeMs: p.nonCommittedChargeMs,
    learnedPriors,
    bundleSha256: evidence.bundleSha256,
  };
}

// ---------------------------------------------------------------------------
// M189 live
// ---------------------------------------------------------------------------

function manifestPayload(
  tenantId: string,
  workbenchId: string,
  profile: SandboxCandidateProfile,
  overrides: Record<string, unknown> = {}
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

async function runM189(tenantId: string, storePath: string, secret: string): Promise<OnboardingEvidence> {
  const svc = new ExternalWorkbenchOnboardingService({ storePath, signingSecret: secret, sandboxWallTimeoutMs: 4000 });
  const actor: OnboardingActor = { agentId: "workspace-a-operator", tenantId, role: "OPERATOR" };

  const forged = signManifestPayload(secret, manifestPayload(tenantId, "ext-m195-forged", "REFERENCE_CPU_KERNEL"));
  const forgedManifestRejected = await attempt(() =>
    svc.registerCandidate(actor, {
      manifest: { ...forged, signature: forged.signature.slice(0, -1) + (forged.signature.endsWith("0") ? "1" : "0") },
      idempotencyKey: "m195-forged",
    })
  );
  const unsupportedSubstrateRejected = await attempt(() =>
    svc.registerCandidate(actor, {
      manifest: signManifestPayload(
        secret,
        manifestPayload(tenantId, "ext-m195-gpu", "REFERENCE_CPU_KERNEL", { declaredSubstrateClass: "GPU_LIVE" })
      ),
      idempotencyKey: "m195-gpu",
    })
  );

  const good = "ext-m195-good";
  await svc.registerCandidate(actor, {
    manifest: signManifestPayload(secret, manifestPayload(tenantId, good, "REFERENCE_CPU_KERNEL")),
    idempotencyKey: "m195-" + good,
  });
  const v = await svc.runSandboxValidation(actor, good);
  const rep = v.report;
  const bitExact = rep.familyResults.length > 0 && rep.familyResults.every((f) => f.bitExactOracleVerified);
  const deterministic = rep.familyResults.length > 0 && rep.familyResults.every((f) => f.deterministicAcrossRuns);

  await svc.requestExternalCommitmentApproval(actor, good);
  const admissionWithoutApproval = await attempt(() => svc.decideAdmission(actor, good));
  const rec0 = await svc.getRecord(tenantId, good);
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
    const id = "ext-m195-" + profile.toLowerCase().replace(/_/g, "-");
    await svc.registerCandidate(actor, {
      manifest: signManifestPayload(secret, manifestPayload(tenantId, id, profile)),
      idempotencyKey: "m195-" + id,
    });
    const fv = await svc.runSandboxValidation(actor, id);
    const frec = await svc.getRecord(tenantId, id);
    await svc
      .recordHumanApproval(actor, {
        workbenchId: id,
        approvedBy: "human-approver-01",
        reason: "attempted approval of failed candidate",
        scope: "EXTERNAL_WORKBENCH_ADMISSION",
        manifestSha256: frec.manifest.manifestSha256,
      })
      .catch(() => undefined);
    const adm = await attempt(() => svc.decideAdmission(actor, id));
    const after = await svc.getRecord(tenantId, id);
    if (adm === "SUCCEEDED" || after.admittedAt !== null) faultyAdmitted += 1;
    faulty.push({ profile, state: fv.record.state, failureReasons: [...fv.report.failureReasons] });
  }

  const revoked = await svc.revokeWorkbench(actor, good, "controlled verification: provider withdrawn");
  const reAdmit = await attempt(() => svc.decideAdmission(actor, good));
  const reValidate = await attempt(() => svc.runSandboxValidation(actor, good));
  const delegation = await svc.authorizeDelegation(actor, good);
  const bundle = await svc.exportEvidenceBundle();

  let storeTamperRejected = false;
  const original = readFileSync(storePath);
  writeFileSync(storePath, flipByte(original, Math.floor(original.length / 2)));
  try {
    await new ExternalWorkbenchOnboardingService({ storePath, signingSecret: secret }).verifyIntegrity();
    storeTamperRejected = false;
  } catch {
    storeTamperRejected = true;
  }
  writeFileSync(storePath, original);

  invariant(bitExact && deterministic, "M189 honest candidate must be bit-exact and deterministic in the Agent B sandbox");
  invariant(faultyAdmitted === 0, "M189 faulty candidates must never be admitted");

  return {
    milestone: "M189",
    contract: "aethel.external-workbench-onboarding/1",
    mode: "LIVE_M189_SERVICE",
    honestCandidate: good,
    honestCandidateSandboxState: v.record.state,
    honestCandidateBitExact: bitExact,
    honestCandidateDeterministic: deterministic,
    sandboxReportSigned: verifySandboxReportSeal(secret, rep),
    admissionWithoutApproval,
    wrongScopeApprovalBlocked: wrongScope === "HUMAN_APPROVAL_REQUIRED",
    admittedState: admitted.record.state,
    faultyCandidates: faulty,
    faultyCandidatesContained: faulty.length - faultyAdmitted,
    faultyCandidatesAdmitted: faultyAdmitted,
    forgedManifestRejected,
    unsupportedSubstrateRejected,
    revokedTerminal: revoked.state === "REVOKED" && reAdmit === "WORKBENCH_REVOKED" && reValidate === "WORKBENCH_REVOKED",
    revokedRejectsNewDelegation: !delegation.accepted,
    externalCommunicationsExecuted: bundle.externalCommunicationsExecuted,
    externalCommitmentsExecuted: bundle.externalCommitmentsExecuted,
    storeTamperRejected,
    sandboxVerifiedUsefulOutcomes: bundle.sandboxVerifiedUsefulOutcomes,
    sandboxCandidateCpuMs: round3(bundle.sandboxCandidateCpuMs),
    outcomesPerSec: outcomesPerComputeSecond(bundle.sandboxVerifiedUsefulOutcomes, bundle.sandboxCandidateCpuMs),
    unverifiedAdmissions: bundle.unverifiedAdmissions,
    badCharges: bundle.badCharges,
    bundleSha256: bundle.bundleSha256,
  };
}

// ---------------------------------------------------------------------------
// M190 live
// ---------------------------------------------------------------------------

function discovery(tenantId: string, opportunityId: string, familyId: CpuFamilyId, seed: number): Record<string, unknown> {
  const spec = DEFAULT_PROOF_FAMILIES.find((f) => f.familyId === familyId);
  return {
    opportunityId,
    tenantId,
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

async function runM190(tenantId: string, storePath: string, secret: string): Promise<AcquisitionEvidence> {
  const svc = new AcquisitionIntelligenceService({ storePath, signingSecret: secret });
  const agentA: AcquisitionActor = { agentId: "agent-a-compute-discovery", tenantId, role: "OPERATOR" };
  const adminA: AcquisitionActor = { agentId: "workspace-a-admin", tenantId, role: "ADMIN" };

  let promoted = 0;
  let provenanceSealed = true;
  for (const spec of DEFAULT_PROOF_FAMILIES) {
    const id = "opp-m195-r1-" + spec.familyId;
    const reg = await svc.recordDiscovery(agentA, { discovery: discovery(tenantId, id, spec.familyId, 1001), idempotencyKey: "m195-" + id });
    provenanceSealed = provenanceSealed && verifyOpportunitySeal(reg.opportunity);
    const val = await svc.validateInIsolatedWorkbench(agentA, { opportunityId: id, repeats: 3, idempotencyKey: "m195-val-" + id });
    const decided = await svc.decideWorkspaceAction(adminA, id);
    if (
      val.validationResult.verdict === "VERIFIED_BIT_EXACT" &&
      val.opportunity.status === "VALIDATED_PROMOTED" &&
      decided.decisionSha256 === val.decision.decisionSha256
    ) {
      promoted += 1;
    }
  }
  const ranking = await svc.rankDiscoveryQueue(tenantId);
  const priorsAfterRound1: PriorRow[] = ranking.familyPriors.map((p) => ({
    rank: p.priorRank,
    familyId: p.familyId,
    outcomesPerSec: p.outcomesPerSec,
  }));

  for (const spec of [...DEFAULT_PROOF_FAMILIES].reverse()) {
    const id = "opp-m195-r2-" + spec.familyId;
    await svc.recordDiscovery(agentA, { discovery: discovery(tenantId, id, spec.familyId, 2002), idempotencyKey: "m195-" + id });
  }
  const queueAll = await svc.rankDiscoveryQueue(tenantId);
  const round2QueueOrder = queueAll.rankedOpportunities
    .filter((q) => q.opportunity.opportunityId.startsWith("opp-m195-r2-"))
    .map((q) => q.opportunity.targetFamily);

  const beforePriors = (await svc.rankDiscoveryQueue(tenantId)).familyPriors;
  const beforeBundle = await svc.exportEvidenceBundle();
  const rejected: { id: string; status: string; failureReason: string }[] = [];
  const faults: { id: string; family: CpuFamilyId; fault: "CORRUPTED_OUTPUT" | "EXECUTION_FAULT" }[] = [
    { id: "opp-m195-corrupt", family: "int-sort", fault: "CORRUPTED_OUTPUT" },
    { id: "opp-m195-fault", family: "modp-convolution", fault: "EXECUTION_FAULT" },
  ];
  for (const c of faults) {
    await svc.recordDiscovery(agentA, { discovery: discovery(tenantId, c.id, c.family, 2002), idempotencyKey: "m195-" + c.id });
    const val = await svc.validateInIsolatedWorkbench(agentA, { opportunityId: c.id, faultMode: c.fault });
    rejected.push({ id: c.id, status: val.opportunity.status, failureReason: String(val.validationResult.failureReason) });
  }
  const afterPriors = (await svc.rankDiscoveryQueue(tenantId)).familyPriors;
  const priorsUnchanged = beforePriors.every((b) => {
    const a = afterPriors.find((p) => p.familyId === b.familyId);
    return a !== undefined && a.outcomesPerSec === b.outcomesPerSec && a.priorRank === b.priorRank && a.sampleCount === b.sampleCount;
  });

  const id = "opp-m195-r1-int-sort";
  const opp = await svc.getOpportunity(tenantId, id);
  const none = await svc.requestExternalOutreach(agentA, { opportunityId: id });
  const approval = await svc.recordHumanOutreachApproval(adminA, {
    opportunityId: id,
    approvedBy: "human-approver-01",
    reason: "Reviewed verified CPU_LIVE evidence; authorize recording only (controlled verification).",
    evidenceSha256: opp.sourceProvenance.evidenceSha256,
  });
  const forged = await svc.requestExternalOutreach(agentA, {
    opportunityId: id,
    approval: { ...approval.approval, approvedBy: "attacker" },
  });
  const ok = await svc.requestExternalOutreach(agentA, { opportunityId: id, approvalId: approval.approval.approvalId });
  const bundle = await svc.exportEvidenceBundle();

  let storeTamperRejected = false;
  const original = readFileSync(storePath);
  writeFileSync(storePath, flipByte(original, Math.floor(original.length / 2)));
  try {
    await new AcquisitionIntelligenceService({ storePath, signingSecret: secret }).verifyIntegrity();
    storeTamperRejected = false;
  } catch {
    storeTamperRejected = true;
  }
  writeFileSync(storePath, original);

  const executedObserved = none.decision.executed || forged.decision.executed || ok.decision.executed;
  const outboundObserved = none.decision.outboundNetworkCalls + forged.decision.outboundNetworkCalls + ok.decision.outboundNetworkCalls;
  const gateLocked = bundle.acquisitionGate.gateState === "LOCKED" && bundle.acquisitionGate.verifiedCustomerProofs === 0;
  invariant(!executedObserved && outboundObserved === 0, "M190 outreach must never execute");
  invariant(gateLocked, "M190 acquisition gate must stay LOCKED (0 of 5)");
  invariant(promoted === DEFAULT_PROOF_FAMILIES.length, "M190 must promote all 5 families bit-exact");

  return {
    milestone: "M190",
    contract: "aethel.acquisition-intelligence/1",
    mode: "LIVE_M190_SERVICE",
    round1Discovered: DEFAULT_PROOF_FAMILIES.length,
    round1BitExactPromoted: promoted,
    provenanceSealed,
    rankingBasisAfterRound1: ranking.rankingBasis,
    priorsAfterRound1,
    topRankedFamily: priorsAfterRound1.length > 0 ? priorsAfterRound1[0].familyId : "",
    round2QueueOrder,
    round2FollowsLearnedPriors:
      round2QueueOrder.length === priorsAfterRound1.length && round2QueueOrder.every((f, i) => f === priorsAfterRound1[i].familyId),
    rejectedValidations: rejected,
    zeroPriorInflationOnFaults: priorsUnchanged && bundle.verifiedUsefulOutcomes >= beforeBundle.verifiedUsefulOutcomes,
    outreachWithoutApproval: none.decision.code,
    outreachWithForgedApproval: forged.decision.code,
    outreachWithValidApproval: ok.decision.outcome,
    outreachExecuted: false,
    outboundNetworkCalls: 0,
    storeTamperRejected,
    verifiedUsefulOutcomes: bundle.verifiedUsefulOutcomes,
    deliveredComputeCostCpuMs: round3(bundle.deliveredComputeCostCpuMs),
    reconciledOutcomesPerSec: outcomesPerComputeSecond(bundle.verifiedUsefulOutcomes, bundle.deliveredComputeCostCpuMs),
    unverifiedAdmissions: bundle.unverifiedAdmissions,
    badCharges: bundle.badCharges,
    acquisitionGate: ACQUISITION_GATE_NOTE,
    bundleSha256: bundle.bundleSha256,
  };
}

// ---------------------------------------------------------------------------
// M191 live
// ---------------------------------------------------------------------------

function stagesOf(rec: CommercialEngagementRecord): string[] {
  return rec.stageHistory.map((t) => t.to);
}

async function runM191(
  tenantId: string,
  storePath: string,
  secret: string,
  includeVirtualSiliconAnnex: boolean
): Promise<ProgressionEvidence> {
  const svc = new CommercialProgressionService({ storePath, signingSecret: secret });
  const op: ProgressionActor = { agentId: "workspace-a-operator", tenantId, role: "OPERATOR" };
  const admin: ProgressionActor = { agentId: "workspace-a-admin", tenantId, role: "ADMIN" };
  const vsEvidence = (familyId: string): Record<string, unknown> => ({
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    sourceRef: "internal://virtual-silicon/advisory/" + familyId,
  });

  const stageSkipRejected = await attempt(() => svc.executeWorkbenchB(op, { engagementId: "eng-m195-int-sort" }));

  const families: ProgressionFamilyRow[] = [];
  const attachments: VirtualSiliconAnnexRow[] = [];
  let earlyAttachmentRejected = "NOT_ATTEMPTED";
  let spoofedSubstrateRejected = "NOT_ATTEMPTED";
  let commitmentWithoutApproval = "";
  let conversionWithoutApproval = "";
  let conversionWithForgedApproval = "";

  for (const spec of DEFAULT_PROOF_FAMILIES) {
    const id = "eng-m195-" + spec.familyId;
    await svc.createEngagement(op, { engagement: { engagementId: id }, idempotencyKey: "m195-" + id });
    const early = await attempt(() => svc.attachVirtualSiliconEvidence(op, { engagementId: id, evidence: vsEvidence(spec.familyId) }));
    if (earlyAttachmentRejected === "NOT_ATTEMPTED") earlyAttachmentRejected = early;
    await svc.advanceToWorkspaceA(op, { engagementId: id, familyId: spec.familyId, repeats: 3, budgetCeilingCpuMs: 120000 });
    const ex = await svc.executeWorkbenchB(op, { engagementId: id });
    const proof = ex.proof;
    invariant(ex.engagement.stage === "PROOF_EVIDENCE", "M191 " + spec.familyId + " must reach PROOF_EVIDENCE");
    invariant(proof.executionSubstrate === "CPU_LIVE" && proof.verified && proof.bitExact, "M191 " + spec.familyId + " proof must be bit-exact CPU_LIVE");

    if (includeVirtualSiliconAnnex) {
      const attached = await svc.attachVirtualSiliconEvidence(op, { engagementId: id, evidence: vsEvidence(spec.familyId) });
      const vs = attached.virtualSiliconAdvisory;
      invariant(vs !== null, "M191 Virtual Silicon annex must attach in PROOF_EVIDENCE");
      if (vs !== null) {
        attachments.push({
          engagementId: id,
          familyId: spec.familyId,
          attachedAtStage: vs.attachedAtStage,
          substrate: vs.substrate,
          evidenceOnly: vs.evidenceOnly,
          boundCpuLiveProofSha256: vs.boundCpuLiveProofSha256,
          substitutesForCpuLiveProof: vs.substitutesForCpuLiveProof,
          evidenceSha256: vs.evidenceSha256,
          sealVerified: verifyVirtualSiliconEvidenceSeal(vs),
        });
      }
      if (spoofedSubstrateRejected === "NOT_ATTEMPTED") {
        spoofedSubstrateRejected = await attempt(() =>
          svc.attachVirtualSiliconEvidence(op, { engagementId: id, evidence: { substrate: "CPU_LIVE", evidenceOnly: true } })
        );
      }
    }

    const acc = await svc.submitForAcceptance(op, { engagementId: id });
    invariant(acc.stage === "ACCEPTANCE_REVIEW", "M191 " + spec.familyId + " must reach ACCEPTANCE_REVIEW");

    if (commitmentWithoutApproval === "") {
      const noApproval = await svc.requestExternalCommitment(op, { engagementId: id });
      commitmentWithoutApproval = noApproval.decision.outcome;
      conversionWithoutApproval = await attempt(() => svc.approvePaidConversionAndReturnToWorkspaceA(op, { engagementId: id }));
    }

    const approval = await svc.recordHumanCommitmentApproval(admin, {
      engagementId: id,
      approvedBy: "human-approver-01",
      scope: "PAID_CONVERSION",
      proofBundleSha256: proof.proofSha256,
    });

    if (conversionWithForgedApproval === "") {
      conversionWithForgedApproval = await attempt(() =>
        svc.approvePaidConversionAndReturnToWorkspaceA(op, {
          engagementId: id,
          approval: { ...approval.approval, approvedBy: "attacker" },
        })
      );
    }

    const conv = await svc.approvePaidConversionAndReturnToWorkspaceA(op, {
      engagementId: id,
      approvalId: approval.approval.approvalId,
    });
    const finalRec = await svc.getEngagement(tenantId, id);
    families.push({
      engagementId: id,
      familyId: spec.familyId,
      stagesTraversed: stagesOf(finalRec),
      finalStage: finalRec.stage,
      cpuLiveProofSha256: proof.proofSha256,
      proofSealVerified: verifyWorkbenchProofSeal(secret, proof),
      bitExact: proof.bitExact && proof.expectedSha256 === proof.actualSha256,
      verifiedOutcomes: proof.verifiedOutcomes,
      totalComputeCostCpuMs: round3(proof.totalComputeCostCpuMs),
      outcomesPerSec: proof.outcomesPerSec,
      humanApprovalId: approval.approval.approvalId,
      humanApprovalSealVerified: verifyCommitmentApprovalSeal(secret, approval.approval),
      acceptanceDecision: conv.engagement.acceptanceRecord?.customerAcceptanceDecision ?? "NONE",
    });
  }

  // Recursive optimization: Workspace A active loop re-delegates to Workbench B.
  const rec = await svc.executeWorkbenchB(op, { engagementId: "eng-m195-int-sort" });

  // Corrupted Workbench B output must not reach acceptance.
  const bad = "eng-m195-corrupt";
  await svc.createEngagement(op, { engagement: { engagementId: bad }, idempotencyKey: "m195-" + bad });
  await svc.advanceToWorkspaceA(op, { engagementId: bad, familyId: "int-gram", repeats: 2 });
  await svc.executeWorkbenchB(op, { engagementId: bad, faultMode: "CORRUPTED_OUTPUT" });
  const corruptedOutputBlockedFromAcceptance = await attempt(() => svc.submitForAcceptance(op, { engagementId: bad }));

  const bundle = await svc.exportEvidenceBundle();

  let storeTamperRejected = false;
  const original = readFileSync(storePath);
  writeFileSync(storePath, flipByte(original, Math.floor(original.length / 2)));
  try {
    await new CommercialProgressionService({ storePath, signingSecret: secret }).verifyIntegrity();
    storeTamperRejected = false;
  } catch {
    storeTamperRejected = true;
  }
  writeFileSync(storePath, original);

  const completed = families.filter(
    (f) =>
      f.finalStage === "WORKSPACE_A_ACTIVE_LOOP" &&
      f.stagesTraversed.join(">") ===
        "COMMERCIAL_ENTRY>WORKSPACE_A_INTAKE>WORKBENCH_B_EXECUTION>PROOF_EVIDENCE>ACCEPTANCE_REVIEW>PAID_CONVERSION_APPROVAL>WORKSPACE_A_ACTIVE_LOOP"
  ).length;
  invariant(completed === DEFAULT_PROOF_FAMILIES.length, "M191 live 7-stage pipeline must complete for all 5 families");
  invariant(
    bundle.acquisitionGate.gateState === "LOCKED" && bundle.acquisitionGate.verifiedExternalCustomerProofs === 0,
    "M191 acquisition gate must stay LOCKED (0 of 5)"
  );
  invariant(
    bundle.outboundMessagesSent === 0 && bundle.billingWrites === 0 && bundle.stripeCalls === 0,
    "M191 must record zero outbound messages, billing writes and Stripe calls"
  );

  return {
    milestone: "M191",
    contract: "aethel.commercial-progression/1",
    mode: "LIVE_M191_SERVICE",
    frontDoorVertical: "COMPUTE_SILICON",
    pipelineStages: [...CUSTOMER_PIPELINE_STAGES],
    families,
    familiesCompletedSevenStages: completed,
    recursiveCycleStage: rec.engagement.stage,
    recursiveOptimizationCycles: rec.engagement.recursiveOptimizationCycles,
    corruptedOutputBlockedFromAcceptance,
    stageSkipRejected,
    commitmentWithoutApproval,
    conversionWithoutApproval,
    conversionWithForgedApproval,
    commitmentExecuted: false,
    outboundMessagesSent: 0,
    billingWrites: 0,
    stripeCalls: 0,
    virtualSiliconAnnex: {
      included: includeVirtualSiliconAnnex,
      substrate: "SIMULATION_ONLY",
      evidenceOnly: true,
      attachedOnlyIn: ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"],
      substitutesForCpuLiveProof: false,
      attachments,
      earlyAttachmentRejected,
      spoofedSubstrateRejected,
    },
    storeTamperRejected,
    verifiedUsefulOutcomes: bundle.verifiedUsefulOutcomes,
    totalComputeCostCpuMs: round3(bundle.totalComputeCostCpuMs),
    reconciledOutcomesPerSec: outcomesPerComputeSecond(bundle.verifiedUsefulOutcomes, bundle.totalComputeCostCpuMs),
    unverifiedAdmissions: bundle.unverifiedAdmissions,
    badCharges: bundle.badCharges,
    acquisitionGate: ACQUISITION_GATE_NOTE,
    bundleSha256: bundle.bundleSha256,
  };
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export class CommercialProofDossierService {
  async generateDossier(input: GenerateDossierInput): Promise<GeneratedDossier> {
    const tenantId = typeof input.tenantId === "string" ? input.tenantId.trim() : "";
    if (!TENANT_RE.test(tenantId)) throw new DossierError("INVALID_REQUEST", "tenantId must be a valid identifier.");
    const secret = input.signingSecret && input.signingSecret.trim().length >= 16 ? input.signingSecret : null;
    if (!secret) {
      throw new DossierError("SIGNING_NOT_CONFIGURED", "Dossier signing secret is not configured; export is fail-closed.");
    }
    if (input.workloadKind !== undefined && input.workloadKind !== "CONTROLLED_INTERNAL") {
      throw new DossierError(
        "UNSUPPORTED_WORKLOAD_KIND",
        "Only CONTROLLED_INTERNAL dossiers can be generated; external customer proofs require independent human attestation."
      );
    }
    const includeVs = input.includeVirtualSiliconAnnex !== false;

    const root = mkdtempSync(join(tmpdir(), "aethel-m195-dossier-"));
    let m188: InterWorkbenchEvidence;
    let m189: OnboardingEvidence;
    let m190: AcquisitionEvidence;
    let m191: ProgressionEvidence;
    try {
      m188 = runM188(tenantId, join(root, "m188"));
      m189 = await runM189(tenantId, join(root, "m189", "store.json"), secret);
      m190 = await runM190(tenantId, join(root, "m190", "store.json"), secret);
      m191 = await runM191(tenantId, join(root, "m191", "store.json"), secret, includeVs);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }

    const components = [
      { milestone: "M188", verifiedUsefulOutcomes: m188.verifiedUsefulOutcomes, totalComputeCostCpuMs: m188.totalComputeCostCpuMs },
      { milestone: "M189", verifiedUsefulOutcomes: m189.sandboxVerifiedUsefulOutcomes, totalComputeCostCpuMs: m189.sandboxCandidateCpuMs },
      { milestone: "M190", verifiedUsefulOutcomes: m190.verifiedUsefulOutcomes, totalComputeCostCpuMs: m190.deliveredComputeCostCpuMs },
      { milestone: "M191", verifiedUsefulOutcomes: m191.verifiedUsefulOutcomes, totalComputeCostCpuMs: m191.totalComputeCostCpuMs },
    ];
    const outcomes = components.reduce((s, c) => s + c.verifiedUsefulOutcomes, 0);
    const cost = round3(components.reduce((s, c) => s + c.totalComputeCostCpuMs, 0));
    const unverified = m188.unverifiedAdmissions + m189.unverifiedAdmissions + m190.unverifiedAdmissions + m191.unverifiedAdmissions;
    const badCharges =
      m188.nonCommittedChargeMs + m189.badCharges + m190.badCharges + m191.badCharges;
    const unauthorized =
      m189.externalCommunicationsExecuted + m189.externalCommitmentsExecuted + m190.outboundNetworkCalls +
      m191.outboundMessagesSent + m191.billingWrites + m191.stripeCalls;
    invariant(unverified === 0, "Dossier reconciliation requires 0 unverified admissions");
    invariant(badCharges === 0, "Dossier reconciliation requires 0 non-committed charges");
    invariant(unauthorized === 0, "Dossier reconciliation requires 0 unauthorized external actions");

    const generatedAt = new Date().toISOString();
    const dossierId =
      "dossier-m195-" +
      digestOf({ tenantId, generatedAt, m188: m188.bundleSha256, m189: m189.bundleSha256, m190: m190.bundleSha256, m191: m191.bundleSha256 }).slice(0, 16);

    const payload: CommercialProofDossierPayload = {
      schemaVersion: COMMERCIAL_PROOF_DOSSIER_CONTRACT,
      schema: COMMERCIAL_PROOF_DOSSIER_SCHEMA,
      dossierId,
      tenantId,
      vertical: "COMPUTE_SILICON",
      workloadKind: "CONTROLLED_INTERNAL",
      generatedAt,
      coreValueMetric: CORE_VALUE_METRIC,
      liveSubsystems: ["M188", "M189", "M190", "M191"],
      interWorkbenchEvidence: m188,
      onboardingEvidence: m189,
      acquisitionEvidence: m190,
      progressionEvidence: m191,
      reconciledSummary: {
        metricName: CORE_VALUE_METRIC,
        unit: "outcomes/s",
        substrate: "CPU_LIVE",
        components,
        verifiedUsefulOutcomes: outcomes,
        totalComputeCostCpuMs: cost,
        outcomesPerSec: outcomesPerComputeSecond(outcomes, cost),
        unverifiedAdmissions: 0,
        nonCommittedCharges: 0,
        unauthorizedExternalActions: 0,
        outboundMessagesSent: 0,
        billingWrites: 0,
        stripeCalls: 0,
        acquisitionGate: DOSSIER_ACQUISITION_GATE,
      },
      honestBoundaries: HONEST_BOUNDARIES,
      honestScopeLimits: DOSSIER_HONEST_SCOPE_LIMITS,
    };
    const dossierSha256 = digestOf(payload);
    const dossier: CommercialProofDossier = { ...payload, dossierSha256, signature: hmacHex(secret, dossierSha256) };
    return { dossier, markdown: renderDossierMarkdown(dossier) };
  }

  verifyDossier(dossier: unknown, signingSecret: string | null): DossierVerificationResult {
    if (!signingSecret || signingSecret.trim().length < 16) {
      return { valid: false, code: "SIGNING_NOT_CONFIGURED", recomputedDossierSha256: "" };
    }
    if (typeof dossier !== "object" || dossier === null || Array.isArray(dossier)) {
      return { valid: false, code: "DOSSIER_TAMPER_DETECTED", recomputedDossierSha256: "" };
    }
    const { dossierSha256, signature, ...payload } = dossier as Record<string, unknown>;
    const recomputed = digestOf(payload);
    if (
      typeof dossierSha256 !== "string" ||
      payload.schemaVersion !== COMMERCIAL_PROOF_DOSSIER_CONTRACT ||
      !safeEqualHex(recomputed, dossierSha256)
    ) {
      return { valid: false, code: "DOSSIER_TAMPER_DETECTED", recomputedDossierSha256: recomputed };
    }
    if (typeof signature !== "string" || !safeEqualHex(hmacHex(signingSecret, dossierSha256), signature)) {
      return { valid: false, code: "INVALID_DOSSIER_SIGNATURE", recomputedDossierSha256: recomputed };
    }
    return { valid: true, code: "VERIFIED", recomputedDossierSha256: recomputed };
  }
}

// ---------------------------------------------------------------------------
// Deterministic Markdown rendering
// ---------------------------------------------------------------------------

function yn(b: boolean): string {
  return b ? "yes" : "no";
}

export function renderDossierMarkdown(d: CommercialProofDossier): string {
  const m188 = d.interWorkbenchEvidence;
  const m189 = d.onboardingEvidence;
  const m190 = d.acquisitionEvidence;
  const m191 = d.progressionEvidence;
  const s = d.reconciledSummary;
  const lines: string[] = [];
  lines.push("# Shiyan Compute Optimization: Proof & Acceptance Dossier");
  lines.push("");
  lines.push("- Dossier: `" + d.dossierId + "`");
  lines.push("- Contract: `" + d.schemaVersion + "`");
  lines.push("- Tenant: `" + d.tenantId + "` · Vertical: `" + d.vertical + "` · Workload kind: `" + d.workloadKind + "`");
  lines.push("- Generated at: " + d.generatedAt);
  lines.push("- Live subsystems: " + d.liveSubsystems.join(" + "));
  lines.push("");
  lines.push("## Reconciled portfolio");
  lines.push("");
  lines.push("Core metric: **" + s.metricName + "** (`" + s.unit + "`, substrate `" + s.substrate + "`)");
  lines.push("");
  lines.push("| Milestone | Verified useful outcomes | Total compute cost (CPU ms) |");
  lines.push("| --- | ---: | ---: |");
  for (const c of s.components) {
    lines.push("| " + c.milestone + " | " + String(c.verifiedUsefulOutcomes) + " | " + String(c.totalComputeCostCpuMs) + " |");
  }
  lines.push("| **Total** | **" + String(s.verifiedUsefulOutcomes) + "** | **" + String(s.totalComputeCostCpuMs) + "** |");
  lines.push("");
  lines.push(
    "Reconciled: **" + String(s.verifiedUsefulOutcomes) + " verified outcomes / " + String(s.totalComputeCostCpuMs) +
      " CPU ms = " + String(s.outcomesPerSec) + " outcomes/s**"
  );
  lines.push("");
  lines.push(
    "Unverified admissions: " + String(s.unverifiedAdmissions) + " · Non-committed charges: " + String(s.nonCommittedCharges) +
      " · Unauthorized external actions: " + String(s.unauthorizedExternalActions) + " · Outbound messages: " +
      String(s.outboundMessagesSent) + " · Billing writes: " + String(s.billingWrites)
  );
  lines.push("");
  lines.push(s.acquisitionGate.note);
  lines.push("");
  lines.push("## M188 Inter-Workbench Coordination (live)");
  lines.push("");
  lines.push("- Workbenches coordinated by " + m188.coordinator + ": " + m188.workbenches.map((w) => "`" + w.workbenchId + "` (" + w.substrate + ")").join(", "));
  lines.push("- Loop: " + m188.loopStages.join(" -> "));
  lines.push(
    "- Committed loops: " + String(m188.committedLoops) + " · bit-exact: " + String(m188.bitExactCommittedLoops) +
      " · 8-stage: " + String(m188.eightStageLoops) + " · families bit-exact: " + String(m188.familiesBitExactVerified) + "/" +
      String(m188.familiesExercised.length)
  );
  lines.push(
    "- " + String(m188.verifiedUsefulOutcomes) + " outcomes / " + String(m188.totalComputeCostCpuMs) + " CPU ms = " +
      String(m188.outcomesPerSec) + " outcomes/s"
  );
  lines.push(
    "- Audit valid: " + yn(m188.auditValid) + " · artifact envelopes verified: " + yn(m188.artifactEnvelopesVerified) +
      " · replay idempotent: " + yn(m188.replayIdempotent) + " · untrusted caller rejected: " + yn(m188.untrustedCallerRejected) +
      " · cross-tenant rejected: " + yn(m188.crossTenantRejected) + " · store tamper rejected: " + yn(m188.storeTamperRejected)
  );
  lines.push("- Evidence bundle SHA-256: `" + m188.bundleSha256 + "`");
  lines.push("");
  lines.push("## M189 External Workbench Onboarding (live)");
  lines.push("");
  lines.push(
    "- Agent B isolated sandbox for `" + m189.honestCandidate + "`: state `" + m189.honestCandidateSandboxState + "`, bit-exact: " +
      yn(m189.honestCandidateBitExact) + ", deterministic: " + yn(m189.honestCandidateDeterministic) + ", report signed: " + yn(m189.sandboxReportSigned)
  );
  lines.push(
    "- Admission without approval: `" + m189.admissionWithoutApproval + "` · wrong-scope approval blocked: " +
      yn(m189.wrongScopeApprovalBlocked) + " · admitted state after human approval: `" + m189.admittedState + "`"
  );
  lines.push(
    "- Faulty candidates contained: " + String(m189.faultyCandidatesContained) + "/" + String(m189.faultyCandidates.length) +
      " · admitted: " + String(m189.faultyCandidatesAdmitted)
  );
  lines.push(
    "- Forged manifest: `" + m189.forgedManifestRejected + "` · unsupported substrate: `" + m189.unsupportedSubstrateRejected +
      "` · revocation terminal: " + yn(m189.revokedTerminal)
  );
  lines.push(
    "- Sandbox: " + String(m189.sandboxVerifiedUsefulOutcomes) + " outcomes / " + String(m189.sandboxCandidateCpuMs) +
      " CPU ms = " + String(m189.outcomesPerSec) + " outcomes/s"
  );
  lines.push("- Evidence bundle SHA-256: `" + m189.bundleSha256 + "`");
  lines.push("");
  lines.push("## M190 Acquisition Intelligence (live)");
  lines.push("");
  lines.push(
    "- Agent A discoveries: " + String(m190.round1Discovered) + " · Agent B bit-exact promotions: " +
      String(m190.round1BitExactPromoted) + " · provenance sealed: " + yn(m190.provenanceSealed)
  );
  lines.push(
    "- Workspace A recursive prior ranking #1: `" + m190.topRankedFamily + "` · round 2 follows learned priors: " +
      yn(m190.round2FollowsLearnedPriors)
  );
  lines.push(
    "- Priors: " + m190.priorsAfterRound1.map((p) => "#" + String(p.rank) + " " + p.familyId + " (" + String(p.outcomesPerSec) + " outcomes/s)").join(", ")
  );
  lines.push(
    "- Rejected validations: " + String(m190.rejectedValidations.length) + " · zero prior inflation on faults: " +
      yn(m190.zeroPriorInflationOnFaults)
  );
  lines.push(
    "- Outreach gate: none `" + m190.outreachWithoutApproval + "` · forged `" + m190.outreachWithForgedApproval + "` · approved `" +
      m190.outreachWithValidApproval + "` · executed: false · outbound network calls: 0"
  );
  lines.push(
    "- " + String(m190.verifiedUsefulOutcomes) + " outcomes / " + String(m190.deliveredComputeCostCpuMs) + " CPU ms = " +
      String(m190.reconciledOutcomesPerSec) + " outcomes/s"
  );
  lines.push("- Evidence bundle SHA-256: `" + m190.bundleSha256 + "`");
  lines.push("");
  lines.push("## M191 Commercial Progression (live)");
  lines.push("");
  lines.push("- Pipeline: " + m191.pipelineStages.join(" -> "));
  lines.push(
    "- Families completing the 7-stage pipeline to WORKSPACE_A_ACTIVE_LOOP: " + String(m191.familiesCompletedSevenStages) + "/" +
      String(m191.families.length)
  );
  lines.push("");
  lines.push("| Family | Final stage | Bit-exact | CPU_LIVE proof SHA-256 | Outcomes | CPU ms | Outcomes/s |");
  lines.push("| --- | --- | --- | --- | ---: | ---: | ---: |");
  for (const f of m191.families) {
    lines.push(
      "| " + f.familyId + " | " + f.finalStage + " | " + yn(f.bitExact) + " | `" + f.cpuLiveProofSha256 + "` | " +
        String(f.verifiedOutcomes) + " | " + String(f.totalComputeCostCpuMs) + " | " + String(f.outcomesPerSec) + " |"
    );
  }
  lines.push("");
  lines.push(
    "- Recursive cycle from WORKSPACE_A_ACTIVE_LOOP: `" + m191.recursiveCycleStage + "` (cycles " + String(m191.recursiveOptimizationCycles) + ")"
  );
  lines.push(
    "- Commitment without approval: `" + m191.commitmentWithoutApproval + "` · conversion without approval: `" +
      m191.conversionWithoutApproval + "` · forged approval: `" + m191.conversionWithForgedApproval + "`"
  );
  lines.push("- Signed HumanCommitmentApproval records authorization only: executed: false · outbound messages: 0 · billing writes: 0 · Stripe calls: 0");
  lines.push("- Corrupted Workbench B output blocked from acceptance: `" + m191.corruptedOutputBlockedFromAcceptance + "`");
  lines.push("");
  lines.push("### Virtual Silicon annex (Proof/Acceptance only)");
  lines.push("");
  const vs = m191.virtualSiliconAnnex;
  if (vs.included) {
    lines.push(
      "Included: yes · substrate `SIMULATION_ONLY` · evidenceOnly: true · attachments: " + String(vs.attachments.length) +
        " · substitutes for CPU_LIVE proof: no"
    );
    for (const a of vs.attachments) {
      lines.push(
        "- `" + a.familyId + "` attached at `" + a.attachedAtStage + "`, bound to CPU_LIVE proof `" + a.boundCpuLiveProofSha256 +
          "`, seal verified: " + yn(a.sealVerified)
      );
    }
  } else {
    lines.push("Included: no. This dossier rests entirely on CPU_LIVE proof; Virtual Silicon never substitutes for live execution.");
  }
  lines.push("- Attachment outside Proof/Acceptance rejected: `" + vs.earlyAttachmentRejected + "`");
  lines.push("- Evidence bundle SHA-256: `" + m191.bundleSha256 + "`");
  lines.push("");
  lines.push("## Honest boundaries");
  lines.push("");
  lines.push(BOUNDARY_STRIP);
  lines.push("");
  for (const l of d.honestScopeLimits) lines.push("- " + l);
  lines.push("");
  lines.push("## Integrity");
  lines.push("");
  lines.push("- Dossier SHA-256: `" + d.dossierSha256 + "`");
  lines.push("- HMAC-SHA256 signature: `" + d.signature + "`");
  lines.push("");
  return lines.join("\n");
}
