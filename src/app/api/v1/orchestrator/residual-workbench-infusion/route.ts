import { NextResponse } from "next/server";
import {
  DEFAULT_WORKLOAD_PRESET,
  RESIDUAL_INFUSION_HONESTY,
  RESIDUAL_WORKBENCH_INFUSION_CONTRACT,
  WORKLOAD_PRESET_IDS,
  composeResidualWorkbenchInfusion,
  resolveWorkloadPreset,
} from "@/lib/multiscale-virtual-chip/residual-workbench-infusion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESPONSE_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  "Cache-Control": "no-store",
  "X-Aethel-Contract": RESIDUAL_WORKBENCH_INFUSION_CONTRACT,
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
      contract: RESIDUAL_WORKBENCH_INFUSION_CONTRACT,
      error: { code, message, detail },
      allowedWorkloads: WORKLOAD_PRESET_IDS,
      honesty: RESIDUAL_INFUSION_HONESTY,
    },
    400,
  );
}

/**
 * M240 read-only Workbench network-effect residual infusion manifest.
 * Optional ?workload=<preset> selects one allowlisted named preset (default when omitted).
 * Unknown parameters or presets fail closed. Mutation methods are intentionally not
 * exported (Next.js answers 405).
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
    const manifest = composeResidualWorkbenchInfusion(preset.workloadId);
    return jsonResponse({ ...manifest }, 200);
  } catch {
    return jsonResponse(
      {
        ok: false,
        contract: RESIDUAL_WORKBENCH_INFUSION_CONTRACT,
        error: { code: "INFUSION_COMPOSITION_FAILED", message: "Infusion composition failed closed.", detail: {} },
        honesty: RESIDUAL_INFUSION_HONESTY,
      },
      500,
    );
  }
}
