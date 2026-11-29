import { validateExperienceRecord } from "@/core/experience-schema";
import { AWAITING_REAL_LOGS, SYNTHETIC_FIXTURE_LABEL } from "./labels";
import { evaluateAcquisitionGate } from "./acquisition-gate";
import { buildTrajectoryArchiveRecord } from "./archive-record";
import { deltaPhiReport, evidencePack, meanTimeBetweenInterventions } from "./metrics";
import { ROE_INTEGRATION_NOTE, trajectoryLookback } from "./roe-adapter";
import {
  ingestJsonl,
  syntheticLabelPresent,
  toOutcomeTransition,
  type NormalizedTrajectoryStep,
  type TrajectoryFormat,
  type TrajectoryIssue,
} from "./schema";
import type { EvidenceCard } from "./view";
import type { OutcomeTransition } from "@/lib/outcomes";

export type MeasureOk = {
  ok: true;
  format: TrajectoryFormat;
  synthetic: boolean;
  label: string | null;
  status: typeof AWAITING_REAL_LOGS;
  steps: NormalizedTrajectoryStep[];
  outcomes: OutcomeTransition[];
  mtbi: ReturnType<typeof meanTimeBetweenInterventions>;
  delta_phi: ReturnType<typeof deltaPhiReport>;
  evidence: ReturnType<typeof evidencePack>;
  lookback: ReturnType<typeof trajectoryLookback>;
  card: EvidenceCard;
  gate: ReturnType<typeof evaluateAcquisitionGate>;
  integration: typeof ROE_INTEGRATION_NOTE;
};

export type MeasureResult = MeasureOk | { ok: false; error: string; issues: TrajectoryIssue[] };

export function measureJsonl(
  jsonl: string,
  format: TrajectoryFormat,
  options: { synthetic: boolean; assetId?: string },
): MeasureResult {
  const ingested = ingestJsonl(jsonl, format, options.synthetic);
  if (!ingested.ok) return ingested;
  const mtbi = meanTimeBetweenInterventions(ingested.steps);
  const delta = deltaPhiReport(ingested.steps);
  const evidence = evidencePack(ingested.steps);
  const lookback = trajectoryLookback(ingested.steps);
  const labeled = options.synthetic && syntheticLabelPresent(ingested.labels, ingested.steps);
  const card: EvidenceCard = {
    format,
    synthetic: options.synthetic,
    label: labeled ? SYNTHETIC_FIXTURE_LABEL : options.synthetic ? SYNTHETIC_FIXTURE_LABEL : null,
    status: AWAITING_REAL_LOGS,
    step_count: ingested.steps.length,
    intervention_count: mtbi.intervention_count,
    active_seconds: mtbi.active_seconds,
    mtbi_steps: mtbi.mtbi_steps,
    mtbi_seconds: mtbi.mtbi_seconds,
    mtbi_report: mtbi.report,
    paired: delta.paired,
    lookback_phi: delta.lookback_phi,
    greedy_phi: delta.greedy_phi,
    delta_phi: delta.delta_phi,
    failure_state_delta_phi: delta.failure_state_delta_phi,
    delta_note: delta.note,
    roe_winner: lookback.winner,
    roe_delta_e_gain: lookback.delta_e_gain,
    roe_paths: lookback.paths_considered,
    hashes: {
      observation_sequence: evidence.observation_sequence_sha256,
      policy_actions: evidence.policy_actions_sha256,
      intervention_events: evidence.intervention_events_sha256,
      root: evidence.root_sha256,
    },
    canonical: {
      observation_sequence: evidence.observation_sequence,
      policy_actions: evidence.policy_actions,
      intervention_events: evidence.intervention_events,
    },
  };
  return {
    ok: true,
    format,
    synthetic: options.synthetic,
    label: card.label,
    status: AWAITING_REAL_LOGS,
    steps: ingested.steps,
    outcomes: ingested.steps.map((step) => toOutcomeTransition(step, options.assetId)),
    mtbi,
    delta_phi: delta,
    evidence,
    lookback,
    card,
    gate: evaluateAcquisitionGate({ synthetic: options.synthetic || labeled }),
    integration: ROE_INTEGRATION_NOTE,
  };
}

export function archiveRecordFor(measured: MeasureOk, tenant: string, timestamp: string) {
  const record = buildTrajectoryArchiveRecord({
    tenant,
    root: measured.evidence.root_sha256,
    synthetic: measured.synthetic,
    stepCount: measured.steps.length,
    interventionCount: measured.mtbi.intervention_count,
    timestamp,
  });
  if (!validateExperienceRecord(record)) throw new Error("Trajectory archive record failed validation");
  return record;
}
