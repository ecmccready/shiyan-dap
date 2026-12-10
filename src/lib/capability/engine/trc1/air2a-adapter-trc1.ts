/**
 * ACVR-1 adapter onto AIR-2A's cross-environment transfer mechanism (imported READ-ONLY; no AIR-2A or AIR-2 file is
 * changed). Reused unchanged: the environment identity (EnvKey) and its equality rule (same environment -> REUSE,
 * different environment -> TRANSFER), the two declared CPU backends (Environment A: whole 8-CPU machine; Environment B:
 * taskset -c 0-3), their price schedules, their fingerprints and their refusal to measure outside the declared CPU mask.
 * AIR-2A's capacity calibration K re-prices a source cost by price_B(held)/price_A(held) for the SAME absolute worker
 * count; every TRC-1 arm is single-threaded (held = 1 in both environments), so K is the identity on every TRC-1
 * decision (the ratio is one constant for all choices and cannot change an argmin). Stated, not hidden.
 */
import { BACKEND_A_AIR2A, BACKEND_B_AIR2A, assertEnvironmentAIR2A, envFingerprintAIR2A, type BackendAIR2A } from "../improvement-runtime/backend-air2a";
import { envKeyEqualAIR2A, type EnvKeyAIR2A } from "../improvement-runtime/transfer-air2a";
import { ENV_B_TASKSET_AIR2A } from "../improvement-runtime/protocol-air2a";

export type EnvTRC1 = EnvKeyAIR2A;
const envMemo = new WeakMap<EnvTRC1, WeakMap<EnvTRC1, boolean>>();
/** AIR-2A's environment equality, unchanged, memoized per pair of environment objects. */
export function envEqualTRC1(a: EnvTRC1, b: EnvTRC1): boolean {
  let m = envMemo.get(a);
  if (!m) { m = new WeakMap(); envMemo.set(a, m); }
  let r = m.get(b);
  if (r === undefined) { r = envKeyEqualAIR2A(a, b); m.set(b, r); }
  return r;
}
export const BACKEND_A_TRC1: BackendAIR2A = BACKEND_A_AIR2A;
export const BACKEND_B_TRC1: BackendAIR2A = BACKEND_B_AIR2A;
export const ENV_B_TASKSET_TRC1 = ENV_B_TASKSET_AIR2A;
export const backendOfTRC1 = (env: "A" | "B") => (env === "A" ? BACKEND_A_TRC1 : BACKEND_B_TRC1);
/** Single-threaded price (held = 1) of a backend: cost units per second of wall-clock. */
export const priceTRC1 = (b: BackendAIR2A) => b.price(1);
/** AIR-2A's K for a single-threaded strategy (held 1 on both sides): a constant ratio. */
export const capacityCalibrationTRC1 = (source: BackendAIR2A, target: BackendAIR2A) => target.price(1) / source.price(1);

export function envOfProcessTRC1(b: BackendAIR2A): { env: EnvTRC1; fingerprint: { sha256: string; fields: Record<string, unknown> }; asserted: { cpusAllowedList: string; availableParallelism: number } } {
  const asserted = assertEnvironmentAIR2A(b);
  const fingerprint = envFingerprintAIR2A(b);
  return { env: { machineSha256: fingerprint.fields.machineSha256 as string, backend: b.id, cpus: b.cpus, cpusAllowedList: fingerprint.fields.cpusAllowedList as string }, fingerprint, asserted };
}
