/**
 * ACV-2 — compute portability. The common compute abstraction of Aethel Node v1.0 (six substrates, one interface) is reused
 * read-only from src/lib/aethel-v1/compute-abstraction; ACV-2 adds nothing that executes off the CPU. Truthful positions:
 *   cpu              LIVE: executes every workload on this machine; timings are measured wall-clock milliseconds here only.
 *   gpu              NOT_AVAILABLE: architecture target only; no device adapter; clean CPU fallback; 0 fabricated timings.
 *   tpu              NOT_AVAILABLE: architecture target only; no provider adapter; clean CPU fallback; 0 fabricated timings.
 *   virtual-silicon  SOFTWARE_SIMULATION_RESEARCH: deterministic 4x4 systolic software simulation on the CPU, compared bit for
 *                    bit with the CPU output; cycle counts are model counts and energy figures are proxies.
 *   4d-scp           STUB_ONLY: 4D-SCP STUB, not executed; power: needs real board; acquisition gate LOCKED (0 of 5).
 *   physical-chip    NOT_ESTABLISHED: no fabricated Aethel processor, no physical power savings, no production silicon claim.
 */
import { SUBSTRATES, SUBSTRATE_IDS, UnavailableAdapter, VS_MAX_SIZE, type DispatchRefusal, type SubstrateId } from "../aethel-v1/compute-abstraction";

export { SUBSTRATES, SUBSTRATE_IDS };
export type { SubstrateId };
export const VS_SIZE_LIMIT = VS_MAX_SIZE;

export const ACV2_SUBSTRATE_STATEMENTS: Readonly<Record<SubstrateId, string>> = {
  cpu: "CPU: LIVE and reproducible on this machine only; every ACV-2 timing is measured CPU wall-clock time on one shared VM.",
  gpu: "GPU: NOT_AVAILABLE. Architecture target only, no device adapter; requests return a null timing and fall back to the CPU. 0 fabricated timings.",
  tpu: "TPU: NOT_AVAILABLE. Architecture target only, no provider or device adapter; requests return a null timing and fall back to the CPU. 0 fabricated timings.",
  "virtual-silicon": "Virtual Silicon: SOFTWARE_SIMULATION_RESEARCH. Deterministic 4x4 systolic software simulation compared bit for bit with the CPU; cycle counts are model counts and energy figures are proxies; no synthesis was run.",
  "4d-scp": "4D-SCP: STUB_ONLY. 4D-SCP STUB, not executed; power: needs real board; acquisition gate LOCKED (0 of 5).",
  "physical-chip": "Physical chip: NOT_ESTABLISHED. No fabricated Aethel processor, no physical power savings and no production silicon result is claimed.",
};

/** Structured refusal of a substrate that cannot execute (null timing, explicit CPU fallback by the caller). */
export function refuseUnavailable(id: SubstrateId): DispatchRefusal {
  if (id === "cpu" || id === "virtual-silicon") throw new Error(`${id} is executable; no refusal`);
  const r = new UnavailableAdapter(id).dispatch();
  if (r.ok) throw new Error("unavailable adapter executed");
  return r;
}
