import { NextResponse } from "next/server";
import {
  DEFAULT_WORKLOAD_PRESET,
  RESIDUAL_VIRTUAL_CHIP_HONESTY,
  RESIDUAL_VIRTUAL_CHIP_MANIFEST_CONTRACT,
  WORKLOAD_PRESET_IDS,
  composeResidualVirtualChipManifest,
  resolveWorkloadPreset,
} from "@/lib/multiscale-virtual-chip/residual-virtual-chip-manifest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESPONSE_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  "Cache-Control": "no-store",
  "X-Aethel-Contract": RESIDUAL_VIRTUAL_CHIP_MANIFEST_CONTRACT,
  "X-Shiyan-Substrate": "SIMULATION_ONLY",
  "X-Shiyan-Evidence-Only": "true",
});

function jsonResponse(body: Record<string, unknown>, status: number): NextResponse {
  return NextResponse.json(body, { status, headers: { ...RESPONSE_HEADERS } });
}

function badRequest(code: string, message: string, detail: Record<string, unknown> = {}): NextResponse {
  return jsonResponse(
    {
      ok: false,
      contract: RESIDUAL_VIRTUAL_CHIP_MANIFEST_CONTRACT,
      error: { code, message, detail },
      allowedWorkloads: WORKLOAD_PRESET_IDS,
      honesty: RESIDUAL_VIRTUAL_CHIP_HONESTY,
    },
    400,
  );
}

/**
 * M238 read-only manifest. Optional ?workload=<preset> selects one allowlisted
 * named preset (default when omitted). Unknown parameters or presets fail closed.
 * Mutation methods are intentionally not exported (Next.js answers 405).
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
    const manifest = composeResidualVirtualChipManifest(preset.workloadId);
    return jsonResponse({ ...manifest }, 200);
  } catch {
    return jsonResponse(
      {
        ok: false,
        contract: RESIDUAL_VIRTUAL_CHIP_MANIFEST_CONTRACT,
        error: { code: "MANIFEST_COMPOSITION_FAILED", message: "Manifest composition failed closed.", detail: {} },
        honesty: RESIDUAL_VIRTUAL_CHIP_HONESTY,
      },
      500,
    );
  }
}
