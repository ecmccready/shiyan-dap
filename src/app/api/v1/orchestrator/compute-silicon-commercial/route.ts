import { NextResponse } from "next/server";
import {
  COMPUTE_SILICON_COMMERCIAL_API_CONTRACT,
  COMPUTE_SILICON_COMMERCIAL_API_HONESTY,
  COMPUTE_SILICON_COMMERCIAL_API_SCHEMA,
  composeComputeSiliconCommercialApi,
} from "@/lib/orchestrator/compute-silicon-commercial-api";
import {
  DEFAULT_WORKLOAD_PRESET,
  WORKLOAD_PRESET_IDS,
  resolveWorkloadPreset,
} from "@/lib/multiscale-virtual-chip/residual-workbench-infusion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESPONSE_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  "Cache-Control": "no-store",
  "X-Aethel-Contract": COMPUTE_SILICON_COMMERCIAL_API_CONTRACT,
  "X-Shiyan-Substrate": "SIMULATION_ONLY",
  "X-Shiyan-Evidence-Only": "true",
  "X-Shiyan-Gate-Non-Override": "true",
});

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
