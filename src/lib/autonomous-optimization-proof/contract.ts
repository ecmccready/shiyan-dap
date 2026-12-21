/**
 * M180 - Autonomous Optimization Proof (aethel.autonomous-optimization-proof/1).
 *
 * Contract, truth boundaries, and hashing helpers for the end-to-end CPU_LIVE commercial proof:
 *   Workspace A selects a strategy (cold characterization on Run 1, persisted bounded experience on Run 2)
 *   -> Workbench B executes real CPU kernels for the five live customer families
 *   -> an independent reference verifier checks bit-exact output
 *   -> economics are measured as Verified useful outcomes / Total compute cost (CPU_LIVE, configured rate)
 *   -> verified knowledge is committed to a bounded, hash-chained experience ledger
 *   -> a customer-readable evidence bundle is emitted.
 *
 * Additive only: imports read-only from the M172 execution protocol kernels and independent oracles.
 */
import { createHash } from "node:crypto";

export const AUTONOMOUS_OPTIMIZATION_PROOF_CONTRACT = "aethel.autonomous-optimization-proof/1" as const;
export const EXPERIENCE_LEDGER_SCHEMA = "aethel.autonomous-optimization-experience-ledger/1" as const;
export const EVIDENCE_BUNDLE_SCHEMA = "aethel.autonomous-optimization-evidence/1" as const;

export const BOUNDARY_STRIP =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const TRUTH_BOUNDARIES = Object.freeze({
  liveCustomerExecutionSubstrate: "CPU_LIVE",
  gpuTpu: "NOT_AVAILABLE",
  virtualSilicon: "SIMULATION_ONLY",
  scp4d: "STUB_ONLY",
  physicalChip: "NOT_ESTABLISHED",
  physicalBoard: "needs real board",
  acquisitionGate: "LOCKED (0 of 5)",
});

export type CpuFamilyId = "int-matmul" | "int-gram" | "int-sort" | "modp-convolution" | "modp-poly-square";

export const PROOF_FAMILY_IDS: readonly CpuFamilyId[] = Object.freeze([
  "int-matmul",
  "int-gram",
  "int-sort",
  "modp-convolution",
  "modp-poly-square",
]);

/** Declared, configurable CPU rate used only to express measured CPU time as a cost. Not a price or savings claim. */
export const CONFIGURED_CPU_RATE = Object.freeze({
  rateId: "configured-cpu-rate/1",
  costUnitsPerCpuSecond: 1,
  note: "measured, at the configured rate; CPU_LIVE host CPU time only",
});

export const GENESIS_SHA256 = "0".repeat(64);

export type SelectionSource = "COLD_CHARACTERIZATION" | "PERSISTED_BOUNDED_EXPERIENCE";

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v === undefined ? null : v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function hashOf(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

export function sha256Int32(data: Int32Array): string {
  return createHash("sha256").update(Buffer.from(data.buffer, data.byteOffset, data.byteLength)).digest("hex");
}

export function round3(x: number): number {
  return Math.round(x * 1000) / 1000;
}

export function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const k of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[k]);
    }
  }
  return value;
}

export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
