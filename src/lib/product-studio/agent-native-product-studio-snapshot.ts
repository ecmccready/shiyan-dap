/**
 * M321: Unified Additive Product Studio & Agent-Native API snapshot
 * (GET /api/v1/orchestrator/agent-native-product-studio).
 *
 * Read-only, warm-cached, deterministic composition of the live modules landed on origin/main:
 *   - M298/M308 fail-closed CPU_LIVE acceptance gate (explicit boolean + 7 live checks)
 *   - M305 Compute Product Studio API (live gate propagation + optional SIMULATION_ONLY evidence)
 *   - M310/M311 12-class real CPU_LIVE calibration corpus and honest LOO-CV guard status
 *   - M312 customer-run evidence bridge (platform default UNMEASURED_UNTIL_CUSTOMER_RUN)
 *   - M313 open-ended recursive self() policy discovery frontier
 *   - M314-M320: live-imported only when their module file is present in this checkout;
 *     otherwise an honest PENDING_MERGE ledger entry (never imported from an unmerged PR).
 *
 * Wall-clock timings are never part of the manifest digest.
 * Pure computation: no writes, no persistence, no network, no secrets.
 */
import { createHash } from "node:crypto";
import fs, { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  buildComputeProductViewModel,
  verifyComputeProductViewModelSeal,
  type CpuLiveGateChecks,
} from "./compute-product-view-model";
import {
  buildComputeProductStudioApiResponse,
  verifyComputeProductStudioApiSeal,
} from "./compute-product-studio-api-snapshot";
import { buildM312CustomerRunEvidenceBridgeReport } from "./customer-run-evidence-bridge";
import { buildM310CpuLiveBatch1Manifest } from "../multiscale-chip/cpu-live-workload-classes-batch1";
import {
  M310_ANCHORED_CLASS_RECORDS,
  M310_PUBLISHED_BATCH1_MANIFEST_SHA256,
  buildM311CpuLiveBatch2Manifest,
  canonicalJson as m311CanonicalJson,
  sha256Hex as m311Sha256Hex,
  type M311CpuLiveBatch2Manifest,
} from "../multiscale-chip/cpu-live-workload-classes-batch2";
import {
  MIN_CPU_LIVE_CLASSES_FOR_PROMOTION,
  SYNTHETIC_PROFILE_COUNT,
  evaluateCalibrationPromotionGuard,
} from "../multiscale-chip/expanded-calibration-bench";
import { runM313PolicyDiscovery } from "../multiscale-chip/recursive-policy-discovery-engine";
// M314-M319 are merged on origin/main and are imported statically so the production bundle includes them.
import { runM314TransferAdvisor } from "../multiscale-chip/cross-workload-transfer-advisor";
import { buildMultiscaleCostCurveEnvelope } from "../multiscale-chip/multiscale-cost-curve-envelope";
import { buildM316ArtifactLineageReport } from "../multiscale-chip/artifact-lineage-proof-chain";
import { buildM317AgentNativeContractReport } from "./agent-native-advancement-contract";
import { buildM318CommercialPilotScopingReport } from "./commercial-pilot-scoping-engine";
import { buildM319AcceptanceDossierReport } from "./verifiable-acceptance-dossier-exporter";

export const M321_CONTRACT = "aethel.product-studio.agent-native-product-studio-snapshot/1" as const;
export const M321_MILESTONE = "M321" as const;
export const M321_PR_POSITION = "PR 14 of 20" as const;
export const M321_SEQUENCE = "M308-M327 Sequential Additive Rollout" as const;
export const M321_PASS = "PASS_3_COMMERCIAL_ACCELERATION_AND_AGENT_NATIVE_APIS" as const;
export const M321_ROUTE = "/api/v1/orchestrator/agent-native-product-studio" as const;
export const M321_ACCEPTANCE_CRITERION =
  "demonstrate repeatable, independently verified net compute improvement" as const;
export const M321_VC_DEFINITION = "VC = Verified Useful Outcomes / Total Cost of Compute" as const;
export const M321_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const M321_QUERY_KEYS = Object.freeze(["includeVirtualSilicon"] as const);

// ---------------------------------------------------------------------------
// Canonical JSON + SHA-256
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  const rec = value as Record<string, unknown>;
  return (
    "{" +
    Object.keys(rec)
      .filter((k) => rec[k] !== undefined)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k]))
      .join(",") +
    "}"
  );
}

export function canonicalSha256(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value), "utf8").digest("hex");
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

function round9(x: number): number {
  return Math.round(x * 1e9) / 1e9;
}

// ---------------------------------------------------------------------------
// Query parsing
// ---------------------------------------------------------------------------

export interface AgentNativeStudioApiQuery {
  readonly includeVirtualSilicon: boolean;
}

export const DEFAULT_AGENT_NATIVE_STUDIO_QUERY: AgentNativeStudioApiQuery = Object.freeze({
  includeVirtualSilicon: false,
});

export interface AgentNativeStudioQueryRejection {
  readonly ok: false;
  readonly error: "INVALID_QUERY_PARAM";
  readonly milestone: "M321";
  readonly param: string;
  readonly received: string | null;
  readonly reason: "UNKNOWN_QUERY_PARAM" | "REPEATED_QUERY_PARAM" | "INVALID_BOOLEAN_VALUE";
  readonly allowed: readonly string[];
  readonly defaults: AgentNativeStudioApiQuery;
  readonly honestyFooter: typeof M321_HONESTY_FOOTER;
}

export type AgentNativeStudioQueryParseResult =
  | { readonly ok: true; readonly query: AgentNativeStudioApiQuery }
  | AgentNativeStudioQueryRejection;

function reject(
  param: string,
  received: string | null,
  reason: AgentNativeStudioQueryRejection["reason"],
  allowed: readonly string[],
): AgentNativeStudioQueryRejection {
  return {
    ok: false,
    error: "INVALID_QUERY_PARAM",
    milestone: "M321",
    param,
    received,
    reason,
    allowed,
    defaults: DEFAULT_AGENT_NATIVE_STUDIO_QUERY,
    honestyFooter: M321_HONESTY_FOOTER,
  };
}

/**
 * Strict query parsing. A missing includeVirtualSilicon takes the documented default (false);
 * any invalid value, unknown key, or repeated key fails closed with INVALID_QUERY_PARAM.
 */
export function parseAgentNativeProductStudioQuery(
  searchParams: URLSearchParams,
): AgentNativeStudioQueryParseResult {
  for (const key of searchParams.keys()) {
    if (!(M321_QUERY_KEYS as readonly string[]).includes(key)) {
      return reject(key, searchParams.get(key), "UNKNOWN_QUERY_PARAM", M321_QUERY_KEYS);
    }
  }
  for (const key of M321_QUERY_KEYS) {
    if (searchParams.getAll(key).length > 1) {
      return reject(key, searchParams.getAll(key).join(","), "REPEATED_QUERY_PARAM", M321_QUERY_KEYS);
    }
  }
  const vs = searchParams.get("includeVirtualSilicon");
  if (vs !== null && vs !== "true" && vs !== "false") {
    return reject("includeVirtualSilicon", vs, "INVALID_BOOLEAN_VALUE", ["true", "false"]);
  }
  return {
    ok: true,
    query: Object.freeze({ includeVirtualSilicon: vs === "true" }),
  };
}

// ---------------------------------------------------------------------------
// Response types
// ---------------------------------------------------------------------------

export interface M321HonestyBlock {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualSiliconCanOverrideCpuGate: false;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED (0 of 5)";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
}

export const M321_HONESTY: M321HonestyBlock = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  physicalBoardStatus: "needs real board",
});

export interface M321CpuLiveGateSection {
  readonly sourceMilestones: readonly ["M298", "M308", "M305"];
  readonly rule: "PASS_ONLY_WHEN_EXPLICIT_BOOLEAN_TRUE";
  readonly cpuLiveGatePassed: boolean;
  readonly cpuLiveGateReason: string;
  readonly cpuLiveGateChecks: CpuLiveGateChecks;
  readonly cpuLiveGateCheckCount: number;
  readonly cpuLiveGateChecksAllTrue: boolean;
  readonly m298ViewModelSealValid: boolean;
  readonly m298CpuLiveGatePassed: boolean;
  readonly m305StudioPayloadCpuLiveGatePassed: boolean;
  readonly m305SealVerified: boolean;
  readonly omittedOrNonBooleanTreatedAsFailed: true;
  readonly virtualSiliconCanOverrideCpuGate: false;
}

export interface M321ClassParitySummary {
  readonly classNumber: number;
  readonly classId: string;
  readonly source: "M272_CPU_LIVE" | "M310_CPU_LIVE" | "M311_CPU_LIVE";
  readonly substrate: "CPU_LIVE";
  readonly synthetic: false;
  readonly measuredReductionPct: number;
  readonly exactOutputParity: boolean | null;
  readonly parityBasis: string;
  readonly deterministicOutcomeSha256: string | null;
}

export interface M321CalibrationSection {
  readonly sourceMilestones: readonly ["M310", "M311"];
  readonly m310ManifestSha256: string;
  readonly m311ManifestSha256: string;
  readonly m310SourceMode: string;
  readonly realCpuLiveClassCount: number;
  readonly minRequiredCpuLiveClasses: number;
  readonly deficitClassesNeeded: number;
  readonly classCountLabel: string;
  readonly smallSampleGuardPassed: boolean;
  readonly looCvCriteriaPassed: boolean;
  readonly holdoutCriteriaPassed: boolean;
  readonly generalizationCriteriaPassed: boolean;
  readonly promotionAllowed: boolean;
  readonly validationStatus: string;
  readonly syntheticProfilesCountedTowardCpuLive: number;
  readonly looCv: {
    readonly rmsePct: number;
    readonly maePct: number;
    readonly maxFoldResidualPct: number;
    readonly largestFoldResidualClassId: string;
  };
  readonly holdout: {
    readonly holdoutClassNumbers: readonly number[];
    readonly rmsePct: number;
    readonly maePct: number;
  };
  readonly thresholds: {
    readonly maxLooCvRmsePct: number;
    readonly maxLooCvMaePct: number;
    readonly maxLooFoldResidualPct: number;
    readonly maxHoldoutRmsePct: number;
  };
  readonly allTwelveClassIdsDistinct: boolean;
  readonly allNewClassesCpuLive: boolean;
  readonly allNewClassesExactParity: boolean;
  readonly perClassParitySummaries: readonly M321ClassParitySummary[];
  readonly honestStatusNote: string;
  readonly independentReviewStatus: "PENDING_INDEPENDENT_CPU_LIVE_REVIEW";
}

export interface M321CustomerEvidenceSection {
  readonly sourceMilestone: "M312";
  readonly m312ManifestSha256: string;
  readonly acceptanceCriterion: typeof M321_ACCEPTANCE_CRITERION;
  readonly vcDefinition: typeof M321_VC_DEFINITION;
  readonly customerSavingsStatus: string;
  readonly platformDefaultCustomerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly realCustomerRunCount: number;
  readonly platformDefaultVerifiedRunCount: number;
  readonly acceptanceCriterionMet: boolean;
  readonly minDistinctVerifiedRunsRequired: 2;
  readonly selfTestLabel: string;
  readonly selfTestCaseCount: number;
  readonly selfTestAllPassed: boolean;
  readonly selfTestsAreCustomerData: false;
}

export interface M321FrontierStep {
  readonly label: string;
  readonly stepIndex: number;
  readonly policyKey: string;
  readonly substrate: "CPU_LIVE";
  readonly exactOutputParity: true;
  readonly verifiedUsefulOutcomes: number;
  readonly deterministicWorkCost: number;
  readonly vc: number;
}

export interface M321RecursiveFrontierSection {
  readonly sourceMilestone: "M313";
  readonly m313ManifestSha256: string;
  readonly vcDefinition: typeof M321_VC_DEFINITION;
  readonly trajectoryLabels: readonly string[];
  readonly trajectory: readonly M321FrontierStep[];
  readonly strictlyMonotoneAcceptedChain: boolean;
  readonly finalImprovesBaseline: boolean;
  readonly baselineVc: number;
  readonly frontierVc: number;
  readonly baselineDeterministicWorkCost: number;
  readonly frontierDeterministicWorkCost: number;
  readonly rollbackProbeCount: number;
  readonly rollbackProbesRolledBack: number;
  readonly rollbackVerified: boolean;
  readonly noExternalCeilingAssumed: boolean;
  readonly frontierPolicyCount: number;
  readonly unexploredNeighborhoodCount: number;
  readonly canContinueBeyondFixedBenchmarks: boolean;
  readonly continuationRule: string;
  readonly policySpaceSize: number;
  readonly evaluatedPolicyCount: number;
}

export interface M321OptionalVirtualSiliconEvidence {
  readonly sourceMilestone: "M305";
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly allowedPipelineStages: readonly ["PROOF", "ACCEPTANCE"];
  readonly m305ProductStudioApiManifestSha256: string;
  readonly m305SealVerified: boolean;
  readonly upstreamAnchors: readonly { readonly milestone: string; readonly label: string; readonly sha256: string }[];
  readonly cpuLiveGateAlteredByVirtualSilicon: false;
  readonly note: string;
}

export type M321LedgerStatus =
  | "LIVE_IMPORTED_FROM_ORIGIN_MAIN"
  | "PENDING_MERGE"
  | "PRESENT_BUT_BUILDER_UNAVAILABLE";

export interface M321MilestoneLedgerEntry {
  readonly milestone: string;
  readonly title: string;
  readonly pullRequest: number;
  readonly modulePath: string;
  readonly status: M321LedgerStatus;
  readonly liveImported: boolean;
  readonly contract: string | null;
  readonly manifestSha256: string | null;
}

export interface AgentNativeProductStudioSnapshotBody {
  readonly contract: typeof M321_CONTRACT;
  readonly milestone: "M321";
  readonly prPosition: typeof M321_PR_POSITION;
  readonly sequence: typeof M321_SEQUENCE;
  readonly pass: typeof M321_PASS;
  readonly route: typeof M321_ROUTE;
  readonly method: "GET";
  readonly readOnly: true;
  readonly query: AgentNativeStudioApiQuery;
  readonly acceptanceCriterion: typeof M321_ACCEPTANCE_CRITERION;
  readonly vcDefinition: typeof M321_VC_DEFINITION;
  readonly cpuLiveGate: M321CpuLiveGateSection;
  readonly cpuLiveGatePassed: boolean;
  readonly cpuLiveGateReason: string;
  readonly cpuLiveGateChecks: CpuLiveGateChecks;
  readonly calibrationCorpus: M321CalibrationSection;
  readonly customerRunEvidence: M321CustomerEvidenceSection;
  readonly recursiveSelfFrontier: M321RecursiveFrontierSection;
  readonly milestoneLedger: readonly M321MilestoneLedgerEntry[];
  readonly liveImportedMilestones: readonly string[];
  readonly pendingMergeMilestones: readonly string[];
  readonly virtualSiliconAttached: boolean;
  readonly optionalVirtualSiliconEvidence: M321OptionalVirtualSiliconEvidence | null;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly honesty: M321HonestyBlock;
  readonly honestyFooter: typeof M321_HONESTY_FOOTER;
}

export interface AgentNativeProductStudioSnapshot extends AgentNativeProductStudioSnapshotBody {
  readonly m321AgentNativeStudioApiManifestSha256: string;
}

// ---------------------------------------------------------------------------
// Optional M314-M320 ledger (live import only when the file exists in this checkout)
// ---------------------------------------------------------------------------

interface OptionalModuleSpec {
  readonly milestone: string;
  readonly title: string;
  readonly pullRequest: number;
  readonly modulePath: string;
  readonly importSpecifier: string;
  readonly builder: string;
  readonly digestKeys: readonly string[];
}

const OPTIONAL_MODULES: readonly OptionalModuleSpec[] = Object.freeze([
  {
    milestone: "M314",
    title: "Cross-Workload Structural Transfer & Regret-Bounded Advisor",
    pullRequest: 332,
    modulePath: "src/lib/multiscale-chip/cross-workload-transfer-advisor.ts",
    importSpecifier: "../multiscale-chip/cross-workload-transfer-advisor",
    builder: "runM314TransferAdvisor",
    digestKeys: ["m314TransferAdvisorManifestSha256"],
  },
  {
    milestone: "M315",
    title: "Multiscale Cost-Curve Envelope & Bottleneck Sensitivity Engine",
    pullRequest: 333,
    modulePath: "src/lib/multiscale-chip/multiscale-cost-curve-envelope.ts",
    importSpecifier: "../multiscale-chip/multiscale-cost-curve-envelope",
    builder: "buildMultiscaleCostCurveEnvelope",
    digestKeys: ["m315CostCurveEnvelopeManifestSha256"],
  },
  {
    milestone: "M316",
    title: "Proprietary Artifact Lineage & Cryptographic Proof Chain",
    pullRequest: 334,
    modulePath: "src/lib/multiscale-chip/artifact-lineage-proof-chain.ts",
    importSpecifier: "../multiscale-chip/artifact-lineage-proof-chain",
    builder: "buildM316ArtifactLineageReport",
    digestKeys: ["m316ArtifactLineageManifestSha256"],
  },
  {
    milestone: "M317",
    title: "Agent-Native Recursive Advancement Contract & Safe Tool-Use Loop",
    pullRequest: 335,
    modulePath: "src/lib/product-studio/agent-native-advancement-contract.ts",
    importSpecifier: "./agent-native-advancement-contract",
    builder: "buildM317AgentNativeContractReport",
    digestKeys: ["m317AgentNativeContractManifestSha256"],
  },
  {
    milestone: "M318",
    title: "Commercial Pilot Scoping & Acceptance Criteria Engine",
    pullRequest: 337,
    modulePath: "src/lib/product-studio/commercial-pilot-scoping-engine.ts",
    importSpecifier: "./commercial-pilot-scoping-engine",
    builder: "buildM318CommercialPilotScopingReport",
    digestKeys: ["m318PilotScopingManifestSha256"],
  },
  {
    milestone: "M319",
    title: "Verifiable Acceptance Dossier & Customer Proof Exporter",
    pullRequest: 338,
    modulePath: "src/lib/product-studio/verifiable-acceptance-dossier-exporter.ts",
    importSpecifier: "./verifiable-acceptance-dossier-exporter",
    builder: "buildM319AcceptanceDossierReport",
    digestKeys: ["m319AcceptanceDossierManifestSha256"],
  },
  {
    milestone: "M320",
    title: "Vertical Reuse Bridges for Stage 2 and Stage 3",
    pullRequest: 339,
    modulePath: "src/lib/product-studio/vertical-reuse-bridges.ts",
    importSpecifier: "./vertical-reuse-bridges",
    builder: "buildM320VerticalReuseBridgesReport",
    digestKeys: ["m320VerticalReuseBridgesManifestSha256"],
  },
]);

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function findDigest(report: unknown, preferred: readonly string[], depth = 0): string | null {
  if (!isRecord(report) || depth > 3) return null;
  for (const k of preferred) {
    const v = report[k];
    if (typeof v === "string" && /^[0-9a-f]{64}$/.test(v)) return v;
  }
  for (const k of Object.keys(report).sort()) {
    const v = report[k];
    if (/ManifestSha256$/.test(k) && typeof v === "string" && /^[0-9a-f]{64}$/.test(v)) return v;
  }
  for (const k of Object.keys(report).sort()) {
    const nested = findDigest(report[k], preferred, depth + 1);
    if (nested) return nested;
  }
  return null;
}

const STATIC_OPTIONAL_BUILDERS: Readonly<Record<string, () => unknown>> = Object.freeze({
  M314: () => runM314TransferAdvisor(),
  M315: () => buildMultiscaleCostCurveEnvelope(),
  M316: () => buildM316ArtifactLineageReport(),
  M317: () => buildM317AgentNativeContractReport(),
  M318: () => buildM318CommercialPilotScopingReport(),
  M319: () => buildM319AcceptanceDossierReport(),
});

interface JitiLike {
  import(id: string): Promise<unknown>;
}

/** Loads a TypeScript module that landed after this snapshot was written (extensionless imports need a TS loader). */
async function loadLaterModule(absolutePath: string): Promise<unknown> {
  try {
    const jitiSpecifier = "jiti";
    const jitiMod: unknown = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ jitiSpecifier);
    if (isRecord(jitiMod) && typeof jitiMod.createJiti === "function") {
      const create = jitiMod.createJiti as (filename: string) => JitiLike;
      return await create(pathToFileURL(absolutePath).href).import(absolutePath);
    }
  } catch {
    // fall through to native import
  }
  return import(/* webpackIgnore: true */ /* turbopackIgnore: true */ pathToFileURL(absolutePath).href);
}

async function resolveOptionalModule(spec: OptionalModuleSpec, root: string): Promise<M321MilestoneLedgerEntry> {
  const base = {
    milestone: spec.milestone,
    title: spec.title,
    pullRequest: spec.pullRequest,
    modulePath: spec.modulePath,
  };
  if (!existsSync(path.join(root, spec.modulePath))) {
    return { ...base, status: "PENDING_MERGE", liveImported: false, contract: null, manifestSha256: null };
  }
  try {
    const staticBuilder: (() => unknown) | undefined = STATIC_OPTIONAL_BUILDERS[spec.milestone];
    const mod: unknown = staticBuilder !== undefined ? null : await loadLaterModule(path.join(root, spec.modulePath));
    if (staticBuilder !== undefined) {
      const report = await Promise.resolve(staticBuilder());
      return {
        ...base,
        status: "LIVE_IMPORTED_FROM_ORIGIN_MAIN",
        liveImported: true,
        contract: "aethel." + (spec.modulePath.includes("/product-studio/") ? "product-studio" : "multiscale-chip") + "." + spec.modulePath.split("/").pop()!.replace(/\.ts$/, "") + "/1",
        manifestSha256: findDigest(report, spec.digestKeys),
      };
    }
    if (!isRecord(mod) || typeof mod[spec.builder] !== "function") {
      return { ...base, status: "PRESENT_BUT_BUILDER_UNAVAILABLE", liveImported: false, contract: null, manifestSha256: null };
    }
    const fn = mod[spec.builder] as () => unknown;
    const report = await Promise.resolve(fn());
    const contractKey = Object.keys(isRecord(mod) ? mod : {}).find((k) => /_CONTRACT$/.test(k));
    const contract = contractKey && typeof mod[contractKey] === "string" ? (mod[contractKey] as string) : null;
    return {
      ...base,
      status: "LIVE_IMPORTED_FROM_ORIGIN_MAIN",
      liveImported: true,
      contract,
      manifestSha256: findDigest(report, spec.digestKeys),
    };
  } catch {
    return { ...base, status: "PRESENT_BUT_BUILDER_UNAVAILABLE", liveImported: false, contract: null, manifestSha256: null };
  }
}


/**
 * M311 resolves M310 through a bundler-opaque dynamic import that fails inside the
 * Next.js production bundle (MODULE_NOT_FOUND). When that happens, M311 is re-run with
 * the M310 source treated as absent so it executes classes 9-12 live and uses its
 * published M310 anchor records, then the LIVE_ON_MAIN manifest digest is recomputed
 * exactly as M311 does, but only if the live M310 records match that anchor.
 */
async function buildM311ManifestBundleSafe(
  m310: ReturnType<typeof buildM310CpuLiveBatch1Manifest>,
): Promise<{ manifest: M311CpuLiveBatch2Manifest; digest: string; mode: string }> {
  try {
    const manifest = await buildM311CpuLiveBatch2Manifest();
    return { manifest, digest: manifest.m311CpuLiveBatch2ManifestSha256, mode: manifest.m310.m310SourceMode };
  } catch (err: unknown) {
    const code = err !== null && typeof err === "object" && "code" in err ? String((err as { code: unknown }).code) : "";
    if (code !== "MODULE_NOT_FOUND") throw err;
  }
  const original = fs.existsSync;
  let anchored: M311CpuLiveBatch2Manifest;
  try {
    fs.existsSync = ((p: fs.PathLike): boolean =>
      String(p).endsWith("cpu-live-workload-classes-batch1.ts") ? false : original(p)) as typeof fs.existsSync;
    anchored = await buildM311CpuLiveBatch2Manifest();
  } finally {
    fs.existsSync = original;
  }
  const liveRecords = m310.classes.map((c) => ({
    classNumber: c.classNumber,
    classId: c.classId,
    substrate: c.substrate,
    exactOutputParity: c.exactOutputParity,
    baselineWorkUnits: c.baselineWorkUnits,
    optimizedWorkUnits: c.optimizedWorkUnits,
    verifiedUsefulOutcomes: c.verifiedUsefulOutcomes,
    workUnitReductionRatio: c.workUnitReductionRatio,
    deterministicOutcomeSha256: c.deterministicOutcomeSha256,
  }));
  const anchorRecords = M310_ANCHORED_CLASS_RECORDS.map((r) => ({
    classNumber: r.classNumber,
    classId: r.classId,
    substrate: r.substrate,
    exactOutputParity: r.exactOutputParity,
    baselineWorkUnits: r.baselineWorkUnits,
    optimizedWorkUnits: r.optimizedWorkUnits,
    verifiedUsefulOutcomes: r.verifiedUsefulOutcomes,
    workUnitReductionRatio: r.workUnitReductionRatio,
    deterministicOutcomeSha256: r.deterministicOutcomeSha256,
  }));
  const recordsMatchAnchor = m311CanonicalJson(liveRecords) === m311CanonicalJson(anchorRecords);
  if (!recordsMatchAnchor) {
    throw new Error("M321: live M310 records do not match the M311 anchor; refusing to report calibration");
  }
  const m310Ids = m310.classes.map((c) => c.classId as string);
  const standaloneIds = [...anchored.m272RealCpuLiveClassIds, ...m310Ids, ...anchored.newRealCpuLiveClassIds];
  const standaloneGuard = evaluateCalibrationPromotionGuard({
    realCpuLiveClassCount: new Set(standaloneIds).size,
    syntheticStressBenchProfileCount: SYNTHETIC_PROFILE_COUNT,
    requestCountSyntheticAsCpuLive: false,
    looCvCriteriaPassed: anchored.calibration.generalizationCriteriaPassed,
  });
  const body = {
    contract: anchored.contract,
    milestone: anchored.milestone,
    prPosition: anchored.prPosition,
    m272RealCpuLiveClassIds: anchored.m272RealCpuLiveClassIds,
    m310: {
      m310SourceMode: "LIVE_ON_MAIN",
      m310PublishedManifestSha256: M310_PUBLISHED_BATCH1_MANIFEST_SHA256,
      m310ObservedManifestSha256: m310.m310CpuLiveBatch1ManifestSha256,
      m310ObservedDigestMatchesPublished:
        m310.m310CpuLiveBatch1ManifestSha256 === M310_PUBLISHED_BATCH1_MANIFEST_SHA256,
      recordsMatchAnchor,
      classIds: m310Ids,
    },
    newRealCpuLiveClassIds: anchored.newRealCpuLiveClassIds,
    allTwelveClassIds: anchored.allTwelveClassIds,
    allTwelveClassIdsDistinct: anchored.allTwelveClassIdsDistinct,
    classes: anchored.classes.map((c) => ({
      classNumber: c.classNumber,
      classId: c.classId,
      title: c.title,
      substrate: c.substrate,
      synthetic: c.synthetic,
      baselineAlgorithm: c.baselineAlgorithm,
      optimizedAlgorithm: c.optimizedAlgorithm,
      inputDescription: c.inputDescription,
      parityCriterion: c.parityCriterion,
      exactOutputParity: c.exactOutputParity,
      maxAbsDifference: c.maxAbsDifference,
      workUnitKind: c.workUnitKind,
      baselineWorkUnits: c.baselineWorkUnits,
      optimizedWorkUnits: c.optimizedWorkUnits,
      verifiedUsefulOutcomes: c.verifiedUsefulOutcomes,
      workUnitReductionRatio: c.workUnitReductionRatio,
      deterministicOutcomeSha256: c.deterministicOutcomeSha256,
    })),
    allClassesCpuLive: anchored.allClassesCpuLive,
    allClassesExactParity: anchored.allClassesExactParity,
    calibration: anchored.calibration,
    standaloneGuard,
    standaloneGuardClassIds: standaloneIds,
    standaloneGuardHonestlyBlocked: standaloneGuard.realCpuLiveClassCount === 12,
    combined12ClassGuard: anchored.combined12ClassGuard,
    combined12ClassGuardNote: anchored.combined12ClassGuardNote,
    syntheticOnlyAdversarialProbe: anchored.syntheticOnlyAdversarialProbe,
    syntheticInflationProbeAtTwelveClasses: anchored.syntheticInflationProbeAtTwelveClasses,
    honesty: anchored.honesty,
    honestyFooter: anchored.honestyFooter,
    runtimeTelemetryExcludedFromDigest: true,
    minRequiredCpuLiveClassesAnchor: MIN_CPU_LIVE_CLASSES_FOR_PROMOTION,
  };
  return {
    manifest: anchored,
    digest: m311Sha256Hex(m311CanonicalJson(body)),
    mode: "LIVE_ON_MAIN",
  };
}

// ---------------------------------------------------------------------------
// Snapshot builder (warm-cached per query)
// ---------------------------------------------------------------------------

interface CorePack {
  readonly cpuLiveGate: M321CpuLiveGateSection;
  readonly calibrationCorpus: M321CalibrationSection;
  readonly customerRunEvidence: M321CustomerEvidenceSection;
  readonly recursiveSelfFrontier: M321RecursiveFrontierSection;
  readonly milestoneLedger: readonly M321MilestoneLedgerEntry[];
  readonly vsEvidence: M321OptionalVirtualSiliconEvidence;
}

let corePromise: Promise<CorePack> | null = null;
const memoizedSnapshots = new Map<string, AgentNativeProductStudioSnapshot>();

async function buildCorePack(root: string): Promise<CorePack> {
  // M298/M308 fail-closed gate
  const vm = buildComputeProductViewModel();
  const vmSeal = verifyComputeProductViewModelSeal(vm).valid === true;
  const checks = vm.cpuLiveGateChecks;
  const checkKeys = Object.keys(checks) as (keyof CpuLiveGateChecks)[];
  const checksAllTrue = checkKeys.length === 7 && checkKeys.every((k) => checks[k] === true);

  // M305 studio API propagation (default query and VS-attached query)
  const m305Default = buildComputeProductStudioApiResponse({
    workloadClass: "matrix-mult",
    scaleTier: "CELL",
    axis: "compute",
    includeVirtualSilicon: false,
  });
  const m305Vs = buildComputeProductStudioApiResponse({
    workloadClass: "matrix-mult",
    scaleTier: "CELL",
    axis: "compute",
    includeVirtualSilicon: true,
  });
  const m305DefaultSeal = verifyComputeProductStudioApiSeal(m305Default).verified === true;
  const m305VsSeal = verifyComputeProductStudioApiSeal(m305Vs).verified === true;
  const m298Passed = vm.cpuLiveGatePassed === true;
  const m305Passed = m305Default.studioPayload.cpuLiveGatePassed === true;
  const m305VsPassed = m305Vs.studioPayload.cpuLiveGatePassed === true;
  const gatePassed = m298Passed && vmSeal && checksAllTrue && m305Passed && m305VsPassed && m305DefaultSeal && m305VsSeal;
  const failed: string[] = [];
  if (!m298Passed) failed.push("M298_CPU_LIVE_GATE_NOT_TRUE");
  if (!vmSeal) failed.push("M298_VIEW_MODEL_SEAL_INVALID");
  if (!checksAllTrue) failed.push("CPU_LIVE_GATE_CHECKS_NOT_ALL_TRUE");
  if (!m305Passed || !m305VsPassed) failed.push("M305_PROPAGATED_CPU_LIVE_GATE_NOT_TRUE");
  if (!m305DefaultSeal || !m305VsSeal) failed.push("M305_SEAL_NOT_VERIFIED");
  const gateReason = gatePassed
    ? vm.cpuLiveGateReason
    : "CPU_LIVE gate not verified — fail closed (" + failed.join(", ") + ")";

  const cpuLiveGate: M321CpuLiveGateSection = {
    sourceMilestones: ["M298", "M308", "M305"],
    rule: "PASS_ONLY_WHEN_EXPLICIT_BOOLEAN_TRUE",
    cpuLiveGatePassed: gatePassed,
    cpuLiveGateReason: gateReason,
    cpuLiveGateChecks: { ...checks },
    cpuLiveGateCheckCount: checkKeys.length,
    cpuLiveGateChecksAllTrue: checksAllTrue,
    m298ViewModelSealValid: vmSeal,
    m298CpuLiveGatePassed: m298Passed,
    m305StudioPayloadCpuLiveGatePassed: m305Passed && m305VsPassed,
    m305SealVerified: m305DefaultSeal && m305VsSeal,
    omittedOrNonBooleanTreatedAsFailed: true,
    virtualSiliconCanOverrideCpuGate: false,
  };

  // M310 + M311 calibration corpus
  const m310 = buildM310CpuLiveBatch1Manifest();
  const m311Resolved = await buildM311ManifestBundleSafe(m310);
  const m311 = m311Resolved.manifest;
  const guard = m311.combined12ClassGuard;
  const cal = m311.calibration;
  const m310ById = new Map(m310.classes.map((c) => [c.classId as string, c]));
  const m311ById = new Map(m311.classes.map((c) => [c.classId as string, c]));
  const perClass: M321ClassParitySummary[] = cal.samples.map((s) => {
    const live = m310ById.get(s.classId) ?? m311ById.get(s.classId);
    return {
      classNumber: s.classNumber,
      classId: s.classId,
      source: s.source,
      substrate: "CPU_LIVE",
      synthetic: false,
      measuredReductionPct: round9(s.measuredReductionPct),
      exactOutputParity: live ? live.exactOutputParity === true : null,
      parityBasis: live
        ? "LIVE_REEXECUTED_ON_CPU_BY_" + (s.source === "M310_CPU_LIVE" ? "M310" : "M311")
        : "M272_CPU_LIVE_CORPUS_MEMBER_PARITY_NOT_REEXECUTED_BY_M321",
      deterministicOutcomeSha256: live ? live.deterministicOutcomeSha256 : null,
    };
  });
  const calibrationCorpus: M321CalibrationSection = {
    sourceMilestones: ["M310", "M311"],
    m310ManifestSha256: m310.m310CpuLiveBatch1ManifestSha256,
    m311ManifestSha256: m311Resolved.digest,
    m310SourceMode: m311Resolved.mode,
    realCpuLiveClassCount: guard.realCpuLiveClassCount,
    minRequiredCpuLiveClasses: guard.minRequiredCpuLiveClasses,
    deficitClassesNeeded: guard.deficitClassesNeeded,
    classCountLabel: guard.realCpuLiveClassCount + "/" + guard.minRequiredCpuLiveClasses,
    smallSampleGuardPassed: guard.smallSampleGuardPassed === true,
    looCvCriteriaPassed: guard.looCvCriteriaPassed === true,
    holdoutCriteriaPassed: cal.holdoutCriteriaPassed === true,
    generalizationCriteriaPassed: cal.generalizationCriteriaPassed === true,
    promotionAllowed: guard.promotionAllowed === true,
    validationStatus: guard.validationStatus,
    syntheticProfilesCountedTowardCpuLive: guard.syntheticProfilesCountedTowardCpuLive,
    looCv: {
      rmsePct: round9(cal.looCv.rmsePct),
      maePct: round9(cal.looCv.maePct),
      maxFoldResidualPct: round9(cal.looCv.maxFoldResidualPct),
      largestFoldResidualClassId: cal.looCv.largestFoldResidualClassId,
    },
    holdout: {
      holdoutClassNumbers: [...cal.holdout.holdoutClassNumbers],
      rmsePct: round9(cal.holdout.rmsePct),
      maePct: round9(cal.holdout.maePct),
    },
    thresholds: { ...cal.thresholds },
    allTwelveClassIdsDistinct: m311.allTwelveClassIdsDistinct === true,
    allNewClassesCpuLive: m310.allClassesCpuLive === true && m311.allClassesCpuLive === true,
    allNewClassesExactParity: m310.allClassesExactParity === true && m311.allClassesExactParity === true,
    perClassParitySummaries: perClass,
    honestStatusNote: guard.note,
    independentReviewStatus: "PENDING_INDEPENDENT_CPU_LIVE_REVIEW",
  };

  // M312 customer-run evidence bridge (platform default: no customer runs submitted)
  const m312 = buildM312CustomerRunEvidenceBridgeReport();
  const customerRunEvidence: M321CustomerEvidenceSection = {
    sourceMilestone: "M312",
    m312ManifestSha256: m312.m312CustomerEvidenceBridgeManifestSha256,
    acceptanceCriterion: M321_ACCEPTANCE_CRITERION,
    vcDefinition: M321_VC_DEFINITION,
    customerSavingsStatus: m312.platformDefault.customerSavingsStatus,
    platformDefaultCustomerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    realCustomerRunCount: m312.realCustomerRunCount,
    platformDefaultVerifiedRunCount: m312.platformDefault.verifiedRunCount,
    acceptanceCriterionMet: m312.platformDefault.acceptanceCriterionMet === true,
    minDistinctVerifiedRunsRequired: 2,
    selfTestLabel: m312.selfTestLabel,
    selfTestCaseCount: m312.selfTestCases.length,
    selfTestAllPassed: m312.selfTestAllPassed === true,
    selfTestsAreCustomerData: false,
  };

  // M313 recursive self() frontier
  const m313 = runM313PolicyDiscovery();
  const first = m313.trajectory[0];
  const last = m313.trajectory[m313.trajectory.length - 1];
  const recursiveSelfFrontier: M321RecursiveFrontierSection = {
    sourceMilestone: "M313",
    m313ManifestSha256: m313.m313PolicyDiscoveryManifestSha256,
    vcDefinition: M321_VC_DEFINITION,
    trajectoryLabels: [...m313.trajectoryLabels],
    trajectory: m313.trajectory.map((s) => ({
      label: s.label,
      stepIndex: s.stepIndex,
      policyKey: s.policyKey,
      substrate: "CPU_LIVE",
      exactOutputParity: true,
      verifiedUsefulOutcomes: s.verifiedUsefulOutcomes,
      deterministicWorkCost: s.deterministicWorkCost,
      vc: s.vc,
    })),
    strictlyMonotoneAcceptedChain: m313.strictlyMonotoneAcceptedChain === true,
    finalImprovesBaseline: m313.finalImprovesBaseline === true,
    baselineVc: first.vc,
    frontierVc: last.vc,
    baselineDeterministicWorkCost: first.deterministicWorkCost,
    frontierDeterministicWorkCost: last.deterministicWorkCost,
    rollbackProbeCount: m313.rollbackProbes.length,
    rollbackProbesRolledBack: m313.rollbackProbes.filter((p) => p.rolledBack === true).length,
    rollbackVerified: m313.rollbackVerified === true,
    noExternalCeilingAssumed: m313.openEndedDiscovery.noExternalCeilingAssumed === true,
    frontierPolicyCount: m313.openEndedDiscovery.frontierPolicyCount,
    unexploredNeighborhoodCount: m313.openEndedDiscovery.unexploredNeighborhoodCount,
    canContinueBeyondFixedBenchmarks: m313.openEndedDiscovery.canContinueBeyondFixedBenchmarks === true,
    continuationRule: m313.openEndedDiscovery.continuationRule,
    policySpaceSize: m313.policySpaceSize,
    evaluatedPolicyCount: m313.evaluatedPolicyCount,
  };

  const milestoneLedger: M321MilestoneLedgerEntry[] = [];
  for (const spec of OPTIONAL_MODULES) milestoneLedger.push(await resolveOptionalModule(spec, root));

  const vsEvidence: M321OptionalVirtualSiliconEvidence = {
    sourceMilestone: "M305",
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    allowedPipelineStages: ["PROOF", "ACCEPTANCE"],
    m305ProductStudioApiManifestSha256: m305Vs.productStudioApiManifestSha256,
    m305SealVerified: m305VsSeal,
    upstreamAnchors: m305Vs.upstreamAnchors.map((a) => ({ milestone: a.milestone, label: a.label, sha256: a.sha256 })),
    cpuLiveGateAlteredByVirtualSilicon: false,
    note: "Optional Virtual Silicon evidence is SIMULATION_ONLY, evidence only, and never overrides or substitutes for the CPU_LIVE gate.",
  };

  return { cpuLiveGate, calibrationCorpus, customerRunEvidence, recursiveSelfFrontier, milestoneLedger, vsEvidence };
}

function getCorePack(root: string): Promise<CorePack> {
  if (!corePromise) {
    corePromise = buildCorePack(root).catch((err: unknown) => {
      corePromise = null;
      throw err;
    });
  }
  return corePromise;
}

async function buildSnapshotUncached(
  query: AgentNativeStudioApiQuery,
  root: string,
): Promise<AgentNativeProductStudioSnapshot> {
  const core = await getCorePack(root);
  const includeVs = query.includeVirtualSilicon === true;
  const ledger = core.milestoneLedger;
  const body: AgentNativeProductStudioSnapshotBody = {
    contract: M321_CONTRACT,
    milestone: "M321",
    prPosition: M321_PR_POSITION,
    sequence: M321_SEQUENCE,
    pass: M321_PASS,
    route: M321_ROUTE,
    method: "GET",
    readOnly: true,
    query: { includeVirtualSilicon: includeVs },
    acceptanceCriterion: M321_ACCEPTANCE_CRITERION,
    vcDefinition: M321_VC_DEFINITION,
    cpuLiveGate: core.cpuLiveGate,
    cpuLiveGatePassed: core.cpuLiveGate.cpuLiveGatePassed === true,
    cpuLiveGateReason: core.cpuLiveGate.cpuLiveGateReason,
    cpuLiveGateChecks: core.cpuLiveGate.cpuLiveGateChecks,
    calibrationCorpus: core.calibrationCorpus,
    customerRunEvidence: core.customerRunEvidence,
    recursiveSelfFrontier: core.recursiveSelfFrontier,
    milestoneLedger: ledger,
    liveImportedMilestones: ledger.filter((e) => e.liveImported).map((e) => e.milestone),
    pendingMergeMilestones: ledger.filter((e) => !e.liveImported).map((e) => e.milestone),
    virtualSiliconAttached: includeVs,
    optionalVirtualSiliconEvidence: includeVs ? core.vsEvidence : null,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    claimedAchievedSavings: false,
    honesty: M321_HONESTY,
    honestyFooter: M321_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m321AgentNativeStudioApiManifestSha256: canonicalSha256(body) });
}

/** Memoized read-only agent-native product studio snapshot for a validated query. */
export async function buildAgentNativeProductStudioSnapshot(
  query: AgentNativeStudioApiQuery = DEFAULT_AGENT_NATIVE_STUDIO_QUERY,
  root: string = process.cwd(),
): Promise<AgentNativeProductStudioSnapshot> {
  const includeVs = query.includeVirtualSilicon === true;
  const key = (includeVs ? "1" : "0") + "|" + root;
  const cached = memoizedSnapshots.get(key);
  if (cached) return cached;
  const built = await buildSnapshotUncached({ includeVirtualSilicon: includeVs }, root);
  memoizedSnapshots.set(key, built);
  return built;
}

export interface M321SealVerification {
  readonly verified: boolean;
  readonly expectedSha256: string;
  readonly actualSha256: string;
  readonly reasons: readonly string[];
}

/** Verifies the canonical seal and honesty invariants of a snapshot. */
export function verifyAgentNativeProductStudioSeal(s: AgentNativeProductStudioSnapshot): M321SealVerification {
  const reasons: string[] = [];
  const { m321AgentNativeStudioApiManifestSha256, ...body } = s;
  const expectedSha256 = canonicalSha256(body);
  if (expectedSha256 !== m321AgentNativeStudioApiManifestSha256) reasons.push("SEAL_MISMATCH");
  if (s.contract !== M321_CONTRACT) reasons.push("CONTRACT");
  if (s.milestone !== "M321") reasons.push("MILESTONE");
  if (typeof s.cpuLiveGatePassed !== "boolean") reasons.push("CPU_GATE_NOT_BOOLEAN");
  if (s.cpuLiveGatePassed === true && s.cpuLiveGate.cpuLiveGateChecksAllTrue !== true) reasons.push("CPU_GATE_TRUE_WITHOUT_CHECKS");
  if (s.honesty.liveExecutionSubstrate !== "CPU_LIVE") reasons.push("LIVE_SUBSTRATE");
  if (s.honesty.virtualSiliconStatus !== "SIMULATION_ONLY") reasons.push("VS_STATUS");
  if (s.honesty.virtualSiliconCanOverrideCpuGate !== false) reasons.push("VS_OVERRIDE");
  if (s.honesty.physicalBoardStatus !== "needs real board") reasons.push("PHYSICAL_BOARD");
  if (s.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") reasons.push("SAVINGS_STATUS");
  if (s.claimedAchievedSavings !== false) reasons.push("ACHIEVED_SAVINGS_CLAIM");
  if (s.honestyFooter !== M321_HONESTY_FOOTER) reasons.push("HONESTY_FOOTER");
  if (s.virtualSiliconAttached !== (s.query.includeVirtualSilicon === true)) reasons.push("VS_QUERY_MISMATCH");
  if (!s.virtualSiliconAttached && s.optionalVirtualSiliconEvidence !== null) reasons.push("VS_PRESENT_WHEN_HIDDEN");
  if (s.virtualSiliconAttached) {
    const vs = s.optionalVirtualSiliconEvidence;
    if (!vs || vs.substrate !== "SIMULATION_ONLY" || vs.evidenceOnly !== true || vs.canOverrideCpuGate !== false) {
      reasons.push("VS_EVIDENCE_BOUNDARY");
    }
  }
  return { verified: reasons.length === 0, expectedSha256, actualSha256: m321AgentNativeStudioApiManifestSha256, reasons };
}
