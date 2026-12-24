import { NextResponse } from "next/server";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  COMMERCIAL_HONESTY,
  evaluateComputeSiliconCommercial,
  verifyCommercialManifestIntegrity,
  type ComputeSiliconCommercialManifest,
} from "@/lib/multiscale-virtual-chip/compute-silicon-commercial";
import {
  DEFAULT_WORKLOAD_PRESET,
  WORKLOAD_PRESET_IDS,
  resolveWorkloadPreset,
} from "@/lib/multiscale-virtual-chip/residual-workbench-infusion";
import {
  RESIDUAL_STACK_AUDIT_CONTRACT,
  runResidualStackAudit,
  type ResidualStackAuditReport,
} from "@/lib/orchestrator/residual-stack-audit";
import { hashOf } from "@/lib/multiscale-virtual-chip/contract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const COMPUTE_SILICON_COMMERCIAL_API_SCHEMA = "m245-compute-silicon-commercial-api-v1" as const;
export const COMPUTE_SILICON_COMMERCIAL_API_CONTRACT = "aethel.compute-silicon-commercial-api/1" as const;

const RESPONSE_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  "Cache-Control": "no-store",
  "X-Aethel-Contract": COMPUTE_SILICON_COMMERCIAL_API_CONTRACT,
  "X-Shiyan-Substrate": "SIMULATION_ONLY",
  "X-Shiyan-Evidence-Only": "true",
  "X-Shiyan-Gate-Non-Override": "true",
});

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

function jsonResponse(body: Record<string, unknown>, status: number): NextResponse {
  return NextResponse.json(body, { status, headers: { ...RESPONSE_HEADERS } });
}

function badRequest(code: string, message: string, detail: Record<string, unknown> = {}): NextResponse {
  return jsonResponse(
    {
      ok: false,
      schemaVersion: COMPUTE_SILICON_COMMERCIAL_API_SCHEMA,
      contract: COMPUTE_SILICON_COMMERCIAL_API_CONTRACT,
      error: code,
      message,
      detail,
      allowedPresets: WORKLOAD_PRESET_IDS,
      honestyBoundaries: COMPUTE_SILICON_COMMERCIAL_API_HONESTY,
    },
    400,
  );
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

/**
 * M245 read-only Compute/Silicon commercial opportunity route.
 * Optional ?workload=<preset> selects one of the six canonical presets (default when omitted).
 * Unknown parameters or presets fail closed with HTTP 400. Mutation methods are
 * intentionally not exported (Next.js answers 405).
 */
export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const keys = Array.from(new Set(Array.from(url.searchParams.keys())));
  const unknownKeys = keys.filter((k) => k !== "workload").sort();
  if (unknownKeys.length > 0) {
    return badRequest("UNKNOWN_QUERY_PARAMETER", "Only the workload query parameter is supported.", { unknownKeys });
  }
  const values = url.searchParams.getAll("workload");
  if (values.length > 1) {
    return badRequest("DUPLICATE_WORKLOAD_PARAMETER", "The workload query parameter may be given at most once.");
  }
  const requested = values.length === 0 ? DEFAULT_WORKLOAD_PRESET : values[0].trim();
  const preset = resolveWorkloadPreset(requested);
  if (!preset) {
    return badRequest("UNKNOWN_WORKLOAD_PRESET", "Unknown workload preset; request rejected fail-closed.", {
      requested,
    });
  }
  try {
    const manifest = await composeComputeSiliconCommercialApi(preset.workloadId);
    return jsonResponse({ ...manifest }, 200);
  } catch {
    return jsonResponse(
      {
        ok: false,
        schemaVersion: COMPUTE_SILICON_COMMERCIAL_API_SCHEMA,
        contract: COMPUTE_SILICON_COMMERCIAL_API_CONTRACT,
        error: "COMMERCIAL_COMPOSITION_FAILED",
        message: "Commercial manifest composition failed closed.",
        detail: {},
        honestyBoundaries: COMPUTE_SILICON_COMMERCIAL_API_HONESTY,
      },
      500,
    );
  }
}
