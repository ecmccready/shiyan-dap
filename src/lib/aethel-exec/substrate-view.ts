/**
 * aethel.exec/1 — honest substrate table, derived from the Aethel Node v1.0 compute abstraction (read-only import; the
 * hash-pinned file is not modified). Labels are copied, never re-typed, so they cannot drift. Every timing is null:
 * the advisory executes nothing on any substrate.
 */
import { SUBSTRATES, SUBSTRATE_IDS, UnavailableAdapter, type SubstrateId } from "../aethel-v1/compute-abstraction";

export type SubstrateAvailability = "LIVE" | "SIMULATION_ONLY" | "NOT_AVAILABLE" | "STUB_ONLY" | "NOT_ESTABLISHED";

export type ExecSubstrateEntry = {
  readonly id: SubstrateId;
  readonly name: string;
  readonly status: string;
  readonly availability: SubstrateAvailability;
  readonly evidence_class: string;
  readonly executes_customer_workloads: boolean;
  readonly executed_in_this_advisory: false;
  readonly timing_ms: null;
  readonly boundary: string;
};

function availabilityOf(id: SubstrateId): SubstrateAvailability {
  if (id === "cpu") return "LIVE";
  if (id === "virtual-silicon") return "SIMULATION_ONLY";
  // gpu, tpu, 4d-scp, physical-chip: the refusal code comes from the v1.0 adapter itself.
  const r = new UnavailableAdapter(id).dispatch();
  return r.ok ? "LIVE" : (r.code as SubstrateAvailability);
}

export function substrateTable(): ExecSubstrateEntry[] {
  return SUBSTRATE_IDS.map((id) => {
    const d = SUBSTRATES[id];
    return {
      id,
      name: d.name,
      status: d.status,
      availability: availabilityOf(id),
      evidence_class: d.evidenceClass,
      executes_customer_workloads: id === "cpu",
      executed_in_this_advisory: false as const,
      timing_ms: null,
      boundary: d.boundary,
    };
  });
}
