/**
 * P0 Unified Workspace A runtime.
 *
 * One operational system:
 *   M190 discover -> M189 onboard/admit -> M188 coordinate -> CPU_LIVE execute
 *   -> independent verify -> measure -> M190 learn/feedback
 *
 * Persistence is the M185 Neon adapter (or deterministic offline SqlQueryExecutor).
 */
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  createAgentOrchestratorApiRuntime,
  type AgentOrchestratorApiRuntime,
} from "../agent-orchestrator-api";
import {
  AgentLifecycleRuntime,
  SqlLifecycleCloudStore,
} from "../agent-lifecycle";
import {
  AcquisitionIntelligenceService,
  type AcquisitionActor,
} from "../acquisition-intelligence";
import { DEFAULT_PROOF_FAMILIES } from "../autonomous-optimization-proof/proof";
import {
  CloudOrchestratorInstance,
  PostgresOrchestratorCloudStore,
  type SqlQueryExecutor,
} from "../cloud-persistence-neon";
import {
  ExternalWorkbenchOnboardingService,
  signManifestPayload,
  type ExternalWorkbenchManifestPayload,
  type OnboardingActor,
} from "../external-workbench-onboarding";
import {
  InterWorkbenchCoordinator,
  type CallerPrincipal,
  type CoordinationLoopRequest,
  type CpuFamilyId,
  type LoopExecutionOutcome,
} from "../inter-workbench-coordination";
import {
  BOUNDARY_STRIP,
  CANONICAL_WORKSPACE_ID,
  TRUTH_BOUNDARIES,
  UNIFIED_WORKSPACE_A_CONTRACT,
  UnifiedWorkspaceAError,
  type CanonicalIdentityRecord,
  type UnifiedEventRecord,
} from "./contract";
import {
  WorkspaceACloudStore,
  applyWorkspaceASchemaForIntegration,
  defaultOfflineWorkspaceAStoreDir,
  readJsonFileIfPresent,
  resolveWorkspaceASqlExecutor,
  writeJsonFileAtomic,
  type ResolvedWorkspaceASql,
} from "./persistence";

export interface UnifiedWorkspaceAConfig {
  readonly tenantId: string;
  readonly signingSecret: string | null;
  readonly sql?: SqlQueryExecutor;
  readonly localCacheDir?: string;
  readonly instanceId?: string;
}

export interface UnifiedVerticalSliceResult {
  readonly contract: typeof UNIFIED_WORKSPACE_A_CONTRACT;
  readonly tenantId: string;
  readonly workspaceId: typeof CANONICAL_WORKSPACE_ID;
  readonly opportunityId: string;
  readonly admittedWorkbenchId: string;
  readonly executionRunId: string;
  readonly loop: LoopExecutionOutcome;
  readonly identities: readonly CanonicalIdentityRecord[];
  readonly events: readonly UnifiedEventRecord[];
  readonly familyPriorsUpdated: boolean;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
}

function moduleCachePath(cacheDir: string, tenantId: string, moduleKind: string, fileName: string): string {
  return path.join(cacheDir, tenantId, moduleKind.toLowerCase(), fileName);
}

export class UnifiedWorkspaceARuntime {
  readonly tenantId: string;
  readonly workspaceId = CANONICAL_WORKSPACE_ID;
  readonly sql: ResolvedWorkspaceASql;
  readonly cloudStore: WorkspaceACloudStore;
  readonly orchestratorCloudStore: PostgresOrchestratorCloudStore;
  readonly cloudInstance: CloudOrchestratorInstance;
  readonly lifecycleRuntime: AgentLifecycleRuntime;
  readonly coordinator: InterWorkbenchCoordinator;
  readonly onboarding: ExternalWorkbenchOnboardingService;
  readonly acquisition: AcquisitionIntelligenceService;
  readonly localCacheDir: string;
  private readonly signingSecret: string | null;
  private coordinationEpoch = 0;
  private onboardingEpoch = 0;
  private acquisitionEpoch = 0;

  constructor(config: UnifiedWorkspaceAConfig) {
    this.tenantId = config.tenantId;
    this.signingSecret = config.signingSecret;
    this.sql = resolveWorkspaceASqlExecutor(config.sql);
    this.cloudStore = new WorkspaceACloudStore(this.sql.executor);
    this.orchestratorCloudStore = new PostgresOrchestratorCloudStore(this.sql.executor);
    this.localCacheDir =
      config.localCacheDir ??
      path.join(defaultOfflineWorkspaceAStoreDir(), "instances", config.instanceId ?? "default");
    fs.mkdirSync(this.localCacheDir, { recursive: true });

    this.cloudInstance = new CloudOrchestratorInstance({
      instanceId: config.instanceId ?? "workspace-a-default",
      localCacheDir: path.join(this.localCacheDir, "orchestrator-cache"),
      signingSecret: config.signingSecret,
      cloudStore: this.orchestratorCloudStore,
    });
    this.lifecycleRuntime = new AgentLifecycleRuntime({
      instanceId: config.instanceId ?? "workspace-a-default",
      localCacheDir: path.join(this.localCacheDir, "lifecycle-cache"),
      signingSecret: config.signingSecret,
      cloudStore: this.orchestratorCloudStore,
      lifecycleStore: new SqlLifecycleCloudStore(this.sql.executor),
    });

    const coordDir = path.join(this.localCacheDir, this.tenantId, "coordination");
    fs.mkdirSync(coordDir, { recursive: true });
    this.coordinator = new InterWorkbenchCoordinator({ tenantId: this.tenantId, storeDir: coordDir });
    this.onboarding = new ExternalWorkbenchOnboardingService({
      storePath: moduleCachePath(this.localCacheDir, this.tenantId, "ONBOARDING", "onboarding-store.json"),
      signingSecret: config.signingSecret,
    });
    this.acquisition = new AcquisitionIntelligenceService({
      storePath: moduleCachePath(this.localCacheDir, this.tenantId, "ACQUISITION", "acquisition-store.json"),
      signingSecret: config.signingSecret,
    });
  }

  async ensureReady(): Promise<void> {
    await applyWorkspaceASchemaForIntegration(this.sql.executor);
    await this.cloudStore.registerIdentity({
      tenantId: this.tenantId,
      identityKind: "TENANT",
      identityId: this.tenantId,
      sourceModule: "P0",
    });
    await this.cloudStore.registerIdentity({
      tenantId: this.tenantId,
      identityKind: "WORKSPACE",
      identityId: this.workspaceId,
      sourceModule: "P0",
    });
    await this.hydrateAll(false);
  }

  async hydrateAll(recordRecovery = true): Promise<void> {
    await this.hydrateModule("COORDINATION");
    await this.hydrateModule("ONBOARDING");
    await this.hydrateModule("ACQUISITION");
    if (recordRecovery) {
      await this.cloudStore.appendEvent({
        tenantId: this.tenantId,
        eventKind: "RECOVERY_HYDRATED",
        sourceModule: "P0",
        detail: "Hydrated coordination, onboarding, and acquisition from the shared M185 store.",
      });
    }
  }

  private cacheFile(moduleKind: "COORDINATION" | "ONBOARDING" | "ACQUISITION"): string {
    if (moduleKind === "COORDINATION") {
      return path.join(this.localCacheDir, this.tenantId, "coordination", "coordination-state.json");
    }
    if (moduleKind === "ONBOARDING") {
      return moduleCachePath(this.localCacheDir, this.tenantId, "ONBOARDING", "onboarding-store.json");
    }
    return moduleCachePath(this.localCacheDir, this.tenantId, "ACQUISITION", "acquisition-store.json");
  }

  private async hydrateModule(moduleKind: "COORDINATION" | "ONBOARDING" | "ACQUISITION"): Promise<void> {
    const loaded = await this.cloudStore.loadModuleStore(this.tenantId, moduleKind);
    const filePath = this.cacheFile(moduleKind);
    if (!loaded) {
      if (moduleKind === "COORDINATION") this.coordinationEpoch = 0;
      if (moduleKind === "ONBOARDING") this.onboardingEpoch = 0;
      if (moduleKind === "ACQUISITION") this.acquisitionEpoch = 0;
      return;
    }
    writeJsonFileAtomic(filePath, loaded.storeJson);
    if (moduleKind === "COORDINATION") {
      this.coordinationEpoch = loaded.epoch;
      const restored = InterWorkbenchCoordinator.loadFromDisk(
        path.join(this.localCacheDir, this.tenantId, "coordination")
      );
      this.replaceCoordinatorState(restored);
    }
    if (moduleKind === "ONBOARDING") this.onboardingEpoch = loaded.epoch;
    if (moduleKind === "ACQUISITION") this.acquisitionEpoch = loaded.epoch;
  }

  private replaceCoordinatorState(restored: InterWorkbenchCoordinator): void {
    this.coordinator.hydrateFromPersistedState(restored.exportPersistedState());
  }

  private async flushModule(moduleKind: "COORDINATION" | "ONBOARDING" | "ACQUISITION"): Promise<void> {
    if (moduleKind === "COORDINATION") {
      this.coordinator.persistIfConfigured();
    }
    const filePath = this.cacheFile(moduleKind);
    const storeJson = readJsonFileIfPresent(filePath);
    if (!storeJson) return;
    const expected =
      moduleKind === "COORDINATION"
        ? this.coordinationEpoch
        : moduleKind === "ONBOARDING"
          ? this.onboardingEpoch
          : this.acquisitionEpoch;
    const next = await this.cloudStore.commitModuleStore({
      tenantId: this.tenantId,
      moduleKind,
      expectedEpoch: expected,
      storeJson,
    });
    if (moduleKind === "COORDINATION") this.coordinationEpoch = next;
    if (moduleKind === "ONBOARDING") this.onboardingEpoch = next;
    if (moduleKind === "ACQUISITION") this.acquisitionEpoch = next;
  }

  async discoverOpportunity(actor: AcquisitionActor, familyId: CpuFamilyId, opportunityId: string): Promise<void> {
    await this.hydrateModule("ACQUISITION");
    const spec = DEFAULT_PROOF_FAMILIES.find((f) => f.familyId === familyId);
    const evidence = "unified workspace-a discovery signal for " + familyId + " (" + opportunityId + ")";
    await this.acquisition.recordDiscovery(actor, {
      idempotencyKey: "p0-discover-" + opportunityId,
      discovery: {
        opportunityId,
        tenantId: actor.tenantId,
        sourceProvenance: {
          sourceKind: "INTERNAL_BENCHMARK_SWEEP",
          sourceRef: "internal://workspace-a/unified/" + opportunityId,
          observedAt: "2026-12-22T00:00:00.000Z",
          evidence,
          substrateClaim: "CPU_LIVE",
        },
        targetFamily: familyId,
        size: spec ? spec.size : 128,
        seed: 19001,
        hypothesis: {
          kind: "STRATEGY_OPTIMIZATION_OPPORTUNITY",
          statement: "Family " + familyId + " is a verified CPU_LIVE acquisition candidate.",
        },
      },
    });
    await this.flushModule("ACQUISITION");
    await this.cloudStore.registerIdentity({
      tenantId: actor.tenantId,
      identityKind: "OPPORTUNITY",
      identityId: opportunityId,
      sourceModule: "M190",
    });
    await this.cloudStore.appendEvent({
      tenantId: actor.tenantId,
      eventKind: "OPPORTUNITY_DISCOVERED",
      sourceModule: "M190",
      opportunityId,
      detail: "Discovered " + opportunityId + " for " + familyId,
    });
  }

  async onboardAndAdmit(input: {
    readonly actor: OnboardingActor;
    readonly workbenchId: string;
    readonly approvedBy: string;
  }): Promise<void> {
    if (!this.signingSecret) {
      throw new UnifiedWorkspaceAError("SIGNING_NOT_CONFIGURED", "Signing secret is required.", 503);
    }
    await this.hydrateModule("ONBOARDING");
    const payload: ExternalWorkbenchManifestPayload = {
      schema: "aethel.external-workbench-manifest/1",
      workbenchId: input.workbenchId,
      providerOrg: "external-provider-" + input.workbenchId,
      tenantId: input.actor.tenantId,
      declaredSubstrateClass: "CPU_LIVE",
      supportedFamilies: ["int-matmul", "int-sort"],
      evidenceOnly: false,
      candidateProfile: "REFERENCE_CPU_KERNEL",
      resourceLimits: { maxCpuMs: 60000, maxMemoryMb: 256, networkEgress: "DENIED" },
    };
    const manifest = signManifestPayload(this.signingSecret, payload);
    await this.onboarding.registerCandidate(input.actor, {
      manifest,
      idempotencyKey: "p0-register-" + input.workbenchId,
    });
    await this.cloudStore.registerIdentity({
      tenantId: input.actor.tenantId,
      identityKind: "WORKBENCH",
      identityId: input.workbenchId,
      sourceModule: "M189",
    });
    await this.cloudStore.appendEvent({
      tenantId: input.actor.tenantId,
      eventKind: "WORKBENCH_REGISTERED",
      sourceModule: "M189",
      workbenchId: input.workbenchId,
      detail: "Registered external Workbench " + input.workbenchId,
    });

    const sandbox = await this.onboarding.runSandboxValidation(input.actor, input.workbenchId);
    await this.cloudStore.appendEvent({
      tenantId: input.actor.tenantId,
      eventKind: "WORKBENCH_SANDBOX_VALIDATED",
      sourceModule: "M189",
      workbenchId: input.workbenchId,
      subjectSha256: sandbox.report.reportSha256,
      detail: sandbox.record.state,
    });

    const approval = await this.onboarding.recordHumanApproval(input.actor, {
      workbenchId: input.workbenchId,
      approvedBy: input.approvedBy,
      reason: "P0 unified Workspace A admission",
      scope: "EXTERNAL_WORKBENCH_ADMISSION",
      manifestSha256: sandbox.record.manifest.manifestSha256,
    });
    const admitted = await this.onboarding.decideAdmission(
      input.actor,
      input.workbenchId,
      approval.approval.approvalId
    );
    await this.flushModule("ONBOARDING");

    if (admitted.record.state !== "ADMITTED_ACTIVE") {
      await this.cloudStore.appendEvent({
        tenantId: input.actor.tenantId,
        eventKind: "WORKBENCH_ADMISSION_REJECTED",
        sourceModule: "M189",
        workbenchId: input.workbenchId,
        detail: admitted.record.state,
      });
      throw new UnifiedWorkspaceAError("ADMISSION_REJECTED", "External Workbench was not admitted.", 409);
    }

    await this.hydrateModule("COORDINATION");
    this.coordinator.registerAdmittedExternalWorkbench({
      workbenchId: input.workbenchId,
      displayName: "Admitted external Workbench " + input.workbenchId,
      tenantId: input.actor.tenantId,
    });
    await this.flushModule("COORDINATION");
    await this.cloudStore.registerIdentity({
      tenantId: input.actor.tenantId,
      identityKind: "WORKBENCH",
      identityId: input.workbenchId,
      sourceModule: "M188",
    });
    await this.cloudStore.appendEvent({
      tenantId: input.actor.tenantId,
      eventKind: "WORKBENCH_ADMITTED",
      sourceModule: "M189",
      workbenchId: input.workbenchId,
      subjectSha256: admitted.decision.decisionSha256,
      detail: "Admitted and registered into M188 coordination fabric.",
    });
  }

  async coordinate(
    caller: CallerPrincipal,
    req: CoordinationLoopRequest
  ): Promise<LoopExecutionOutcome> {
    await this.hydrateModule("COORDINATION");
    const outcome = this.coordinator.runCoordinationLoop(caller, req);
    await this.flushModule("COORDINATION");
    const executionRunId = "run-" + this.tenantId + "-" + outcome.loopId;
    await this.cloudStore.registerIdentity({
      tenantId: this.tenantId,
      identityKind: "EXECUTION_RUN",
      identityId: executionRunId,
      sourceModule: "M188",
    });
    if (outcome.status === "COMMITTED") {
      await this.cloudStore.appendEvent({
        tenantId: this.tenantId,
        eventKind: "COORDINATION_LOOP_COMMITTED",
        sourceModule: "M188",
        executionRunId,
        workbenchId: outcome.activeExecutionWorkbenchId,
        subjectSha256: outcome.provenanceChainSha256,
        detail: outcome.familyId + " committed",
      });
      await this.cloudStore.appendEvent({
        tenantId: this.tenantId,
        eventKind: "CPU_LIVE_EXECUTED",
        sourceModule: "M188",
        executionRunId,
        workbenchId: outcome.activeExecutionWorkbenchId,
        detail: "executionCpuMs=" + String(outcome.executionCpuMs),
      });
      await this.cloudStore.appendEvent({
        tenantId: this.tenantId,
        eventKind: "INDEPENDENT_VERIFICATION",
        sourceModule: "M188",
        executionRunId,
        detail: "bitExactVerified=" + String(outcome.bitExactVerified),
      });
      await this.cloudStore.appendEvent({
        tenantId: this.tenantId,
        eventKind: "ECONOMIC_MEASUREMENT",
        sourceModule: "M188",
        executionRunId,
        detail:
          "outcomes=" +
          String(outcome.verifiedUsefulOutcomes) +
          " costMs=" +
          String(outcome.totalComputeCostCpuMs),
      });
    }
    return outcome;
  }

  async learnFromVerifiedOutcome(actor: AcquisitionActor, opportunityId: string): Promise<boolean> {
    await this.hydrateModule("ACQUISITION");
    const before = await this.acquisition.rankDiscoveryQueue(actor.tenantId);
    const validated = await this.acquisition.validateInIsolatedWorkbench(actor, {
      opportunityId,
      repeats: 2,
      idempotencyKey: "p0-learn-" + opportunityId,
    });
    await this.flushModule("ACQUISITION");
    const after = await this.acquisition.rankDiscoveryQueue(actor.tenantId);
    const updated = after.familyPriors.some((p) => {
      const prev = before.familyPriors.find((b) => b.familyId === p.familyId);
      return !prev || p.sampleCount !== prev.sampleCount || p.outcomesPerSec !== prev.outcomesPerSec;
    });
    await this.cloudStore.appendEvent({
      tenantId: actor.tenantId,
      eventKind: "ACQUISITION_FEEDBACK",
      sourceModule: "M190",
      opportunityId,
      subjectSha256: validated.feedbackEvent.eventSha256,
      detail: validated.opportunity.status,
    });
    return updated || validated.opportunity.status === "VALIDATED_PROMOTED";
  }

  async runVerticalSlice(input: {
    readonly acquisitionActor: AcquisitionActor;
    readonly onboardingActor: OnboardingActor;
    readonly coordinator: CallerPrincipal;
    readonly familyId: CpuFamilyId;
    readonly opportunityId: string;
    readonly workbenchId: string;
    readonly approvedBy: string;
  }): Promise<UnifiedVerticalSliceResult> {
    await this.ensureReady();
    await this.discoverOpportunity(input.acquisitionActor, input.familyId, input.opportunityId);
    await this.onboardAndAdmit({
      actor: input.onboardingActor,
      workbenchId: input.workbenchId,
      approvedBy: input.approvedBy,
    });
    const spec = DEFAULT_PROOF_FAMILIES.find((f) => f.familyId === input.familyId);
    const loop = await this.coordinate(input.coordinator, {
      idempotencyKey: "p0-loop-" + input.opportunityId,
      tenantId: this.tenantId,
      familyId: input.familyId,
      size: spec ? spec.size : 128,
      seed: 19001,
      repeats: 2,
      includeSiliconAdvisory: true,
    });
    const learned = await this.learnFromVerifiedOutcome(input.acquisitionActor, input.opportunityId);
    const identities = await this.cloudStore.listIdentities(this.tenantId);
    const events = await this.cloudStore.listEvents(this.tenantId);
    return {
      contract: UNIFIED_WORKSPACE_A_CONTRACT,
      tenantId: this.tenantId,
      workspaceId: this.workspaceId,
      opportunityId: input.opportunityId,
      admittedWorkbenchId: input.workbenchId,
      executionRunId: "run-" + this.tenantId + "-" + loop.loopId,
      loop,
      identities,
      events,
      familyPriorsUpdated: learned,
      boundaryStrip: BOUNDARY_STRIP,
    };
  }

  getOrchestratorApiRuntime(): AgentOrchestratorApiRuntime {
    return this.cloudInstance.apiRuntime;
  }

  async handleOrchestratorPostIntent(request: Request): Promise<NextResponse> {
    return this.cloudInstance.handlePostIntent(request);
  }
}

let activeUnified: UnifiedWorkspaceARuntime | null = null;

export function setActiveUnifiedWorkspaceARuntime(runtime: UnifiedWorkspaceARuntime | null): void {
  activeUnified = runtime;
}

export async function getActiveUnifiedWorkspaceARuntime(
  tenantId = "tenant-alpha"
): Promise<UnifiedWorkspaceARuntime> {
  if (activeUnified) return activeUnified;
  const runtime = new UnifiedWorkspaceARuntime({
    tenantId,
    signingSecret: process.env.AETHEL_AGENT_TOKEN_SECRET?.trim() || null,
    instanceId: process.env.AETHEL_INSTANCE_ID?.trim() || "workspace-a-http",
  });
  await runtime.ensureReady();
  activeUnified = runtime;
  return runtime;
}

export { TRUTH_BOUNDARIES, createAgentOrchestratorApiRuntime };
