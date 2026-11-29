/**
 * Trajectory ingestion schema.
 *
 * Robot telemetry only. The commercial OutcomeTransition model
 * (src/lib/outcomes.ts) is not modified. A rollout step does not carry
 * settlement, acquisition, audience response, conversion, revenue, or
 * retention bits, so those bits are projected as zeros. The robot fields
 * live on NormalizedTrajectoryStep, the adapter type.
 */
import type { OutcomeTransition, YVector } from "@/lib/outcomes";
import { canonicalJson } from "./canonical";
import { sha256Hex } from "./hash";
import { SYNTHETIC_FIXTURE_LABEL, TRAJECTORY_SCHEMA } from "./labels";

export const INTERVENTION_FLAGS = ["human_takeover", "safety_stop", "episode_reset", "none"] as const;
export type InterventionFlag = (typeof INTERVENTION_FLAGS)[number];
export const TRAJECTORY_FORMATS = ["lerobot", "generic"] as const;
export type TrajectoryFormat = (typeof TRAJECTORY_FORMATS)[number];
export const POLICIES = ["look-back", "greedy"] as const;
export type TrajectoryPolicy = (typeof POLICIES)[number];

export type TrajectoryIssue = {
  line: number | null;
  path: string;
  message: string;
};

export type NormalizedTrajectoryStep = {
  schema: typeof TRAJECTORY_SCHEMA;
  timestamp: string;
  timestamp_seconds: number | null;
  observation_hash: string;
  joint_positions: number[];
  end_effector_pose: number[];
  contact_forces: number[];
  action_vector: number[];
  reward_or_subgoal_progress: number;
  intervention_flag: InterventionFlag;
  episode_index: number | null;
  frame_index: number | null;
  policy: TrajectoryPolicy | null;
  done: boolean;
  synthetic: boolean;
  source_format: TrajectoryFormat;
  fixture_label: string | null;
};

const PHI_KEYS = new Set([
  "patient",
  "patient_id",
  "mrn",
  "ssn",
  "social_security",
  "diagnosis",
  "date_of_birth",
  "dob",
  "medical_record",
  "nhs",
  "nhs_number",
  "health_record",
]);

const ZERO_Y: YVector = {
  settlement: 0,
  acquisition: 0,
  audience_response: 0,
  conversion: 0,
  revenue: 0,
  retention: 0,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function lookup(obj: Record<string, unknown>, dotted: string): unknown {
  if (Object.prototype.hasOwnProperty.call(obj, dotted)) return obj[dotted];
  const parts = dotted.split(".");
  let cur: unknown = obj;
  for (const part of parts) {
    if (!isRecord(cur) || !Object.prototype.hasOwnProperty.call(cur, part)) return undefined;
    cur = cur[part];
  }
  return cur;
}

function firstDefined(obj: Record<string, unknown>, paths: string[]): { path: string; value: unknown } | null {
  for (const path of paths) {
    const value = lookup(obj, path);
    if (value !== undefined) return { path, value };
  }
  return null;
}

function phiKeys(value: unknown, path: string, issues: TrajectoryIssue[], line: number): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => phiKeys(item, `${path}[${index}]`, issues, line));
    return;
  }
  if (!isRecord(value)) return;
  for (const key of Object.keys(value)) {
    if (PHI_KEYS.has(key.toLowerCase())) {
      issues.push({
        line,
        path: path ? `${path}.${key}` : key,
        message: `Field ${key} is not accepted. This schema is robot telemetry only and does not accept health records.`,
      });
    }
    phiKeys(value[key], path ? `${path}.${key}` : key, issues, line);
  }
}

function numberArray(value: unknown, path: string, line: number, issues: TrajectoryIssue[]): number[] | null {
  if (!Array.isArray(value) || value.length === 0) {
    issues.push({ line, path, message: `${path} must be a non-empty array of finite numbers` });
    return null;
  }
  if (!value.every((item) => typeof item === "number" && Number.isFinite(item))) {
    issues.push({ line, path, message: `${path} must contain only finite numbers` });
    return null;
  }
  return value;
}

function observationHash(joint: number[], pose: number[], forces: number[]): string {
  return sha256Hex(canonicalJson({
    contact_forces: forces,
    end_effector_pose: pose,
    joint_positions: joint,
  }));
}

export function parseJsonl(text: string): { ok: true; rows: { line: number; value: unknown }[] } | { ok: false; issues: TrajectoryIssue[] } {
  const issues: TrajectoryIssue[] = [];
  const rows: { line: number; value: unknown }[] = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((raw, index) => {
    const line = index + 1;
    const trimmed = raw.trim();
    if (!trimmed) return;
    try {
      rows.push({ line, value: JSON.parse(trimmed) as unknown });
    } catch (error) {
      issues.push({
        line,
        path: "jsonl",
        message: error instanceof Error ? `Invalid JSON: ${error.message}` : "Invalid JSON",
      });
    }
  });
  return issues.length ? { ok: false, issues } : { ok: true, rows };
}

function isBanner(value: Record<string, unknown>): boolean {
  if (typeof value.fixture_label !== "string") return false;
  const stepish = firstDefined(value, [
    "action",
    "action_vector",
    "observation.state",
    "joint_positions",
    "next.reward",
    "reward_or_subgoal_progress",
  ]);
  return stepish === null;
}

function optionalIndex(value: unknown, path: string, line: number, issues: TrajectoryIssue[]): number | null {
  if (value === undefined) return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    issues.push({ line, path, message: `${path} must be a non-negative integer` });
    return null;
  }
  return value;
}

export function normalizeStep(
  value: unknown,
  line: number,
  format: TrajectoryFormat,
  batchSynthetic: boolean,
): { step: NormalizedTrajectoryStep | null; issues: TrajectoryIssue[] } {
  const issues: TrajectoryIssue[] = [];
  if (!isRecord(value)) {
    return { step: null, issues: [{ line, path: "record", message: "Each JSONL row must be an object" }] };
  }
  phiKeys(value, "", issues, line);
  if (isBanner(value)) return { step: null, issues };

  const joints = firstDefined(value, ["observation.state", "joint_positions"]);
  const pose = firstDefined(value, ["observation.end_effector_pose", "observation.ee_pose", "end_effector_pose"]);
  const forces = firstDefined(value, ["observation.contact_forces", "contact_forces"]);
  const action = firstDefined(value, ["action", "action_vector"]);
  const reward = firstDefined(value, ["next.reward", "reward_or_subgoal_progress", "reward"]);
  const stamp = firstDefined(value, ["timestamp"]);

  const jointPositions = joints ? numberArray(joints.value, joints.path, line, issues) : null;
  if (!joints) issues.push({ line, path: "observation.state", message: "observation.state or joint_positions is required" });
  const endEffector = pose ? numberArray(pose.value, pose.path, line, issues) : null;
  if (!pose) issues.push({ line, path: "end_effector_pose", message: "end_effector_pose (or observation.end_effector_pose) is required" });
  const contactForces = forces ? numberArray(forces.value, forces.path, line, issues) : null;
  if (!forces) issues.push({ line, path: "contact_forces", message: "contact_forces (or observation.contact_forces) is required" });
  const actionVector = action ? numberArray(action.value, action.path, line, issues) : null;
  if (!action) issues.push({ line, path: "action", message: "action or action_vector is required" });

  let rewardValue: number | null = null;
  if (!reward) issues.push({ line, path: "reward_or_subgoal_progress", message: "next.reward or reward_or_subgoal_progress is required" });
  else if (typeof reward.value !== "number" || !Number.isFinite(reward.value)) {
    issues.push({ line, path: reward.path, message: `${reward.path} must be a finite number` });
  } else rewardValue = reward.value;

  let timestamp = "";
  let timestampSeconds: number | null = null;
  if (!stamp) issues.push({ line, path: "timestamp", message: "timestamp is required" });
  else if (typeof stamp.value === "number" && Number.isFinite(stamp.value)) {
    timestampSeconds = stamp.value;
    timestamp = `t=${JSON.stringify(stamp.value)}`;
  } else if (typeof stamp.value === "string" && stamp.value.trim()) {
    const trimmed = stamp.value.trim();
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
      timestampSeconds = Number(trimmed);
      timestamp = `t=${JSON.stringify(timestampSeconds)}`;
    } else if (Number.isFinite(Date.parse(trimmed))) {
      timestamp = trimmed;
      timestampSeconds = null;
    } else issues.push({ line, path: "timestamp", message: "timestamp must be a finite number of seconds or an ISO-8601 string" });
  } else issues.push({ line, path: "timestamp", message: "timestamp must be a finite number of seconds or an ISO-8601 string" });

  const flagRaw = firstDefined(value, ["intervention_flag", "intervention"]);
  let flag: InterventionFlag = "none";
  if (flagRaw) {
    if (typeof flagRaw.value !== "string" || !INTERVENTION_FLAGS.includes(flagRaw.value as InterventionFlag)) {
      issues.push({
        line,
        path: flagRaw.path,
        message: `intervention_flag must be one of ${INTERVENTION_FLAGS.join(", ")}`,
      });
    } else flag = flagRaw.value as InterventionFlag;
  }

  const policyRaw = firstDefined(value, ["policy"]);
  let policy: TrajectoryPolicy | null = null;
  if (policyRaw) {
    if (typeof policyRaw.value !== "string" || !POLICIES.includes(policyRaw.value as TrajectoryPolicy)) {
      issues.push({ line, path: "policy", message: `policy must be one of ${POLICIES.join(", ")}` });
    } else policy = policyRaw.value as TrajectoryPolicy;
  }

  const doneRaw = firstDefined(value, ["next.done", "done"]);
  let done = false;
  if (doneRaw) {
    if (typeof doneRaw.value !== "boolean") issues.push({ line, path: doneRaw.path, message: `${doneRaw.path} must be a boolean` });
    else done = doneRaw.value;
  }

  const episode = optionalIndex(lookup(value, "episode_index"), "episode_index", line, issues);
  const frame = optionalIndex(lookup(value, "frame_index"), "frame_index", line, issues);

  let synthetic = batchSynthetic;
  if (value.synthetic !== undefined) {
    if (typeof value.synthetic !== "boolean") issues.push({ line, path: "synthetic", message: "synthetic must be a boolean" });
    else if (value.synthetic !== batchSynthetic) {
      issues.push({ line, path: "synthetic", message: "Row synthetic flag contradicts the batch synthetic flag" });
    } else synthetic = value.synthetic;
  }

  let fixtureLabel: string | null = null;
  if (value.fixture_label !== undefined) {
    if (typeof value.fixture_label !== "string" || !value.fixture_label.trim()) {
      issues.push({ line, path: "fixture_label", message: "fixture_label must be a non-empty string" });
    } else fixtureLabel = value.fixture_label;
  }

  if (issues.length || !jointPositions || !endEffector || !contactForces || !actionVector || rewardValue === null || !timestamp) {
    return { step: null, issues };
  }

  return {
    step: {
      schema: TRAJECTORY_SCHEMA,
      timestamp,
      timestamp_seconds: timestampSeconds,
      observation_hash: observationHash(jointPositions, endEffector, contactForces),
      joint_positions: jointPositions,
      end_effector_pose: endEffector,
      contact_forces: contactForces,
      action_vector: actionVector,
      reward_or_subgoal_progress: rewardValue,
      intervention_flag: flag,
      episode_index: episode,
      frame_index: frame,
      policy,
      done,
      synthetic,
      source_format: format,
      fixture_label: fixtureLabel,
    },
    issues,
  };
}

export function ingestJsonl(
  text: string,
  format: TrajectoryFormat,
  batchSynthetic: boolean,
): { ok: true; steps: NormalizedTrajectoryStep[]; labels: string[] } | { ok: false; error: string; issues: TrajectoryIssue[] } {
  const parsed = parseJsonl(text);
  if (!parsed.ok) return { ok: false, error: "Trajectory validation failed", issues: parsed.issues };
  const issues: TrajectoryIssue[] = [];
  const steps: NormalizedTrajectoryStep[] = [];
  const labels: string[] = [];
  for (const row of parsed.rows) {
    if (isRecord(row.value) && isBanner(row.value) && typeof row.value.fixture_label === "string") {
      labels.push(row.value.fixture_label);
    }
    const normalized = normalizeStep(row.value, row.line, format, batchSynthetic);
    issues.push(...normalized.issues);
    if (normalized.step) steps.push(normalized.step);
  }
  if (!steps.length && !issues.length) {
    issues.push({ line: null, path: "jsonl", message: "No trajectory steps found" });
  }
  if (issues.length) return { ok: false, error: "Trajectory validation failed", issues };
  return { ok: true, steps, labels };
}

/** Project a robot step onto the existing OutcomeTransition model without changing that model. */
export function toOutcomeTransition(step: NormalizedTrajectoryStep, assetId = "robot-telemetry"): OutcomeTransition {
  const episode = step.episode_index ?? 0;
  const frame = step.frame_index ?? 0;
  const delta: Record<keyof YVector, number> = {
    settlement: 0,
    acquisition: 0,
    audience_response: 0,
    conversion: 0,
    revenue: 0,
    retention: 0,
  };
  return {
    measurement_id: `traj_${step.observation_hash.slice(0, 12)}_${episode}_${frame}`,
    asset_id: assetId,
    action: `vector:${step.action_vector.map((n) => JSON.stringify(n)).join(",")}`,
    vertical: "robotics",
    agent: step.policy ?? "trajectory-adapter",
    simulated: step.synthetic,
    y_before: { ...ZERO_Y },
    y_after: { ...ZERO_Y },
    delta_y: delta,
    transition_class: "no_movement",
    confidence: 0,
    causal_confidence: 0,
    measurement_window: "trajectory-step",
    baseline: "commercial-outcome-bits-unset",
    timestamp: step.timestamp,
  };
}

export function syntheticLabelPresent(labels: string[], steps: NormalizedTrajectoryStep[]): boolean {
  return labels.includes(SYNTHETIC_FIXTURE_LABEL) && steps.every((step) => step.fixture_label === SYNTHETIC_FIXTURE_LABEL && step.synthetic);
}
