/**
 * Isaac Lab schema path.
 *
 * A rollout in Isaac-style columns is converted to LeRobot JSONL, then to
 * NormalizedTrajectoryStep and OutcomeTransition by the existing adapter.
 * This environment has no Isaac Lab install. The committed rollout is the
 * deterministic fixture described by fixtures/trajectory/isaaclab-prereg.json.
 *
 * Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.
 *
 * Parameters are read from that prereg. Do not retune them after reading a verdict.
 */
import { createHash } from "node:crypto";
import { evaluateAcquisitionGate } from "./acquisition-gate";
import { ISAACLAB_FIXTURE_LABEL } from "./labels";
import {
  applyTransferRule,
  TRANSFER_CORRECTNESS_RULE,
  TRANSFER_LABEL,
  TRANSFER_PROXY_ANALOGUE,
  TRANSFER_SOURCE_FILE,
  TRANSFER_SOURCE_RULE,
  type IsaacView,
  type TransferVerdict,
} from "./isaaclab-rule";
import { deltaPhiReport, evidencePack, meanTimeBetweenInterventions, type MtbiReport } from "./metrics";
import { trajectoryLookback } from "./roe-adapter";
import { ingestJsonl, toOutcomeTransition, type InterventionFlag, type NormalizedTrajectoryStep } from "./schema";

const ALPHA: Record<string, number> = {
  "0": 0,
  "pi/2": Math.PI / 2,
  "-pi/2": -Math.PI / 2,
};

export type DhRow = { a: number; alpha: string; d: number; theta_offset: number; fixed?: boolean };
export type WindowSpec = { start_step: number; end_step: number; joint: number; amplitude_nm: number };
export type ChirpSpec = WindowSpec & { f0_hz: number; f_slope_hz_per_step: number };

export type IsaacPrereg = {
  schema: string;
  locked_before_results: boolean;
  label: string;
  seed: number;
  held_out_seeds_not_used: number[];
  disturbance_profile: string;
  rng: string;
  dt_s: number;
  steps: number;
  inertia_kg_m2: number;
  viscous_damping: number;
  kp: number;
  kd: number;
  tau_max_nm: number;
  ik_lambda: number;
  ik_task_gain: number;
  ik_dq_max_rad: number;
  lookback_window: number;
  noise_scale_quiet_nm: number;
  noise_scale_chirp_nm: number;
  impulse: WindowSpec;
  chirp: ChirpSpec;
  contact_plane_below_start_m: number;
  contact_stiffness_n_per_m: number;
  contact_damping_n_s_per_m: number;
  contact_force_limit_n: number;
  takeover_margin_m: number;
  correctness_max_distance_m: number;
  q0_rad: number[];
  q_goal_rad: number[];
  q_min_rad: number[];
  q_max_rad: number[];
  dh: DhRow[];
  intervention_priority: InterventionFlag[];
  policies: { baseline: "greedy"; candidate: "look-back" };
  proxy_retention_check: false;
  transfer: {
    label: typeof TRANSFER_LABEL;
    source_file: typeof TRANSFER_SOURCE_FILE;
    source_rule: typeof TRANSFER_SOURCE_RULE;
    correctness_rule: typeof TRANSFER_CORRECTNESS_RULE;
    proxy_analogue: typeof TRANSFER_PROXY_ANALOGUE;
  };
};

export type MeasuredStep = {
  residual_peak_nm: number;
  contact_force_n: number;
  action_abs_mean_nm: number;
  reward: number;
  tracking_error_m: number;
  intervention_flag: InterventionFlag;
};

type StepPolicy = "greedy" | "look-back" | ((frame: number, completed: readonly MeasuredStep[]) => "greedy" | "look-back");

type Sample = {
  sim_time: number;
  joint_pos: number[];
  ee_pos: number[];
  ee_quat_wxyz: number[];
  contact_forces: number[];
  action: number[];
  reward: number;
  done: boolean;
  intervention_flag: InterventionFlag;
  episode_index: number;
  frame_index: number;
  policy: "greedy" | "look-back";
  synthetic: true;
  fixture_label: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function num(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${path} must be a finite number`);
  return value;
}

function nums(value: unknown, path: string, length: number): number[] {
  if (!Array.isArray(value) || value.length !== length) throw new Error(`${path} must have length ${length}`);
  return value.map((item, index) => num(item, `${path}[${index}]`));
}

function r6(n: number): number {
  if (!Number.isFinite(n)) throw new Error("non-finite sample");
  const rounded = Number(n.toFixed(6));
  return Object.is(rounded, -0) ? 0 : rounded;
}

function jsonLine(value: Record<string, unknown>): string {
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(value).sort()) sorted[key] = value[key];
  return JSON.stringify(sorted);
}

export function stableJson(value: unknown): string {
  return `${JSON.stringify(sortKeys(value), null, 2)}\n`;
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === "object") {
    const src = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(src).sort()) out[key] = sortKeys(src[key]);
    return out;
  }
  return value;
}

export function sha256Text(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function parseIsaacPrereg(value: unknown): IsaacPrereg {
  if (!isRecord(value)) throw new Error("prereg must be an object");
  const forbidden = ["verdict", "mtbi", "delta_phi", "intervention_count", "results"];
  for (const key of forbidden) {
    if (Object.prototype.hasOwnProperty.call(value, key)) throw new Error(`prereg must not contain ${key}`);
  }
  const seed = num(value.seed, "seed");
  if (seed === 9 || seed === 13) throw new Error("Held-out seeds 9 and 13 are not used");
  const held = value.held_out_seeds_not_used;
  if (!Array.isArray(held) || held.length !== 2 || held[0] !== 9 || held[1] !== 13) {
    throw new Error("held_out_seeds_not_used must be [9, 13]");
  }
  if (value.label !== ISAACLAB_FIXTURE_LABEL) throw new Error("prereg label is not the fixture limitation");
  if (value.rng !== "mulberry32") throw new Error("rng must be mulberry32");
  if (value.proxy_retention_check !== false) throw new Error("proxy_retention_check must be false");
  if (value.locked_before_results !== true) throw new Error("prereg must be locked before results");
  const dhRaw = value.dh;
  if (!Array.isArray(dhRaw) || dhRaw.length !== 8) throw new Error("dh must have 8 rows");
  const dh = dhRaw.map((row, index) => {
    if (!isRecord(row)) throw new Error(`dh[${index}] must be an object`);
    const alpha = row.alpha;
    if (typeof alpha !== "string" || !(alpha in ALPHA)) throw new Error(`dh[${index}].alpha is not a known token`);
    return {
      a: num(row.a, `dh[${index}].a`),
      alpha,
      d: num(row.d, `dh[${index}].d`),
      theta_offset: num(row.theta_offset, `dh[${index}].theta_offset`),
      fixed: row.fixed === true,
    };
  });
  if (!dh[7]?.fixed || dh.slice(0, 7).some((row) => row.fixed)) throw new Error("only the flange row is fixed");
  const priority = value.intervention_priority;
  if (!Array.isArray(priority) || priority.join(",") !== "episode_reset,safety_stop,human_takeover") {
    throw new Error("intervention_priority must be episode_reset, safety_stop, human_takeover");
  }
  const policies = value.policies;
  if (!isRecord(policies) || policies.baseline !== "greedy" || policies.candidate !== "look-back") {
    throw new Error("policies must be greedy baseline and look-back candidate");
  }
  const transfer = value.transfer;
  if (!isRecord(transfer)
    || transfer.label !== TRANSFER_LABEL
    || transfer.source_file !== TRANSFER_SOURCE_FILE
    || transfer.source_rule !== TRANSFER_SOURCE_RULE
    || transfer.correctness_rule !== TRANSFER_CORRECTNESS_RULE
    || transfer.proxy_analogue !== TRANSFER_PROXY_ANALOGUE) {
    throw new Error("transfer citation does not match the retained rule");
  }
  const impulse = windowSpec(value.impulse, "impulse");
  const chirpRaw = windowSpec(value.chirp, "chirp");
  if (!isRecord(value.chirp)) throw new Error("chirp must be an object");
  const prereg: IsaacPrereg = {
    schema: "aethel.trajectory.isaaclab-prereg.v1",
    locked_before_results: true,
    label: ISAACLAB_FIXTURE_LABEL,
    seed,
    held_out_seeds_not_used: [9, 13],
    disturbance_profile: stringField(value.disturbance_profile, "disturbance_profile"),
    rng: "mulberry32",
    dt_s: positive(value.dt_s, "dt_s"),
    steps: positiveInt(value.steps, "steps"),
    inertia_kg_m2: positive(value.inertia_kg_m2, "inertia_kg_m2"),
    viscous_damping: num(value.viscous_damping, "viscous_damping"),
    kp: positive(value.kp, "kp"),
    kd: positive(value.kd, "kd"),
    tau_max_nm: positive(value.tau_max_nm, "tau_max_nm"),
    ik_lambda: positive(value.ik_lambda, "ik_lambda"),
    ik_task_gain: positive(value.ik_task_gain, "ik_task_gain"),
    ik_dq_max_rad: positive(value.ik_dq_max_rad, "ik_dq_max_rad"),
    lookback_window: positiveInt(value.lookback_window, "lookback_window"),
    noise_scale_quiet_nm: num(value.noise_scale_quiet_nm, "noise_scale_quiet_nm"),
    noise_scale_chirp_nm: num(value.noise_scale_chirp_nm, "noise_scale_chirp_nm"),
    impulse,
    chirp: {
      ...chirpRaw,
      f0_hz: positive(value.chirp.f0_hz, "chirp.f0_hz"),
      f_slope_hz_per_step: num(value.chirp.f_slope_hz_per_step, "chirp.f_slope_hz_per_step"),
    },
    contact_plane_below_start_m: positive(value.contact_plane_below_start_m, "contact_plane_below_start_m"),
    contact_stiffness_n_per_m: positive(value.contact_stiffness_n_per_m, "contact_stiffness_n_per_m"),
    contact_damping_n_s_per_m: num(value.contact_damping_n_s_per_m, "contact_damping_n_s_per_m"),
    contact_force_limit_n: positive(value.contact_force_limit_n, "contact_force_limit_n"),
    takeover_margin_m: positive(value.takeover_margin_m, "takeover_margin_m"),
    correctness_max_distance_m: positive(value.correctness_max_distance_m, "correctness_max_distance_m"),
    q0_rad: nums(value.q0_rad, "q0_rad", 7),
    q_goal_rad: nums(value.q_goal_rad, "q_goal_rad", 7),
    q_min_rad: nums(value.q_min_rad, "q_min_rad", 7),
    q_max_rad: nums(value.q_max_rad, "q_max_rad", 7),
    dh,
    intervention_priority: ["episode_reset", "safety_stop", "human_takeover"],
    policies: { baseline: "greedy", candidate: "look-back" },
    proxy_retention_check: false,
    transfer: {
      label: TRANSFER_LABEL,
      source_file: TRANSFER_SOURCE_FILE,
      source_rule: TRANSFER_SOURCE_RULE,
      correctness_rule: TRANSFER_CORRECTNESS_RULE,
      proxy_analogue: TRANSFER_PROXY_ANALOGUE,
    },
  };
  if (value.schema !== prereg.schema) throw new Error("unexpected prereg schema");
  for (let i = 0; i < 7; i++) {
    const lo = prereg.q_min_rad[i]!;
    const hi = prereg.q_max_rad[i]!;
    if (!(lo < hi)) throw new Error(`joint ${i} limits are not ordered`);
    if (prereg.q0_rad[i]! < lo || prereg.q0_rad[i]! > hi) throw new Error(`q0 joint ${i} is outside its limit`);
    if (prereg.q_goal_rad[i]! < lo || prereg.q_goal_rad[i]! > hi) throw new Error(`q_goal joint ${i} is outside its limit`);
  }
  return prereg;
}

function stringField(value: unknown, path: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${path} must be a non-empty string`);
  return value;
}

function positive(value: unknown, path: string): number {
  const n = num(value, path);
  if (!(n > 0)) throw new Error(`${path} must be positive`);
  return n;
}

function positiveInt(value: unknown, path: string): number {
  const n = positive(value, path);
  if (!Number.isInteger(n)) throw new Error(`${path} must be an integer`);
  return n;
}

function windowSpec(value: unknown, path: string): WindowSpec {
  if (!isRecord(value)) throw new Error(`${path} must be an object`);
  const start_step = positiveInt(value.start_step, `${path}.start_step`);
  const end_step = positiveInt(value.end_step, `${path}.end_step`);
  if (end_step <= start_step) throw new Error(`${path} end_step must be after start_step`);
  const joint = num(value.joint, `${path}.joint`);
  if (!Number.isInteger(joint) || joint < 0 || joint > 6) throw new Error(`${path}.joint must be 0..6`);
  return { start_step, end_step, joint, amplitude_nm: num(value.amplitude_nm, `${path}.amplitude_nm`) };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mdh(a: number, alpha: number, d: number, theta: number): number[][] {
  const ct = Math.cos(theta);
  const st = Math.sin(theta);
  const ca = Math.cos(alpha);
  const sa = Math.sin(alpha);
  return [
    [ct, -st, 0, a],
    [st * ca, ct * ca, -sa, -d * sa],
    [st * sa, ct * sa, ca, d * ca],
    [0, 0, 0, 1],
  ];
}

function mul(A: number[][], B: number[][]): number[][] {
  const C = [0, 1, 2, 3].map(() => [0, 0, 0, 0]);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += A[i]![k]! * B[k]![j]!;
      C[i]![j] = s;
    }
  }
  return C;
}

function matToQuat(R: number[][]): number[] {
  const m00 = R[0]![0]!;
  const m01 = R[0]![1]!;
  const m02 = R[0]![2]!;
  const m10 = R[1]![0]!;
  const m11 = R[1]![1]!;
  const m12 = R[1]![2]!;
  const m20 = R[2]![0]!;
  const m21 = R[2]![1]!;
  const m22 = R[2]![2]!;
  const trace = m00 + m11 + m22;
  let w: number;
  let x: number;
  let y: number;
  let z: number;
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    w = 0.25 * s;
    x = (m21 - m12) / s;
    y = (m02 - m20) / s;
    z = (m10 - m01) / s;
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    w = (m21 - m12) / s;
    x = 0.25 * s;
    y = (m01 + m10) / s;
    z = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    w = (m02 - m20) / s;
    x = (m01 + m10) / s;
    y = 0.25 * s;
    z = (m12 + m21) / s;
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
    w = (m10 - m01) / s;
    x = (m02 + m20) / s;
    y = (m12 + m21) / s;
    z = 0.25 * s;
  }
  const n = Math.hypot(w, x, y, z) || 1;
  return [w / n, x / n, y / n, z / n];
}

function fk(prereg: IsaacPrereg, q: number[]): { pos: number[]; quat: number[] } {
  let T = [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ];
  let joint = 0;
  for (const row of prereg.dh) {
    const theta = row.fixed ? row.theta_offset : q[joint]! + row.theta_offset;
    if (!row.fixed) joint += 1;
    T = mul(T, mdh(row.a, ALPHA[row.alpha]!, row.d, theta));
  }
  return {
    pos: [T[0]![3]!, T[1]![3]!, T[2]![3]!],
    quat: matToQuat(T),
  };
}

function jacobian(prereg: IsaacPrereg, q: number[]): number[][] {
  const eps = 1e-6;
  const base = fk(prereg, q).pos;
  const J = [0, 1, 2].map(() => [0, 0, 0, 0, 0, 0, 0]);
  for (let j = 0; j < 7; j++) {
    const qp = q.slice();
    qp[j] = q[j]! + eps;
    const p = fk(prereg, qp).pos;
    for (let r = 0; r < 3; r++) J[r]![j] = (p[r]! - base[r]!) / eps;
  }
  return J;
}

function invert3(m: number[][]): number[][] {
  const a = m[0]![0]!;
  const b = m[0]![1]!;
  const c = m[0]![2]!;
  const d = m[1]![0]!;
  const e = m[1]![1]!;
  const f = m[1]![2]!;
  const g = m[2]![0]!;
  const h = m[2]![1]!;
  const i = m[2]![2]!;
  const A = e * i - f * h;
  const B = f * g - d * i;
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) throw new Error("IK matrix is singular");
  const invDet = 1 / det;
  return [
    [A * invDet, (c * h - b * i) * invDet, (b * f - c * e) * invDet],
    [B * invDet, (a * i - c * g) * invDet, (c * d - a * f) * invDet],
    [C * invDet, (b * g - a * h) * invDet, (a * e - b * d) * invDet],
  ];
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

function dls(prereg: IsaacPrereg, q: number[], target: number[]): number[] {
  const ee = fk(prereg, q).pos;
  const err = [0, 1, 2].map((i) => prereg.ik_task_gain * (target[i]! - ee[i]!));
  const J = jacobian(prereg, q);
  const A = [0, 1, 2].map(() => [0, 0, 0]);
  const lam2 = prereg.ik_lambda * prereg.ik_lambda;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      let s = r === c ? lam2 : 0;
      for (let k = 0; k < 7; k++) s += J[r]![k]! * J[c]![k]!;
      A[r]![c] = s;
    }
  }
  const inv = invert3(A);
  const y = [0, 1, 2].map((r) => inv[r]![0]! * err[0]! + inv[r]![1]! * err[1]! + inv[r]![2]! * err[2]!);
  return [0, 1, 2, 3, 4, 5, 6].map((j) => {
    let s = 0;
    for (let r = 0; r < 3; r++) s += J[r]![j]! * y[r]!;
    return clamp(s, -prereg.ik_dq_max_rad, prereg.ik_dq_max_rad);
  });
}

export type ConstantHold = {
  start_step: number;
  end_step: number;
  joint: number;
  amplitude_nm: number;
};

function disturbanceTable(prereg: IsaacPrereg, holds: readonly ConstantHold[] = []): number[][] {
  const rng = mulberry32(prereg.seed);
  const table: number[][] = [];
  for (let t = 0; t < prereg.steps; t++) {
    const row: number[] = [];
    const inChirp = t >= prereg.chirp.start_step && t < prereg.chirp.end_step;
    const scale = inChirp ? prereg.noise_scale_chirp_nm : prereg.noise_scale_quiet_nm;
    for (let j = 0; j < 7; j++) {
      let v = (rng() * 2 - 1) * scale;
      if (j === prereg.impulse.joint && t >= prereg.impulse.start_step && t < prereg.impulse.end_step) {
        v += prereg.impulse.amplitude_nm;
      }
      if (j === prereg.chirp.joint && inChirp) {
        const f = prereg.chirp.f0_hz + prereg.chirp.f_slope_hz_per_step * (t - prereg.chirp.start_step);
        v += prereg.chirp.amplitude_nm * Math.sin(2 * Math.PI * f * t * prereg.dt_s);
      }
      for (const hold of holds) {
        if (j === hold.joint && t >= hold.start_step && t < hold.end_step) v += hold.amplitude_nm;
      }
      row.push(v);
    }
    table.push(row);
  }
  return table;
}

/** Same disturbance table the rollout uses. An empty hold list is the committed impulse-and-chirp table. */
export function buildDisturbanceTable(prereg: IsaacPrereg, holds: readonly ConstantHold[] = []): number[][] {
  return disturbanceTable(prereg, holds);
}

function contactForce(prereg: IsaacPrereg, z: number, prevZ: number, plane: number): number[] {
  if (z >= plane) return [0, 0, 0];
  const penetration = plane - z;
  const vz = (z - prevZ) / prereg.dt_s;
  const fz = prereg.contact_stiffness_n_per_m * penetration + prereg.contact_damping_n_s_per_m * Math.max(0, -vz);
  return [0, 0, fz];
}

function hypot3(a: number[]): number {
  return Math.hypot(a[0]!, a[1]!, a[2]!);
}

export type IsaacStepTrace = {
  frame: number;
  policy: "greedy" | "look-back";
  /** Cartesian distance after the step, before the logged rounding. */
  distance_m: number;
  /** Progress 1 - distance/d0, before the logged rounding. */
  reward: number;
  /** History rows that formed distHat. Zero on the first step. */
  window_depth: number;
  tau_pd: number[];
  tau_cmd: number[];
  tau_dist: number[];
  tau_contact: number[];
  dist_hat: number[];
  unexplained: number[];
  contact_force: number[];
  /** Joint velocity at the start of the step, before the torque is applied. */
  qd: number[];
  limit_hit: boolean;
  intervention_flag: InterventionFlag;
};

/**
 * legacy-pd is the declared kp/kd law. It is the default, so the depth-8 and
 * depth-4 fixtures regenerate byte-identically.
 * torque-aware-damping clamps the declared derivative torque and uses the
 * pre-registered applied proportional gain. The ±tau_max clamp still runs later.
 */
export type ControllerLaw =
  | { mode: "legacy-pd" }
  | { mode: "torque-aware-damping"; kp_applied: number; kd_applied: number };

function pdTorque(
  prereg: IsaacPrereg,
  q: number[],
  qd: number[],
  qDes: number[],
  law: ControllerLaw,
): number[] {
  if (law.mode === "legacy-pd") {
    return q.map((value, j) => prereg.kp * (qDes[j]! - value) - prereg.kd * qd[j]!);
  }
  if (!(law.kp_applied > 0) || !(law.kd_applied > 0)) throw new Error("applied gains must be positive");
  return q.map((value, j) => {
    const tauProp = law.kp_applied * (qDes[j]! - value);
    const tauDampRaw = -prereg.kd * qd[j]!;
    const limit = law.kd_applied * Math.abs(qd[j]!);
    return tauProp + clamp(tauDampRaw, -limit, limit);
  });
}

/**
 * mean: subtract the window mean. This is the committed look-back policy.
 * hybrid-constant: subtract that mean only on joints whose window range is at most
 * range_max_nm. A wide range means the window is not a constant disturbance.
 */
export type LookbackCompensation = { mode: "mean" } | { mode: "hybrid-constant"; range_max_nm: number };

function rollout(
  prereg: IsaacPrereg,
  policy: StepPolicy,
  disturbance: number[][],
  target: number[],
  plane: number,
  d0: number,
  traces?: IsaacStepTrace[],
  compensation: LookbackCompensation = { mode: "mean" },
  law: ControllerLaw = { mode: "legacy-pd" },
): Sample[] {
  let q = prereg.q0_rad.slice();
  let qd = [0, 0, 0, 0, 0, 0, 0];
  let prevEe = fk(prereg, q).pos.slice();
  const history: number[][] = [];
  const causal: MeasuredStep[] = [];
  const samples: Sample[] = [];
  for (let frame = 0; frame < prereg.steps; frame++) {
    const chosen: "greedy" | "look-back" = typeof policy === "function" ? policy(frame, causal) : policy;
    const qdStart = qd.slice();
    const depthUsed = history.length;
    const distHat = [0, 0, 0, 0, 0, 0, 0];
    if (chosen === "look-back" && history.length) {
      for (const row of history) {
        for (let j = 0; j < 7; j++) distHat[j] = distHat[j]! + row[j]!;
      }
      for (let j = 0; j < 7; j++) distHat[j] = distHat[j]! / history.length;
      if (compensation.mode === "hybrid-constant") {
        for (let j = 0; j < 7; j++) {
          let lo = Infinity;
          let hi = -Infinity;
          for (const row of history) {
            lo = Math.min(lo, row[j]!);
            hi = Math.max(hi, row[j]!);
          }
          if (hi - lo > compensation.range_max_nm) distHat[j] = 0;
        }
      }
    }
    const dq = dls(prereg, q, target);
    const qDes = q.map((value, j) => clamp(value + dq[j]!, prereg.q_min_rad[j]!, prereg.q_max_rad[j]!));
    const tauPd = pdTorque(prereg, q, qd, qDes, law);
    const tauCmd = tauPd.map((value, j) => clamp(value - (chosen === "look-back" ? distHat[j]! : 0), -prereg.tau_max_nm, prereg.tau_max_nm));
    const ee = fk(prereg, q);
    const J = jacobian(prereg, q);
    const force = contactForce(prereg, ee.pos[2]!, prevEe[2]!, plane);
    const tauContact = [0, 0, 0, 0, 0, 0, 0];
    for (let j = 0; j < 7; j++) {
      for (let r = 0; r < 3; r++) tauContact[j] = tauContact[j]! + J[r]![j]! * force[r]!;
    }
    const tauDist = disturbance[frame]!;
    const qdd = tauCmd.map((value, j) => (value + tauDist[j]! + tauContact[j]! - prereg.viscous_damping * qd[j]!) / prereg.inertia_kg_m2);
    const qdNext = qd.map((value, j) => value + qdd[j]! * prereg.dt_s);
    const qNext = q.map((value, j) => value + qdNext[j]! * prereg.dt_s);
    let limitHit = false;
    for (let j = 0; j < 7; j++) {
      const clamped = clamp(qNext[j]!, prereg.q_min_rad[j]!, prereg.q_max_rad[j]!);
      if (clamped !== qNext[j]) {
        limitHit = true;
        qNext[j] = clamped;
        qdNext[j] = 0;
      }
    }
    const unexplained = qdd.map((value, j) => prereg.inertia_kg_m2 * value - tauCmd[j]! + prereg.viscous_damping * qd[j]!);
    history.push(unexplained);
    if (history.length > prereg.lookback_window) history.shift();
    q = qNext;
    qd = qdNext;
    const eeNext = fk(prereg, q);
    const loggedForce = contactForce(prereg, eeNext.pos[2]!, ee.pos[2]!, plane);
    const dist = Math.hypot(eeNext.pos[0]! - target[0]!, eeNext.pos[1]! - target[1]!, eeNext.pos[2]! - target[2]!);
    const flags: InterventionFlag[] = [];
    if (limitHit) flags.push("episode_reset");
    if (hypot3(loggedForce) > prereg.contact_force_limit_n) flags.push("safety_stop");
    if (dist > d0 + prereg.takeover_margin_m) flags.push("human_takeover");
    let intervention: InterventionFlag = "none";
    for (const name of prereg.intervention_priority) {
      if (flags.includes(name)) {
        intervention = name;
        break;
      }
    }
    const reward = 1 - dist / d0;
    let residualPeak = 0;
    for (const value of unexplained) residualPeak = Math.max(residualPeak, Math.abs(value));
    let actionAbs = 0;
    for (const value of tauCmd) actionAbs += Math.abs(value);
    causal.push({
      residual_peak_nm: residualPeak,
      contact_force_n: hypot3(loggedForce),
      action_abs_mean_nm: actionAbs / tauCmd.length,
      reward,
      tracking_error_m: dist,
      intervention_flag: intervention,
    });
    if (traces) {
      traces.push({
      frame,
      policy: chosen,
      distance_m: dist,
        reward,
        window_depth: depthUsed,
        tau_pd: tauPd.slice(),
        tau_cmd: tauCmd.slice(),
        tau_dist: tauDist.slice(),
        tau_contact: tauContact.slice(),
        dist_hat: distHat.slice(),
        unexplained: unexplained.slice(),
        contact_force: loggedForce.slice(),
        qd: qdStart,
        limit_hit: limitHit,
        intervention_flag: intervention,
      });
    }
    samples.push({
      sim_time: r6(frame * prereg.dt_s),
      joint_pos: q.map(r6),
      ee_pos: eeNext.pos.map(r6),
      ee_quat_wxyz: eeNext.quat.map(r6),
      contact_forces: loggedForce.map(r6),
      action: tauCmd.map(r6),
      reward: r6(reward),
      done: frame === prereg.steps - 1,
      intervention_flag: intervention,
      episode_index: 0,
      frame_index: frame,
      policy: chosen,
      synthetic: true,
      fixture_label: ISAACLAB_FIXTURE_LABEL,
    });
    prevEe = eeNext.pos;
  }
  return samples;
}

function banner(prereg: IsaacPrereg): Record<string, unknown> {
  return {
    disturbance_profile: prereg.disturbance_profile,
    fixture_label: ISAACLAB_FIXTURE_LABEL,
    note: ISAACLAB_FIXTURE_LABEL,
    seed: prereg.seed,
    source: "isaaclab-fixture",
    synthetic: true,
  };
}

function isaacRecord(sample: Sample): Record<string, unknown> {
  return {
    action: sample.action,
    contact_forces: sample.contact_forces,
    done: sample.done,
    ee_pos: sample.ee_pos,
    ee_quat_wxyz: sample.ee_quat_wxyz,
    episode_index: sample.episode_index,
    fixture_label: sample.fixture_label,
    frame_index: sample.frame_index,
    intervention_flag: sample.intervention_flag,
    joint_pos: sample.joint_pos,
    policy: sample.policy,
    reward: sample.reward,
    sim_time: sample.sim_time,
    synthetic: sample.synthetic,
  };
}

export function convertIsaacStyleToLerobot(text: string): string {
  const lines = text.split(/\r?\n/);
  const out: string[] = [];
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const value = JSON.parse(trimmed) as unknown;
    if (!isRecord(value)) throw new Error("Isaac-style row must be an object");
    if (typeof value.fixture_label === "string" && value.joint_pos === undefined && value.robot0_joint_pos === undefined) {
      out.push(jsonLine(value));
      continue;
    }
    out.push(jsonLine(lerobotRecord(value, "wxyz")));
  }
  return `${out.join("\n")}\n`;
}

function firstArray(obj: Record<string, unknown>, keys: string[]): number[] | null {
  for (const key of keys) {
    const value = obj[key];
    if (Array.isArray(value) && value.every((item) => typeof item === "number" && Number.isFinite(item))) return value;
  }
  return null;
}

function firstNumber(obj: Record<string, unknown>, keys: string[]): number | null {
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
  }
  return null;
}

/** Map one Isaac-style or MuJoCo/LIBERO row onto LeRobot column names. */
export function lerobotRecord(obj: Record<string, unknown>, quatOrder: "wxyz" | "xyzw"): Record<string, unknown> {
  const joints = firstArray(obj, ["joint_pos", "robot0_joint_pos"]);
  const eePos = firstArray(obj, ["ee_pos", "robot0_eef_pos"]);
  const quat = firstArray(obj, ["ee_quat_wxyz", "robot0_eef_quat"]);
  const forces = firstArray(obj, ["contact_forces", "robot0_contact_forces"]);
  const action = firstArray(obj, ["action"]);
  const reward = firstNumber(obj, ["reward", "next.reward"]);
  const stamp = firstNumber(obj, ["sim_time", "timestamp"]);
  if (!joints) throw new Error("joint_pos or robot0_joint_pos is required");
  if (!eePos || eePos.length !== 3) throw new Error("ee_pos or robot0_eef_pos must have length 3");
  if (!quat || quat.length !== 4) throw new Error("a 4-element quaternion is required");
  if (!forces) throw new Error("contact_forces is required. Do not fill a missing wrench with zeros.");
  if (!action) throw new Error("action is required");
  if (reward === null) throw new Error("reward is required");
  if (stamp === null) throw new Error("sim_time or timestamp is required");
  const quatWxyz = quatOrder === "wxyz" ? quat : [quat[3]!, quat[0]!, quat[1]!, quat[2]!];
  const record: Record<string, unknown> = {
    action,
    "episode_index": obj.episode_index,
    fixture_label: obj.fixture_label,
    frame_index: obj.frame_index,
    intervention_flag: obj.intervention_flag,
    "next.done": typeof obj.done === "boolean" ? obj.done : obj["next.done"],
    "next.reward": reward,
    "observation.contact_forces": forces,
    "observation.end_effector_pose": [...eePos, ...quatWxyz],
    "observation.state": joints,
    policy: obj.policy,
    synthetic: obj.synthetic,
    timestamp: stamp,
  };
  for (const key of Object.keys(record)) {
    if (record[key] === undefined) delete record[key];
  }
  return record;
}

export type IsaacArtifacts = {
  isaacStyle: string;
  lerobot: string;
  samples: Sample[];
  prereg: IsaacPrereg;
};

export function simulateIsaacFixture(prereg: IsaacPrereg, compensation: LookbackCompensation = { mode: "mean" }, law: ControllerLaw = { mode: "legacy-pd" }): IsaacArtifacts {
  const disturbance = disturbanceTable(prereg);
  const target = fk(prereg, prereg.q_goal_rad).pos;
  const start = fk(prereg, prereg.q0_rad).pos;
  const d0 = Math.hypot(start[0]! - target[0]!, start[1]! - target[1]!, start[2]! - target[2]!);
  if (!(d0 > 1e-6)) throw new Error("start and goal are the same point");
  const plane = start[2]! - prereg.contact_plane_below_start_m;
  const greedy = rollout(prereg, "greedy", disturbance, target, plane, d0, undefined, compensation, law);
  const lookback = rollout(prereg, "look-back", disturbance, target, plane, d0, undefined, compensation, law);
  const samples = [...greedy, ...lookback];
  const head = jsonLine(banner(prereg));
  const isaacStyle = `${[head, ...samples.map((sample) => jsonLine(isaacRecord(sample)))].join("\n")}\n`;
  const lerobot = convertIsaacStyleToLerobot(isaacStyle);
  return { isaacStyle, lerobot, samples, prereg };
}

/** Same plant and disturbance table as simulateIsaacFixture, plus the torques the controller used. */
export function traceIsaacFixture(prereg: IsaacPrereg, compensation: LookbackCompensation = { mode: "mean" }, law: ControllerLaw = { mode: "legacy-pd" }): { d0: number; target: number[]; traces: IsaacStepTrace[] } {
  const disturbance = disturbanceTable(prereg);
  const target = fk(prereg, prereg.q_goal_rad).pos;
  const start = fk(prereg, prereg.q0_rad).pos;
  const d0 = Math.hypot(start[0]! - target[0]!, start[1]! - target[1]!, start[2]! - target[2]!);
  if (!(d0 > 1e-6)) throw new Error("start and goal are the same point");
  const plane = start[2]! - prereg.contact_plane_below_start_m;
  const traces: IsaacStepTrace[] = [];
  rollout(prereg, "greedy", disturbance, target, plane, d0, traces, compensation, law);
  rollout(prereg, "look-back", disturbance, target, plane, d0, traces, compensation, law);
  return { d0, target, traces };
}

const r4metric = (n: number) => Number(n.toFixed(4));

export type ChosenPolicyReport = {
  final_distance_m: number;
  phi: number;
  cumulative_reward: number;
  intervention_count: number;
  safety_stop_count: number;
  active_seconds: number;
  mtbi_seconds: number | null;
  finite: boolean;
  distance_correct: boolean;
  action_sha256: string;
  lookback_steps: number;
  greedy_steps: number;
};

/**
 * One arm on the existing fixture plant.
 * A string policy is the committed greedy or look-back rollout.
 * A function chooses the strategy at each step and still uses that same integrator.
 * String-policy callers of rollout are unchanged: the chosen strategy is the string.
 */
export function simulateChosenPolicy(
  prereg: IsaacPrereg,
  policy: StepPolicy,
  law: ControllerLaw = { mode: "legacy-pd" },
  holds: readonly ConstantHold[] = [],
): { report: ChosenPolicyReport; samples: Sample[]; traces: IsaacStepTrace[] } {
  const disturbance = disturbanceTable(prereg, holds);
  const target = fk(prereg, prereg.q_goal_rad).pos;
  const start = fk(prereg, prereg.q0_rad).pos;
  const d0 = Math.hypot(start[0]! - target[0]!, start[1]! - target[1]!, start[2]! - target[2]!);
  if (!(d0 > 1e-6)) throw new Error("start and goal are the same point");
  const plane = start[2]! - prereg.contact_plane_below_start_m;
  const traces: IsaacStepTrace[] = [];
  const samples = rollout(prereg, policy, disturbance, target, plane, d0, traces, { mode: "mean" }, law);
  if (samples.length !== prereg.steps || traces.length !== prereg.steps) throw new Error("rollout length drifted");
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (!first || !last) throw new Error("rollout produced no samples");
  const final_distance_m = r6(Math.hypot(last.ee_pos[0]! - target[0]!, last.ee_pos[1]! - target[1]!, last.ee_pos[2]! - target[2]!));
  const finite = samples.every((sample) => [sample.reward, ...sample.joint_pos, ...sample.ee_pos, ...sample.ee_quat_wxyz, ...sample.contact_forces, ...sample.action].every((value) => Number.isFinite(value)));
  const intervention_count = samples.filter((sample) => sample.intervention_flag !== "none").length;
  const active_seconds = r4metric(last.sim_time - first.sim_time);
  const report: ChosenPolicyReport = {
    final_distance_m,
    phi: r4metric(last.reward - first.reward),
    cumulative_reward: r6(samples.reduce((sum, sample) => sum + sample.reward, 0)),
    intervention_count,
    safety_stop_count: traces.filter((step) => hypot3(step.contact_force) > prereg.contact_force_limit_n).length,
    active_seconds,
    mtbi_seconds: intervention_count === 0 ? null : r4metric(active_seconds / intervention_count),
    finite,
    distance_correct: finite && final_distance_m <= prereg.correctness_max_distance_m,
    action_sha256: sha256Text(stableJson(samples.map((sample) => sample.action))),
    lookback_steps: traces.filter((step) => step.policy === "look-back").length,
    greedy_steps: traces.filter((step) => step.policy === "greedy").length,
  };
  return { report, samples, traces };
}

export function measureChosenPolicy(
  prereg: IsaacPrereg,
  policy: StepPolicy,
  law: ControllerLaw = { mode: "legacy-pd" },
  holds: readonly ConstantHold[] = [],
): ChosenPolicyReport {
  return simulateChosenPolicy(prereg, policy, law, holds).report;
}

export function isaacStyleLog(
  prereg: IsaacPrereg,
  samples: Sample[],
  arm: "greedy" | "look-back" | "feature-selected" | "learned-selector",
): string {
  const head = jsonLine(banner(prereg));
  const lines = samples.map((sample) => {
    const row = isaacRecord(sample);
    if (arm === "feature-selected" || arm === "learned-selector") {
      row.recovery = sample.policy;
      row.policy = arm;
    } else if (sample.policy !== arm) {
      throw new Error(`log arm ${arm} received a ${sample.policy} step`);
    }
    return jsonLine(row);
  });
  return `${[head, ...lines].join("\n")}\n`;
}

export type ArmReport = {
  policy: "greedy" | "look-back";
  step_count: number;
  intervention_count: number;
  active_seconds: number | null;
  mtbi_steps: number | null;
  mtbi_seconds: number | null;
  mtbi_report: string;
  phi: number | null;
  cumulative_reward: number;
  final_distance_m: number;
  correct: boolean;
};

export type IsaacEvidence = {
  schema: "aethel.trajectory.isaaclab-evidence.v1";
  label: typeof ISAACLAB_FIXTURE_LABEL;
  live_isaac_lab_run: false;
  synthetic: true;
  seed: number;
  disturbance_profile: string;
  hashes: {
    prereg_sha256: string;
    isaac_style_jsonl_sha256: string;
    lerobot_jsonl_sha256: string;
    observation_sequence_sha256: string;
    policy_actions_sha256: string;
    intervention_events_sha256: string;
    root_sha256: string;
  };
  greedy: ArmReport;
  look_back: ArmReport;
  paired: {
    lookback_phi: number | null;
    greedy_phi: number | null;
    delta_phi: number | null;
    failure_state_delta_phi: number | null;
    note: string;
  };
  existing_lookback_comparison: {
    winner: string;
    delta_e_gain: number;
    paths_considered: number;
  };
  transfer: TransferVerdict;
  gate: ReturnType<typeof evaluateAcquisitionGate>;
  outcome_count: number;
  commercial_bits_unset: true;
};

function distanceToGoal(prereg: IsaacPrereg, steps: NormalizedTrajectoryStep[]): number {
  const last = steps[steps.length - 1];
  if (!last) throw new Error("arm has no steps");
  const target = fk(prereg, prereg.q_goal_rad).pos;
  const pose = last.end_effector_pose;
  return Math.hypot(pose[0]! - target[0]!, pose[1]! - target[1]!, pose[2]! - target[2]!);
}

function armReport(
  prereg: IsaacPrereg,
  policy: "greedy" | "look-back",
  steps: NormalizedTrajectoryStep[],
  mtbi: MtbiReport,
  phi: number | null,
): ArmReport {
  const cumulative = r6(steps.reduce((sum, step) => sum + step.reward_or_subgoal_progress, 0));
  const final_distance_m = r6(distanceToGoal(prereg, steps));
  const finite = steps.every((step) => [step.reward_or_subgoal_progress, ...step.joint_positions, ...step.end_effector_pose, ...step.contact_forces, ...step.action_vector].every(Number.isFinite));
  return {
    policy,
    step_count: steps.length,
    intervention_count: mtbi.intervention_count,
    active_seconds: mtbi.active_seconds,
    mtbi_steps: mtbi.mtbi_steps,
    mtbi_seconds: mtbi.mtbi_seconds,
    mtbi_report: mtbi.report,
    phi,
    cumulative_reward: cumulative,
    final_distance_m,
    correct: finite && final_distance_m <= prereg.correctness_max_distance_m,
  };
}

export function measureIsaacLerobot(prereg: IsaacPrereg, lerobot: string, hashes: IsaacEvidence["hashes"]): IsaacEvidence {
  const measured = ingestJsonl(lerobot, "lerobot", true);
  if (!measured.ok) throw new Error(`fixture failed ingest: ${measured.issues.map((issue) => issue.message).join("; ")}`);
  const steps = measured.steps;
  if (!steps.every((step) => step.synthetic && step.fixture_label === ISAACLAB_FIXTURE_LABEL)) {
    throw new Error("fixture steps are not labeled synthetic");
  }
  const greedySteps = steps.filter((step) => step.policy === "greedy");
  const lookSteps = steps.filter((step) => step.policy === "look-back");
  const greedyMtbi = meanTimeBetweenInterventions(greedySteps);
  const lookMtbi = meanTimeBetweenInterventions(lookSteps);
  const paired = deltaPhiReport(steps);
  const pack = evidencePack(steps);
  const greedy = armReport(prereg, "greedy", greedySteps, greedyMtbi, paired.greedy_phi);
  const look = armReport(prereg, "look-back", lookSteps, lookMtbi, paired.lookback_phi);
  const outcomes = steps.map((step) => toOutcomeTransition(step, "isaaclab-fixture"));
  const commercialUnset = outcomes.every((row) =>
    row.simulated === true
    && row.transition_class === "no_movement"
    && Object.values(row.delta_y).every((bit) => bit === 0));
  if (!commercialUnset) throw new Error("OutcomeTransition commercial bits were set");
  const transfer = applyTransferRule({
    correctness_held: look.correct,
    candidate: { intervention_count: look.intervention_count, mtbi_seconds: look.mtbi_seconds },
    baseline: { intervention_count: greedy.intervention_count, mtbi_seconds: greedy.mtbi_seconds },
    candidate_cumulative_reward: look.cumulative_reward,
    baseline_cumulative_reward: greedy.cumulative_reward,
  });
  const gate = evaluateAcquisitionGate({ synthetic: true });
  return {
    schema: "aethel.trajectory.isaaclab-evidence.v1",
    label: ISAACLAB_FIXTURE_LABEL,
    live_isaac_lab_run: false,
    synthetic: true,
    seed: prereg.seed,
    disturbance_profile: prereg.disturbance_profile,
    hashes: {
      ...hashes,
      observation_sequence_sha256: pack.observation_sequence_sha256,
      policy_actions_sha256: pack.policy_actions_sha256,
      intervention_events_sha256: pack.intervention_events_sha256,
      root_sha256: pack.root_sha256,
    },
    greedy,
    look_back: look,
    paired: {
      lookback_phi: paired.lookback_phi,
      greedy_phi: paired.greedy_phi,
      delta_phi: paired.delta_phi,
      failure_state_delta_phi: paired.failure_state_delta_phi,
      note: paired.note,
    },
    existing_lookback_comparison: existingLookback(steps),
    transfer,
    gate,
    outcome_count: outcomes.length,
    commercial_bits_unset: true,
  };
}

function existingLookback(steps: NormalizedTrajectoryStep[]): IsaacEvidence["existing_lookback_comparison"] {
  const compared = trajectoryLookback(steps);
  return {
    winner: compared.winner,
    delta_e_gain: compared.delta_e_gain,
    paths_considered: compared.paths_considered,
  };
}

export function buildIsaacEvidence(preregText: string, prereg: IsaacPrereg, artifacts: IsaacArtifacts): { evidence: IsaacEvidence; evidenceText: string; evidenceSha256: string } {
  const hashes = {
    prereg_sha256: sha256Text(preregText),
    isaac_style_jsonl_sha256: sha256Text(artifacts.isaacStyle),
    lerobot_jsonl_sha256: sha256Text(artifacts.lerobot),
    observation_sequence_sha256: "",
    policy_actions_sha256: "",
    intervention_events_sha256: "",
    root_sha256: "",
  };
  const evidence = measureIsaacLerobot(prereg, artifacts.lerobot, hashes);
  const evidenceText = stableJson(evidence);
  return { evidence, evidenceText, evidenceSha256: sha256Text(evidenceText) };
}

export type IsaacVerification = {
  ok: true;
  schema_steps: number;
  hashes_match: true;
  verdict: "RETAINED" | "REJECTED";
  evidence_sha256: string;
  label: typeof ISAACLAB_FIXTURE_LABEL;
};

/** Re-parse the LeRobot log, recompute hashes and the retention rule, and compare to the pack. */
export function independentVerify(preregText: string, prereg: IsaacPrereg, artifacts: IsaacArtifacts, evidenceText: string): IsaacVerification {
  const rebuilt = buildIsaacEvidence(preregText, prereg, artifacts);
  if (rebuilt.evidenceText !== evidenceText) {
    throw new Error("Recomputed evidence pack does not match the committed pack");
  }
  const parsed = JSON.parse(evidenceText) as IsaacEvidence;
  if (parsed.hashes.root_sha256 !== rebuilt.evidence.hashes.root_sha256) throw new Error("root hash mismatch");
  if (parsed.transfer.verdict !== rebuilt.evidence.transfer.verdict) throw new Error("verdict mismatch");
  if (parsed.gate.met_count !== 0 || parsed.gate.status_line !== "LOCKED" || parsed.gate.locked !== true) {
    throw new Error("fixture evidence must leave the acquisition gate locked");
  }
  if (parsed.live_isaac_lab_run !== false || parsed.label !== ISAACLAB_FIXTURE_LABEL) {
    throw new Error("evidence pack dropped the fixture limitation");
  }
  const again = ingestJsonl(artifacts.lerobot, "lerobot", true);
  if (!again.ok) throw new Error("independent schema parse failed");
  const pack = evidencePack(again.steps);
  if (pack.root_sha256 !== parsed.hashes.root_sha256) throw new Error("independent root hash mismatch");
  if (pack.observation_sequence_sha256 !== parsed.hashes.observation_sequence_sha256) throw new Error("observation hash mismatch");
  if (pack.policy_actions_sha256 !== parsed.hashes.policy_actions_sha256) throw new Error("policy hash mismatch");
  if (pack.intervention_events_sha256 !== parsed.hashes.intervention_events_sha256) throw new Error("intervention hash mismatch");
  return {
    ok: true,
    schema_steps: again.steps.length,
    hashes_match: true,
    verdict: parsed.transfer.verdict,
    evidence_sha256: rebuilt.evidenceSha256,
    label: ISAACLAB_FIXTURE_LABEL,
  };
}

export function fixtureModuleSource(preregText: string, lerobot: string, evidenceText: string, evidenceSha256: string): string {
  return `/** Generated by scripts/isaaclab-evidence.ts. Do not edit.\n * ${ISAACLAB_FIXTURE_LABEL}\n */\nexport const ISAAC_PREREG_TEXT: string = ${JSON.stringify(preregText)};\nexport const ISAAC_LEROBOT_JSONL: string = ${JSON.stringify(lerobot)};\nexport const ISAAC_EVIDENCE_JSON: string = ${JSON.stringify(evidenceText)};\nexport const ISAAC_EVIDENCE_SHA256: string = ${JSON.stringify(evidenceSha256)};\n`;
}

export function viewFromEvidence(evidence: IsaacEvidence, evidenceSha256: string, canonical: IsaacView["canonical"], schemaSteps: number): IsaacView {
  return {
    label: ISAACLAB_FIXTURE_LABEL,
    seed: evidence.seed,
    disturbance_profile: evidence.disturbance_profile,
    verdict: evidence.transfer.verdict,
    transfer_label: evidence.transfer.label,
    transfer_source_file: evidence.transfer.source_file,
    transfer_source_rule: evidence.transfer.source_rule,
    correctness_held: evidence.transfer.correctness_held,
    end_to_end_beats_baseline: evidence.transfer.end_to_end_beats_baseline,
    proxy_worse: evidence.transfer.proxy_worse,
    proxy_metric: evidence.transfer.proxy_metric,
    lookback_phi: evidence.paired.lookback_phi,
    greedy_phi: evidence.paired.greedy_phi,
    delta_phi: evidence.paired.delta_phi,
    failure_state_delta_phi: evidence.paired.failure_state_delta_phi,
    delta_note: evidence.paired.note,
    lookback_mtbi_report: evidence.look_back.mtbi_report,
    greedy_mtbi_report: evidence.greedy.mtbi_report,
    lookback_interventions: evidence.look_back.intervention_count,
    greedy_interventions: evidence.greedy.intervention_count,
    lookback_steps: evidence.look_back.step_count,
    greedy_steps: evidence.greedy.step_count,
    lookback_mtbi_seconds: evidence.look_back.mtbi_seconds,
    greedy_mtbi_seconds: evidence.greedy.mtbi_seconds,
    lookback_cumulative_reward: evidence.look_back.cumulative_reward,
    greedy_cumulative_reward: evidence.greedy.cumulative_reward,
    lookback_final_distance_m: evidence.look_back.final_distance_m,
    greedy_final_distance_m: evidence.greedy.final_distance_m,
    lookback_correct: evidence.look_back.correct,
    greedy_correct: evidence.greedy.correct,
    evidence_sha256: evidenceSha256,
    root_sha256: evidence.hashes.root_sha256,
    prereg_sha256: evidence.hashes.prereg_sha256,
    schema_steps: schemaSteps,
    verification: `Independent verification re-parsed ${schemaSteps} steps against the trajectory schema and recomputed the evidence-pack hashes.`,
    gate_status: "LOCKED",
    gate_met_count: evidence.gate.met_count,
    gate_condition_count: evidence.gate.condition_count,
    canonical,
    hashes: {
      observation_sequence: evidence.hashes.observation_sequence_sha256,
      policy_actions: evidence.hashes.policy_actions_sha256,
      intervention_events: evidence.hashes.intervention_events_sha256,
      root: evidence.hashes.root_sha256,
    },
  };
}

export function canonicalFromLerobot(lerobot: string): IsaacView["canonical"] {
  const measured = ingestJsonl(lerobot, "lerobot", true);
  if (!measured.ok) throw new Error("canonical ingest failed");
  const pack = evidencePack(measured.steps);
  return {
    observation_sequence: pack.observation_sequence,
    policy_actions: pack.policy_actions,
    intervention_events: pack.intervention_events,
  };
}
