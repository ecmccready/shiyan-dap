/**
 * M245 - Read-only Compute/Silicon commercial API composer
 * (aethel.compute-silicon-commercial-api/1).
 *
 * Deterministic M245 API manifest: live M244 commercial evaluation for the selected
 * workload preset plus the deterministic M243 cross-module residual stack audit summary.
 * Lane 1 live timing values inside the M243 report are excluded from its digest and are
 * never copied into this payload, so apiManifestSha256 is stable across invocations.
 *
 * Pure computation: no writes, no persistence, no network, no secrets.
 * No revenue, achieved savings or measured hardware advantage is claimed.
 */
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  COMMERCIAL_HONESTY,
  evaluateComputeSiliconCommercial,
  verifyCommercialManifestIntegrity,
  type ComputeSiliconCommercialManifest,
} from "../multiscale-virtual-chip/compute-silicon-commercial";
import {
  DEFAULT_WORKLOAD_PRESET,
  WORKLOAD_PRESET_IDS,
  resolveWorkloadPreset,
} from "../multiscale-virtual-chip/residual-workbench-infusion";
import {
  RESIDUAL_STACK_AUDIT_CONTRACT,
  runResidualStackAudit,
  type ResidualStackAuditReport,
} from "./residual-stack-audit";
import { hashOf } from "../multiscale-virtual-chip/contract";

export const COMPUTE_SILICON_COMMERCIAL_API_SCHEMA = "m245-compute-silicon-commercial-api-v1" as const;
export const COMPUTE_SILICON_COMMERCIAL_API_CONTRACT = "aethel.compute-silicon-commercial-api/1" as const;

export interface ComputeSiliconCommercialApiHonesty {
  readonly liveCustomerExecutionSubstrate: "CPU_LIVE";
  readonly cpuSoleLiveCustomerSubstrate: true;
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly virtualSilicon: "SIMULATION_ONLY";
  readonly scp4d: "STUB_ONLY";
  readonly physicalChip: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly physicalBoard: "needs real board";
  readonly measuredHardwareAdvantageClaimed: false;
  readonly achievedSavingsClaimed: false;
  readonly revenueClaimed: false;
  readonly serverWrites: false;
  readonly summary: string;
}

export const COMPUTE_SILICON_COMMERCIAL_API_HONESTY: ComputeSiliconCommercialApiHonesty = Object.freeze({
  liveCustomerExecutionSubstrate: COMMERCIAL_HONESTY.liveCustomerExecutionSubstrate,
  cpuSoleLiveCustomerSubstrate: true,
  gpuTpu: COMMERCIAL_HONESTY.gpuTpu,
  virtualSilicon: COMMERCIAL_HONESTY.virtualSilicon,
  scp4d: COMMERCIAL_HONESTY.scp4d,
  physicalChip: COMMERCIAL_HONESTY.physicalChip,
  acquisitionGate: COMMERCIAL_HONESTY.acquisitionGate,
  physicalBoard: COMMERCIAL_HONESTY.physicalBoard,
  measuredHardwareAdvantageClaimed: false,
  achievedSavingsClaimed: false,
  revenueClaimed: false,
  serverWrites: false,
  summary:
    "CPU_LIVE sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board needs real board",
});

export interface ComputeSiliconCommercialStackAuditSummary {
  readonly contract: typeof RESIDUAL_STACK_AUDIT_CONTRACT;
  readonly milestone: "M243";
  readonly auditDigestSha256: string;
  readonly overallPass: boolean;
  readonly verdict: "PASS" | "FAIL";
  readonly presetsAudited: number;
  readonly presetIds: readonly string[];
  readonly finiteNumbersScanned: number;
  readonly nonFiniteCount: number;
  readonly negativeMagnitudeCount: number;
  readonly passedChecks: number;
  readonly failedChecks: number;
  readonly laneNonMixingVerified: boolean;
  readonly anchorsPreserved: boolean;
}

export interface ComputeSiliconCommercialApiManifest {
  readonly ok: true;
  readonly schemaVersion: typeof COMPUTE_SILICON_COMMERCIAL_API_SCHEMA;
  readonly contract: typeof COMPUTE_SILICON_COMMERCIAL_API_CONTRACT;
  readonly milestone: "M245";
  readonly readOnly: true;
  readonly method: "GET";
  readonly workload: string;
  readonly allowedPresets: readonly string[];
  readonly firstVertical: "COMPUTE_SILICON";
  readonly commercial: ComputeSiliconCommercialManifest;
  readonly acquisitionGate: { readonly status: "LOCKED"; readonly metCriteria: 0; readonly totalCriteria: 5 };
  readonly stackAudit: ComputeSiliconCommercialStackAuditSummary;
  readonly anchors: {
    readonly archiveRootDigest: string;
    readonly portableModelRefDigest: string;
    readonly archiveRootPinned: boolean;
    readonly portableModelRefPinned: boolean;
    readonly anchorsPreserved: boolean;
  };
  readonly honestyBoundaries: ComputeSiliconCommercialApiHonesty;
  readonly apiManifestSha256: string;
}

/*
 * In-process memoization. Both the M244 commercial manifest and the M243 stack audit
 * are deterministic pure computations, but each costs seconds of CPU. The audit is
 * preset-independent, so it runs once per module load and concurrent requests share the
 * same in-flight promise; commercial manifests are cached per canonical preset. Failures
 * are never cached. Only deterministic fields are stored, so apiManifestSha256 is unchanged.
 */
let stackAuditSummaryPromise: Promise<ComputeSiliconCommercialStackAuditSummary> | null = null;
const commercialByPreset = new Map<string, ComputeSiliconCommercialManifest>();

function memoizedStackAuditSummary(): Promise<ComputeSiliconCommercialStackAuditSummary> {
  if (stackAuditSummaryPromise === null) {
    const pending = runResidualStackAudit().then(
      (report) => summarizeStackAudit(report),
      (err: unknown) => {
        stackAuditSummaryPromise = null;
        throw err;
      },
    );
    stackAuditSummaryPromise = pending;
  }
  return stackAuditSummaryPromise;
}

function memoizedCommercial(presetId: string): ComputeSiliconCommercialManifest {
  const cached = commercialByPreset.get(presetId);
  if (cached !== undefined) return cached;
  const manifest = evaluateComputeSiliconCommercial({ workloadPreset: presetId });
  if (!verifyCommercialManifestIntegrity(manifest)) throw new Error("COMMERCIAL_INTEGRITY_FAILED");
  commercialByPreset.set(presetId, manifest);
  return manifest;
}

function summarizeStackAudit(report: ResidualStackAuditReport): ComputeSiliconCommercialStackAuditSummary {
  const finiteNumbersScanned = report.presets.reduce((acc, p) => acc + p.numericValuesChecked, 0);
  const nonFiniteCount = report.presets.reduce((acc, p) => acc + p.nonFiniteCount, 0);
  const negativeMagnitudeCount = report.presets.reduce((acc, p) => acc + p.negativeMagnitudeCount, 0);
  const laneNonMixingVerified =
    report.dualLane !== null &&
    report.dualLane.ok &&
    report.dualLane.packet.gateNonOverrideInvariant &&
    report.dualLane.packet.nonMixingGuardPassed &&
    report.dualLane.lane2.mixedIntoCpuLiveMetrics === false;
  return {
    contract: RESIDUAL_STACK_AUDIT_CONTRACT,
    milestone: "M243",
    auditDigestSha256: report.auditDigestSha256,
    overallPass: report.verdict === "PASS" && report.failedChecks === 0,
    verdict: report.verdict,
    presetsAudited: report.presetCount,
    presetIds: report.presetIds,
    finiteNumbersScanned,
    nonFiniteCount,
    negativeMagnitudeCount,
    passedChecks: report.passedChecks,
    failedChecks: report.failedChecks,
    laneNonMixingVerified,
    anchorsPreserved: report.anchors.anchorsPreserved,
  };
}

/**
 * Deterministic M245 API manifest: live M244 commercial evaluation for the selected
 * workload preset plus the deterministic M243 cross-module residual stack audit summary.
 * Lane 1 live timing values inside the M243 report are excluded from its digest and are
 * never copied into this payload, so apiManifestSha256 is stable across invocations.
 */
export async function composeComputeSiliconCommercialApi(
  workload: string = DEFAULT_WORKLOAD_PRESET,
): Promise<ComputeSiliconCommercialApiManifest> {
  const preset = resolveWorkloadPreset(workload);
  if (!preset) throw new Error("UNKNOWN_WORKLOAD_PRESET");
  const commercial = memoizedCommercial(preset.workloadId);
  // Warm the remaining canonical presets once so later ?workload= switches are served from cache.
  for (const id of WORKLOAD_PRESET_IDS) memoizedCommercial(id);
  const stackAudit = await memoizedStackAuditSummary();
  const gate = commercial.readiness.acquisitionGate;
  const payload: Omit<ComputeSiliconCommercialApiManifest, "apiManifestSha256"> = {
    ok: true,
    schemaVersion: COMPUTE_SILICON_COMMERCIAL_API_SCHEMA,
    contract: COMPUTE_SILICON_COMMERCIAL_API_CONTRACT,
    milestone: "M245",
    readOnly: true,
    method: "GET",
    workload: preset.workloadId,
    allowedPresets: WORKLOAD_PRESET_IDS,
    firstVertical: "COMPUTE_SILICON",
    commercial,
    acquisitionGate: { status: gate.status, metCriteria: gate.metCriteria, totalCriteria: gate.totalCriteria },
    stackAudit,
    anchors: {
      archiveRootDigest: commercial.anchors.archiveRootDigest,
      portableModelRefDigest: commercial.anchors.portableModelRefDigest,
      archiveRootPinned: commercial.anchors.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST,
      portableModelRefPinned: commercial.anchors.portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST,
      anchorsPreserved:
        commercial.anchors.anchorsPreserved &&
        stackAudit.anchorsPreserved &&
        commercial.anchors.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
        commercial.anchors.portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST,
    },
    honestyBoundaries: COMPUTE_SILICON_COMMERCIAL_API_HONESTY,
  };
  return { ...payload, apiManifestSha256: hashOf(payload) };
}
