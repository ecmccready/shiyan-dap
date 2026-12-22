/**
 * M188 - Autonomous Inter-Workbench Coordinator (Workspace A).
 *
 * Executes the closed 8-stage interaction loop across four specialized Workbenches:
 *   Discover -> Delegate -> Exchange -> Execute -> Verify -> Measure -> Learn -> Recurse
 *
 * Reuses M180 real CPU_LIVE kernels, independent reference oracle verification, and bounded
 * hash-chained experience ledgers. Enforces sealed artifact exchange, RBAC, tenant isolation,
 * universal failure containment, failover & privileged recovery, atomic disk durability, and
 * hash-chained audit provenance.
 */
import { existsSync, mkdirSync, openSync, closeSync, fsyncSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  baselineStrategyId,
  candidateStrategyIds,
  executeMeasured,
  makeWorkload,
  verifyIndependently,
  warmJit,
  type ProofWorkload,
  type VerificationResult,
} from "../autonomous-optimization-proof/cpu-live-runner";
import {
  BoundedExperienceLedger,
  signatureOf,
  type StrategyMeasurement,
} from "../autonomous-optimization-proof/experience-ledger";
import {
  ALL_COORDINATION_STAGES,
  BOUNDARY_STRIP,
  CONFIGURED_CPU_RATE,
  COORDINATION_AUDIT_SCHEMA,
  COORDINATION_EVIDENCE_SCHEMA,
  COORDINATION_STORE_SCHEMA,
  CORE_VALUE_METRIC,
  GENESIS_SHA256,
  HUMAN_APPROVAL_POLICY,
  INTER_WORKBENCH_COORDINATION_CONTRACT,
  PROOF_FAMILY_IDS,
  TRUTH_BOUNDARIES,
  canonicalJson,
  costAtConfiguredRate,
  deepFreeze,
  hashOf,
  outcomesPerSecond,
  round3,
  round6,
  type ArtifactEnvelope,
  type CallerPrincipal,
  type CandidateExecutionSummary,
  type CoordinationAuditEntry,
  type CoordinationLoopRequest,
  type CoordinationStage,
  type CpuFamilyId,
  type DelegationEnvelopePayload,
  type DiscoveryPriorRecord,
  type ExecutionResultPayload,
  type InterWorkbenchEvidenceBundle,
  type LearningUpdatePayload,
  type LoopExecutionOutcome,
  type OpportunityProposalPayload,
  type ReconciledPortfolioSummary,
  type SiliconAdvisoryPayload,
  type VerificationVerdictPayload,
  type WorkbenchAccountingSummary,
  type WorkbenchManifest,
} from "./contract";
import {
  DEFAULT_WORKBENCH_IDS,
  WorkbenchRegistry,
  authorizeCaller,
  createArtifactEnvelope,
  createDelegationPayload,
  verifyArtifactEnvelope,
} from "./registry";

interface WorkbenchRuntimeAccounting {
  verifiedUsefulOutcomes: number;
  chargedCpuMs: number;
  unverifiedAdmissions: number;
  nonCommittedChargeMs: number;
}

export interface PersistedCoordinatorState {
  readonly schema: typeof COORDINATION_STORE_SCHEMA;
  readonly contract: typeof INTER_WORKBENCH_COORDINATION_CONTRACT;
  readonly tenantId: string;
  readonly epoch: number;
  readonly nextLoopSeq: number;
  readonly nextArtifactSeq: number;
  readonly failoverCounter: number;
  readonly manifests: readonly WorkbenchManifest[];
  readonly experienceLedgers: Readonly<Record<string, string>>;
  readonly discoveryPriors: readonly DiscoveryPriorRecord[];
  readonly artifacts: readonly ArtifactEnvelope[];
  readonly auditEntries: readonly CoordinationAuditEntry[];
  readonly accounting: Readonly<Record<string, WorkbenchRuntimeAccounting>>;
  readonly idempotencyRecords: Readonly<Record<string, LoopExecutionOutcome>>;
  readonly storeSha256: string;
}

export interface CoordinatorOptions {
  readonly tenantId: string;
  readonly storeDir?: string;
  readonly defaultBudgetMs?: number;
  readonly ledgerCapacity?: number;
}

export interface RecoveryOutcome {
  readonly ok: boolean;
  readonly status: "RECOVERED" | "REJECTED_AUTH" | "REJECTED_TENANT_ISOLATION" | "REJECTED_STATE";
  readonly reason: string;
  readonly manifest: WorkbenchManifest | null;
}

export interface AblationOutcome {
  readonly ok: boolean;
  readonly status: "CLEARED" | "REJECTED_AUTH" | "REJECTED_TENANT_ISOLATION";
  readonly reason: string;
  readonly workbenchId: string;
}

const INITIAL_FAMILY_PRIOR_SCORE = 1.0;

function siliconAdvisoryFor(familyId: CpuFamilyId, size: number, advisoryId: string): SiliconAdvisoryPayload {
  const signature = signatureOf(familyId, size);
  const arithmeticIntensityClass =
    familyId === "int-matmul" || familyId === "int-gram"
      ? "DENSE_MATRIX"
      : familyId === "int-sort"
        ? "SORTING_COMPARISON"
        : "MODULAR_POLYNOMIAL";
  const memoryPatternNote =
    arithmeticIntensityClass === "DENSE_MATRIX"
      ? "Blocked cache-tile access advisory (SIMULATION_ONLY modeling note; not measured on silicon)."
      : arithmeticIntensityClass === "SORTING_COMPARISON"
        ? "Linear radix/partition memory streaming advisory (SIMULATION_ONLY modeling note)."
        : "Modular polynomial stride access advisory (SIMULATION_ONLY modeling note).";
  return deepFreeze({
    advisoryId,
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    workloadSignature: signature,
    familyId,
    size,
    arithmeticIntensityClass,
    memoryPatternNote,
    disclaimer:
      "SIMULATION_ONLY advisory architectural evidence from wb-silicon-architecture. Never substitutes for CPU_LIVE execution or verification.",
  });
}

function atomicWriteJson(filePath: string, payload: unknown): void {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmpPath = filePath + ".tmp." + String(process.pid);
  const text = canonicalJson(payload);
  writeFileSync(tmpPath, text, "utf8");
  const fd = openSync(tmpPath, "r+");
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  renameSync(tmpPath, filePath);
}

export function verifyAuditChain(entries: readonly CoordinationAuditEntry[]): {
  readonly valid: boolean;
  readonly reason: string;
  readonly headSha256: string;
} {
  let prev = GENESIS_SHA256;
  for (let i = 0; i < entries.length; i += 1) {
    const e = entries[i];
    if (e.schema !== COORDINATION_AUDIT_SCHEMA) {
      return { valid: false, reason: "AUDIT_SCHEMA_MISMATCH_AT_" + String(i), headSha256: prev };
    }
    if (e.sequence !== i) {
      return { valid: false, reason: "AUDIT_SEQUENCE_MISMATCH_AT_" + String(i), headSha256: prev };
    }
    if (e.prevSha256 !== prev) {
      return { valid: false, reason: "AUDIT_CHAIN_BROKEN_AT_" + String(i), headSha256: prev };
    }
    const { entrySha256, ...unsigned } = e;
    const expected = hashOf(unsigned);
    if (expected !== entrySha256) {
      return { valid: false, reason: "PERSISTENCE_COMMITTED_TAMPER:AUDIT_HASH_MISMATCH_AT_" + String(i), headSha256: prev };
    }
    prev = entrySha256;
  }
  return { valid: true, reason: "OK", headSha256: prev };
}

export class InterWorkbenchCoordinator {
  readonly tenantId: string;
  readonly storeDir: string | null;
  private readonly ledgerCapacity: number;
  private readonly registry: WorkbenchRegistry;
  private readonly experienceLedgers = new Map<string, BoundedExperienceLedger>();
  private readonly discoveryPriors = new Map<string, DiscoveryPriorRecord>();
  private readonly artifacts: ArtifactEnvelope[] = [];
  private readonly auditEntries: CoordinationAuditEntry[] = [];
  private readonly accounting = new Map<string, WorkbenchRuntimeAccounting>();
  private readonly idempotencyRecords = new Map<string, LoopExecutionOutcome>();

  private epoch = 0;
  private nextLoopSeq = 0;
  private nextArtifactSeq = 0;
  private auditHead = GENESIS_SHA256;
  private jitWarmed = false;

  constructor(options: CoordinatorOptions) {
    this.tenantId = options.tenantId;
    this.storeDir = options.storeDir ?? null;
    this.ledgerCapacity = options.ledgerCapacity ?? 32;
    this.registry = new WorkbenchRegistry(options.tenantId, options.defaultBudgetMs ?? 60_000);

    for (const m of this.registry.listManifests()) {
      this.ensureAccounting(m.workbenchId);
      if (m.role === "EXECUTION_OPTIMIZATION") {
        this.experienceLedgers.set(m.workbenchId, new BoundedExperienceLedger(this.ledgerCapacity));
      }
    }
  }

  private ensureAccounting(workbenchId: string): WorkbenchRuntimeAccounting {
    let acc = this.accounting.get(workbenchId);
    if (!acc) {
      acc = { verifiedUsefulOutcomes: 0, chargedCpuMs: 0, unverifiedAdmissions: 0, nonCommittedChargeMs: 0 };
      this.accounting.set(workbenchId, acc);
    }
    return acc;
  }

  private ensureLedger(workbenchId: string): BoundedExperienceLedger {
    let ledger = this.experienceLedgers.get(workbenchId);
    if (!ledger) {
      ledger = new BoundedExperienceLedger(this.ledgerCapacity);
      this.experienceLedgers.set(workbenchId, ledger);
    }
    return ledger;
  }

  private appendAudit(args: {
    loopId: string;
    stage: CoordinationStage;
    workbenchId: string;
    action: string;
    outcome: string;
    detail: string;
  }): CoordinationAuditEntry {
    const unsigned = {
      schema: COORDINATION_AUDIT_SCHEMA,
      sequence: this.auditEntries.length,
      loopId: args.loopId,
      stage: args.stage,
      workbenchId: args.workbenchId,
      tenantId: this.tenantId,
      action: args.action,
      outcome: args.outcome,
      detail: args.detail,
      prevSha256: this.auditHead,
    };
    const entry: CoordinationAuditEntry = deepFreeze({
      ...unsigned,
      entrySha256: hashOf(unsigned),
    });
    this.auditEntries.push(entry);
    this.auditHead = entry.entrySha256;
    return entry;
  }

  private nextArtifactId(prefix: string): { id: string; seq: number } {
    this.nextArtifactSeq += 1;
    return { id: prefix + "-" + String(this.nextArtifactSeq).padStart(5, "0"), seq: this.nextArtifactSeq };
  }

  private getOrInitPrior(familyId: CpuFamilyId, size: number): DiscoveryPriorRecord {
    const sig = signatureOf(familyId, size);
    const existing = this.discoveryPriors.get(sig);
    if (existing) return existing;
    const init: DiscoveryPriorRecord = deepFreeze({
      familyId,
      size,
      signature: sig,
      priorScore: INITIAL_FAMILY_PRIOR_SCORE,
      verifiedRuns: 0,
      lastObservedOutcomesPerComputeSecond: 0,
      lastVerifiedStrategyId: null,
      scoreHistory: [INITIAL_FAMILY_PRIOR_SCORE],
    });
    this.discoveryPriors.set(sig, init);
    return init;
  }

  /** Return all tracked discovery priors ordered by highest learned efficiency score first. */
  rankOpportunities(): readonly DiscoveryPriorRecord[] {
    return deepFreeze(
      [...this.discoveryPriors.values()].sort((a, b) => {
        if (b.priorScore !== a.priorScore) return b.priorScore - a.priorScore;
        return a.signature.localeCompare(b.signature);
      })
    );
  }

  listManifests(): readonly WorkbenchManifest[] {
    return this.registry.listManifests();
  }

  listArtifacts(): readonly ArtifactEnvelope[] {
    return deepFreeze([...this.artifacts]);
  }

  listAuditEntries(): readonly CoordinationAuditEntry[] {
    return deepFreeze([...this.auditEntries]);
  }

  getExperienceLedger(workbenchId: string): BoundedExperienceLedger | null {
    return this.experienceLedgers.get(workbenchId) ?? null;
  }

  /** Warm up JIT on tiny inputs once per process before measured CPU_LIVE execution. */
  ensureJitWarmed(): void {
    if (!this.jitWarmed) {
      warmJit(PROOF_FAMILY_IDS);
      this.jitWarmed = true;
    }
  }

  /**
   * Execute one full closed 8-stage interaction loop:
   *   Discover -> Delegate -> Exchange -> Execute -> Verify -> Measure -> Learn -> Recurse
   */
  runCoordinationLoop(caller: CallerPrincipal, req: CoordinationLoopRequest): LoopExecutionOutcome {
    const auth = authorizeCaller(caller, "coordination:run", req.tenantId, ["COORDINATOR"]);
    if (!auth.authorized) {
      return deepFreeze({
        contract: INTER_WORKBENCH_COORDINATION_CONTRACT,
        loopId: "rejected-" + req.idempotencyKey,
        idempotencyKey: req.idempotencyKey,
        tenantId: req.tenantId,
        status: auth.status === "REJECTED_TENANT_ISOLATION" ? "REJECTED_TENANT_ISOLATION" : "REJECTED_AUTH",
        reason: auth.reason,
        replayed: false,
        stagesCompleted: [],
        familyId: req.familyId,
        size: req.size,
        seed: req.seed,
        selectionSource: null,
        deliveredStrategyId: null,
        deliveredOutputSha256: null,
        bitExactVerified: false,
        activeExecutionWorkbenchId: null,
        failoverUsed: false,
        quarantinedWorkbenchIds: [],
        executionCpuMs: 0,
        verificationCpuMs: 0,
        totalComputeCostCpuMs: 0,
        chargedCpuMs: 0,
        verifiedUsefulOutcomes: 0,
        outcomesPerComputeSecond: 0,
        admittedToExperience: false,
        siliconAdvisoryIncluded: false,
        siliconAdvisorySubstrate: null,
        artifactIds: [],
        provenanceChainSha256: hashOf({ rejected: auth.reason, idempotencyKey: req.idempotencyKey }),
        learningUpdate: null,
      });
    }

    if (req.tenantId !== this.tenantId) {
      return deepFreeze({
        contract: INTER_WORKBENCH_COORDINATION_CONTRACT,
        loopId: "rejected-" + req.idempotencyKey,
        idempotencyKey: req.idempotencyKey,
        tenantId: req.tenantId,
        status: "REJECTED_TENANT_ISOLATION",
        reason: "COORDINATOR_TENANT_MISMATCH",
        replayed: false,
        stagesCompleted: [],
        familyId: req.familyId,
        size: req.size,
        seed: req.seed,
        selectionSource: null,
        deliveredStrategyId: null,
        deliveredOutputSha256: null,
        bitExactVerified: false,
        activeExecutionWorkbenchId: null,
        failoverUsed: false,
        quarantinedWorkbenchIds: [],
        executionCpuMs: 0,
        verificationCpuMs: 0,
        totalComputeCostCpuMs: 0,
        chargedCpuMs: 0,
        verifiedUsefulOutcomes: 0,
        outcomesPerComputeSecond: 0,
        admittedToExperience: false,
        siliconAdvisoryIncluded: false,
        siliconAdvisorySubstrate: null,
        artifactIds: [],
        provenanceChainSha256: hashOf({ rejected: "COORDINATOR_TENANT_MISMATCH", idempotencyKey: req.idempotencyKey }),
        learningUpdate: null,
      });
    }

    // Idempotent replay of committed loop
    const existing = this.idempotencyRecords.get(req.idempotencyKey);
    if (existing) {
      return deepFreeze({ ...existing, replayed: true });
    }

    this.ensureJitWarmed();
    this.nextLoopSeq += 1;
    const loopId = "loop-" + String(this.nextLoopSeq).padStart(5, "0");
    const stagesCompleted: CoordinationStage[] = [];
    const loopArtifacts: ArtifactEnvelope[] = [];
    const quarantinedWorkbenchIds: string[] = [];
    const faultMode = req.faultInjection?.mode ?? "NONE";
    const repeats = req.repeats ?? 3;
    const budgetCapMs = req.budgetCapMs ?? 30_000;
    const includeSiliconAdvisory = req.includeSiliconAdvisory ?? true;

    try {
      // =========================================================================
      // STAGE 1: DISCOVER (Agent A / wb-compute-discovery)
      // =========================================================================
      const prior = this.getOrInitPrior(req.familyId, req.size);
      const ranked = this.rankOpportunities();
      const rankIdx = ranked.findIndex((p) => p.signature === prior.signature);
      const expectedEfficiencyRank = rankIdx >= 0 ? rankIdx + 1 : 1;

      const discoveryPayload: OpportunityProposalPayload = deepFreeze({
        discoveryId: "disc-" + loopId,
        familyId: req.familyId,
        size: req.size,
        seed: req.seed,
        signature: prior.signature,
        requiredSubstrate: "CPU_LIVE",
        expectedEfficiencyRank,
        priorScore: prior.priorScore,
        provenanceSha256: hashOf({
          discoveryId: "disc-" + loopId,
          familyId: req.familyId,
          size: req.size,
          seed: req.seed,
          priorScore: prior.priorScore,
          verifiedRuns: prior.verifiedRuns,
        }),
        rationale:
          prior.verifiedRuns > 0
            ? "Prioritized using " + String(prior.verifiedRuns) + " verified CPU_LIVE outcome(s); priorScore=" + String(prior.priorScore)
            : "Cold discovery candidate queued for initial CPU_LIVE characterization.",
      });

      const discRef = this.nextArtifactId("art-disc");
      const discoveryArtifact = createArtifactEnvelope({
        artifactId: discRef.id,
        kind: "OPPORTUNITY_PROPOSAL",
        producerWorkbenchId: DEFAULT_WORKBENCH_IDS.computeDiscovery,
        consumerWorkbenchId: "workspace-a",
        tenantId: this.tenantId,
        substrate: "CPU_LIVE",
        evidenceOnly: false,
        createdSeq: discRef.seq,
        parentArtifactIds: [],
        payload: discoveryPayload,
      });
      loopArtifacts.push(discoveryArtifact);
      stagesCompleted.push("DISCOVER");
      this.appendAudit({
        loopId,
        stage: "DISCOVER",
        workbenchId: DEFAULT_WORKBENCH_IDS.computeDiscovery,
        action: "PROPOSE_OPPORTUNITY",
        outcome: "OK",
        detail: prior.signature + " rank=" + String(expectedEfficiencyRank) + " priorScore=" + String(prior.priorScore),
      });

      // =========================================================================
      // STAGE 2: DELEGATE (Workspace A + optional SIMULATION_ONLY Silicon Advisory)
      // =========================================================================
      if (faultMode === "UNEXPECTED_DELEGATION_EXCEPTION") {
        throw new Error("INJECTED_UNEXPECTED_DELEGATION_EXCEPTION");
      }

      let siliconArtifact: ArtifactEnvelope<SiliconAdvisoryPayload> | null = null;
      if (includeSiliconAdvisory) {
        const silRef = this.nextArtifactId("art-sil");
        const advisory = siliconAdvisoryFor(req.familyId, req.size, "adv-" + loopId);
        siliconArtifact = createArtifactEnvelope({
          artifactId: silRef.id,
          kind: "SILICON_ADVISORY_EVIDENCE",
          producerWorkbenchId: DEFAULT_WORKBENCH_IDS.siliconArchitecture,
          consumerWorkbenchId: "workspace-a",
          tenantId: this.tenantId,
          substrate: "SIMULATION_ONLY",
          evidenceOnly: true,
          createdSeq: silRef.seq,
          parentArtifactIds: [discoveryArtifact.artifactId],
          payload: advisory,
        });
        const silVerify = verifyArtifactEnvelope(siliconArtifact, this.tenantId, "workspace-a");
        if (!silVerify.valid) {
          throw new Error("SILICON_ADVISORY_ENVELOPE_INVALID:" + silVerify.reason);
        }
        loopArtifacts.push(siliconArtifact);
        this.appendAudit({
          loopId,
          stage: "DELEGATE",
          workbenchId: DEFAULT_WORKBENCH_IDS.siliconArchitecture,
          action: "EMIT_SIMULATION_ONLY_ADVISORY",
          outcome: "OK",
          detail: "evidenceOnly=true substrate=SIMULATION_ONLY class=" + advisory.arithmeticIntensityClass,
        });
      }

      const activeExecManifest = this.registry.findActiveByRole("EXECUTION_OPTIMIZATION", this.tenantId);
      if (!activeExecManifest) {
        throw new Error("NO_ACTIVE_EXECUTION_WORKBENCH");
      }

      const delegationParentIds = siliconArtifact
        ? [discoveryArtifact.artifactId, siliconArtifact.artifactId]
        : [discoveryArtifact.artifactId];
      const delegationPayload = createDelegationPayload({
        delegationId: "del-" + loopId,
        idempotencyKey: req.idempotencyKey,
        tenantId: this.tenantId,
        fromWorkbenchId: "workspace-a",
        toWorkbenchId: activeExecManifest.workbenchId,
        workloadSignature: prior.signature,
        familyId: req.familyId,
        size: req.size,
        seed: req.seed,
        budgetCapMs,
        includeSiliconAdvisory,
        parentArtifactIds: delegationParentIds,
      });

      const delRef = this.nextArtifactId("art-del");
      let delegationArtifact: ArtifactEnvelope<DelegationEnvelopePayload> = createArtifactEnvelope({
        artifactId: delRef.id,
        kind: "DELEGATION_ENVELOPE",
        producerWorkbenchId: "workspace-a",
        consumerWorkbenchId: activeExecManifest.workbenchId,
        tenantId: this.tenantId,
        substrate: "CPU_LIVE",
        evidenceOnly: false,
        createdSeq: delRef.seq,
        parentArtifactIds: delegationParentIds,
        payload: delegationPayload,
      });
      stagesCompleted.push("DELEGATE");
      this.appendAudit({
        loopId,
        stage: "DELEGATE",
        workbenchId: activeExecManifest.workbenchId,
        action: "ISSUE_DELEGATION",
        outcome: "OK",
        detail: "delegationId=" + delegationPayload.delegationId + " to=" + activeExecManifest.workbenchId,
      });

      // =========================================================================
      // STAGE 3: EXCHANGE (Sealed inter-Workbench artifact verification)
      // =========================================================================
      if (faultMode === "TAMPER_ARTIFACT_IN_FLIGHT") {
        // Simulate 1-byte tamper in transit after sealing
        delegationArtifact = deepFreeze({
          ...delegationArtifact,
          payload: {
            ...delegationArtifact.payload,
            seed: delegationArtifact.payload.seed + 1,
          },
        });
      } else if (faultMode === "CROSS_TENANT_ARTIFACT") {
        delegationArtifact = deepFreeze({
          ...delegationArtifact,
          tenantId: "tenant-foreign-intruder",
        });
      }

      const exchangeCheck = verifyArtifactEnvelope(
        delegationArtifact,
        this.tenantId,
        activeExecManifest.workbenchId
      );
      if (!exchangeCheck.valid) {
        this.appendAudit({
          loopId,
          stage: "EXCHANGE",
          workbenchId: activeExecManifest.workbenchId,
          action: "VERIFY_INBOUND_ARTIFACT",
          outcome: exchangeCheck.status,
          detail: exchangeCheck.reason + " (0 CPU work executed)",
        });
        this.persistIfConfigured();
        return deepFreeze({
          contract: INTER_WORKBENCH_COORDINATION_CONTRACT,
          loopId,
          idempotencyKey: req.idempotencyKey,
          tenantId: this.tenantId,
          status: exchangeCheck.status === "REJECTED_CROSS_TENANT_ARTIFACT"
            ? "REJECTED_CROSS_TENANT_ARTIFACT"
            : "REJECTED_ARTIFACT_TAMPER",
          reason: exchangeCheck.reason,
          replayed: false,
          stagesCompleted: [...stagesCompleted],
          familyId: req.familyId,
          size: req.size,
          seed: req.seed,
          selectionSource: null,
          deliveredStrategyId: null,
          deliveredOutputSha256: null,
          bitExactVerified: false,
          activeExecutionWorkbenchId: activeExecManifest.workbenchId,
          failoverUsed: false,
          quarantinedWorkbenchIds: [],
          executionCpuMs: 0,
          verificationCpuMs: 0,
          totalComputeCostCpuMs: 0,
          chargedCpuMs: 0,
          verifiedUsefulOutcomes: 0,
          outcomesPerComputeSecond: 0,
          admittedToExperience: false,
          siliconAdvisoryIncluded: siliconArtifact !== null,
          siliconAdvisorySubstrate: siliconArtifact ? "SIMULATION_ONLY" : null,
          artifactIds: loopArtifacts.map((a) => a.artifactId),
          provenanceChainSha256: hashOf(loopArtifacts.map((a) => a.envelopeSha256)),
          learningUpdate: null,
        });
      }

      loopArtifacts.push(delegationArtifact);
      stagesCompleted.push("EXCHANGE");
      this.appendAudit({
        loopId,
        stage: "EXCHANGE",
        workbenchId: activeExecManifest.workbenchId,
        action: "ACCEPT_SEALED_ARTIFACT",
        outcome: "OK",
        detail: "artifactId=" + delegationArtifact.artifactId + " sha=" + delegationArtifact.envelopeSha256.slice(0, 12),
      });

      // =========================================================================
      // STAGE 4 & 5: EXECUTE (CPU_LIVE) & VERIFY (Agent B) with automatic failover
      // =========================================================================
      if (faultMode === "UNEXPECTED_EXECUTION_EXCEPTION") {
        throw new Error("INJECTED_UNEXPECTED_EXECUTION_EXCEPTION");
      }

      const workload = makeWorkload(req.familyId, req.size, req.seed, loopId);
      let currentExecWb = activeExecManifest;
      let failoverUsed = false;

      let execRun = this.executeOnWorkbench(
        currentExecWb.workbenchId,
        workload,
        repeats,
        faultMode === "CORRUPT_EXECUTION_OUTPUT"
      );
      let execArtifact = this.sealExecutionArtifact(
        currentExecWb.workbenchId,
        execRun.payload,
        [delegationArtifact.artifactId]
      );
      loopArtifacts.push(execArtifact);

      // Agent B independently verifies the exchanged execution artifact
      let verdict = this.verifyOnAgentB(workload, execRun.deliveredOutput, execArtifact);
      let verdictArtifact = this.sealVerdictArtifact(verdict.payload, [execArtifact.artifactId]);
      loopArtifacts.push(verdictArtifact);

      if (!verdict.payload.verified) {
        // Containment: 0 bad charge, 0 unverified admission, quarantine failing Workbench, failover!
        this.appendAudit({
          loopId,
          stage: "VERIFY",
          workbenchId: DEFAULT_WORKBENCH_IDS.independentVerification,
          action: "REJECT_CORRUPTED_EXECUTION",
          outcome: "VERIFICATION_REJECTED_BY_AGENT_B",
          detail:
            "expected=" + verdict.payload.expectedSha256.slice(0, 12) +
            " actual=" + verdict.payload.actualSha256.slice(0, 12) +
            "; quarantining " + currentExecWb.workbenchId,
        });

        this.registry.quarantine(currentExecWb.workbenchId);
        quarantinedWorkbenchIds.push(currentExecWb.workbenchId);

        const replacement = this.registry.provisionIsolatedExecutionFailover(this.tenantId, currentExecWb.budgetMs);
        this.ensureAccounting(replacement.workbenchId);
        this.ensureLedger(replacement.workbenchId);
        currentExecWb = replacement;
        failoverUsed = true;

        this.appendAudit({
          loopId,
          stage: "EXECUTE",
          workbenchId: replacement.workbenchId,
          action: "FAILOVER_TO_ISOLATED_WORKBENCH",
          outcome: "OK",
          detail: "isolated replacement " + replacement.workbenchId + " provisioned",
        });

        // Re-execute cleanly on isolated replacement Workbench
        execRun = this.executeOnWorkbench(currentExecWb.workbenchId, workload, repeats, false);
        execArtifact = this.sealExecutionArtifact(
          currentExecWb.workbenchId,
          execRun.payload,
          [delegationArtifact.artifactId, verdictArtifact.artifactId]
        );
        loopArtifacts.push(execArtifact);

        verdict = this.verifyOnAgentB(workload, execRun.deliveredOutput, execArtifact);
        verdictArtifact = this.sealVerdictArtifact(verdict.payload, [execArtifact.artifactId]);
        loopArtifacts.push(verdictArtifact);

        if (!verdict.payload.verified) {
          throw new Error("FAILOVER_VERIFICATION_FAILED");
        }
      }

      stagesCompleted.push("EXECUTE");
      stagesCompleted.push("VERIFY");
      this.appendAudit({
        loopId,
        stage: "VERIFY",
        workbenchId: DEFAULT_WORKBENCH_IDS.independentVerification,
        action: "EMIT_VERIFICATION_VERDICT",
        outcome: "BIT_EXACT_VERIFIED",
        detail:
          "execWb=" + currentExecWb.workbenchId +
          " strategy=" + execRun.payload.deliveredStrategyId +
          " sha=" + verdict.payload.actualSha256.slice(0, 12),
      });

      // =========================================================================
      // STAGE 6: MEASURE (Workspace A reconciled economics)
      // =========================================================================
      const executionCpuMs = execRun.payload.executionCpuMs;
      const verificationCpuMs = verdict.payload.verifierCpuMs;
      const totalComputeCostCpuMs = round3(executionCpuMs + verificationCpuMs);
      const verifiedUsefulOutcomes = 1;
      const rateMetric = outcomesPerSecond(verifiedUsefulOutcomes, totalComputeCostCpuMs);

      // Attribute costs strictly to participating Workbenches (only after bit-exact verification)
      this.registry.recordCpuCharge(currentExecWb.workbenchId, executionCpuMs);
      this.registry.recordCpuCharge(DEFAULT_WORKBENCH_IDS.independentVerification, verificationCpuMs);

      const execAcc = this.ensureAccounting(currentExecWb.workbenchId);
      execAcc.verifiedUsefulOutcomes += 1;
      execAcc.chargedCpuMs = round3(execAcc.chargedCpuMs + executionCpuMs);

      const verAcc = this.ensureAccounting(DEFAULT_WORKBENCH_IDS.independentVerification);
      verAcc.chargedCpuMs = round3(verAcc.chargedCpuMs + verificationCpuMs);

      stagesCompleted.push("MEASURE");
      this.appendAudit({
        loopId,
        stage: "MEASURE",
        workbenchId: "workspace-a",
        action: "MEASURE_RECONCILED_ECONOMICS",
        outcome: "OK",
        detail:
          "execCpuMs=" + String(executionCpuMs) +
          " verCpuMs=" + String(verificationCpuMs) +
          " totalCpuMs=" + String(totalComputeCostCpuMs) +
          " outcomesPerSec=" + String(rateMetric),
      });

      // =========================================================================
      // STAGE 7: LEARN (Bounded experience admission + Discovery prior update)
      // =========================================================================
      const ledger = this.ensureLedger(currentExecWb.workbenchId);
      let admitted = false;
      let admissionReason = "WARM_EXPERIENCE_REUSED";
      let experienceRecordSha256: string | null = execRun.payload.experienceRecordSha256;

      if (execRun.payload.selectionSource === "COLD_CHARACTERIZATION" && execRun.coldMeasurements.length > 0) {
        const res = ledger.commit({
          signature: prior.signature,
          familyId: req.familyId,
          size: req.size,
          candidateStrategyIds: candidateStrategyIds(req.familyId),
          measurements: execRun.coldMeasurements,
          verifiedBestStrategyId: execRun.payload.deliveredStrategyId,
          characterizationInputSha256: workload.inputSha256,
          verifiedOutputSha256: execRun.payload.outputSha256,
          characterizationTotalCpuMs: executionCpuMs,
          sourceRunId: loopId,
        });
        admitted = res.accepted;
        admissionReason = res.accepted ? "ADMITTED_AFTER_AGENT_B_BIT_EXACT_VERDICT" : res.reason;
        experienceRecordSha256 = res.accepted ? res.record.recordSha256 : null;
      }

      // Update Agent A (wb-compute-discovery) opportunity ranking priors from verified outcome
      const previousPriorScore = prior.priorScore;
      const updatedPriorScore = round6(
        prior.verifiedRuns === 0
          ? rateMetric
          : prior.priorScore * 0.4 + rateMetric * 0.6
      );
      const updatedPrior: DiscoveryPriorRecord = deepFreeze({
        familyId: req.familyId,
        size: req.size,
        signature: prior.signature,
        priorScore: updatedPriorScore,
        verifiedRuns: prior.verifiedRuns + 1,
        lastObservedOutcomesPerComputeSecond: rateMetric,
        lastVerifiedStrategyId: execRun.payload.deliveredStrategyId,
        scoreHistory: [...prior.scoreHistory, updatedPriorScore],
      });
      this.discoveryPriors.set(prior.signature, updatedPrior);

      const learningPayload: LearningUpdatePayload = deepFreeze({
        updateId: "learn-" + loopId,
        signature: prior.signature,
        familyId: req.familyId,
        size: req.size,
        admittedStrategyId: execRun.payload.deliveredStrategyId,
        experienceRecordSha256,
        previousPriorScore,
        updatedPriorScore,
        observedOutcomesPerComputeSecond: rateMetric,
        admitted,
        admissionReason,
      });

      const learnRef = this.nextArtifactId("art-learn");
      const learningArtifact = createArtifactEnvelope({
        artifactId: learnRef.id,
        kind: "LEARNING_UPDATE",
        producerWorkbenchId: DEFAULT_WORKBENCH_IDS.computeDiscovery,
        consumerWorkbenchId: "workspace-a",
        tenantId: this.tenantId,
        substrate: "CPU_LIVE",
        evidenceOnly: false,
        createdSeq: learnRef.seq,
        parentArtifactIds: [verdictArtifact.artifactId],
        payload: learningPayload,
      });
      loopArtifacts.push(learningArtifact);
      stagesCompleted.push("LEARN");
      this.appendAudit({
        loopId,
        stage: "LEARN",
        workbenchId: DEFAULT_WORKBENCH_IDS.computeDiscovery,
        action: "UPDATE_EXPERIENCE_AND_DISCOVERY_PRIORS",
        outcome: "OK",
        detail:
          "priorScore " + String(previousPriorScore) + " -> " + String(updatedPriorScore) +
          " admission=" + admissionReason,
      });

      // =========================================================================
      // STAGE 8: RECURSE (Commit artifacts & atomic durable persistence)
      // =========================================================================
      for (const a of loopArtifacts) {
        this.artifacts.push(a);
      }
      stagesCompleted.push("RECURSE");
      this.appendAudit({
        loopId,
        stage: "RECURSE",
        workbenchId: "workspace-a",
        action: "PERSIST_RECURSIVE_STATE",
        outcome: "COMMITTED",
        detail: "epoch=" + String(this.epoch + 1) + " artifacts=" + String(loopArtifacts.length),
      });

      const outcome: LoopExecutionOutcome = deepFreeze({
        contract: INTER_WORKBENCH_COORDINATION_CONTRACT,
        loopId,
        idempotencyKey: req.idempotencyKey,
        tenantId: this.tenantId,
        status: "COMMITTED",
        reason: failoverUsed ? "COMMITTED_AFTER_ISOLATED_FAILOVER" : "COMMITTED",
        replayed: false,
        stagesCompleted: [...stagesCompleted],
        familyId: req.familyId,
        size: req.size,
        seed: req.seed,
        selectionSource: execRun.payload.selectionSource,
        deliveredStrategyId: execRun.payload.deliveredStrategyId,
        deliveredOutputSha256: execRun.payload.outputSha256,
        bitExactVerified: true,
        activeExecutionWorkbenchId: currentExecWb.workbenchId,
        failoverUsed,
        quarantinedWorkbenchIds,
        executionCpuMs,
        verificationCpuMs,
        totalComputeCostCpuMs,
        chargedCpuMs: totalComputeCostCpuMs,
        verifiedUsefulOutcomes,
        outcomesPerComputeSecond: rateMetric,
        admittedToExperience: admitted,
        siliconAdvisoryIncluded: siliconArtifact !== null,
        siliconAdvisorySubstrate: siliconArtifact ? "SIMULATION_ONLY" : null,
        artifactIds: loopArtifacts.map((a) => a.artifactId),
        provenanceChainSha256: hashOf(loopArtifacts.map((a) => a.envelopeSha256)),
        learningUpdate: learningPayload,
      });

      this.idempotencyRecords.set(req.idempotencyKey, outcome);
      this.epoch += 1;
      this.persistIfConfigured();
      return outcome;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.appendAudit({
        loopId,
        stage: stagesCompleted.length > 0 ? stagesCompleted[stagesCompleted.length - 1] : "DISCOVER",
        workbenchId: "workspace-a",
        action: "CONTAIN_UNEXPECTED_EXCEPTION",
        outcome: "FAILED_CONTAINED",
        detail: message + " (0 bad charge, 0 admission)",
      });
      this.persistIfConfigured();
      return deepFreeze({
        contract: INTER_WORKBENCH_COORDINATION_CONTRACT,
        loopId,
        idempotencyKey: req.idempotencyKey,
        tenantId: this.tenantId,
        status: "FAILED_CONTAINED",
        reason: message,
        replayed: false,
        stagesCompleted: [...stagesCompleted],
        familyId: req.familyId,
        size: req.size,
        seed: req.seed,
        selectionSource: null,
        deliveredStrategyId: null,
        deliveredOutputSha256: null,
        bitExactVerified: false,
        activeExecutionWorkbenchId: null,
        failoverUsed: false,
        quarantinedWorkbenchIds,
        executionCpuMs: 0,
        verificationCpuMs: 0,
        totalComputeCostCpuMs: 0,
        chargedCpuMs: 0,
        verifiedUsefulOutcomes: 0,
        outcomesPerComputeSecond: 0,
        admittedToExperience: false,
        siliconAdvisoryIncluded: false,
        siliconAdvisorySubstrate: null,
        artifactIds: loopArtifacts.map((a) => a.artifactId),
        provenanceChainSha256: hashOf({ containedError: message, loopId }),
        learningUpdate: null,
      });
    }
  }

  private executeOnWorkbench(
    workbenchId: string,
    workload: ProofWorkload,
    repeats: number,
    corruptOutput: boolean
  ): {
    payload: ExecutionResultPayload;
    deliveredOutput: Int32Array;
    coldMeasurements: readonly StrategyMeasurement[];
  } {
    const ledger = this.ensureLedger(workbenchId);
    const sig = signatureOf(workload.familyId, workload.size);
    const candidates = candidateStrategyIds(workload.familyId);
    const hit = ledger.lookup(sig);
    const warm =
      hit !== null &&
      candidates.includes(hit.verifiedBestStrategyId) &&
      hit.familyId === workload.familyId &&
      hit.size === workload.size;

    const summaries: CandidateExecutionSummary[] = [];
    const coldMeasurements: StrategyMeasurement[] = [];
    let deliveredStrategyId: string;
    let deliveredOutput: Int32Array;
    let deliveredOutputSha256: string;
    let deliveredMedianCpuMs: number;
    let totalExecCpuMs = 0;

    if (warm && hit) {
      const m = executeMeasured(workload, hit.verifiedBestStrategyId, repeats);
      deliveredStrategyId = hit.verifiedBestStrategyId;
      deliveredOutput = m.output;
      deliveredOutputSha256 = m.outputSha256;
      deliveredMedianCpuMs = m.medianCpuMs;
      totalExecCpuMs = m.totalCpuMs;
      summaries.push({
        strategyId: m.strategyId,
        medianCpuMs: m.medianCpuMs,
        totalCpuMs: m.totalCpuMs,
        outputSha256: m.outputSha256,
      });
    } else {
      const baseline = baselineStrategyId(workload.familyId);
      const order = [baseline, ...candidates.filter((s) => s !== baseline)];
      let bestIdx = 0;
      let bestMedian = Number.POSITIVE_INFINITY;
      const outputs: Int32Array[] = [];

      for (let i = 0; i < order.length; i += 1) {
        const s = order[i];
        const m = executeMeasured(workload, s, repeats);
        const v: VerificationResult = verifyIndependently(workload, m.output);
        totalExecCpuMs += m.totalCpuMs;
        outputs.push(m.output);
        summaries.push({
          strategyId: s,
          medianCpuMs: m.medianCpuMs,
          totalCpuMs: m.totalCpuMs,
          outputSha256: m.outputSha256,
        });
        coldMeasurements.push({
          strategyId: s,
          verified: v.verified,
          outputSha256: m.outputSha256,
          medianCpuMs: m.medianCpuMs,
          totalCpuMs: m.totalCpuMs,
        });
        if (v.verified && m.medianCpuMs < bestMedian) {
          bestMedian = m.medianCpuMs;
          bestIdx = i;
        }
      }

      deliveredStrategyId = order[bestIdx];
      deliveredOutput = outputs[bestIdx];
      deliveredOutputSha256 = summaries[bestIdx].outputSha256;
      deliveredMedianCpuMs = summaries[bestIdx].medianCpuMs;
    }

    if (corruptOutput) {
      const mutated = new Int32Array(deliveredOutput);
      mutated[0] = (mutated[0] ^ 0x5a5a5a5a) | 0;
      deliveredOutput = mutated;
      deliveredOutputSha256 = hashOf({ corrupted: true, original: deliveredOutputSha256 });
    }

    const payload: ExecutionResultPayload = deepFreeze({
      executionId: "exec-" + workload.workloadId + "-" + workbenchId,
      workbenchId,
      familyId: workload.familyId,
      size: workload.size,
      seed: workload.seed,
      workloadId: workload.workloadId,
      inputSha256: workload.inputSha256,
      signature: sig,
      selectionSource: warm ? "PERSISTED_BOUNDED_EXPERIENCE" : "COLD_CHARACTERIZATION",
      experienceRecordSha256: warm && hit ? hit.recordSha256 : null,
      strategiesExecuted: summaries.map((s) => s.strategyId),
      deliveredStrategyId,
      outputSha256: deliveredOutputSha256,
      executionCpuMs: round3(totalExecCpuMs),
      medianCpuMs: deliveredMedianCpuMs,
      candidateSummaries: summaries,
    });

    return { payload, deliveredOutput, coldMeasurements };
  }

  private sealExecutionArtifact(
    producerWorkbenchId: string,
    payload: ExecutionResultPayload,
    parentArtifactIds: readonly string[]
  ): ArtifactEnvelope<ExecutionResultPayload> {
    const ref = this.nextArtifactId("art-exec");
    return createArtifactEnvelope({
      artifactId: ref.id,
      kind: "EXECUTION_RESULT",
      producerWorkbenchId,
      consumerWorkbenchId: DEFAULT_WORKBENCH_IDS.independentVerification,
      tenantId: this.tenantId,
      substrate: "CPU_LIVE",
      evidenceOnly: false,
      createdSeq: ref.seq,
      parentArtifactIds,
      payload,
    });
  }

  private verifyOnAgentB(
    workload: ProofWorkload,
    deliveredOutput: Int32Array,
    execArtifact: ArtifactEnvelope<ExecutionResultPayload>
  ): { payload: VerificationVerdictPayload } {
    const envelopeCheck = verifyArtifactEnvelope(
      execArtifact,
      this.tenantId,
      DEFAULT_WORKBENCH_IDS.independentVerification
    );
    if (!envelopeCheck.valid) {
      throw new Error("AGENT_B_REJECTED_ARTIFACT:" + envelopeCheck.reason);
    }
    const v = verifyIndependently(workload, deliveredOutput);
    const payload: VerificationVerdictPayload = deepFreeze({
      verdictId: "verdict-" + execArtifact.artifactId,
      verifierWorkbenchId: DEFAULT_WORKBENCH_IDS.independentVerification,
      verifier: v.verifier,
      expectedSha256: v.expectedSha256,
      actualSha256: v.actualSha256,
      bitExact: v.bitExact,
      digestMatch: v.digestMatch,
      verified: v.verified,
      verifierCpuMs: v.verifierCpuMs,
    });
    return { payload };
  }

  private sealVerdictArtifact(
    payload: VerificationVerdictPayload,
    parentArtifactIds: readonly string[]
  ): ArtifactEnvelope<VerificationVerdictPayload> {
    const ref = this.nextArtifactId("art-ver");
    return createArtifactEnvelope({
      artifactId: ref.id,
      kind: "VERIFICATION_VERDICT",
      producerWorkbenchId: DEFAULT_WORKBENCH_IDS.independentVerification,
      consumerWorkbenchId: "workspace-a",
      tenantId: this.tenantId,
      substrate: "CPU_LIVE",
      evidenceOnly: false,
      createdSeq: ref.seq,
      parentArtifactIds,
      payload,
    });
  }

  /** Privileged recovery of a quarantined Workbench (RECOVERY_OPERATOR only). */
  recoverWorkbench(caller: CallerPrincipal, workbenchId: string): RecoveryOutcome {
    const auth = authorizeCaller(caller, "coordination:recover", this.tenantId, ["RECOVERY_OPERATOR"]);
    if (!auth.authorized) {
      return deepFreeze({
        ok: false,
        status: auth.status === "REJECTED_TENANT_ISOLATION" ? "REJECTED_TENANT_ISOLATION" : "REJECTED_AUTH",
        reason: auth.reason,
        manifest: null,
      });
    }
    try {
      const manifest = this.registry.recover(workbenchId);
      this.appendAudit({
        loopId: "recovery-" + workbenchId,
        stage: "RECURSE",
        workbenchId,
        action: "RECOVER_QUARANTINED_WORKBENCH",
        outcome: "RECOVERED",
        detail: "recovered by " + caller.callerId,
      });
      this.epoch += 1;
      this.persistIfConfigured();
      return deepFreeze({ ok: true, status: "RECOVERED", reason: "WORKBENCH_RECOVERED", manifest });
    } catch (err) {
      return deepFreeze({
        ok: false,
        status: "REJECTED_STATE",
        reason: err instanceof Error ? err.message : String(err),
        manifest: null,
      });
    }
  }

  /** Clear execution experience for causal ablation while preserving provenance & audit chain. */
  clearExecutionExperience(caller: CallerPrincipal, workbenchId: string): AblationOutcome {
    const auth = authorizeCaller(caller, "coordination:ablate", this.tenantId, ["COORDINATOR"]);
    if (!auth.authorized) {
      return deepFreeze({
        ok: false,
        status: auth.status === "REJECTED_TENANT_ISOLATION" ? "REJECTED_TENANT_ISOLATION" : "REJECTED_AUTH",
        reason: auth.reason,
        workbenchId,
      });
    }
    this.experienceLedgers.set(workbenchId, new BoundedExperienceLedger(this.ledgerCapacity));
    this.appendAudit({
      loopId: "ablation-" + workbenchId,
      stage: "LEARN",
      workbenchId,
      action: "CLEAR_EXECUTION_EXPERIENCE_FOR_ABLATION",
      outcome: "CLEARED",
      detail: "cleared experience ledger for " + workbenchId + "; provenance & audit preserved",
    });
    this.epoch += 1;
    this.persistIfConfigured();
    return deepFreeze({ ok: true, status: "CLEARED", reason: "EXPERIENCE_CLEARED", workbenchId });
  }

  buildPortfolioSummary(): ReconciledPortfolioSummary {
    const manifests = this.registry.listManifests();
    const breakdown: WorkbenchAccountingSummary[] = [];
    let sumOutcomes = 0;
    let sumCpuMs = 0;
    let totalUnverifiedAdmissions = 0;
    let totalNonCommittedChargeMs = 0;

    for (const m of manifests) {
      const acc = this.ensureAccounting(m.workbenchId);
      sumOutcomes += acc.verifiedUsefulOutcomes;
      sumCpuMs = round3(sumCpuMs + acc.chargedCpuMs);
      totalUnverifiedAdmissions += acc.unverifiedAdmissions;
      totalNonCommittedChargeMs = round3(totalNonCommittedChargeMs + acc.nonCommittedChargeMs);
      breakdown.push({
        workbenchId: m.workbenchId,
        role: m.role,
        substrate: m.substrate,
        status: m.status,
        verifiedUsefulOutcomes: acc.verifiedUsefulOutcomes,
        chargedCpuMs: round3(acc.chargedCpuMs),
        unverifiedAdmissions: acc.unverifiedAdmissions,
        nonCommittedChargeMs: round3(acc.nonCommittedChargeMs),
      });
    }

    const committedLoops = [...this.idempotencyRecords.values()].filter((o) => o.status === "COMMITTED");
    const loopOutcomes = committedLoops.reduce((a, b) => a + b.verifiedUsefulOutcomes, 0);
    const loopCpuMs = round3(committedLoops.reduce((a, b) => a + b.chargedCpuMs, 0));
    const reconciled =
      loopOutcomes === sumOutcomes &&
      Math.abs(loopCpuMs - sumCpuMs) <= 0.01 &&
      totalUnverifiedAdmissions === 0 &&
      totalNonCommittedChargeMs === 0;

    return deepFreeze({
      contract: INTER_WORKBENCH_COORDINATION_CONTRACT,
      metricName: CORE_VALUE_METRIC,
      substrate: "CPU_LIVE",
      totalCommittedLoops: committedLoops.length,
      verifiedUsefulOutcomes: loopOutcomes,
      totalComputeCostCpuMs: loopCpuMs,
      totalComputeCostAtConfiguredRate: costAtConfiguredRate(loopCpuMs),
      outcomesPerComputeSecond: outcomesPerSecond(loopOutcomes, loopCpuMs),
      unverifiedAdmissions: totalUnverifiedAdmissions,
      nonCommittedChargeMs: totalNonCommittedChargeMs,
      workbenchBreakdown: breakdown,
      sumOfWorkbenchOutcomes: sumOutcomes,
      sumOfWorkbenchChargedCpuMs: sumCpuMs,
      reconciled,
    });
  }

  buildEvidenceBundle(): InterWorkbenchEvidenceBundle {
    const auditCheck = verifyAuditChain(this.auditEntries);
    if (!auditCheck.valid) {
      throw new Error(auditCheck.reason);
    }
    const unsigned = {
      schema: COORDINATION_EVIDENCE_SCHEMA,
      contract: INTER_WORKBENCH_COORDINATION_CONTRACT,
      boundaryStrip: BOUNDARY_STRIP,
      truthBoundaries: TRUTH_BOUNDARIES,
      humanApprovalPolicy: HUMAN_APPROVAL_POLICY,
      configuredCpuRate: CONFIGURED_CPU_RATE,
      manifests: this.registry.listManifests(),
      discoveryPriors: this.rankOpportunities(),
      portfolio: this.buildPortfolioSummary(),
      totalArtifacts: this.artifacts.length,
      totalAuditEntries: this.auditEntries.length,
      auditHeadSha256: auditCheck.headSha256,
    };
    return deepFreeze({
      ...unsigned,
      bundleSha256: hashOf(unsigned),
    });
  }

  getStoreFilePath(): string | null {
    return this.storeDir ? join(this.storeDir, "coordination-state.json") : null;
  }

  persistIfConfigured(): void {
    const filePath = this.getStoreFilePath();
    if (!filePath) return;
    atomicWriteJson(filePath, this.exportPersistedState());
  }

  exportPersistedState(): PersistedCoordinatorState {
    const ledgersObj: Record<string, string> = {};
    for (const [wbId, ledger] of this.experienceLedgers.entries()) {
      ledgersObj[wbId] = ledger.serialize();
    }
    const accObj: Record<string, WorkbenchRuntimeAccounting> = {};
    for (const [wbId, acc] of this.accounting.entries()) {
      accObj[wbId] = { ...acc };
    }
    const idempObj: Record<string, LoopExecutionOutcome> = {};
    for (const [k, v] of this.idempotencyRecords.entries()) {
      idempObj[k] = v;
    }

    const unsigned = {
      schema: COORDINATION_STORE_SCHEMA,
      contract: INTER_WORKBENCH_COORDINATION_CONTRACT,
      tenantId: this.tenantId,
      epoch: this.epoch,
      nextLoopSeq: this.nextLoopSeq,
      nextArtifactSeq: this.nextArtifactSeq,
      failoverCounter: this.registry.getFailoverCounter(),
      manifests: this.registry.listManifests(),
      experienceLedgers: ledgersObj,
      discoveryPriors: this.rankOpportunities(),
      artifacts: [...this.artifacts],
      auditEntries: [...this.auditEntries],
      accounting: accObj,
      idempotencyRecords: idempObj,
    };
    return {
      ...unsigned,
      storeSha256: hashOf(unsigned),
    };
  }

  hydrateFromPersistedState(parsed: PersistedCoordinatorState): void {
    if (parsed.schema !== COORDINATION_STORE_SCHEMA) {
      throw new Error("PERSISTENCE_COMMITTED_TAMPER:SCHEMA_MISMATCH");
    }
    const { storeSha256, ...unsigned } = parsed;
    if (hashOf(unsigned) !== storeSha256) {
      throw new Error("PERSISTENCE_COMMITTED_TAMPER:STORE_SHA256_MISMATCH");
    }
    if (parsed.tenantId !== this.tenantId) {
      throw new Error("PERSISTENCE_COMMITTED_TAMPER:TENANT_MISMATCH");
    }

    const auditCheck = verifyAuditChain(parsed.auditEntries);
    if (!auditCheck.valid) {
      throw new Error(auditCheck.reason);
    }

    for (const art of parsed.artifacts) {
      const check = verifyArtifactEnvelope(art, parsed.tenantId);
      if (!check.valid) {
        throw new Error("PERSISTENCE_COMMITTED_TAMPER:ARTIFACT_" + art.artifactId + "_" + check.reason);
      }
    }

    this.registry.loadManifests(parsed.manifests, parsed.failoverCounter);
    this.epoch = parsed.epoch;
    this.nextLoopSeq = parsed.nextLoopSeq;
    this.nextArtifactSeq = parsed.nextArtifactSeq;

    this.experienceLedgers.clear();
    for (const [wbId, serialized] of Object.entries(parsed.experienceLedgers)) {
      const dec = BoundedExperienceLedger.deserialize(serialized);
      if (!dec.ok) {
        throw new Error("PERSISTENCE_COMMITTED_TAMPER:LEDGER_" + wbId + "_" + dec.reason);
      }
      this.experienceLedgers.set(wbId, dec.ledger);
    }

    this.discoveryPriors.clear();
    for (const p of parsed.discoveryPriors) {
      this.discoveryPriors.set(p.signature, deepFreeze(p));
    }

    this.artifacts.length = 0;
    this.artifacts.push(...parsed.artifacts);

    this.auditEntries.length = 0;
    this.auditEntries.push(...parsed.auditEntries);
    this.auditHead = auditCheck.headSha256;

    this.accounting.clear();
    for (const [wbId, acc] of Object.entries(parsed.accounting)) {
      this.accounting.set(wbId, { ...acc });
    }

    this.idempotencyRecords.clear();
    for (const [k, v] of Object.entries(parsed.idempotencyRecords)) {
      this.idempotencyRecords.set(k, v);
    }
  }

  registerAdmittedExternalWorkbench(input: {
    readonly workbenchId: string;
    readonly displayName: string;
    readonly tenantId: string;
    readonly budgetMs?: number;
  }): void {
    if (input.tenantId !== this.tenantId) {
      throw new Error("REJECTED_TENANT_ISOLATION");
    }
    this.registry.registerAdmittedExternalWorkbench({
      workbenchId: input.workbenchId,
      displayName: input.displayName,
      tenantId: input.tenantId,
      budgetMs: input.budgetMs ?? 60_000,
    });
    this.ensureAccounting(input.workbenchId);
    this.ensureLedger(input.workbenchId);
    this.epoch += 1;
    this.persistIfConfigured();
  }

  static loadFromDisk(storeDir: string, ledgerCapacity = 32): InterWorkbenchCoordinator {
    const filePath = join(storeDir, "coordination-state.json");
    if (!existsSync(filePath)) {
      throw new Error("PERSISTENCE_STORE_NOT_FOUND:" + filePath);
    }
    const raw = readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as PersistedCoordinatorState;
    const coord = new InterWorkbenchCoordinator({
      tenantId: parsed.tenantId,
      storeDir,
      ledgerCapacity,
    });
    coord.hydrateFromPersistedState(parsed);
    return coord;
  }
}

export { ALL_COORDINATION_STAGES };
