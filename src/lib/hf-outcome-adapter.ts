/** Node-only bridge. Does not edit or import the Level 4 plant/controller. */
import type { HFMemory } from "@/core/hf-memory";
import type { NextActionProposal } from "@/core/interfaces";
import { recommendNextAction } from "@/core/roe-next-action";
import {
  openExperienceMemory, resolveExperienceBridge, type StorageNotConfigured,
} from "@/lib/enterprise-runtime/m639-vercel-durable-experience-bridge";
import { computeB, Self, type OutcomeTransition } from "@/lib/outcomes";

type OutcomeState = { self: ReturnType<typeof Self>; computed_b: ReturnType<typeof computeB> };
type NoStorageError = { ok?: undefined; status?: undefined; code?: undefined; backend?: undefined; error?: undefined };

export type OperationalState =
  | (OutcomeState & NoStorageError & { memory_source: "hf-memory"; proposal: NextActionProposal; memory_error?: undefined })
  | (OutcomeState & NoStorageError & { memory_source: "local-outcome-fallback"; proposal?: NextActionProposal; memory_error?: string })
  | (OutcomeState & StorageNotConfigured & { memory_source: "storage-not-configured"; proposal?: undefined; memory_error: string });

const localState = (outcomes: OutcomeTransition[]): OutcomeState => ({ self: Self(outcomes), computed_b: computeB(outcomes) });

function closedState(outcomes: OutcomeTransition[], closed: StorageNotConfigured): OperationalState {
  return { ...closed, ...localState(outcomes), memory_source: "storage-not-configured", memory_error: closed.code };
}

function unavailableState(outcomes: OutcomeTransition[], error: unknown): OperationalState {
  console.error("HF next-action retrieval failed; retaining local outcomes", error);
  return { ...localState(outcomes), memory_source: "local-outcome-fallback", memory_error: "HF memory unavailable" };
}

function stateFromMemory(outcomes: OutcomeTransition[], memory: HFMemory): OperationalState {
  const self = Self(outcomes);
  const computed_b = computeB(outcomes);
  try {
    // recommendNextAction itself retrieves via retrieveEligible and enforces v1.1 gates.
    const proposal = recommendNextAction(memory);
    if (!proposal.experience_id) return { self, computed_b, proposal, memory_source: "local-outcome-fallback" };
    console.log(`[HF outcomes] retrieved_for_next_action=${proposal.experience_id}; Self/computeB server adapter uses verified HF advice`);
    return {
      self: { ...self, z: proposal.action },
      computed_b: { ...computed_b, z: proposal.action, source: `${computed_b.source}; HF next-action advice ${proposal.experience_id}` },
      proposal, memory_source: "hf-memory",
    };
  } catch (error) {
    return unavailableState(outcomes, error);
  }
}

/**
 * Use HF evidence for next-action advice, not as fabricated settlement/outcome state.
 * Local outcome measurements, action gates and error bits remain authoritative.
 * Browser-only Self()/computeB() remain synchronous and unchanged.
 * Synchronous callers reach only local HFMemory; Neon-backed reads use readDurableOperationalState.
 */
export function readOperationalState(outcomes: OutcomeTransition[] = [], memory?: HFMemory): OperationalState {
  const bridge = resolveExperienceBridge(process.env, memory);
  if (!bridge.ok) return closedState(outcomes, bridge);
  if (bridge.backend === "neon") {
    return { ...localState(outcomes), memory_source: "local-outcome-fallback",
      memory_error: "Durable HF memory requires an asynchronous read" };
  }
  return stateFromMemory(outcomes, bridge.memory());
}

/** Operational state from the resolved store: Neon when configured, local HFMemory off Vercel, 503 when unconfigured. */
export async function readDurableOperationalState(outcomes: OutcomeTransition[] = [], memory?: HFMemory): Promise<OperationalState> {
  let opened: Awaited<ReturnType<typeof openExperienceMemory>>;
  try {
    opened = await openExperienceMemory(process.env, memory);
  } catch (error) {
    return unavailableState(outcomes, error);
  }
  if (!opened.ok) return closedState(outcomes, opened);
  return stateFromMemory(outcomes, opened.memory);
}

export function SelfFromHF(outcomes: OutcomeTransition[] = [], memory?: HFMemory) {
  return readOperationalState(outcomes, memory).self;
}

export function computeBFromHF(outcomes: OutcomeTransition[] = [], memory?: HFMemory) {
  return readOperationalState(outcomes, memory).computed_b;
}
