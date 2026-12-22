/**
 * M201 - Unified Recursive self() Commercial Core & Cross-Workbench Synthesis
 * (aethel.recursive-self-core/1).
 *
 * Composes Shiyan's first vertical (COMPUTE_SILICON) into a bounded recursive
 * self(state) -> nextState commercial synthesis engine across 1..3 generations:
 *   1. Workspace A Discovery & Prior Selection (ranked from prior generation's
 *      measured CPU_LIVE efficiency — never hardcoded)
 *   2. Multi-Workbench Coordination & Live CPU_LIVE Execution (live M188
 *      InterWorkbenchCoordinator with manifest verification & bit-exact checks)
 *   3. Proof & Acceptance Synthesis (live M198 CustomerPilotAcceptanceService
 *      baseline-vs-optimized CPU_LIVE + M172 bit-exact oracle + 7-stage pipeline
 *      + optional M194 SIMULATION_ONLY evidenceOnly: true annex + optional live
 *      M195 CommercialProofDossierService commercial proof anchor)
 *   4. Hash-Chained Self-State Evolution (prevSelfStateDigest -> selfStateDigest)
 *      carrying cumulative Verified useful outcomes / Total compute cost and
 *      updated Workspace A priors back into WORKSPACE_A_ACTIVE_LOOP.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import { CommercialProofDossierService } from "../commercial-proof-dossier/generator";
import { CustomerPilotAcceptanceService } from "../customer-pilot-acceptance/service";
import {
  InterWorkbenchCoordinator,
  verifyManifest,
  type CallerPrincipal,
  type LoopExecutionOutcome,
} from "../inter-workbench-coordination";
import {
  ACQUISITION_GATE_NOTE,
  BOUNDARY_STRIP,
  CORE_VALUE_METRIC,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  PILOT_PIPELINE_STAGES,
  PILOT_WORKLOAD_CATALOG,
  RECURSIVE_SELF_CORE_CONTRACT,
  RECURSIVE_SELF_GOVERNANCE_INVARIANTS,
  RECURSIVE_SELF_HONEST_SCOPE_LIMITS,
  RECURSIVE_SELF_MAX_GENERATIONS,
  RECURSIVE_SELF_MIN_GENERATIONS,
  RECURSIVE_SELF_SNAPSHOT_SCHEMA,
  RECURSIVE_SELF_STATE_GENESIS,
  RECURSIVE_SELF_VALID_FAMILIES,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  isComputeSiliconVertical,
  outcomesPerComputeSecond,
  round3,
  round6,
  timingSafeHexEqual,
  type GenerationFamilyTelemetry,
  type InterWorkbenchSynthesisEvidence,
  type RecursiveSelfDossierAnchor,
  type RecursiveSelfGenerationInput,
  type RecursiveSelfGenerationRecord,
  type RecursiveSelfSnapshot,
  type RecursiveSelfSnapshotPayload,
  type RecursiveSelfState,
  type SnapshotVerificationResult,
  type ValidatedRecursiveSelfSpec,
  type WorkspaceAPriorEntry,
} from "./contract";

export type RecursiveSelfErrorCode =
  | "INVALID_REQUEST"
  | "VERTICAL_SEPARATION_VIOLATION"
  | "SIGNING_NOT_CONFIGURED"
  | "LINEAGE_BROKEN"
  | "SYNTHESIS_INVARIANT_VIOLATED";

export class RecursiveSelfCoreError extends Error {
  readonly code: RecursiveSelfErrorCode;
  readonly httpStatus: number;
  readonly detail: Record<string, unknown>;

  constructor(
    code: RecursiveSelfErrorCode,
    message: string,
    httpStatus = 400,
    detail: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "RecursiveSelfCoreError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

export interface RunRecursiveSelfResult {
  readonly snapshot: RecursiveSelfSnapshot;
  readonly markdown: string;
}

export interface StepSelfResult {
  readonly generationRecord: RecursiveSelfGenerationRecord;
  readonly nextState: RecursiveSelfState;
}

const TENANT_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{1,127}$/;
const ORG_RE = /^[a-z0-9][a-z0-9_-]{1,62}$/;

function defaultSizeForFamily(familyId: CpuFamilyId): number {
  const entry = PILOT_WORKLOAD_CATALOG.find((e) => e.familyId === familyId);
  return entry ? entry.defaultSize : 96;
}

function buildGenesisPriors(families: readonly CpuFamilyId[]): readonly WorkspaceAPriorEntry[] {
  const weight = round6(1 / families.length);
  return deepFreeze(
    families.map((familyId, idx) => ({
      familyId,
      rank: idx + 1,
      weight,
      observedEfficiencyRatio: 1,
      observedOptimizedOutcomesPerSec: 0,
      verifiedBitExact: true,
      source: "GENESIS_DEFAULT" as const,
    }))
  );
}

function buildGenesisState(spec: ValidatedRecursiveSelfSpec): RecursiveSelfState {
  return deepFreeze({
    generation: 0,
    tenantId: spec.tenantId,
    organizationHandle: spec.organizationHandle,
    vertical: "COMPUTE_SILICON" as const,
    prevSelfStateDigest: RECURSIVE_SELF_STATE_GENESIS,
    selfStateDigest: RECURSIVE_SELF_STATE_GENESIS,
    activeStage: "WORKSPACE_A_ACTIVE_LOOP" as const,
    cumulativeVerifiedOutcomes: 0,
    cumulativeComputeCostCpuMs: 0,
    cumulativeOutcomesPerSec: 0,
    nextGenerationPriors: buildGenesisPriors(spec.workloadFamilies),
  });
}

function rankNextPriorsFromMeasuredTelemetry(
  families: readonly GenerationFamilyTelemetry[]
): readonly WorkspaceAPriorEntry[] {
  // Rank strictly by real observed CPU_LIVE efficiency ratio (descending),
  // tie-broken by measured optimized outcomes/s (descending) and deterministic familyId.
  const sorted = [...families].sort((a, b) => {
    if (b.measuredEfficiencyRatio !== a.measuredEfficiencyRatio) {
      return b.measuredEfficiencyRatio - a.measuredEfficiencyRatio;
    }
    if (b.optimizedOutcomesPerSec !== a.optimizedOutcomesPerSec) {
      return b.optimizedOutcomesPerSec - a.optimizedOutcomesPerSec;
    }
    return a.familyId.localeCompare(b.familyId);
  });

  const rawScores = sorted.map((f) => Math.max(0.001, f.measuredEfficiencyRatio));
  const totalScore = rawScores.reduce((acc, s) => acc + s, 0);

  return deepFreeze(
    sorted.map((f, idx) => ({
      familyId: f.familyId,
      rank: idx + 1,
      weight: round6(rawScores[idx] / totalScore),
      observedEfficiencyRatio: f.measuredEfficiencyRatio,
      observedOptimizedOutcomesPerSec: f.optimizedOutcomesPerSec,
      verifiedBitExact: f.bitExactVerified,
      source: "MEASURED_CPU_LIVE_FEEDBACK" as const,
    }))
  );
}

function runM188GenerationCoordination(
  tenantId: string,
  generation: number,
  orderedFamilies: readonly CpuFamilyId[],
  seed: number
): InterWorkbenchSynthesisEvidence {
  const tempDir = mkdtempSync(join(tmpdir(), "shiyan-m201-m188-"));
  try {
    const coordinator = new InterWorkbenchCoordinator({ tenantId, storeDir: tempDir });
    const manifests = coordinator.listManifests();
    const verifiedManifests = manifests.filter((m) => verifyManifest(m)).length;
    if (verifiedManifests !== manifests.length || verifiedManifests === 0) {
      throw new RecursiveSelfCoreError(
        "SYNTHESIS_INVARIANT_VIOLATED",
        "M188 inter-workbench manifest verification failed.",
        500
      );
    }

    const caller: CallerPrincipal = {
      callerId: "m201-recursive-self-coordinator",
      role: "COORDINATOR",
      tenantId,
      scopes: ["coordination:run", "coordination:read", "coordination:ablate"],
    };

    const outcomes: LoopExecutionOutcome[] = [];
    for (let i = 0; i < orderedFamilies.length; i++) {
      const familyId = orderedFamilies[i];
      const outcome = coordinator.runCoordinationLoop(caller, {
        idempotencyKey: "m201-gen-" + String(generation) + "-" + familyId + "-" + String(i),
        tenantId,
        familyId,
        size: defaultSizeForFamily(familyId),
        seed: seed + generation * 31 + i,
      });
      outcomes.push(outcome);
    }

    const verifiedCount = outcomes.filter((o) => o.bitExactVerified && o.status === "COMMITTED").length;
    const coordinationSha256 = digestOf({
      generation,
      orderedFamilies,
      loopDigests: outcomes.map((o) => ({
        loopId: o.loopId,
        familyId: o.familyId,
        status: o.status,
        bitExactVerified: o.bitExactVerified,
        provenanceChainSha256: o.provenanceChainSha256,
      })),
    });

    return deepFreeze({
      milestone: "M188" as const,
      contract: "aethel.inter-workbench-coordination/1" as const,
      workbenchesVerified: verifiedManifests,
      loopsExecuted: outcomes.length,
      loopsVerifiedBitExact: verifiedCount,
      orderedFamiliesExecuted: [...orderedFamilies],
      coordinationSha256,
    });
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

export function renderRecursiveSelfMarkdown(snapshot: RecursiveSelfSnapshot): string {
  const lines: string[] = [
    "# Shiyan Recursive self() Commercial Core Synthesis Report",
    "",
    "- **Contract:** `" + snapshot.schemaVersion + "`",
    "- **Synthesis ID:** `" + snapshot.synthesisId + "`",
    "- **Tenant:** `" + snapshot.spec.tenantId + "` | **Organization:** `" + snapshot.spec.organizationHandle + "`",
    "- **Vertical:** `" + snapshot.spec.vertical + "`",
    "- **Core Value Metric:** " + snapshot.aggregate.metricName + " (`" + snapshot.aggregate.unit + "`, `" + snapshot.aggregate.substrate + "`)",
    "- **Generations Executed:** " + String(snapshot.aggregate.totalGenerations) + " | **Lineage Verified:** " + String(snapshot.lineageVerified),
    "- **Cumulative Verified Outcomes:** " + String(snapshot.aggregate.totalVerifiedOutcomes),
    "- **Cumulative Compute Cost:** " + String(snapshot.aggregate.totalComputeCostCpuMs) + " CPU ms",
    "- **Cumulative Throughput:** " + String(snapshot.aggregate.cumulativeOutcomesPerSec) + " outcomes/s",
    "- **Top Workspace A Prior Family:** `" + snapshot.aggregate.topPriorFamily + "`",
    "- **M195 Proof Dossier Anchor:** " + (snapshot.dossierAnchor.included && snapshot.dossierAnchor.dossierSha256 ? "`" + snapshot.dossierAnchor.dossierSha256 + "`" : "not-requested"),
    "- **Snapshot SHA-256:** `" + snapshot.snapshotSha256 + "`",
    "",
    "## Generation Evolution (self(state) -> nextState)",
    "",
    "| Gen | Prior Order | Baseline (outcomes/s) | Optimized (outcomes/s) | Ratio | Bit-Exact | VS Annex | Prev Digest | Self Digest |",
    "| --- | --- | ---: | ---: | ---: | --- | --- | --- | --- |",
  ];

  for (const g of snapshot.generations) {
    lines.push(
      "| " +
        String(g.generation) +
        " | " +
        g.priorOrderApplied.join(" -> ") +
        " | " +
        String(g.generationBaselineOutcomesPerSec) +
        " | " +
        String(g.generationOptimizedOutcomesPerSec) +
        " | " +
        String(g.generationEfficiencyRatio) +
        "x | " +
        (g.allFamiliesBitExact ? "PASS" : "FAIL") +
        " | " +
        (g.virtualSiliconAnnex.included ? "SIMULATION_ONLY (evidenceOnly)" : "CPU_ONLY") +
        " | `" +
        g.prevSelfStateDigest.slice(0, 12) +
        "` | `" +
        g.selfStateDigest.slice(0, 12) +
        "` |"
    );
  }

  lines.push(
    "",
    "## Final Workspace A Discovery Priors (Measured CPU_LIVE Feedback)",
    "",
    "| Rank | Family | Weight | Observed Efficiency Ratio | Optimized (outcomes/s) | Source |",
    "| ---: | --- | ---: | ---: | ---: | --- |"
  );

  for (const p of snapshot.finalState.nextGenerationPriors) {
    lines.push(
      "| " +
        String(p.rank) +
        " | `" +
        p.familyId +
        "` | " +
        String(p.weight) +
        " | " +
        String(p.observedEfficiencyRatio) +
        "x | " +
        String(p.observedOptimizedOutcomesPerSec) +
        " | `" +
        p.source +
        "` |"
    );
  }

  lines.push(
    "",
    "## Workbench Network Scope & Hardware Trajectory",
    "",
    "- **Active First Vertical:** `" + snapshot.workbenchNetworkScope.activeFirstVertical + "` (Core Trio: " + snapshot.workbenchNetworkScope.coreTrio.map((v) => "`" + v.verticalId + "` (" + v.status + ")").join(", ") + ")",
    "- **Additional Separate Verticals:** " + snapshot.workbenchNetworkScope.additionalVerticals.map((v) => "`" + v.verticalId + "` (" + v.status + ")").join(", "),
    "- **Partner Onboarding Scope:** `" + snapshot.workbenchNetworkScope.partnerWorkbenchOnboarding.milestone + "` (`" + snapshot.workbenchNetworkScope.partnerWorkbenchOnboarding.contract + "`, `" + snapshot.workbenchNetworkScope.partnerWorkbenchOnboarding.isolationPolicy + "`) — " + snapshot.workbenchNetworkScope.partnerWorkbenchOnboarding.compoundingNetworkEffect,
    "- **Multiscale Hardware Trajectory:** `" + snapshot.workbenchNetworkScope.multiscaleHardwareTrajectory.milestone + "` (" + snapshot.workbenchNetworkScope.multiscaleHardwareTrajectory.scaleTiers.join(" -> ") + ", `" + snapshot.workbenchNetworkScope.multiscaleHardwareTrajectory.substrate + "`, `evidenceOnly: true`, Physical chip `" + snapshot.workbenchNetworkScope.multiscaleHardwareTrajectory.physicalChip + "`, Physical board `" + snapshot.workbenchNetworkScope.multiscaleHardwareTrajectory.physicalBoard + "`)",
    "",
    "## Governance & Honest Boundaries",
    "",
    "- **External Commitments:** `outboundExecuted: " +
      String(snapshot.governance.outboundExecuted) +
      "` · `humanApprovalExecuted: " +
      String(snapshot.governance.humanApprovalExecuted) +
      "` · externalCommsSent: " +
      String(snapshot.governance.externalCommsSent) +
      " · invoicesIssued: " +
      String(snapshot.governance.invoicesIssued) +
      " · billingWrites: " +
      String(snapshot.governance.billingWrites) +
      " · stripeCalls: " +
      String(snapshot.governance.stripeCalls),
    "- **Acquisition Gate:** " + snapshot.governance.acquisitionGate.note,
    "- **Boundaries:** " + snapshot.honestBoundaries.boundaryStrip,
    ""
  );

  return lines.join("\n");
}

export class RecursiveSelfCoreService {
  private readonly pilotService: CustomerPilotAcceptanceService;
  private readonly dossierService: CommercialProofDossierService;

  constructor() {
    this.pilotService = new CustomerPilotAcceptanceService();
    this.dossierService = new CommercialProofDossierService();
  }

  validateRequest(input: RecursiveSelfGenerationInput): ValidatedRecursiveSelfSpec {
    const tenantId = typeof input.tenantId === "string" ? input.tenantId.trim() : "";
    if (!TENANT_RE.test(tenantId)) {
      throw new RecursiveSelfCoreError(
        "INVALID_REQUEST",
        "tenantId must match /^[A-Za-z0-9][A-Za-z0-9._:-]{1,127}$/.",
        400
      );
    }

    const organizationHandle =
      typeof input.organizationHandle === "string" ? input.organizationHandle.trim() : "";
    if (!ORG_RE.test(organizationHandle)) {
      throw new RecursiveSelfCoreError(
        "INVALID_REQUEST",
        "organizationHandle must be a lowercase slug (2-63 chars: a-z, 0-9, -, _).",
        400
      );
    }

    const vertical = input.vertical === undefined ? FRONT_DOOR_VERTICAL : input.vertical;
    if (!isComputeSiliconVertical(vertical)) {
      throw new RecursiveSelfCoreError(
        "VERTICAL_SEPARATION_VIOLATION",
        "Recursive self() commercial core serves COMPUTE_SILICON exclusively; non-Compute verticals are separated and rejected fail-closed.",
        400,
        { receivedVertical: typeof vertical === "string" ? vertical : null, requiredVertical: FRONT_DOOR_VERTICAL }
      );
    }

    const generations = input.generations === undefined ? 2 : input.generations;
    if (
      typeof generations !== "number" ||
      !Number.isInteger(generations) ||
      generations < RECURSIVE_SELF_MIN_GENERATIONS ||
      generations > RECURSIVE_SELF_MAX_GENERATIONS
    ) {
      throw new RecursiveSelfCoreError(
        "INVALID_REQUEST",
        "generations must be an integer in [" +
          String(RECURSIVE_SELF_MIN_GENERATIONS) +
          ", " +
          String(RECURSIVE_SELF_MAX_GENERATIONS) +
          "].",
        400,
        { generations }
      );
    }

    const repeats = input.repeats === undefined ? 1 : input.repeats;
    if (typeof repeats !== "number" || !Number.isInteger(repeats) || repeats < 1 || repeats > 5) {
      throw new RecursiveSelfCoreError("INVALID_REQUEST", "repeats must be an integer in [1, 5].", 400);
    }

    const seed = input.seed === undefined ? 1337 : input.seed;
    if (typeof seed !== "number" || !Number.isInteger(seed) || seed < 0 || seed > 2_147_483_647) {
      throw new RecursiveSelfCoreError("INVALID_REQUEST", "seed must be a non-negative 32-bit integer.", 400);
    }

    let workloadFamilies: CpuFamilyId[];
    if (input.workloadFamilies === undefined) {
      workloadFamilies = ["int-matmul", "int-sort", "modp-convolution"];
    } else {
      if (!Array.isArray(input.workloadFamilies) || input.workloadFamilies.length === 0) {
        throw new RecursiveSelfCoreError(
          "INVALID_REQUEST",
          "workloadFamilies must be a non-empty array of verified CPU_LIVE family ids.",
          400
        );
      }
      const deduped: CpuFamilyId[] = [];
      for (const raw of input.workloadFamilies) {
        if (typeof raw !== "string" || !RECURSIVE_SELF_VALID_FAMILIES.includes(raw as CpuFamilyId)) {
          throw new RecursiveSelfCoreError(
            "INVALID_REQUEST",
            "Unknown workloadFamily: " + String(raw) + ". Allowed: " + RECURSIVE_SELF_VALID_FAMILIES.join(", "),
            400
          );
        }
        const fam = raw as CpuFamilyId;
        if (!deduped.includes(fam)) deduped.push(fam);
      }
      workloadFamilies = deduped;
    }

    if (
      input.includeVirtualSiliconAnnex !== undefined &&
      typeof input.includeVirtualSiliconAnnex !== "boolean"
    ) {
      throw new RecursiveSelfCoreError("INVALID_REQUEST", "includeVirtualSiliconAnnex must be a boolean.", 400);
    }
    if (input.includeDossierAnchor !== undefined && typeof input.includeDossierAnchor !== "boolean") {
      throw new RecursiveSelfCoreError("INVALID_REQUEST", "includeDossierAnchor must be a boolean.", 400);
    }

    return deepFreeze({
      tenantId,
      organizationHandle,
      vertical: "COMPUTE_SILICON" as const,
      workloadFamilies,
      generations,
      repeats,
      seed,
      includeVirtualSiliconAnnex: input.includeVirtualSiliconAnnex ?? true,
      includeDossierAnchor: input.includeDossierAnchor ?? false,
    });
  }

  /**
   * Execute a single bounded recursive generation: self(priorState) -> nextState.
   */
  async stepSelf(
    priorState: RecursiveSelfState | null,
    spec: ValidatedRecursiveSelfSpec,
    signingSecret: string,
    dossierAnchorSha256: string | null = null
  ): Promise<StepSelfResult> {
    const baseState = priorState ?? buildGenesisState(spec);
    if (baseState.tenantId !== spec.tenantId || baseState.vertical !== "COMPUTE_SILICON") {
      throw new RecursiveSelfCoreError(
        "LINEAGE_BROKEN",
        "priorState tenantId or vertical does not match the validated COMPUTE_SILICON request.",
        400
      );
    }

    const generation = baseState.generation + 1;
    const prevSelfStateDigest = baseState.selfStateDigest;

    // Stage 1: Workspace A Discovery & Prior Selection
    // Order workload families strictly from priorState.nextGenerationPriors.
    const priorMap = new Map<CpuFamilyId, WorkspaceAPriorEntry>();
    for (const p of baseState.nextGenerationPriors) {
      priorMap.set(p.familyId, p);
    }
    const orderedFamilies = [...spec.workloadFamilies].sort((a, b) => {
      const rankA = priorMap.get(a)?.rank ?? Number.MAX_SAFE_INTEGER;
      const rankB = priorMap.get(b)?.rank ?? Number.MAX_SAFE_INTEGER;
      if (rankA !== rankB) return rankA - rankB;
      return a.localeCompare(b);
    });

    // Stage 2: Multi-Workbench Coordination & Live CPU_LIVE Execution (M188)
    const interWorkbench = runM188GenerationCoordination(
      spec.tenantId,
      generation,
      orderedFamilies,
      spec.seed
    );
    if (interWorkbench.loopsVerifiedBitExact !== interWorkbench.loopsExecuted) {
      throw new RecursiveSelfCoreError(
        "SYNTHESIS_INVARIANT_VIOLATED",
        "M188 inter-workbench coordination reported non-bit-exact loop execution.",
        500
      );
    }

    // Stage 3: Proof & Acceptance Synthesis (live M198 + optional M194 SIMULATION_ONLY annex)
    const pilotRun = await this.pilotService.runPilotAcceptance({
      tenantId: spec.tenantId,
      organizationHandle: spec.organizationHandle,
      vertical: "COMPUTE_SILICON",
      workloadFamilies: orderedFamilies,
      repeats: spec.repeats,
      seed: spec.seed + generation * 101,
      includeVirtualSiliconAnnex: spec.includeVirtualSiliconAnnex,
      workloadKind: "CONTROLLED_INTERNAL",
      humanApproval: null,
      signingSecret,
    });

    const cert = pilotRun.certificate;
    const expectedStages = PILOT_PIPELINE_STAGES.join(">");
    const observedStages = cert.pipelineTrace.map((t) => t.stage).join(">");
    if (observedStages !== expectedStages || !cert.returnedToWorkspaceALoop) {
      throw new RecursiveSelfCoreError(
        "SYNTHESIS_INVARIANT_VIOLATED",
        "M198 pipeline trace did not traverse all 7 stages and return to WORKSPACE_A_ACTIVE_LOOP.",
        500
      );
    }

    // Verify Virtual Silicon annex boundary strictly
    if (spec.includeVirtualSiliconAnnex) {
      if (
        !cert.virtualSiliconAnnex.included ||
        cert.virtualSiliconAnnex.substrate !== "SIMULATION_ONLY" ||
        cert.virtualSiliconAnnex.evidenceOnly !== true ||
        cert.virtualSiliconAnnex.gatesCpuLiveExecution !== false ||
        cert.virtualSiliconAnnex.gatesAcceptanceDecision !== false
      ) {
        throw new RecursiveSelfCoreError(
          "SYNTHESIS_INVARIANT_VIOLATED",
          "Virtual Silicon annex violated SIMULATION_ONLY / evidenceOnly boundary.",
          500
        );
      }
      for (const stageRow of cert.pipelineTrace) {
        const allowed = stageRow.stage === "PROOF_EVIDENCE" || stageRow.stage === "ACCEPTANCE_REVIEW";
        if (!allowed && stageRow.virtualSiliconAnnexAttached) {
          throw new RecursiveSelfCoreError(
            "SYNTHESIS_INVARIANT_VIOLATED",
            "Virtual Silicon annex attached outside PROOF_EVIDENCE / ACCEPTANCE_REVIEW.",
            500
          );
        }
      }
    }

    const families: GenerationFamilyTelemetry[] = cert.familyComparisons.map((fc) => {
      const prior = priorMap.get(fc.familyId);
      return deepFreeze({
        familyId: fc.familyId,
        priorRankUsed: prior ? prior.rank : orderedFamilies.indexOf(fc.familyId) + 1,
        priorWeightUsed: prior ? prior.weight : round6(1 / orderedFamilies.length),
        substrate: "CPU_LIVE" as const,
        baselineOutcomesPerSec: fc.baseline.outcomesPerSec,
        optimizedOutcomesPerSec: fc.optimized.outcomesPerSec,
        measuredEfficiencyRatio: fc.measuredEfficiencyRatio,
        baselineCpuMs: fc.baseline.totalComputeCostCpuMs,
        optimizedCpuMs: fc.optimized.totalComputeCostCpuMs,
        verifiedOutcomes: fc.optimized.verifiedOutcomes,
        bitExactVerified: fc.parity.bothVerifiedBitExact,
        outputDigestEqual: fc.parity.outputDigestEqual,
      });
    });

    // Stage 4: Self-State Hash-Chained Evolution (prevSelfStateDigest -> selfStateDigest)
    const updatedWorkspaceAPriors = rankNextPriorsFromMeasuredTelemetry(families);
    const cumulativeVerifiedOutcomes =
      baseState.cumulativeVerifiedOutcomes + cert.acceptance.totalOptimizedVerifiedOutcomes;
    const cumulativeComputeCostCpuMs = round3(
      baseState.cumulativeComputeCostCpuMs + cert.acceptance.totalOptimizedComputeCostCpuMs
    );
    const cumulativeOutcomesPerSec = outcomesPerComputeSecond(
      cumulativeVerifiedOutcomes,
      cumulativeComputeCostCpuMs
    );

    const selfStateDigest = digestOf({
      contract: RECURSIVE_SELF_CORE_CONTRACT,
      generation,
      tenantId: spec.tenantId,
      organizationHandle: spec.organizationHandle,
      prevSelfStateDigest,
      priorOrderApplied: orderedFamilies,
      interWorkbenchSha256: interWorkbench.coordinationSha256,
      pilotCertificateSha256: cert.certificateSha256,
      dossierAnchorSha256,
      cumulativeVerifiedOutcomes,
      cumulativeComputeCostCpuMs,
      updatedWorkspaceAPriors,
    });

    const nextState: RecursiveSelfState = deepFreeze({
      generation,
      tenantId: spec.tenantId,
      organizationHandle: spec.organizationHandle,
      vertical: "COMPUTE_SILICON" as const,
      prevSelfStateDigest,
      selfStateDigest,
      activeStage: "WORKSPACE_A_ACTIVE_LOOP" as const,
      cumulativeVerifiedOutcomes,
      cumulativeComputeCostCpuMs,
      cumulativeOutcomesPerSec,
      nextGenerationPriors: updatedWorkspaceAPriors,
    });

    const generationRecord: RecursiveSelfGenerationRecord = deepFreeze({
      generation,
      prevSelfStateDigest,
      selfStateDigest,
      priorOrderApplied: [...orderedFamilies],
      interWorkbench,
      pilotCertificateSha256: cert.certificateSha256,
      dossierAnchorSha256,
      families,
      generationVerifiedOutcomes: cert.acceptance.totalOptimizedVerifiedOutcomes,
      generationBaselineOutcomesPerSec: cert.acceptance.baselineOutcomesPerSec,
      generationOptimizedOutcomesPerSec: cert.acceptance.optimizedOutcomesPerSec,
      generationEfficiencyRatio: cert.acceptance.aggregateEfficiencyRatio,
      generationComputeCostCpuMs: cert.acceptance.totalOptimizedComputeCostCpuMs,
      allFamiliesBitExact: cert.acceptance.allFamiliesVerifiedBitExact && cert.acceptance.allFamiliesOutputParity,
      acceptancePassed: cert.acceptance.acceptancePassed,
      pipelineTrace: cert.pipelineTrace,
      returnedToWorkspaceALoop: cert.returnedToWorkspaceALoop,
      virtualSiliconAnnex: cert.virtualSiliconAnnex,
      updatedWorkspaceAPriors,
      stateAfterGeneration: nextState,
    });

    return { generationRecord, nextState };
  }

  /**
   * Run 1..3 bounded recursive self() generations and seal a signed snapshot.
   */
  async runRecursiveGenerations(input: RecursiveSelfGenerationInput): Promise<RunRecursiveSelfResult> {
    const secret =
      input.signingSecret && input.signingSecret.trim().length >= 16 ? input.signingSecret.trim() : null;
    if (!secret) {
      throw new RecursiveSelfCoreError(
        "SIGNING_NOT_CONFIGURED",
        "Signing secret is not configured; recursive self() synthesis is fail-closed.",
        503
      );
    }

    const spec = this.validateRequest(input);

    let dossierAnchor: RecursiveSelfDossierAnchor = deepFreeze({
      included: false,
      milestone: "M195" as const,
      contract: "aethel.commercial-proof-dossier/1" as const,
      dossierId: null,
      dossierSha256: null,
      verifiedExternalCustomerProofs: 0 as const,
      acquisitionGate: ACQUISITION_GATE_NOTE,
    });

    if (spec.includeDossierAnchor) {
      const generated = await this.dossierService.generateDossier({
        tenantId: spec.tenantId,
        signingSecret: secret,
        includeVirtualSiliconAnnex: spec.includeVirtualSiliconAnnex,
        workloadKind: "CONTROLLED_INTERNAL",
      });
      dossierAnchor = deepFreeze({
        included: true,
        milestone: "M195" as const,
        contract: "aethel.commercial-proof-dossier/1" as const,
        dossierId: generated.dossier.dossierId,
        dossierSha256: generated.dossier.dossierSha256,
        verifiedExternalCustomerProofs: 0 as const,
        acquisitionGate: ACQUISITION_GATE_NOTE,
      });
    }

    const generations: RecursiveSelfGenerationRecord[] = [];
    let currentState: RecursiveSelfState | null = null;

    for (let g = 1; g <= spec.generations; g++) {
      const stepped = await this.stepSelf(currentState, spec, secret, dossierAnchor.dossierSha256);
      generations.push(stepped.generationRecord);
      currentState = stepped.nextState;
    }

    if (!currentState || generations.length !== spec.generations) {
      throw new RecursiveSelfCoreError(
        "SYNTHESIS_INVARIANT_VIOLATED",
        "Recursive generation loop terminated without producing the requested generations.",
        500
      );
    }

    const lineageVerified = this.verifyGenerationLineage(generations);
    const allGenerationsReturnedToWorkspaceA = generations.every((g) => g.returnedToWorkspaceALoop);
    const allGenerationsBitExact = generations.every((g) => g.allFamiliesBitExact);
    const topPriorFamily = currentState.nextGenerationPriors[0].familyId;

    const synthesisId =
      "m201-self-" +
      digestOf({
        tenantId: spec.tenantId,
        organizationHandle: spec.organizationHandle,
        finalDigest: currentState.selfStateDigest,
      }).slice(0, 16);

    const payload: RecursiveSelfSnapshotPayload = deepFreeze({
      schemaVersion: RECURSIVE_SELF_CORE_CONTRACT,
      schema: RECURSIVE_SELF_SNAPSHOT_SCHEMA,
      synthesisId,
      generatedAt: new Date().toISOString(),
      spec,
      genesisDigest: RECURSIVE_SELF_STATE_GENESIS,
      dossierAnchor,
      generations,
      finalState: currentState,
      lineageVerified,
      allGenerationsReturnedToWorkspaceA,
      aggregate: {
        metricName: CORE_VALUE_METRIC,
        unit: "outcomes/s" as const,
        substrate: "CPU_LIVE" as const,
        totalGenerations: generations.length,
        totalVerifiedOutcomes: currentState.cumulativeVerifiedOutcomes,
        totalComputeCostCpuMs: currentState.cumulativeComputeCostCpuMs,
        cumulativeOutcomesPerSec: currentState.cumulativeOutcomesPerSec,
        allGenerationsBitExact,
        topPriorFamily,
      },
      workbenchNetworkScope: WORKBENCH_NETWORK_SCOPE_MANIFEST,
      governance: RECURSIVE_SELF_GOVERNANCE_INVARIANTS,
      honestBoundaries: HONEST_BOUNDARIES,
      honestScopeLimits: RECURSIVE_SELF_HONEST_SCOPE_LIMITS,
    });

    const snapshotSha256 = digestOf(payload);
    const signature = hmacSha256Hex(secret, "m201-recursive-self-snapshot:" + snapshotSha256);

    const snapshot: RecursiveSelfSnapshot = deepFreeze({
      ...payload,
      snapshotSha256,
      signature,
    });

    const markdown = renderRecursiveSelfMarkdown(snapshot);
    return { snapshot, markdown };
  }

  verifyGenerationLineage(generations: readonly RecursiveSelfGenerationRecord[]): boolean {
    if (generations.length === 0) return false;
    let expectedPrev = RECURSIVE_SELF_STATE_GENESIS;
    for (let i = 0; i < generations.length; i++) {
      const g = generations[i];
      if (g.generation !== i + 1) return false;
      if (g.prevSelfStateDigest !== expectedPrev) return false;
      if (g.stateAfterGeneration.prevSelfStateDigest !== expectedPrev) return false;
      if (g.stateAfterGeneration.selfStateDigest !== g.selfStateDigest) return false;
      if (g.selfStateDigest === expectedPrev) return false;
      expectedPrev = g.selfStateDigest;
    }
    return true;
  }

  verifySnapshot(snapshot: RecursiveSelfSnapshot, signingSecret: string | null): SnapshotVerificationResult {
    const secret = signingSecret && signingSecret.trim().length >= 16 ? signingSecret.trim() : null;
    if (!secret) {
      return deepFreeze({
        valid: false,
        code: "SIGNING_NOT_CONFIGURED" as const,
        recomputedSnapshotSha256: "",
        detail: "Signing secret is not configured; verification fails closed.",
      });
    }

    const { snapshotSha256, signature, ...payload } = snapshot;
    const recomputedSnapshotSha256 = digestOf(payload);
    if (!timingSafeHexEqual(recomputedSnapshotSha256, snapshotSha256)) {
      return deepFreeze({
        valid: false,
        code: "SNAPSHOT_TAMPER_DETECTED" as const,
        recomputedSnapshotSha256,
        detail: "Canonical SHA-256 digest mismatch: snapshot payload was modified after sealing.",
      });
    }

    const expectedSig = hmacSha256Hex(secret, "m201-recursive-self-snapshot:" + recomputedSnapshotSha256);
    if (!timingSafeHexEqual(signature, expectedSig)) {
      return deepFreeze({
        valid: false,
        code: "INVALID_SNAPSHOT_SIGNATURE" as const,
        recomputedSnapshotSha256,
        detail: "HMAC-SHA256 signature verification failed.",
      });
    }

    if (!this.verifyGenerationLineage(snapshot.generations)) {
      return deepFreeze({
        valid: false,
        code: "LINEAGE_BROKEN" as const,
        recomputedSnapshotSha256,
        detail: "Hash-chained generation lineage prevSelfStateDigest -> selfStateDigest is broken.",
      });
    }

    if (
      snapshot.spec.vertical !== FRONT_DOOR_VERTICAL ||
      snapshot.governance.outboundExecuted !== false ||
      snapshot.governance.humanApprovalExecuted !== false ||
      snapshot.governance.externalCommsSent !== 0 ||
      snapshot.governance.invoicesIssued !== 0 ||
      snapshot.governance.billingWrites !== 0 ||
      snapshot.governance.stripeCalls !== 0 ||
      snapshot.governance.acquisitionGate.gateState !== "LOCKED" ||
      snapshot.governance.acquisitionGate.verifiedExternalCustomerProofs !== 0 ||
      snapshot.honestBoundaries.boundaryStrip !== BOUNDARY_STRIP ||
      snapshot.honestBoundaries.liveCustomerExecutionSubstrate !== "CPU_LIVE" ||
      snapshot.honestBoundaries.virtualSilicon !== "SIMULATION_ONLY" ||
      snapshot.honestBoundaries.virtualSiliconEvidenceOnly !== true ||
      snapshot.workbenchNetworkScope.activeFirstVertical !== "COMPUTE_SILICON" ||
      snapshot.workbenchNetworkScope.multiscaleHardwareTrajectory.substrate !== "SIMULATION_ONLY" ||
      snapshot.workbenchNetworkScope.multiscaleHardwareTrajectory.evidenceOnly !== true ||
      snapshot.workbenchNetworkScope.multiscaleHardwareTrajectory.physicalChip !== "NOT_ESTABLISHED"
    ) {
      return deepFreeze({
        valid: false,
        code: "BOUNDARY_VIOLATION" as const,
        recomputedSnapshotSha256,
        detail: "Honest boundary or fail-closed governance invariant was violated.",
      });
    }

    return deepFreeze({
      valid: true,
      code: "VERIFIED" as const,
      recomputedSnapshotSha256,
      detail: "Recursive self() snapshot SHA-256 digest, HMAC signature, lineage chain, and honest boundaries verified.",
    });
  }
}
