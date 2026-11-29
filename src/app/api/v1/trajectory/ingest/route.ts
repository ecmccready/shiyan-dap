import { NextResponse } from "next/server";
import { ExperienceAppendError } from "@/core/experience-store";
import { configuredExperienceStore } from "@/core/storage-provider";
import { authenticateTenant } from "@/core/tenant-auth";
import { evaluateAcquisitionGate } from "@/lib/trajectory/acquisition-gate";
import { AWAITING_REAL_LOGS, SYNTHETIC_FIXTURE_LABEL } from "@/lib/trajectory/labels";
import { archiveRecordFor, measureJsonl } from "@/lib/trajectory/measure";
import { TRAJECTORY_FORMATS, type TrajectoryFormat } from "@/lib/trajectory/schema";
import { EXAMPLE_GENERIC_JSONL, EXAMPLE_LEROBOT_JSONL } from "@/lib/trajectory/synthetic-examples";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function isFormat(value: unknown): value is TrajectoryFormat {
  return typeof value === "string" && (TRAJECTORY_FORMATS as readonly string[]).includes(value);
}

function demo(format: TrajectoryFormat, jsonl: string) {
  const measured = measureJsonl(jsonl, format, { synthetic: true });
  if (!measured.ok) return { format, ok: false as const, error: measured.error, issues: measured.issues };
  return {
    format,
    ok: true as const,
    label: SYNTHETIC_FIXTURE_LABEL,
    status: AWAITING_REAL_LOGS,
    step_count: measured.steps.length,
    outcome_count: measured.outcomes.length,
    mtbi: measured.mtbi,
    delta_phi: measured.delta_phi,
    hashes: measured.card.hashes,
    gate_locked: measured.gate.locked,
  };
}

export async function GET() {
  return NextResponse.json({
    route: "/api/v1/trajectory/ingest",
    method: "POST",
    parquet: "via conversion script scripts/trajectory-parquet-to-jsonl.py. This route does not parse Parquet.",
    auth: "Storage requires Authorization: Bearer <tenant API key>. Normalization without store does not. The tenant is derived on the server from the key.",
    body: {
      format: "lerobot | generic",
      jsonl: "JSONL text",
      synthetic: "boolean, required",
      asset_id: "optional string",
      store: "optional boolean. true appends one ExperienceRecord in that tenant's archive. No new table.",
    },
    telemetry: "Robot telemetry only. Health-record fields are rejected.",
    status: AWAITING_REAL_LOGS,
    label: SYNTHETIC_FIXTURE_LABEL,
    gate: evaluateAcquisitionGate(),
    demos: {
      lerobot: demo("lerobot", EXAMPLE_LEROBOT_JSONL),
      generic: demo("generic", EXAMPLE_GENERIC_JSONL),
    },
  });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json({ error: "Expected an object body" }, { status: 400 });
  }
  const record = body as Record<string, unknown>;
  if (!isFormat(record.format)) {
    return NextResponse.json({ error: "format must be lerobot or generic" }, { status: 400 });
  }
  if (typeof record.jsonl !== "string" || !record.jsonl.trim()) {
    return NextResponse.json({ error: "jsonl must be a non-empty string" }, { status: 400 });
  }
  if (typeof record.synthetic !== "boolean") {
    return NextResponse.json({ error: "synthetic must be true or false" }, { status: 400 });
  }
  if (record.asset_id !== undefined && (typeof record.asset_id !== "string" || !record.asset_id.trim())) {
    return NextResponse.json({ error: "asset_id must be a non-empty string" }, { status: 400 });
  }
  if (record.store !== undefined && typeof record.store !== "boolean") {
    return NextResponse.json({ error: "store must be a boolean" }, { status: 400 });
  }

  const measured = measureJsonl(record.jsonl, record.format, {
    synthetic: record.synthetic,
    assetId: typeof record.asset_id === "string" ? record.asset_id : undefined,
  });
  if (!measured.ok) {
    return NextResponse.json({ error: measured.error, issues: measured.issues }, { status: 400 });
  }

  const response: Record<string, unknown> = {
    schema: "aethel.trajectory.ingest.v1",
    format: measured.format,
    synthetic: measured.synthetic,
    label: measured.label,
    status: measured.status,
    parquet: "via conversion. This route does not parse Parquet.",
    step_count: measured.steps.length,
    steps: measured.steps.map((step) => ({
      timestamp: step.timestamp,
      observation_hash: step.observation_hash,
      action_vector: step.action_vector,
      reward_or_subgoal_progress: step.reward_or_subgoal_progress,
      intervention_flag: step.intervention_flag,
      episode_index: step.episode_index,
      frame_index: step.frame_index,
      policy: step.policy,
      synthetic: step.synthetic,
      fixture_label: step.fixture_label,
    })),
    outcomes: measured.outcomes,
    mtbi: measured.mtbi,
    delta_phi: measured.delta_phi,
    evidence_pack: {
      schema: measured.evidence.schema,
      observation_sequence_sha256: measured.evidence.observation_sequence_sha256,
      policy_actions_sha256: measured.evidence.policy_actions_sha256,
      intervention_events_sha256: measured.evidence.intervention_events_sha256,
      root_sha256: measured.evidence.root_sha256,
      canonical: measured.card.canonical,
    },
    lookback: {
      winner: measured.lookback.winner,
      delta_e_gain: measured.lookback.delta_e_gain,
      paths_considered: measured.lookback.paths_considered,
      note: measured.integration,
    },
    gate: measured.gate,
    stored: false,
  };

  if (record.store === true) {
    const auth = authenticateTenant(request);
    if (!auth.ok) {
      return NextResponse.json({ code: auth.code, error: auth.error }, { status: auth.status });
    }
    const storage = configuredExperienceStore(auth.tenant);
    if (!storage.ok) {
      return NextResponse.json({ code: storage.code, error: storage.error }, { status: storage.status });
    }
    const archive = archiveRecordFor(measured, auth.tenant, new Date().toISOString());
    try {
      const saved = await storage.store.append(archive);
      response.stored = true;
      response.experience_id = saved.experience_id;
      response.tenant = auth.tenant;
    } catch (error) {
      if (error instanceof ExperienceAppendError) {
        return NextResponse.json({ error: error.message, code: "APPEND_REJECTED" }, { status: 409 });
      }
      const message = error instanceof Error ? error.message : String(error);
      return NextResponse.json({ error: message, code: "STORE_ERROR" }, { status: 500 });
    }
  }

  return NextResponse.json(response);
}
