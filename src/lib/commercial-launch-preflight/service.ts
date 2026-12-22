/**
 * M197 - CommercialLaunchPreflightService
 * Contract: aethel.commercial-launch-preflight/1
 *
 * 1. runProductionPreflight: evaluates production env booleans (never secrets),
 *    12 core Neon tables + 2 additive M197 archive tables, and 7-stage
 *    Compute / Silicon pipeline integrity, returning a sealed certificate.
 * 2. executeControlledPilotReplay: runs live M195 (M188-M191) for a declared
 *    pilot, emits 7-stage customer pipeline receipts keeping Virtual Silicon
 *    strictly SIMULATION_ONLY + evidenceOnly: true in PROOF_EVIDENCE and
 *    ACCEPTANCE_REVIEW only, and archives durably into PilotDossierArchiveStore.
 * 3. replayAndVerifyArchivedPilot: cross-instance cold-restart replay that
 *    re-verifies archive hash, HMAC signature, audit chain, inner M195 dossier,
 *    and honest truth boundaries fail-closed.
 */
import type { CommercialStage } from "../commercial-progression";
import { CommercialProofDossierService } from "../commercial-proof-dossier";
import {
  BOUNDARY_STRIP,
  COMMERCIAL_LAUNCH_PREFLIGHT_CONTRACT,
  CORE_NEON_TABLES,
  CORE_VALUE_METRIC,
  HONEST_BOUNDARIES,
  LAUNCH_PREFLIGHT_HONEST_SCOPE_LIMITS,
  LaunchPreflightError,
  M197_ARCHIVE_SCHEMA_REL_PATH,
  M197_ARCHIVE_TABLES,
  PILOT_DOSSIER_ARCHIVE_SCHEMA,
  PILOT_PIPELINE_STAGES,
  PREFLIGHT_REPORT_SCHEMA,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  canonicalSha256,
  signDigestHmac,
  verifyDigestHmac,
  type CustomerPilotSpec,
  type EnvReadinessFlags,
  type LaunchReadinessStatus,
  type PilotDossierArchivePayload,
  type PilotPipelineStageReceipt,
  type PilotReplayVerificationResult,
  type PipelinePreflightCheck,
  type ProductionPreflightPayload,
  type ProductionPreflightReport,
  type SchemaReadinessSummary,
  type SealedPilotDossierArchiveRecord,
} from "./contract";
import { PilotDossierArchiveStore, verifyPilotAuditChain, type ArchiveCommitResult } from "./store";

const STAGE_OWNER_MAP: Readonly<Record<CommercialStage, PilotPipelineStageReceipt["owner"]>> = Object.freeze({
  COMMERCIAL_ENTRY: "Commercial Entry",
  WORKSPACE_A_INTAKE: "Workspace A",
  WORKBENCH_B_EXECUTION: "Workbench B",
  PROOF_EVIDENCE: "Proof & Acceptance",
  ACCEPTANCE_REVIEW: "Proof & Acceptance",
  PAID_CONVERSION_APPROVAL: "Commercial Entry",
  WORKSPACE_A_ACTIVE_LOOP: "Workspace A",
  CLOSED_DECLINED: "Commercial Entry",
});

function buildSevenStagePipelineReceipts(input: {
  readonly tenantId: string;
  readonly pilotId: string;
  readonly customerLabel: string;
  readonly includeVirtualSiliconAnnex: boolean;
  readonly dossierSha256: string;
}): readonly PilotPipelineStageReceipt[] {
  return PILOT_PIPELINE_STAGES.map((stage, idx) => {
    const isVsAllowed = (VIRTUAL_SILICON_ALLOWED_STAGES as readonly string[]).includes(stage);
    const virtualSiliconAttached = isVsAllowed && input.includeVirtualSiliconAnnex;
    const executionSubstrate: "CPU_LIVE" | "CONTROL_PLANE" =
      stage === "WORKBENCH_B_EXECUTION" ? "CPU_LIVE" : "CONTROL_PLANE";
    const status: PilotPipelineStageReceipt["status"] =
      stage === "PAID_CONVERSION_APPROVAL" ? "GATED_HUMAN_APPROVAL" : "VERIFIED_COMPLETE";

    let summary = "";
    switch (stage) {
      case "COMMERCIAL_ENTRY":
        summary = "Controlled Compute/Silicon pilot admitted for " + input.customerLabel + " under CPU_LIVE boundary.";
        break;
      case "WORKSPACE_A_INTAKE":
        summary = "Workspace A normalized workload intent and assigned bounded CPU_LIVE execution plan.";
        break;
      case "WORKBENCH_B_EXECUTION":
        summary = "Workbench B executed live CPU_LIVE workload families with independent bit-exact oracle verification.";
        break;
      case "PROOF_EVIDENCE":
        summary = virtualSiliconAttached
          ? "Proof evidence sealed with CPU_LIVE receipts plus SIMULATION_ONLY Virtual Silicon annex (evidenceOnly: true)."
          : "Proof evidence sealed with CPU_LIVE receipts only (Virtual Silicon annex omitted by request).";
        break;
      case "ACCEPTANCE_REVIEW":
        summary = virtualSiliconAttached
          ? "Acceptance review verified signed M195 dossier with Virtual Silicon clearly marked SIMULATION_ONLY / evidenceOnly: true."
          : "Acceptance review verified signed M195 CPU_LIVE-only dossier.";
        break;
      case "PAID_CONVERSION_APPROVAL":
        summary = "Commercial conversion remains gated on explicit human approval; zero billing writes or outbound messages executed.";
        break;
      case "WORKSPACE_A_ACTIVE_LOOP":
        summary = "Verified receipts committed back to Workspace A for bounded recursive reuse; Acquisition gate LOCKED (0 of 5).";
        break;
      default:
        summary = "Pipeline stage recorded.";
    }

    const body = {
      index: idx + 1,
      stage,
      owner: STAGE_OWNER_MAP[stage],
      executionSubstrate,
      virtualSiliconAttached,
      virtualSiliconSubstrate: virtualSiliconAttached ? ("SIMULATION_ONLY" as const) : null,
      virtualSiliconEvidenceOnly: virtualSiliconAttached ? (true as const) : null,
      status,
      summary,
      tenantId: input.tenantId,
      pilotId: input.pilotId,
      dossierSha256: input.dossierSha256,
    };
    const stageSha256 = canonicalSha256(body);
    return {
      index: body.index,
      stage: body.stage,
      owner: body.owner,
      executionSubstrate: body.executionSubstrate,
      virtualSiliconAttached: body.virtualSiliconAttached,
      virtualSiliconSubstrate: body.virtualSiliconSubstrate,
      virtualSiliconEvidenceOnly: body.virtualSiliconEvidenceOnly,
      status: body.status,
      summary: body.summary,
      stageSha256,
    };
  });
}

function validatePipelineReceipts(
  receipts: readonly PilotPipelineStageReceipt[],
  includeVirtualSiliconAnnex: boolean
): boolean {
  if (receipts.length !== PILOT_PIPELINE_STAGES.length) return false;
  for (let i = 0; i < PILOT_PIPELINE_STAGES.length; i += 1) {
    const r = receipts[i];
    if (r.stage !== PILOT_PIPELINE_STAGES[i] || r.index !== i + 1) return false;
    const isVsAllowed = (VIRTUAL_SILICON_ALLOWED_STAGES as readonly string[]).includes(r.stage);
    if (!isVsAllowed && r.virtualSiliconAttached) return false;
    if (r.virtualSiliconAttached) {
      if (!includeVirtualSiliconAnnex) return false;
      if (r.virtualSiliconSubstrate !== "SIMULATION_ONLY" || r.virtualSiliconEvidenceOnly !== true) return false;
    }
    if (r.stage === "WORKBENCH_B_EXECUTION" && r.executionSubstrate !== "CPU_LIVE") return false;
    if (r.stage === "PAID_CONVERSION_APPROVAL" && r.status !== "GATED_HUMAN_APPROVAL") return false;
  }
  return true;
}

export class CommercialLaunchPreflightService {
  private readonly dossierService: CommercialProofDossierService;

  constructor(dossierService?: CommercialProofDossierService) {
    this.dossierService = dossierService ?? new CommercialProofDossierService();
  }

  async runProductionPreflight(input: {
    readonly tenantId: string;
    readonly envFlags: EnvReadinessFlags;
    readonly store: PilotDossierArchiveStore | null;
    readonly signingSecret: string | null;
    readonly evaluatedAt?: string;
  }): Promise<ProductionPreflightReport> {
    const tenantId = input.tenantId.trim();
    if (!tenantId) {
      throw new LaunchPreflightError("INVALID_REQUEST", "tenantId is required.", 422);
    }

    let schemaReadiness: SchemaReadinessSummary;
    if (!input.store) {
      schemaReadiness = {
        inspected: false,
        backendKind: null,
        status: "NOT_CONFIGURED",
        corePresentCount: 0,
        coreRequiredCount: CORE_NEON_TABLES.length,
        archivePresentCount: 0,
        archiveRequiredCount: M197_ARCHIVE_TABLES.length,
        schemaAutoApplied: false,
        archiveSchemaRelPath: M197_ARCHIVE_SCHEMA_REL_PATH,
        tables: [
          ...CORE_NEON_TABLES.map((tableName) => ({ tableName, group: "CORE_NEON" as const, present: false })),
          ...M197_ARCHIVE_TABLES.map((tableName) => ({ tableName, group: "M197_ARCHIVE" as const, present: false })),
        ],
      };
    } else {
      try {
        schemaReadiness = await input.store.inspectSchemaTables();
      } catch {
        schemaReadiness = {
          inspected: false,
          backendKind: input.store.backendKind,
          status: "UNREACHABLE",
          corePresentCount: 0,
          coreRequiredCount: CORE_NEON_TABLES.length,
          archivePresentCount: 0,
          archiveRequiredCount: M197_ARCHIVE_TABLES.length,
          schemaAutoApplied: false,
          archiveSchemaRelPath: M197_ARCHIVE_SCHEMA_REL_PATH,
          tables: [
            ...CORE_NEON_TABLES.map((tableName) => ({ tableName, group: "CORE_NEON" as const, present: false })),
            ...M197_ARCHIVE_TABLES.map((tableName) => ({ tableName, group: "M197_ARCHIVE" as const, present: false })),
          ],
        };
      }
    }

    const pipelineCheck: PipelinePreflightCheck = {
      stagesVerified: PILOT_PIPELINE_STAGES,
      stageCount: PILOT_PIPELINE_STAGES.length,
      liveExecutionSubstrate: "CPU_LIVE",
      virtualSiliconAllowedStages: VIRTUAL_SILICON_ALLOWED_STAGES,
      virtualSiliconEvidenceOnly: true,
      virtualSiliconSubstrate: "SIMULATION_ONLY",
      pipelineIntact: PILOT_PIPELINE_STAGES.length === 7,
    };

    const operatorNextSteps: string[] = [];
    if (!input.envFlags.DATABASE_URL) {
      operatorNextSteps.push("Set DATABASE_URL in Vercel Production environment variables and redeploy.");
    }
    if (!input.envFlags.AETHEL_AGENT_TOKEN_SECRET) {
      operatorNextSteps.push(
        "Set AETHEL_AGENT_TOKEN_SECRET in Vercel Production environment variables to accept signed HMAC-SHA256 bearer tokens on orchestrator routes."
      );
    }
    if (schemaReadiness.status === "PARTIAL_CORE" || schemaReadiness.status === "UNREACHABLE") {
      operatorNextSteps.push(
        "Verify all 12 core aethel_* tables (M185, M186/Workspace A, M193) exist in Neon production neondb."
      );
    }
    if (schemaReadiness.status === "ARCHIVE_PENDING") {
      operatorNextSteps.push(
        "Optional: apply " + M197_ARCHIVE_SCHEMA_REL_PATH + " in Neon SQL Editor to enable persistent M197 pilot dossier archival."
      );
    }

    let readinessStatus: LaunchReadinessStatus = "ACTION_REQUIRED";
    if (
      input.envFlags.DATABASE_URL &&
      input.envFlags.AETHEL_AGENT_TOKEN_SECRET &&
      schemaReadiness.status === "READY" &&
      pipelineCheck.pipelineIntact
    ) {
      readinessStatus = "READY_FOR_CONTROLLED_PILOT";
    } else if (
      input.envFlags.DATABASE_URL &&
      input.envFlags.AETHEL_AGENT_TOKEN_SECRET &&
      schemaReadiness.status === "ARCHIVE_PENDING" &&
      pipelineCheck.pipelineIntact
    ) {
      readinessStatus = "READY_CORE_ONLY_ARCHIVE_OPTIONAL";
    }

    const payload: ProductionPreflightPayload = {
      schema: PREFLIGHT_REPORT_SCHEMA,
      contract: COMMERCIAL_LAUNCH_PREFLIGHT_CONTRACT,
      tenantId,
      vertical: "COMPUTE_SILICON",
      coreValueMetric: CORE_VALUE_METRIC,
      evaluatedAt: input.evaluatedAt ?? new Date().toISOString(),
      readinessStatus,
      envFlags: {
        DATABASE_URL: Boolean(input.envFlags.DATABASE_URL),
        AETHEL_AGENT_TOKEN_SECRET: Boolean(input.envFlags.AETHEL_AGENT_TOKEN_SECRET),
      },
      schemaReadiness,
      pipelineCheck,
      operatorNextSteps,
      externalInteractionPolicy: {
        outboundMessagesSent: 0,
        billingWrites: 0,
        stripeCalls: 0,
        ddlAutoApplied: false,
      },
      honestBoundaries: HONEST_BOUNDARIES,
      boundaryStrip: BOUNDARY_STRIP,
      honestScopeLimits: LAUNCH_PREFLIGHT_HONEST_SCOPE_LIMITS,
    };

    const reportSha256 = canonicalSha256(payload);
    const signature = input.signingSecret ? signDigestHmac(reportSha256, input.signingSecret) : null;
    return { ...payload, reportSha256, signature };
  }

  async executeControlledPilotReplay(input: {
    readonly spec: CustomerPilotSpec;
    readonly store: PilotDossierArchiveStore;
    readonly instanceId: string;
    readonly expectedEpoch: number;
    readonly signingSecret: string;
    readonly nowIso?: string;
  }): Promise<{
    readonly record: SealedPilotDossierArchiveRecord;
    readonly commit: ArchiveCommitResult;
  }> {
    const pilotId = input.spec.pilotId.trim();
    const tenantId = input.spec.tenantId.trim();
    const customerLabel = input.spec.customerLabel.trim();
    if (!pilotId || !/^[a-zA-Z0-9._-]{2,80}$/.test(pilotId)) {
      throw new LaunchPreflightError("INVALID_REQUEST", "pilotId must be 2-80 alphanumeric/._- characters.", 422);
    }
    if (!tenantId) {
      throw new LaunchPreflightError("INVALID_REQUEST", "tenantId is required.", 422);
    }
    if (!customerLabel) {
      throw new LaunchPreflightError("INVALID_REQUEST", "customerLabel is required.", 422);
    }
    if (input.spec.workloadKind === "EXTERNAL_CUSTOMER") {
      throw new LaunchPreflightError(
        "UNSUPPORTED_EXTERNAL_CUSTOMER_PROOF",
        "Controlled pilot replay refuses unverified EXTERNAL_CUSTOMER claims; Acquisition gate remains LOCKED (0 of 5).",
        422
      );
    }
    if (!input.signingSecret || !input.signingSecret.trim()) {
      throw new LaunchPreflightError("INVALID_REQUEST", "signingSecret is required to seal archived pilot dossiers.", 503);
    }

    const includeVirtualSiliconAnnex = input.spec.includeVirtualSiliconAnnex !== false;
    const generated = await this.dossierService.generateDossier({
      tenantId,
      signingSecret: input.signingSecret,
      includeVirtualSiliconAnnex,
      workloadKind: "CONTROLLED_INTERNAL",
    });

    const selfCheck = this.dossierService.verifyDossier(generated.dossier, input.signingSecret);
    if (!selfCheck.valid) {
      throw new LaunchPreflightError(
        "DOSSIER_SELF_VERIFICATION_FAILED",
        "Generated M195 dossier failed self-verification before archival.",
        500
      );
    }

    const archivedAt = input.nowIso ?? new Date().toISOString();
    const nextEpoch = input.expectedEpoch + 1;
    const pipelineStages = buildSevenStagePipelineReceipts({
      tenantId,
      pilotId,
      customerLabel,
      includeVirtualSiliconAnnex,
      dossierSha256: generated.dossier.dossierSha256,
    });

    const payload: PilotDossierArchivePayload = {
      schema: PILOT_DOSSIER_ARCHIVE_SCHEMA,
      contract: COMMERCIAL_LAUNCH_PREFLIGHT_CONTRACT,
      tenantId,
      pilotId,
      customerLabel,
      workloadKind: "CONTROLLED_INTERNAL",
      vertical: "COMPUTE_SILICON",
      coreValueMetric: CORE_VALUE_METRIC,
      includeVirtualSiliconAnnex,
      notes: (input.spec.notes ?? "").trim(),
      epoch: nextEpoch,
      archivedByInstance: input.instanceId,
      archivedAt,
      pipelineStages,
      dossierSha256: generated.dossier.dossierSha256,
      dossierSignature: generated.dossier.signature,
      dossier: generated.dossier,
      honestBoundaries: HONEST_BOUNDARIES,
      boundaryStrip: BOUNDARY_STRIP,
    };

    const recordSha256 = canonicalSha256(payload);
    const archiveSignature = signDigestHmac(recordSha256, input.signingSecret);
    const record: SealedPilotDossierArchiveRecord = {
      ...payload,
      recordSha256,
      archiveSignature,
    };

    const commit = await input.store.archivePilotDossier({
      record,
      expectedEpoch: input.expectedEpoch,
      instanceId: input.instanceId,
      auditAction: nextEpoch === 1 ? "PILOT_REPLAY_EXECUTED" : "DOSSIER_ARCHIVED",
      auditDetail: "Sealed M195 dossier archived for pilot " + pilotId + " at epoch " + String(nextEpoch),
      recordedAt: archivedAt,
    });

    return { record, commit };
  }

  async replayAndVerifyArchivedPilot(input: {
    readonly tenantId: string;
    readonly pilotId: string;
    readonly store: PilotDossierArchiveStore;
    readonly signingSecret: string;
  }): Promise<PilotReplayVerificationResult> {
    const loaded = await input.store.loadAndVerifyPilotDossier({
      tenantId: input.tenantId,
      pilotId: input.pilotId,
      signingSecret: input.signingSecret,
    });

    const { recordSha256, archiveSignature, ...payload } = loaded.record;
    const archiveDigestValid = canonicalSha256(payload) === recordSha256;
    const archiveSignatureValid = verifyDigestHmac(recordSha256, archiveSignature, input.signingSecret);
    const chainCheck = verifyPilotAuditChain(loaded.auditEntries, input.tenantId, input.pilotId);
    const innerCheck = this.dossierService.verifyDossier(loaded.record.dossier, input.signingSecret);
    const pipelineBoundaryValid =
      validatePipelineReceipts(loaded.record.pipelineStages, loaded.record.includeVirtualSiliconAnnex) &&
      loaded.record.honestBoundaries.liveCustomerExecutionSubstrate === "CPU_LIVE" &&
      loaded.record.honestBoundaries.virtualSilicon === "SIMULATION_ONLY" &&
      loaded.record.honestBoundaries.virtualSiliconEvidenceOnly === true &&
      loaded.record.honestBoundaries.acquisitionGate === "Acquisition gate LOCKED (0 of 5)";

    const valid =
      archiveDigestValid &&
      archiveSignatureValid &&
      chainCheck.valid &&
      innerCheck.valid &&
      pipelineBoundaryValid;

    return {
      valid,
      tenantId: input.tenantId,
      pilotId: input.pilotId,
      epoch: loaded.epoch,
      recordSha256,
      dossierSha256: loaded.record.dossierSha256,
      auditEntryCount: loaded.auditEntries.length,
      auditHeadSha256: loaded.auditHeadSha256,
      archiveDigestValid,
      archiveSignatureValid,
      auditChainValid: chainCheck.valid,
      innerDossierValid: innerCheck.valid,
      pipelineBoundaryValid,
      record: loaded.record,
      auditEntries: loaded.auditEntries,
    };
  }
}
