/**
 * M287: Full-Stack M268-M286 Convergence Gate & Zero-Drift Release Digest.
 *
 * Read-only convergence gate over the M268-M287 Recursive Self-Advancement Rollout.
 * - Rebuilds the live M277 sovereign audit bundle (M268-M272 anchors) and the live M273-M276 builders.
 * - Rebuilds the live M278-M283 compute-loop builders and checks cross-milestone digest alignment.
 * - Audits M284-M286 presence on disk and on origin/main without statically importing them.
 * - Seals the full report under m287ReleaseConvergenceManifestSha256 (no wall-clock fields).
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate; Virtual Silicon is SIMULATION_ONLY,
 * evidenceOnly: true, canOverrideCpuGate: false; customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN".
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { hashOf } from "../aethel-v1/sha256";
import { M253_HONESTY_FOOTER } from "../production-execution/recursive-cost-harness";
import {
  buildSelfAdvancementAuditBundle,
  verifyAuditBundle,
  verifySelfAdvancementAuditBundleSeal,
} from "../self-advancement/self-advancement-audit-verifier";
import {
  runMultiscaleCostAttributionEvaluation,
  verifyCostAttributionManifestSeal,
} from "../self-advancement/multiscale-cost-attribution";
import {
  runArtifactProvenanceDagEvaluation,
  verifyProvenanceDagManifestSeal,
} from "../self-advancement/artifact-provenance-dag";
import {
  runAdversarialDriftTamperHarness,
  verifyAdversarialHarnessManifestSeal,
} from "../self-advancement/adversarial-drift-tamper-harness";
import {
  runCompoundingNetworkSimulator,
  verifyCompoundingSimulatorManifestSeal,
} from "../self-advancement/compounding-network-simulator";
import {
  runCanonicalWorkloadIntakeSuite,
  verifyWorkloadIntakeManifestSeal,
} from "./workload-intake-profiler";
import {
  runCanonicalDryRunEstimatorSuite,
  verifyDryRunEstimatorManifestSeal,
} from "./dry-run-vc-estimator";
import {
  runArtifactCatalogExchangeEvaluation,
  verifyArtifactCatalogManifestSeal,
} from "./artifact-catalog-exchange";
import {
  PIPELINE_STAGES,
  buildPipelineStateMachineManifest,
  verifyPipelineStateMachineManifestSeal,
} from "./workspace-workbench-pipeline";
import {
  buildCanonicalAcceptanceCertificatePack,
  verifyAcceptanceCertificatePackSeal,
} from "./proof-acceptance-certificate";
import {
  buildTelemetryGovernanceSnapshot,
  verifyTelemetryGovernanceSnapshotSeal,
} from "./telemetry-governance-hook";

export const M287_CONTRACT = "aethel.compute-loop.convergence-gate/1" as const;
export const M287_MILESTONE = "M287" as const;
export const M287_SCHEMA_VERSION = "m287-release-convergence-manifest-v1" as const;
export const M287_SEQUENCE = "M268-M287 Recursive Self-Advancement Rollout" as const;
export const M287_HONESTY_FOOTER = M253_HONESTY_FOOTER;

const HEX64 = /^[0-9a-f]{64}$/;

export type ReleaseMilestoneId =
  | "M268" | "M269" | "M270" | "M271" | "M272" | "M273" | "M274" | "M275" | "M276" | "M277"
  | "M278" | "M279" | "M280" | "M281" | "M282" | "M283" | "M284" | "M285" | "M286" | "M287";

export const RELEASE_MILESTONES: readonly ReleaseMilestoneId[] = Object.freeze([
  "M268", "M269", "M270", "M271", "M272", "M273", "M274", "M275", "M276", "M277",
  "M278", "M279", "M280", "M281", "M282", "M283", "M284", "M285", "M286", "M287",
]);

export interface HonestyFlags {
  readonly substrateStatus: string | null;
  readonly virtualSiliconMode: string | null;
  readonly evidenceOnly: boolean | null;
  readonly canOverrideCpuGate: boolean | null;
  readonly customerSavingsStatus: string | null;
  readonly claimedAchievedSavings: boolean | null;
  readonly physicalBoardStatus: string | null;
  readonly honestyFooterMatches: boolean;
  readonly honestyOk: boolean;
}

export interface MilestoneDigestRecord {
  readonly milestone: ReleaseMilestoneId;
  readonly title: string;
  readonly modulePath: string;
  readonly digestField: string;
  readonly digestSha256: string;
  readonly digestSource: "M277_SOVEREIGN_AUDIT_ANCHOR" | "LIVE_BUILDER";
  readonly sealVerified: boolean;
  readonly liveChecksPassed: boolean;
  readonly honesty: HonestyFlags;
  readonly status: "LANDED_ON_MAIN";
}

export interface M277AuditSummary {
  readonly sovereignAuditManifestSha256: string;
  readonly bundleSealVerified: boolean;
  readonly independentVerdict: string;
  readonly anchoredCount: number;
  readonly requiredAnchorMilestones: readonly string[];
  readonly allAnchored: boolean;
  readonly allSealsVerified: boolean;
  readonly allUpstreamConsistent: boolean;
  readonly allAnchoredManifestsDoubleRunDeterministic: boolean;
  readonly systemBlocked: boolean;
  readonly allStepsAdvancedVerified: boolean;
  readonly cumulativeVerifiedDeltaJ: number;
  readonly faultProbesBehavedAsExpected: boolean;
  readonly cleanControlVerdict: string;
}

export interface AlignmentCheck {
  readonly label: string;
  readonly left: string;
  readonly right: string;
  readonly leftDigestSha256: string;
  readonly rightDigestSha256: string;
  readonly aligned: boolean;
}

export type PresenceStatus = "LANDED_ON_MAIN" | "PENDING_OPEN_PR";

export interface PresenceFileRecord {
  readonly path: string;
  readonly presentOnDisk: boolean;
  readonly presentOnOriginMain: boolean;
  readonly fileSha256: string | null;
  readonly originMainBlobSha256: string | null;
}

export interface PresenceRecord {
  readonly milestone: "M284" | "M285" | "M286";
  readonly title: string;
  readonly openPr: "#303" | "#304" | "#305";
  readonly branch: string;
  readonly status: PresenceStatus;
  readonly files: readonly PresenceFileRecord[];
  readonly honest: boolean;
}

export interface ReleaseMilestoneStatus {
  readonly milestone: ReleaseMilestoneId;
  readonly status: "LANDED_ON_MAIN" | "PENDING_OPEN_PR" | "THIS_PR_M287_CONVERGENCE_GATE";
  readonly reference: string;
}

export interface M287ConvergenceReportBody {
  readonly schemaVersion: typeof M287_SCHEMA_VERSION;
  readonly contract: typeof M287_CONTRACT;
  readonly milestone: typeof M287_MILESTONE;
  readonly sequence: typeof M287_SEQUENCE;
  readonly firstVertical: "compute-silicon";
  readonly gateMode: "READ_ONLY_FULL_STACK_CONVERGENCE_GATE";
  readonly originMainSha: string;
  readonly m277Audit: M277AuditSummary;
  readonly sovereignAuditChain: readonly MilestoneDigestRecord[];
  readonly pass1Continuation: readonly MilestoneDigestRecord[];
  readonly computeLoopChain: readonly MilestoneDigestRecord[];
  readonly crossMilestoneAlignment: readonly AlignmentCheck[];
  readonly crossMilestoneZeroDrift: boolean;
  readonly pipelineIntegrity: {
    readonly stages: readonly string[];
    readonly stageCount: number;
    readonly expectedStages: readonly string[];
    readonly stagesMatchExpected: boolean;
    readonly classCount: number;
    readonly classesCompletingClosedLoop: number;
    readonly allChainsVerified: boolean;
    readonly virtualSiliconPlacementRuleHeld: boolean;
    readonly virtualSiliconEvidenceStagesObserved: readonly string[];
  };
  readonly governanceIntegrity: {
    readonly stage: string;
    readonly primaryVertical: string;
    readonly frontPageOwner: string;
    readonly attachmentMode: string;
    readonly aggregateVerdict: string;
    readonly policiesPassed: number;
    readonly policiesTotal: number;
    readonly adjacentVerticals: readonly { readonly verticalId: string; readonly keptSeparate: boolean; readonly deleted: boolean }[];
    readonly allAdjacentVerticalsSeparatedAndRetained: boolean;
  };
  readonly presenceAudit: readonly PresenceRecord[];
  readonly releaseStatus: {
    readonly milestones: readonly ReleaseMilestoneStatus[];
    readonly landedOnMainCount: number;
    readonly pendingOpenPrCount: number;
    readonly thisPrCount: number;
    readonly totalMilestones: number;
    readonly pendingOpenPrs: readonly string[];
    readonly allAccountedFor: boolean;
  };
  readonly honestyBoundaries: {
    readonly substrateStatus: "CPU_LIVE";
    readonly cpuIsSoleLiveCustomerExecutionSubstrate: true;
    readonly gpuTpuStatus: "NOT_AVAILABLE";
    readonly virtualSiliconMode: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly fourDScpStatus: "STUB_ONLY";
    readonly physicalChipStatus: "NOT_ESTABLISHED";
    readonly physicalBoardStatus: "needs real board";
    readonly acquisitionGate: "LOCKED (0 of 5)";
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    readonly claimedAchievedSavings: false;
  };
  readonly allLiveChecksPassed: boolean;
  readonly honestyFooter: string;
}

export interface M287ConvergenceReport extends M287ConvergenceReportBody {
  readonly m287ReleaseConvergenceManifestSha256: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function findValue(obj: unknown, key: string, depth = 0): unknown {
  if (depth > 6 || !isRecord(obj)) return undefined;
  if (key in obj) return obj[key];
  for (const v of Object.values(obj)) {
    const hit = findValue(v, key, depth + 1);
    if (hit !== undefined) return hit;
  }
  return undefined;
}

function strOrNull(v: unknown): string | null {
  return typeof v === "string" ? v : null;
}
function boolOrNull(v: unknown): boolean | null {
  return typeof v === "boolean" ? v : null;
}

function honestyOf(manifest: unknown): HonestyFlags {
  const substrateStatus = strOrNull(findValue(manifest, "substrateStatus")) ?? strOrNull(findValue(manifest, "substrate"));
  const virtualSiliconMode = strOrNull(findValue(manifest, "virtualSiliconMode"));
  const evidenceOnly = boolOrNull(findValue(manifest, "evidenceOnly"));
  const canOverrideCpuGate = boolOrNull(findValue(manifest, "canOverrideCpuGate"));
  const customerSavingsStatus = strOrNull(findValue(manifest, "customerSavingsStatus"));
  const claimedAchievedSavings = boolOrNull(findValue(manifest, "claimedAchievedSavings"));
  const physicalBoardStatus =
    strOrNull(findValue(manifest, "physicalBoardStatus")) ?? strOrNull(findValue(manifest, "physicalBoard"));
  const honestyFooterMatches = findValue(manifest, "honestyFooter") === M287_HONESTY_FOOTER;
  const honestyOk =
    substrateStatus === "CPU_LIVE" &&
    virtualSiliconMode === "SIMULATION_ONLY" &&
    evidenceOnly === true &&
    canOverrideCpuGate === false &&
    customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    claimedAchievedSavings !== true &&
    (physicalBoardStatus === null || physicalBoardStatus === "needs real board") &&
    honestyFooterMatches;
  return Object.freeze({
    substrateStatus,
    virtualSiliconMode,
    evidenceOnly,
    canOverrideCpuGate,
    customerSavingsStatus,
    claimedAchievedSavings,
    physicalBoardStatus,
    honestyFooterMatches,
    honestyOk,
  });
}

function sha256Bytes(buf: Buffer | string): string {
  return createHash("sha256").update(buf).digest("hex");
}

function gitOut(args: readonly string[]): string | null {
  try {
    return execFileSync("git", [...args], { cwd: process.cwd(), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

function originMainBlob(path: string): Buffer | null {
  try {
    return execFileSync("git", ["show", "origin/main:" + path], {
      cwd: process.cwd(),
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch {
    return null;
  }
}

function deepFreeze<T>(v: T): T {
  if (v !== null && typeof v === "object" && !Object.isFrozen(v)) {
    Object.freeze(v);
    for (const c of Object.values(v as Record<string, unknown>)) deepFreeze(c);
  }
  return v;
}

// ---------------------------------------------------------------------------
// M284-M286 presence audit (no static imports of unlanded files)
// ---------------------------------------------------------------------------

interface PresenceSpec {
  readonly milestone: "M284" | "M285" | "M286";
  readonly title: string;
  readonly openPr: "#303" | "#304" | "#305";
  readonly branch: string;
  readonly primaryPath: string;
  readonly paths: readonly string[];
}

export const PRESENCE_SPECS: readonly PresenceSpec[] = Object.freeze([
  Object.freeze({
    milestone: "M284" as const,
    title: "Read-Only Commercial Loop Studio API",
    openPr: "#303" as const,
    branch: "feat/m284-compute-loop-studio-api",
    primaryPath: "src/lib/compute-loop/compute-loop-studio-snapshot.ts",
    paths: Object.freeze([
      "src/lib/compute-loop/compute-loop-studio-snapshot.ts",
      "src/app/api/v1/orchestrator/compute-loop-studio/route.ts",
    ]),
  }),
  Object.freeze({
    milestone: "M285" as const,
    title: "Interactive ComputeLoopStudioPanel UI Component",
    openPr: "#304" as const,
    branch: "feat/m285-compute-loop-studio-panel",
    primaryPath: "src/components/ComputeLoopStudioPanel.tsx",
    paths: Object.freeze(["src/components/ComputeLoopStudioPanel.tsx"]),
  }),
  Object.freeze({
    milestone: "M286" as const,
    title: "Additive /workbench UI Integration",
    openPr: "#305" as const,
    branch: "feat/m286-workbench-studio-integration",
    primaryPath: "src/components/ComputeLoopWorkbenchMount.tsx",
    paths: Object.freeze(["src/components/ComputeLoopWorkbenchMount.tsx"]),
  }),
]);

function auditPresence(): readonly PresenceRecord[] {
  return Object.freeze(
    PRESENCE_SPECS.map((spec) => {
      const files: PresenceFileRecord[] = spec.paths.map((p) => {
        const abs = join(process.cwd(), p);
        const presentOnDisk = existsSync(abs);
        const diskSha = presentOnDisk ? sha256Bytes(readFileSync(abs)) : null;
        const blob = originMainBlob(p);
        return Object.freeze({
          path: p,
          presentOnDisk,
          presentOnOriginMain: blob !== null,
          fileSha256: diskSha,
          originMainBlobSha256: blob !== null ? sha256Bytes(blob) : null,
        });
      });
      const primary = files.find((f) => f.path === spec.primaryPath);
      const landed = primary !== undefined && primary.presentOnOriginMain;
      return Object.freeze({
        milestone: spec.milestone,
        title: spec.title,
        openPr: spec.openPr,
        branch: spec.branch,
        status: (landed ? "LANDED_ON_MAIN" : "PENDING_OPEN_PR") as PresenceStatus,
        files: Object.freeze(files),
        honest: files.every((f) => (f.presentOnOriginMain ? f.originMainBlobSha256 !== null : true)),
      });
    }),
  );
}

// ---------------------------------------------------------------------------
// Convergence report
// ---------------------------------------------------------------------------

const EXPECTED_PIPELINE_STAGES = Object.freeze([
  "COMMERCIAL_ENTRY",
  "WORKSPACE_A",
  "WORKBENCH_B",
  "PROOF",
  "ACCEPTANCE",
  "PAID_CONVERSION",
  "WORKSPACE_A_REENTRY",
]);

const TITLES: Readonly<Record<string, string>> = Object.freeze({
  M253: "Production Execution Harness",
  M254: "Blackwell Reference Suite (reference envelope only)",
  M256: "Verified Cost Ledger",
  M263: "Virtual Competitiveness Baselines",
  M267: "Independent Evidence Pack",
  M268: "Recursive Self-Advancement & Constraint Independence",
  M269: "Unified Reference-Envelope Calibration",
  M270: "Proprietary 11D Workload Fingerprinting Kernel",
  M271: "Self-Healing Monotone Search & self() Controller",
  M272: "Counterfactual Virtual Silicon Calibration Loop",
});

function buildReport(): M287ConvergenceReport {
  // M277 sovereign audit (single call; rebuilds the upstream stack internally).
  const audit = buildSelfAdvancementAuditBundle();
  const auditVerdict = verifyAuditBundle(audit);
  const auditSeal = verifySelfAdvancementAuditBundleSeal(audit);

  const m277Audit: M277AuditSummary = Object.freeze({
    sovereignAuditManifestSha256: audit.sovereignAuditManifestSha256,
    bundleSealVerified: auditSeal,
    independentVerdict: auditVerdict.verdict,
    anchoredCount: audit.anchorSummary.anchoredCount,
    requiredAnchorMilestones: Object.freeze([...audit.anchorSummary.requiredMilestones]),
    allAnchored: audit.anchorSummary.allAnchored,
    allSealsVerified: audit.anchorSummary.allSealsVerified,
    allUpstreamConsistent: audit.anchorSummary.allUpstreamConsistent,
    allAnchoredManifestsDoubleRunDeterministic: audit.determinism.allAnchoredManifestsDoubleRunDeterministic,
    systemBlocked: audit.constraintIndependence.systemBlocked,
    allStepsAdvancedVerified: audit.verifiedCpuLiveMetrics.allStepsAdvancedVerified,
    cumulativeVerifiedDeltaJ: audit.verifiedCpuLiveMetrics.cumulativeVerifiedDeltaJ,
    faultProbesBehavedAsExpected: audit.faultProbes.allBehavedAsExpected,
    cleanControlVerdict: audit.faultProbes.cleanControlVerdict,
  });

  const anchorByMilestone = new Map(audit.anchors.map((a) => [a.milestone as string, a]));
  const anchorDigest = (m: string): string => anchorByMilestone.get(m)?.run1DigestSha256 ?? "";

  const sovereignAuditChain: MilestoneDigestRecord[] = audit.anchors
    .filter((a) => /^M2(68|69|70|71|72)$/.test(a.milestone))
    .map((a) =>
      Object.freeze({
        milestone: a.milestone as ReleaseMilestoneId,
        title: TITLES[a.milestone] ?? a.milestone,
        modulePath: a.modulePath,
        digestField: a.digestField,
        digestSha256: a.run1DigestSha256,
        digestSource: "M277_SOVEREIGN_AUDIT_ANCHOR" as const,
        sealVerified: a.sealVerified,
        liveChecksPassed: a.anchored && a.doubleRunDeterministic && a.upstreamConsistent,
        honesty: honestyOf(audit.honestyBoundaries === undefined ? {} : { ...audit.honestyBoundaries, honestyFooter: audit.honestyFooter }),
        status: "LANDED_ON_MAIN" as const,
      }),
    );
  sovereignAuditChain.push(
    Object.freeze({
      milestone: "M277" as const,
      title: "Sovereign Compute-Cost Audit API & Independent Reproducibility Verifier",
      modulePath: "src/lib/self-advancement/self-advancement-audit-verifier.ts",
      digestField: "sovereignAuditManifestSha256",
      digestSha256: audit.sovereignAuditManifestSha256,
      digestSource: "LIVE_BUILDER" as const,
      sealVerified: auditSeal,
      liveChecksPassed:
        auditVerdict.verdict === "AUDIT_VERIFIED" &&
        audit.anchorSummary.allAnchored &&
        audit.constraintIndependence.systemBlocked === false &&
        audit.faultProbes.allBehavedAsExpected,
      honesty: honestyOf({ ...audit.honestyBoundaries, honestyFooter: audit.honestyFooter }),
      status: "LANDED_ON_MAIN" as const,
    }),
  );

  // M273-M276: landed in Pass 1 but not part of the M277 anchor set; rebuilt live here.
  const m273 = runMultiscaleCostAttributionEvaluation();
  const m274 = runArtifactProvenanceDagEvaluation().manifest;
  const m275 = runAdversarialDriftTamperHarness().manifest;
  const m276 = runCompoundingNetworkSimulator();

  const pass1Continuation: MilestoneDigestRecord[] = [
    Object.freeze({
      milestone: "M273" as const,
      title: "Multi-Scale Cost-Decomposition & Attribution",
      modulePath: "src/lib/self-advancement/multiscale-cost-attribution.ts",
      digestField: "costAttributionManifestSha256",
      digestSha256: m273.costAttributionManifestSha256,
      digestSource: "LIVE_BUILDER" as const,
      sealVerified: verifyCostAttributionManifestSeal(m273),
      liveChecksPassed:
        m273.summary.allBaselineConserved &&
        m273.summary.allOptimizedConserved &&
        m273.summary.allDeltaAttributionExact &&
        m273.summary.allMultiscaleTiersSimulationOnly,
      honesty: honestyOf(m273),
      status: "LANDED_ON_MAIN" as const,
    }),
    Object.freeze({
      milestone: "M274" as const,
      title: "Artifact Compaction, Provenance DAG & Lineage Seal",
      modulePath: "src/lib/self-advancement/artifact-provenance-dag.ts",
      digestField: "provenanceDagManifestSha256",
      digestSha256: m274.provenanceDagManifestSha256,
      digestSource: "LIVE_BUILDER" as const,
      sealVerified: verifyProvenanceDagManifestSeal(m274),
      liveChecksPassed: m274.compaction.lossless === true,
      honesty: honestyOf(m274),
      status: "LANDED_ON_MAIN" as const,
    }),
    Object.freeze({
      milestone: "M275" as const,
      title: "Adversarial Regression, Drift & Tamper Harness",
      modulePath: "src/lib/self-advancement/adversarial-drift-tamper-harness.ts",
      digestField: "adversarialHarnessManifestSha256",
      digestSha256: m275.adversarialHarnessManifestSha256,
      digestSource: "LIVE_BUILDER" as const,
      sealVerified: verifyAdversarialHarnessManifestSeal(m275),
      liveChecksPassed:
        m275.allUpstreamSealsVerified &&
        m275.falsePositiveCount === 0 &&
        m275.detectedCount === m275.attackVectorCount &&
        m275.immutability.upstreamUnchanged,
      honesty: honestyOf(m275),
      status: "LANDED_ON_MAIN" as const,
    }),
    Object.freeze({
      milestone: "M276" as const,
      title: "Cold-Start vs Warm-Network Compounding Simulator",
      modulePath: "src/lib/self-advancement/compounding-network-simulator.ts",
      digestField: "compoundingSimulatorManifestSha256",
      digestSha256: m276.compoundingSimulatorManifestSha256,
      digestSource: "LIVE_BUILDER" as const,
      sealVerified: verifyCompoundingSimulatorManifestSeal(m276),
      liveChecksPassed:
        m276.allClassCurvesMonotoneBounded &&
        m276.allFaultProbesMatchedExpectation &&
        m276.virtualSiliconEvidence.mode === "SIMULATION_ONLY",
      honesty: honestyOf(m276),
      status: "LANDED_ON_MAIN" as const,
    }),
  ];

  // M278-M283 compute-loop builders.
  const m278 = runCanonicalWorkloadIntakeSuite();
  const m279 = runCanonicalDryRunEstimatorSuite().manifest;
  const m280 = runArtifactCatalogExchangeEvaluation().manifest;
  const m281 = buildPipelineStateMachineManifest();
  const m282 = buildCanonicalAcceptanceCertificatePack();
  const m283 = buildTelemetryGovernanceSnapshot();

  const computeLoopChain: MilestoneDigestRecord[] = [
    Object.freeze({
      milestone: "M278" as const,
      title: "Commercial Workload Intake & 11D Auto-Profiler",
      modulePath: "src/lib/compute-loop/workload-intake-profiler.ts",
      digestField: "workloadIntakeManifestSha256",
      digestSha256: m278.workloadIntakeManifestSha256,
      digestSource: "LIVE_BUILDER" as const,
      sealVerified: verifyWorkloadIntakeManifestSeal(m278),
      liveChecksPassed: m278.allFaultProbesFailClosed && m278.allValidControlsAccepted && m278.upstream.allUpstreamSealsVerified,
      honesty: honestyOf(m278),
      status: "LANDED_ON_MAIN" as const,
    }),
    Object.freeze({
      milestone: "M279" as const,
      title: "Interactive Dry-Run Optimizer & Before/After VC Estimator",
      modulePath: "src/lib/compute-loop/dry-run-vc-estimator.ts",
      digestField: "dryRunEstimatorManifestSha256",
      digestSha256: m279.dryRunEstimatorManifestSha256,
      digestSource: "LIVE_BUILDER" as const,
      sealVerified: verifyDryRunEstimatorManifestSeal(m279),
      liveChecksPassed:
        m279.allFaultProbesFailClosed &&
        m279.budgetMonotonicityHeld &&
        m279.allRecordsExact &&
        m279.allRecordsCpuGatePassed &&
        m279.virtualSiliconOptionalEvidence.allIncludedEvidenceSimulationOnly &&
        m279.virtualSiliconOptionalEvidence.cpuGateVerdictIndependentOfVirtualSilicon,
      honesty: honestyOf(m279),
      status: "LANDED_ON_MAIN" as const,
    }),
    Object.freeze({
      milestone: "M280" as const,
      title: "Proprietary Artifact Catalog & Tenant-Safe Exchange",
      modulePath: "src/lib/compute-loop/artifact-catalog-exchange.ts",
      digestField: "artifactCatalogManifestSha256",
      digestSha256: m280.artifactCatalogManifestSha256,
      digestSource: "LIVE_BUILDER" as const,
      sealVerified: verifyArtifactCatalogManifestSeal(m280),
      liveChecksPassed:
        m280.summary.crossTenantPrivateArtifactsLeaked === 0 &&
        m280.summary.exchangeEntriesWithLeakage === 0 &&
        m280.summary.faultProbesRejected === m280.summary.faultProbeCount &&
        m280.exchangePolicy.exchangeTemplatesRequireConsumerCpuLiveReverification === true,
      honesty: honestyOf(m280),
      status: "LANDED_ON_MAIN" as const,
    }),
    Object.freeze({
      milestone: "M281" as const,
      title: "Workspace A <-> Workbench B Pipeline State Machine",
      modulePath: "src/lib/compute-loop/workspace-workbench-pipeline.ts",
      digestField: "pipelineStateMachineManifestSha256",
      digestSha256: m281.pipelineStateMachineManifestSha256,
      digestSource: "LIVE_BUILDER" as const,
      sealVerified: verifyPipelineStateMachineManifestSeal(m281),
      liveChecksPassed:
        m281.summary.allChainsVerified &&
        m281.summary.classesCompletingClosedLoop === m281.summary.classCount &&
        m281.summary.virtualSiliconPlacementRuleHeld &&
        m281.summary.faultProbesRejected === m281.summary.faultProbeCount &&
        m281.upstreamAnchors.m277IndependentAuditVerdict === "AUDIT_VERIFIED",
      honesty: honestyOf(m281),
      status: "LANDED_ON_MAIN" as const,
    }),
    Object.freeze({
      milestone: "M282" as const,
      title: "Proof-to-Acceptance Cryptographic Certificate",
      modulePath: "src/lib/compute-loop/proof-acceptance-certificate.ts",
      digestField: "acceptanceCertificatePackSha256",
      digestSha256: m282.acceptanceCertificatePackSha256,
      digestSource: "LIVE_BUILDER" as const,
      sealVerified: verifyAcceptanceCertificatePackSeal(m282),
      liveChecksPassed:
        m282.summary.allCertificatesVerified &&
        m282.summary.allExactnessVerified &&
        m282.summary.allMonotoneImprovement &&
        m282.summary.allVirtualSiliconFenced &&
        m282.summary.allPendingCustomerSignOff &&
        m282.probes.allBehavedAsExpected &&
        m282.upstream.m277IndependentAuditVerdict === "AUDIT_VERIFIED",
      honesty: honestyOf(m282),
      status: "LANDED_ON_MAIN" as const,
    }),
    Object.freeze({
      milestone: "M283" as const,
      title: "Telemetry & Governance Horizontal Evidence Hook",
      modulePath: "src/lib/compute-loop/telemetry-governance-hook.ts",
      digestField: "telemetryGovernanceManifestSha256",
      digestSha256: m283.telemetryGovernanceManifestSha256,
      digestSource: "LIVE_BUILDER" as const,
      sealVerified: verifyTelemetryGovernanceSnapshotSeal(m283),
      liveChecksPassed:
        m283.aggregateVerdict === "GOVERNANCE_COMPLIANT" &&
        m283.summary.allFaultProbesBehavedAsExpected &&
        m283.upstreamAnchors.upstreamAnchorsConsistent,
      honesty: honestyOf(m283),
      status: "LANDED_ON_MAIN" as const,
    }),
  ];

  // Cross-milestone alignment.
  const align = (label: string, left: string, l: string, right: string, r: string): AlignmentCheck =>
    Object.freeze({
      label,
      left,
      right,
      leftDigestSha256: l,
      rightDigestSha256: r,
      aligned: HEX64.test(l) && l === r,
    });

  const crossMilestoneAlignment: AlignmentCheck[] = [
    align("M277 sovereign audit digest anchored by M281", "M277", audit.sovereignAuditManifestSha256, "M281", m281.upstreamAnchors.m277SovereignAuditManifestSha256),
    align("M277 sovereign audit digest anchored by M282", "M277", audit.sovereignAuditManifestSha256, "M282", m282.upstream.anchors.m277SovereignAuditManifestSha256),
    align("M281 and M282 agree on the M277 anchor", "M281", m281.upstreamAnchors.m277SovereignAuditManifestSha256, "M282", m282.upstream.anchors.m277SovereignAuditManifestSha256),
    align("M253 harness digest: M277 anchor vs M278", "M277", anchorDigest("M253"), "M278", m278.upstream.m253HarnessManifestSha256),
    align("M253 harness digest: M277 anchor vs M279", "M277", anchorDigest("M253"), "M279", m279.upstream.m253HarnessManifestSha256),
    align("M253 harness digest: M277 anchor vs M280", "M277", anchorDigest("M253"), "M280", m280.upstreamAnchors.m253HarnessManifestSha256),
    align("M253 harness digest: M277 anchor vs M281", "M277", anchorDigest("M253"), "M281", m281.upstreamAnchors.m253HarnessManifestSha256),
    align("M253 harness digest: M277 anchor vs M282", "M277", anchorDigest("M253"), "M282", m282.upstream.anchors.m253HarnessManifestSha256),
    align("M253 harness digest: M277 anchor vs M283", "M277", anchorDigest("M253"), "M283", m283.upstreamAnchors.m253HarnessManifestSha256),
    align("M263 baseline digest: M277 anchor vs M278", "M277", anchorDigest("M263"), "M278", m278.upstream.m263BaselineManifestSha256),
    align("M263 baseline digest: M277 anchor vs M279", "M277", anchorDigest("M263"), "M279", m279.upstream.m263BaselineManifestSha256),
    align("M267 evidence pack digest: M277 anchor vs M281", "M277", anchorDigest("M267"), "M281", m281.upstreamAnchors.m267EvidencePackSha256),
    align("M267 evidence pack digest: M277 anchor vs M282", "M277", anchorDigest("M267"), "M282", m282.upstream.anchors.m267EvidencePackSha256),
    align("M268 advancement digest: M277 anchor vs M281", "M277", anchorDigest("M268"), "M281", m281.upstreamAnchors.m268AdvancementManifestSha256),
    align("M268 advancement digest: M277 anchor vs M283", "M277", anchorDigest("M268"), "M283", m283.upstreamAnchors.m268AdvancementManifestSha256),
    align("M269 calibration digest: M277 anchor vs M279", "M277", anchorDigest("M269"), "M279", m279.upstream.m269CalibrationEnvelopeManifestSha256),
    align("M269 calibration digest: M277 anchor vs M282", "M277", anchorDigest("M269"), "M282", m282.upstream.anchors.m269CalibrationEnvelopeManifestSha256),
    align("M270 fingerprint digest: M277 anchor vs M278", "M277", anchorDigest("M270"), "M278", m278.upstream.m270FingerprintManifestSha256),
    align("M270 fingerprint digest: M277 anchor vs M279", "M277", anchorDigest("M270"), "M279", m279.upstream.m270FingerprintManifestSha256),
    align("M270 fingerprint digest: M277 anchor vs M280", "M277", anchorDigest("M270"), "M280", m280.upstreamAnchors.m270FingerprintManifestSha256),
    align("M271 controller digest: M277 anchor vs M279", "M277", anchorDigest("M271"), "M279", m279.upstream.m271ControllerManifestSha256),
    align("M256 ledger digest: M277 anchor vs M282", "M277", anchorDigest("M256"), "M282", m282.upstream.anchors.m256LedgerManifestSha256),
    align("M256 ledger digest: M277 anchor vs M283", "M277", anchorDigest("M256"), "M283", m283.upstreamAnchors.m256LedgerManifestSha256),
    align("M274 provenance DAG digest: live M274 vs M280", "M274", m274.provenanceDagManifestSha256, "M280", m280.upstreamAnchors.m274ProvenanceDagManifestSha256),
    align("M274 provenance DAG digest: live M274 vs M282", "M274", m274.provenanceDagManifestSha256, "M282", m282.upstream.anchors.m274ProvenanceDagManifestSha256),
    align("M275 adversarial harness digest: live M275 vs M283", "M275", m275.adversarialHarnessManifestSha256, "M283", m283.upstreamAnchors.m275AdversarialHarnessManifestSha256),
  ];
  const crossMilestoneZeroDrift = crossMilestoneAlignment.every((c) => c.aligned);

  const stages = m281.stages.map((s) => String(s.stage ?? s));
  const pipelineIntegrity = Object.freeze({
    stages: Object.freeze(stages),
    stageCount: stages.length,
    expectedStages: EXPECTED_PIPELINE_STAGES,
    stagesMatchExpected:
      stages.length === EXPECTED_PIPELINE_STAGES.length &&
      stages.every((s, i) => s === EXPECTED_PIPELINE_STAGES[i]) &&
      PIPELINE_STAGES.length === EXPECTED_PIPELINE_STAGES.length,
    classCount: m281.summary.classCount,
    classesCompletingClosedLoop: m281.summary.classesCompletingClosedLoop,
    allChainsVerified: m281.summary.allChainsVerified,
    virtualSiliconPlacementRuleHeld: m281.summary.virtualSiliconPlacementRuleHeld,
    virtualSiliconEvidenceStagesObserved: Object.freeze([...m281.summary.virtualSiliconEvidenceStagesObserved]),
  });

  const governanceIntegrity = Object.freeze({
    stage: m283.horizontalSeparation.stage,
    primaryVertical: m283.horizontalSeparation.primaryVertical,
    frontPageOwner: m283.horizontalSeparation.frontPageOwner,
    attachmentMode: m283.horizontalSeparation.attachmentMode,
    aggregateVerdict: m283.aggregateVerdict,
    policiesPassed: m283.summary.policiesPassed,
    policiesTotal: m283.summary.policiesTotal,
    adjacentVerticals: Object.freeze(
      m283.horizontalSeparation.adjacentVerticals.map((v) =>
        Object.freeze({ verticalId: v.verticalId, keptSeparate: v.keptSeparate, deleted: v.deleted }),
      ),
    ),
    allAdjacentVerticalsSeparatedAndRetained: m283.horizontalSeparation.allAdjacentVerticalsSeparatedAndRetained,
  });

  const presenceAudit = auditPresence();

  const liveLanded = new Set<string>(
    [...sovereignAuditChain, ...pass1Continuation, ...computeLoopChain].map((r) => r.milestone),
  );
  const milestones: ReleaseMilestoneStatus[] = RELEASE_MILESTONES.map((m) => {
    if (m === "M287") return Object.freeze({ milestone: m, status: "THIS_PR_M287_CONVERGENCE_GATE" as const, reference: "feat/m287-convergence-gate" });
    const p = presenceAudit.find((x) => x.milestone === m);
    if (p) {
      return Object.freeze({
        milestone: m,
        status: p.status,
        reference: p.status === "LANDED_ON_MAIN" ? "origin/main" : p.openPr + " (" + p.branch + ")",
      });
    }
    return Object.freeze({
      milestone: m,
      status: liveLanded.has(m) ? ("LANDED_ON_MAIN" as const) : ("PENDING_OPEN_PR" as const),
      reference: "origin/main",
    });
  });
  const landedOnMainCount = milestones.filter((m) => m.status === "LANDED_ON_MAIN").length;
  const pendingOpenPrCount = milestones.filter((m) => m.status === "PENDING_OPEN_PR").length;
  const thisPrCount = milestones.filter((m) => m.status === "THIS_PR_M287_CONVERGENCE_GATE").length;

  const allRecords = [...sovereignAuditChain, ...pass1Continuation, ...computeLoopChain];
  const allLiveChecksPassed =
    allRecords.every((r) => r.sealVerified && r.liveChecksPassed && r.honesty.honestyOk && HEX64.test(r.digestSha256)) &&
    crossMilestoneZeroDrift;

  const body: M287ConvergenceReportBody = {
    schemaVersion: M287_SCHEMA_VERSION,
    contract: M287_CONTRACT,
    milestone: M287_MILESTONE,
    sequence: M287_SEQUENCE,
    firstVertical: "compute-silicon",
    gateMode: "READ_ONLY_FULL_STACK_CONVERGENCE_GATE",
    originMainSha: gitOut(["rev-parse", "origin/main"]) ?? "UNKNOWN",
    m277Audit,
    sovereignAuditChain: Object.freeze(sovereignAuditChain),
    pass1Continuation: Object.freeze(pass1Continuation),
    computeLoopChain: Object.freeze(computeLoopChain),
    crossMilestoneAlignment: Object.freeze(crossMilestoneAlignment),
    crossMilestoneZeroDrift,
    pipelineIntegrity,
    governanceIntegrity,
    presenceAudit,
    releaseStatus: Object.freeze({
      milestones: Object.freeze(milestones),
      landedOnMainCount,
      pendingOpenPrCount,
      thisPrCount,
      totalMilestones: milestones.length,
      pendingOpenPrs: Object.freeze(presenceAudit.filter((p) => p.status === "PENDING_OPEN_PR").map((p) => p.milestone + " " + p.openPr)),
      allAccountedFor: landedOnMainCount + pendingOpenPrCount + thisPrCount === RELEASE_MILESTONES.length,
    }),
    honestyBoundaries: Object.freeze({
      substrateStatus: "CPU_LIVE" as const,
      cpuIsSoleLiveCustomerExecutionSubstrate: true as const,
      gpuTpuStatus: "NOT_AVAILABLE" as const,
      virtualSiliconMode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      fourDScpStatus: "STUB_ONLY" as const,
      physicalChipStatus: "NOT_ESTABLISHED" as const,
      physicalBoardStatus: "needs real board" as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
    }),
    allLiveChecksPassed,
    honestyFooter: M287_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m287ReleaseConvergenceManifestSha256: hashOf(body) });
}

let memoized: M287ConvergenceReport | null = null;

/** Memoized read-only convergence snapshot. The expensive M277 audit runs at most once per process. */
export function buildM287ConvergenceSnapshot(): M287ConvergenceReport {
  if (memoized === null) memoized = buildReport();
  return memoized;
}

/** Fresh (non-memoized) build, used by the check suite to prove memoization does not alter the digest. */
export function buildM287ConvergenceSnapshotFresh(): M287ConvergenceReport {
  return buildReport();
}

export function verifyM287ConvergenceReportSeal(report: M287ConvergenceReport): boolean {
  const rest: Record<string, unknown> = { ...report };
  delete rest.m287ReleaseConvergenceManifestSha256;
  return hashOf(rest) === report.m287ReleaseConvergenceManifestSha256;
}
