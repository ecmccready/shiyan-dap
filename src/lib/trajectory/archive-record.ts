/**
 * Optional append into the existing experience archive.
 * The record shape is ExperienceRecord. It is not a new table.
 * Synthetic ingests are marked so next-action selection excludes them.
 * delta_e is 0 so a computed example is not stored as a measured improvement.
 */
import type { ExperienceRecord } from "@/core/experience-schema";

export function buildTrajectoryArchiveRecord(input: {
  tenant: string;
  root: string;
  synthetic: boolean;
  stepCount: number;
  interventionCount: number;
  timestamp: string;
}): ExperienceRecord {
  const label = input.synthetic
    ? "SYNTHETIC SCHEMA EXAMPLES, NOT REAL SIMULATOR LOGS"
    : "non-synthetic claim, not committed evidence";
  return {
    experience_id: `traj${input.root.slice(0, 20)}`,
    tenant_id: input.tenant,
    repo: "shiyan-dap",
    commit_sha: "local",
    goal: "Ingest robot telemetry",
    baseline: label,
    action: "trajectory-ingest",
    predicted_outcome: input.root,
    observed_outcome: input.root,
    delta_e: 0,
    metrics: {
      step_count: input.stepCount,
      intervention_count: input.interventionCount,
    },
    verification: {
      replay_verdict: "SKIP",
      verifier_version: "trajectory-adapter-v1",
    },
    metamorphic: {
      seed: 0,
      transformation: "trajectory-ingest",
      expected_relation: "evidence root recomputable",
      result: input.synthetic ? "synthetic" : "uncommitted",
      converged: false,
    },
    provenance: {
      source: "api/v1/trajectory/ingest",
      run_id: input.root,
      timestamp: input.timestamp,
    },
    reuse_eligibility: false,
    z_next_action: input.synthetic
      ? "schema ready, awaiting real simulator logs"
      : "hold; acquisition gate remains locked",
    data_classification: input.synthetic ? "synthetic-robot-telemetry" : "robot-telemetry",
    consent_policy: "robot-telemetry-only-no-phi",
    revision: 1,
  };
}
