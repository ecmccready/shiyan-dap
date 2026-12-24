import { NextResponse } from "next/server";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  DRIFT_STRESS_LEVELS,
  DRIFT_STRESS_LABELS,
  RESIDUAL_DRIFT_GUARDRAIL_CONTRACT,
  evaluateResidualDriftGuardrail,
  type DriftStressLevel,
  type ResidualDriftGuardrailReport,
} from "@/lib/multiscale-virtual-chip/residual-drift-guardrail";
import {
  DEFAULT_WORKLOAD_PRESET,
  WORKLOAD_PRESET_IDS,
  resolveWorkloadPreset,
  type WorkloadPresetId,
} from "@/lib/multiscale-virtual-chip/residual-virtual-chip-manifest";
import { hashOf } from "@/lib/multiscale-virtual-chip/contract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESIDUAL_DRIFT_GUARDRAIL_API_SCHEMA = "m247-residual-drift-guardrail-api-v1" as const;
const RESIDUAL_DRIFT_GUARDRAIL_API_CONTRACT = "aethel.residual-drift-guardrail-api/1" as const;

const ALLOWED_QUERY_KEYS: readonly string[] = Object.freeze(["workload", "driftStress"]);

const RESPONSE_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  "Cache-Control": "no-store",
  "X-Aethel-Contract": RESIDUAL_DRIFT_GUARDRAIL_API_CONTRACT,
  "X-Shiyan-Substrate": "SIMULATION_ONLY",
  "X-Shiyan-Evidence-Only": "true",
  "X-Shiyan-Gate-Non-Override": "true",
});

interface ResidualDriftGuardrailApiHonesty {
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly liveCustomerExecutionSubstrate: "CPU_LIVE";
  readonly cpuSoleLiveCustomerSubstrate: true;
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly virtualSilicon: "SIMULATION_ONLY";
  readonly scp4d: "STUB_ONLY";
  readonly physicalChip: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly physicalBoard: "needs real board";
  readonly measuredHardwareAdvantageClaimed: false;
  readonly mixedIntoCpuLiveMetrics: false;
  readonly gateNonOverrideInvariant: true;
  readonly serverWrites: false;
  readonly databaseCalls: false;
  readonly summary: string;
}

const RESIDUAL_DRIFT_GUARDRAIL_API_HONESTY: ResidualDriftGuardrailApiHonesty = Object.freeze({
  mode: "SIMULATION_ONLY",
  evidenceOnly: true,
  liveCustomerExecutionSubstrate: "CPU_LIVE",
  cpuSoleLiveCustomerSubstrate: true,
  gpuTpu: "NOT_AVAILABLE",
  virtualSilicon: "SIMULATION_ONLY",
  scp4d: "STUB_ONLY",
  physicalChip: "NOT_ESTABLISHED",
  acquisitionGate: "LOCKED (0 of 5)",
  physicalBoard: "needs real board",
  measuredHardwareAdvantageClaimed: false,
  mixedIntoCpuLiveMetrics: false,
  gateNonOverrideInvariant: true,
  serverWrites: false,
  databaseCalls: false,
  summary:
    "CPU_LIVE sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board needs real board",
});

interface ResidualDriftGuardrailApiAnchors {
  readonly archiveRootDigest: string;
  readonly portableModelRefDigest: string;
  readonly archiveMatchesPinned: boolean;
  readonly portableModelMatchesPinned: boolean;
  readonly anchorsPreserved: boolean;
}

interface ResidualDriftGuardrailApiManifest {
  readonly ok: true;
  readonly schemaVersion: typeof RESIDUAL_DRIFT_GUARDRAIL_API_SCHEMA;
  readonly contract: typeof RESIDUAL_DRIFT_GUARDRAIL_API_CONTRACT;
  readonly milestone: "M247";
  readonly sourceContract: typeof RESIDUAL_DRIFT_GUARDRAIL_CONTRACT;
  readonly readOnly: true;
  readonly method: "GET";
  readonly firstVertical: "COMPUTE_SILICON";
  readonly workload: WorkloadPresetId;
  readonly driftStress: DriftStressLevel;
  readonly stressLabel: string;
  readonly allowedPresets: readonly WorkloadPresetId[];
  readonly allowedDriftStress: readonly DriftStressLevel[];
  readonly guardrail: ResidualDriftGuardrailReport;
  readonly anchors: ResidualDriftGuardrailApiAnchors;
  readonly honestyBoundaries: ResidualDriftGuardrailApiHonesty;
  readonly apiManifestSha256: string;
}

function jsonResponse(body: Record<string, unknown>, status: number): NextResponse {
  return NextResponse.json(body, { status, headers: { ...RESPONSE_HEADERS } });
}

function badRequest(code: string, message: string, detail: Record<string, unknown> = {}): NextResponse {
  return jsonResponse(
    {
      ok: false,
      schemaVersion: RESIDUAL_DRIFT_GUARDRAIL_API_SCHEMA,
      contract: RESIDUAL_DRIFT_GUARDRAIL_API_CONTRACT,
      error: { code, message, detail },
      allowedPresets: WORKLOAD_PRESET_IDS,
      allowedDriftStress: DRIFT_STRESS_LEVELS,
      honestyBoundaries: RESIDUAL_DRIFT_GUARDRAIL_API_HONESTY,
    },
    400,
  );
}

/*
 * In-process memoization of the deterministic M246 guardrail report, keyed by
 * "<workload>:<driftStress>". Each evaluation costs seconds of CPU; cached reports are
 * frozen deterministic values, so apiManifestSha256 is identical on cache hits and
 * misses. Failures are never cached.
 */
const guardrailCache = new Map<string, ResidualDriftGuardrailReport>();

function memoizedResidualDriftGuardrail(
  workload: WorkloadPresetId,
  driftStress: DriftStressLevel,
): ResidualDriftGuardrailReport {
  const key = workload + ":" + String(driftStress);
  const cached = guardrailCache.get(key);
  if (cached !== undefined) return cached;
  const report = evaluateResidualDriftGuardrail({ workload, driftStress });
  guardrailCache.set(key, report);
  return report;
}

function parseDriftStress(raw: string): DriftStressLevel | null {
  if (raw === "0") return 0;
  if (raw === "1") return 1;
  if (raw === "2") return 2;
  return null;
}

function composeApiManifest(
  workload: WorkloadPresetId,
  driftStress: DriftStressLevel,
): ResidualDriftGuardrailApiManifest {
  const guardrail = memoizedResidualDriftGuardrail(workload, driftStress);
  const a = guardrail.anchors;
  const payload = {
    ok: true as const,
    schemaVersion: RESIDUAL_DRIFT_GUARDRAIL_API_SCHEMA,
    contract: RESIDUAL_DRIFT_GUARDRAIL_API_CONTRACT,
    milestone: "M247" as const,
    sourceContract: RESIDUAL_DRIFT_GUARDRAIL_CONTRACT,
    readOnly: true as const,
    method: "GET" as const,
    firstVertical: "COMPUTE_SILICON" as const,
    workload,
    driftStress,
    stressLabel: DRIFT_STRESS_LABELS[driftStress],
    allowedPresets: WORKLOAD_PRESET_IDS,
    allowedDriftStress: DRIFT_STRESS_LEVELS,
    guardrail,
    anchors: {
      archiveRootDigest: a.archiveRootDigest,
      portableModelRefDigest: a.portableModelRefDigest,
      archiveMatchesPinned: a.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST,
      portableModelMatchesPinned: a.portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST,
      anchorsPreserved: a.anchorsPreserved,
    },
    honestyBoundaries: RESIDUAL_DRIFT_GUARDRAIL_API_HONESTY,
  };
  return { ...payload, apiManifestSha256: hashOf(payload) };
}

/**
 * M247 read-only residual drift guardrail route over the M246 engine.
 * Optional ?workload=<preset> (default "default") and ?driftStress=0|1|2 (default 0).
 * Unknown parameters, unknown presets, invalid drift stress, and duplicate or empty
 * parameters fail closed with HTTP 400. Mutation methods are intentionally not
 * exported (Next.js answers 405).
 */
export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const keys = Array.from(new Set(Array.from(url.searchParams.keys())));
  const unknownKeys = keys.filter((k) => !ALLOWED_QUERY_KEYS.includes(k)).sort();
  if (unknownKeys.length > 0) {
    return badRequest("UNKNOWN_QUERY_PARAMETER", "Only the workload and driftStress query parameters are supported.", {
      unknownKeys,
    });
  }

  const workloadValues = url.searchParams.getAll("workload");
  if (workloadValues.length > 1) {
    return badRequest("DUPLICATE_WORKLOAD_PARAMETER", "The workload query parameter may be given at most once.");
  }
  let workload: WorkloadPresetId = DEFAULT_WORKLOAD_PRESET;
  if (workloadValues.length === 1) {
    const requested = workloadValues[0].trim();
    if (requested.length === 0) {
      return badRequest("EMPTY_WORKLOAD_PARAMETER", "The workload query parameter must not be empty.");
    }
    const preset = resolveWorkloadPreset(requested);
    if (!preset) {
      return badRequest("UNKNOWN_WORKLOAD_PRESET", "Unknown workload preset; request rejected fail-closed.", {
        requested,
      });
    }
    workload = preset.workloadId;
  }

  const stressValues = url.searchParams.getAll("driftStress");
  if (stressValues.length > 1) {
    return badRequest("DUPLICATE_DRIFT_STRESS_PARAMETER", "The driftStress query parameter may be given at most once.");
  }
  let driftStress: DriftStressLevel = 0;
  if (stressValues.length === 1) {
    const raw = stressValues[0].trim();
    if (raw.length === 0) {
      return badRequest("EMPTY_DRIFT_STRESS_PARAMETER", "The driftStress query parameter must not be empty.");
    }
    const parsed = parseDriftStress(raw);
    if (parsed === null) {
      return badRequest("INVALID_DRIFT_STRESS", "driftStress must be exactly 0, 1 or 2; request rejected fail-closed.", {
        requested: raw,
      });
    }
    driftStress = parsed;
  }

  try {
    const manifest = composeApiManifest(workload, driftStress);
    return jsonResponse({ ...manifest }, 200);
  } catch {
    return jsonResponse(
      {
        ok: false,
        schemaVersion: RESIDUAL_DRIFT_GUARDRAIL_API_SCHEMA,
        contract: RESIDUAL_DRIFT_GUARDRAIL_API_CONTRACT,
        error: { code: "GUARDRAIL_EVALUATION_FAILED", message: "Guardrail evaluation failed closed.", detail: {} },
        honestyBoundaries: RESIDUAL_DRIFT_GUARDRAIL_API_HONESTY,
      },
      500,
    );
  }
}
