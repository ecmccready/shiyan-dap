/**
 * TRC-1 + ACVR-2 — W1 / W3 stopping policy: the reusable stopping-depth decision. A policy body carries the learned tau
 * (chosen by TRC-1's unchanged learnTauTRC1 over M1's induced sweep), the tau grid, the workload contract id, the
 * development depths, a digest of the measured sweep it was learned from, and the measured cost model frozen for
 * decisions. Validity is checked before every use; invalidation reasons are explicit.
 */
import { sha256Text, stableJson } from "@/lib/capability/engine/hash";
import type { CostModelACVR2, PolicyBodyACVR2 } from "@/engine/memory/policy-memory";

export function policyBodyACVR2(a: { version: number; supersedes: string | null; contractId: string; tauGrid: readonly number[]; tau: number; devDepths: readonly number[]; sweeps: unknown; costModel: CostModelACVR2; backend: string; machineSha256: string }): PolicyBodyACVR2 {
  return { kind: "stopping-policy", version: a.version, supersedes: a.supersedes, contractId: a.contractId, tauGrid: [...a.tauGrid], tau: a.tau, devDepths: [...a.devDepths], devSweepDigest: sha256Text(stableJson(a.sweeps)), costModel: a.costModel, createdIn: { backend: a.backend, machineSha256: a.machineSha256 } };
}

/** Reasons a policy may not be used for a workload (empty: valid). */
export function policyInvalidReasonsACVR2(b: PolicyBodyACVR2, contractId: string, tauGrid: readonly number[]): string[] {
  const r: string[] = [];
  if (b.kind !== "stopping-policy") r.push("not a stopping policy");
  if (b.contractId !== contractId) r.push("workload contract changed");
  if (stableJson(b.tauGrid) !== stableJson(tauGrid)) r.push("tau grid changed");
  if (!b.tauGrid.includes(b.tau)) r.push("tau outside its grid");
  const m = b.costModel;
  if (![m.leafComputeNs, m.tetComputeNs, m.admitNs, m.foldNs, m.reconstructNsPerToken, m.persistNsPerRecord].every((x) => Number.isFinite(x) && x > 0)) r.push("cost model not positive and finite");
  return r;
}
