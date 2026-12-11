/** Aethel Node v1.0 — strict validation of a declared customer objective (Agent A intake). Never throws; returns a typed error. */
import { SUBSTRATE_IDS, type SubstrateId } from "./compute-abstraction";
import type { CustomerObjective, WorkloadRequest } from "./types";
import { isFamilyId } from "./workloads";
import { SIZE_LIMITS } from "./decision-engine";

export type Intake = { readonly ok: true; readonly objective: CustomerObjective } | { readonly ok: false; readonly objectiveId: string; readonly error: string };

function isObj(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function checkRequest(x: unknown, depth: number): string | null {
  if (!isObj(x)) return "workload request is not an object";
  if (depth > 6) return "composition deeper than 6";
  if (x.kind === "composite") {
    if (!Array.isArray(x.children) || x.children.length === 0) return "composite has no children";
    for (const c of x.children) { const e = checkRequest(c, depth + 1); if (e) return e; }
    return null;
  }
  if (x.kind !== "leaf") return "workload kind must be leaf or composite";
  if (typeof x.family !== "string" || !isFamilyId(x.family)) return `unknown workload family ${String(x.family)}`;
  const [lo, hi] = SIZE_LIMITS[x.family];
  if (typeof x.size !== "number" || !Number.isInteger(x.size) || x.size < lo || x.size > hi) return `size ${String(x.size)} outside ${lo}..${hi}`;
  if (typeof x.seed !== "number" || !Number.isInteger(x.seed) || x.seed < 0) return "seed must be a non-negative integer";
  if (x.distribution !== undefined && !["uniform", "few-unique", "nearly-sorted"].includes(String(x.distribution))) return "unknown distribution";
  return null;
}

export function validateObjective(raw: unknown): Intake {
  const id = isObj(raw) && typeof raw.objectiveId === "string" ? raw.objectiveId : "unidentified";
  const fail = (error: string): Intake => ({ ok: false, objectiveId: id, error });
  if (!isObj(raw)) return fail("objective is not an object");
  if (typeof raw.objectiveId !== "string" || !/^[A-Za-z0-9._-]{1,64}$/.test(raw.objectiveId)) return fail("objectiveId missing or malformed");
  if (typeof raw.customerRef !== "string" || raw.customerRef.length === 0) return fail("customerRef missing");
  if (raw.currentApproach !== "family-baseline-strategy") return fail("currentApproach must be family-baseline-strategy");
  if (raw.currentCostBasis !== "measured-at-intake") return fail("currentCostBasis must be measured-at-intake (no declared or invented cost)");
  if (raw.desiredOutcome !== "lower-cost-same-output") return fail("desiredOutcome not supported");
  const c = raw.constraints;
  if (!isObj(c)) return fail("constraints missing");
  if (c.correctness !== "bit-exact") return fail("correctness constraint must be bit-exact");
  if (typeof c.maxCpuMs !== "number" || !(c.maxCpuMs > 0)) return fail("maxCpuMs must be positive");
  if (typeof c.preferredTarget !== "string" || !(SUBSTRATE_IDS as readonly string[]).includes(c.preferredTarget)) return fail("preferredTarget unknown");
  if (typeof c.hardwareCharacterization !== "boolean") return fail("hardwareCharacterization must be boolean");
  const e = checkRequest(raw.workload, 0);
  if (e) return fail(e);
  if (raw.injection !== undefined && raw.injection !== null && raw.injection !== "executor-crash") return fail("unknown injection");
  return {
    ok: true,
    objective: {
      objectiveId: raw.objectiveId, customerRef: raw.customerRef, workload: raw.workload as WorkloadRequest, currentApproach: "family-baseline-strategy", currentCostBasis: "measured-at-intake",
      constraints: { correctness: "bit-exact", maxCpuMs: c.maxCpuMs, preferredTarget: c.preferredTarget as SubstrateId, hardwareCharacterization: c.hardwareCharacterization },
      desiredOutcome: "lower-cost-same-output", injection: raw.injection === "executor-crash" ? "executor-crash" : null,
    },
  };
}
