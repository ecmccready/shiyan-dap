/**
 * Aethel Node — Autonomous Improvement Runtime v1 (AIR-1): the universal workload contract.
 * Domain-agnostic core. Nothing here knows about CPU kernels, silicon or robotics: a domain adapter supplies the
 * domain's parameters, conditions, candidate strategies and correctness oracle, and keeps its own state. This module
 * does not write into Level 4 and imports no domain code.
 */
import { sha256Text, stableJson } from "../hash";

export const CONTRACT_SCHEMA_AIR1 = "air1-workload-contract";
export const CONTRACT_VERSION_AIR1 = 1;

/** Permissions a workload may request. The runtime refuses a contract that asks for any permission outside its adapter's allowlist. */
export const PERMISSIONS_AIR1 = ["cpu-threads", "read-input", "write-scratch", "network", "filesystem-write", "level4-write"] as const;
export type PermissionAIR1 = (typeof PERMISSIONS_AIR1)[number];

export type ConditionValueAIR1 = string | number;
export type ConditionsAIR1 = Readonly<Record<string, ConditionValueAIR1>>;

/** The eight declared fields of every workload (plus identity). */
export type WorkloadContractAIR1<P = unknown> = {
  readonly schema: typeof CONTRACT_SCHEMA_AIR1;
  readonly version: typeof CONTRACT_VERSION_AIR1;
  readonly id: string;
  readonly domain: string;
  /** Objective: what must improve. */
  readonly objective: { readonly metric: "cost-per-verified-outcome"; readonly direction: "minimize"; readonly statement: string };
  /** Input: the workload and its input fingerprint (sha256 of every input determinant the adapter declares). */
  readonly input: { readonly workload: string; readonly family: string; readonly params: P; readonly fingerprint: string };
  /** Correctness oracle: how a result is verified. */
  readonly oracle: { readonly kind: string; readonly method: string; readonly reference: string };
  /** Baseline: the existing execution strategy, its result and (when known from evidence) its cost. */
  readonly baseline: { readonly strategy: string | null; readonly result: string; readonly cost: number | null; readonly source: string };
  /** Constraints: time, memory, compute, permissions. */
  readonly constraints: { readonly timeBoundNs: number; readonly memoryBytes: number; readonly computeCores: number; readonly permissions: readonly PermissionAIR1[] };
  /** Candidate strategies: the execution alternatives the adapter offers. */
  readonly candidates: readonly { readonly id: string; readonly label: string }[];
  /** Evaluation: the segment (development or held-out), the condition key, and whether learning is allowed. */
  readonly evaluation: { readonly segment: "development" | "held-out" | "smoke" | "probe"; readonly round: number; readonly conditions: ConditionsAIR1; readonly learningAllowed: boolean };
  /** Evidence: what will be measured, the hashes it is bound to, and provenance. */
  readonly evidence: { readonly measurements: readonly string[]; readonly hashes: Readonly<Record<string, string>>; readonly provenance: string };
};

/** A domain adapter. Domain state and correctness rules stay inside it; the core only sees this surface. */
export interface DomainAdapterAIR1<P> {
  readonly id: string;
  readonly version: string;
  readonly allowedPermissions: readonly PermissionAIR1[];
  /** The declared condition key of a workload (reuse is permitted only when every entry matches). */
  conditionsOf(params: P): ConditionsAIR1;
  /** Numeric observed-state features (x_t) for the SystemModel. */
  featuresOf(params: P): Readonly<Record<string, number>>;
  /** Candidate strategies admissible for these parameters under the declared constraints. */
  candidatesOf(params: P): readonly { readonly id: string; readonly label: string }[];
  /** Input fingerprint over every determinant of the input (not just the seed). */
  fingerprintOf(params: P, determinants: Readonly<Record<string, ConditionValueAIR1>>): string;
}

export const conditionKeyAIR1 = (conditions: ConditionsAIR1): string =>
  Object.keys(conditions).sort().map((k) => `${k}=${String(conditions[k])}`).join("|");

export const contractSha256AIR1 = (contract: WorkloadContractAIR1): string => sha256Text(stableJson(contract));

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isHex64 = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);

/**
 * G1 entry gate. A workload enters the runtime only through this typed validator. It checks all eight fields, the
 * permission allowlist, and that the oracle reference and input fingerprint are sha256 values.
 */
export function validateContractAIR1(value: unknown, allowedPermissions: readonly PermissionAIR1[]): { ok: true; contract: WorkloadContractAIR1 } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const need = (cond: boolean, msg: string) => { if (!cond) errors.push(msg); };
  if (!isObj(value)) return { ok: false, errors: ["contract must be an object"] };
  need(value.schema === CONTRACT_SCHEMA_AIR1, "schema");
  need(value.version === CONTRACT_VERSION_AIR1, "version");
  need(isStr(value.id), "id");
  need(isStr(value.domain), "domain");
  const o = value.objective;
  need(isObj(o) && o.metric === "cost-per-verified-outcome" && o.direction === "minimize" && isStr(o.statement), "objective");
  const i = value.input;
  need(isObj(i) && isStr(i.workload) && isStr(i.family) && isObj(i.params) && isHex64(i.fingerprint), "input (workload, family, params, sha256 fingerprint)");
  const or = value.oracle;
  need(isObj(or) && isStr(or.kind) && isStr(or.method) && isHex64(or.reference), "oracle (kind, method, sha256 reference)");
  const b = value.baseline;
  need(isObj(b) && (b.strategy === null || isStr(b.strategy)) && isHex64(b.result) && (b.cost === null || isNum(b.cost)) && isStr(b.source), "baseline");
  const c = value.constraints;
  need(isObj(c) && isNum(c.timeBoundNs) && c.timeBoundNs > 0 && isNum(c.memoryBytes) && c.memoryBytes > 0 && isNum(c.computeCores) && c.computeCores > 0 && Array.isArray(c.permissions), "constraints");
  if (isObj(c) && Array.isArray(c.permissions)) {
    for (const p of c.permissions) {
      need((PERMISSIONS_AIR1 as readonly unknown[]).includes(p), `unknown permission ${String(p)}`);
      need(allowedPermissions.includes(p as PermissionAIR1), `permission ${String(p)} not allowed by the adapter`);
    }
  }
  const cand = value.candidates;
  need(Array.isArray(cand) && cand.length > 0 && cand.every((x) => isObj(x) && isStr(x.id) && isStr(x.label)), "candidates");
  const e = value.evaluation;
  need(isObj(e) && ["development", "held-out", "smoke", "probe"].includes(e.segment as string) && isNum(e.round) && isObj(e.conditions) && typeof e.learningAllowed === "boolean", "evaluation");
  if (isObj(e) && e.segment === "held-out") need(e.learningAllowed === false, "held-out evaluation must not allow learning");
  const ev = value.evidence;
  need(isObj(ev) && Array.isArray(ev.measurements) && ev.measurements.length > 0 && isObj(ev.hashes) && isStr(ev.provenance), "evidence");
  return errors.length ? { ok: false, errors } : { ok: true, contract: value as unknown as WorkloadContractAIR1 };
}
