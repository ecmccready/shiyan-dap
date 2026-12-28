/**
 * M612 - Deterministic Pass-1 gate for recursive meta-learning L_2 -> L_3
 * (Post-L2 Material Z Frontiers, Pass 1, PR 5 of 5, stack tip).
 *
 * Recomputes M608-M611 and seals them into one gate digest l3GateSha256.
 * Verdict FRONTIER_L3_RECURSIVE_META_VERIFIED only if:
 *   - M608 accepts the honest baseline and rejects 12/12 overclaims,
 *   - M609 constructs L_3 by L_2 with 100% SHA-256 oracle exactness and preserves rejected candidates,
 *   - M610 reports N=1 NOT_PROMOTED, N=10 PROMOTED against the catalog-order L_2_baseline,
 *     with fail-closed rollback of both bad L_3 candidates,
 *   - M611 stops recursion honestly at L_4 and rejects 8/8 cheats.
 * The gate also records the honest M611 comparison of L_3 against the stronger chain L_2
 * (telemetry-frequency learner), which is NOT_PROMOTED at N=10.
 *
 * 10/10 tamper probes are rejected.
 */
import { FRONTIER_HONESTY_CONSTANTS, FRONTIER_HONESTY_FOOTER, isRecord, sha256Json } from "./m608-frontier-l3-contract";
import { buildM608ContractManifest } from "./m608-frontier-l3-contract";
import { constructL3FromL2 } from "./m609-l2-constructs-l3-constructor";
import { buildM610Manifest } from "./m610-l3-improves-l2-construction-process";
import { buildM611Manifest, l4StopHolds } from "./m611-l3-cost-conservation-and-recursion-bound";

export const M612_CONTRACT = "aethel.material-z-frontiers.m612-frontier-l3-gate/1" as const;
export const M612_MILESTONE = "M612" as const;
export const M612_PR_POSITION = "Pass 1, PR 5 of 5 (stack tip)" as const;
export const M612_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-frontiers/m612-frontier-l3-gate.ts",
  "scripts/check-m612-frontier-l3-gate.ts",
]);

export interface M612GateManifest {
  readonly contract: typeof M612_CONTRACT;
  readonly milestone: typeof M612_MILESTONE;
  readonly prPosition: typeof M612_PR_POSITION;
  readonly substrate: "CPU_LIVE";
  readonly m608ManifestSha256: string;
  readonly m609ManifestSha256: string;
  readonly m610ManifestSha256: string;
  readonly m611ManifestSha256: string;
  readonly overclaimRejected: string;
  readonly selectedMetaConstructorId: string;
  readonly cL3Construct: number;
  readonly heldOutCostReductionPct: number;
  readonly n1Verdict: string;
  readonly n1NetGainPct: number;
  readonly n10Verdict: string;
  readonly n10NetGainPct: number;
  readonly nStarL3: number | null;
  readonly rollbacksFailClosed: boolean;
  readonly recursionStopVerdict: string;
  readonly cheatRejected: string;
  readonly l3VsChainL2AtHorizon: string;
  readonly nStarL3VsChainL2: number | null;
  readonly verdict: "FRONTIER_L3_RECURSIVE_META_VERIFIED" | "FRONTIER_L3_RECURSIVE_META_NOT_VERIFIED";
  readonly honesty: typeof FRONTIER_HONESTY_CONSTANTS;
  readonly honestyFooter: string;
  readonly l3GateSha256: string;
}

export function buildM612GateManifest(): M612GateManifest {
  const m608 = buildM608ContractManifest();
  const m609 = constructL3FromL2().manifest;
  const m610 = buildM610Manifest();
  const m611 = buildM611Manifest();

  const ok =
    m608.baselineAccepted &&
    m608.overclaimProbesRejected === 12 &&
    m609.verdict === "L3_CONSTRUCTED_BY_L2" &&
    m609.selectedSourceOracleExactPct === 100 &&
    m609.rejectedCandidatesPreserved === m609.candidates.length - 1 &&
    m610.verdict === "L3_IMPROVES_L2_CONSTRUCTION_PROCESS" &&
    m610.n1.verdict === "NOT_PROMOTED" &&
    m610.n10.verdict === "PROMOTED" &&
    m610.rollbacksFailClosed &&
    m610.fromL3.oracleExactPct === 100 &&
    l4StopHolds(m611) &&
    m611.cheatProbesRejected === 8 &&
    m611.conservationAllStages;

  const body = {
    contract: M612_CONTRACT,
    milestone: M612_MILESTONE,
    prPosition: M612_PR_POSITION,
    substrate: "CPU_LIVE" as const,
    m608ManifestSha256: m608.m608ManifestSha256,
    m609ManifestSha256: m609.m609ManifestSha256,
    m610ManifestSha256: m610.m610ManifestSha256,
    m611ManifestSha256: m611.m611ManifestSha256,
    overclaimRejected: m608.overclaimProbesRejected + "/" + m608.overclaimProbesTotal,
    selectedMetaConstructorId: m609.selectedMetaConstructorId,
    cL3Construct: m609.cL3Construct,
    heldOutCostReductionPct: m610.heldOutCostReductionPct,
    n1Verdict: m610.n1.verdict,
    n1NetGainPct: m610.n1.netGainPct,
    n10Verdict: m610.n10.verdict,
    n10NetGainPct: m610.n10.netGainPct,
    nStarL3: m610.nStarL3,
    rollbacksFailClosed: m610.rollbacksFailClosed,
    recursionStopVerdict: m611.recursionStopVerdict,
    cheatRejected: m611.cheatProbesRejected + "/" + m611.cheatProbesTotal,
    l3VsChainL2AtHorizon: m611.l3VsChainL2AtHorizon,
    nStarL3VsChainL2: m611.nStarL3VsChainL2,
    verdict: (ok ? "FRONTIER_L3_RECURSIVE_META_VERIFIED" : "FRONTIER_L3_RECURSIVE_META_NOT_VERIFIED") as M612GateManifest["verdict"],
    honesty: FRONTIER_HONESTY_CONSTANTS,
    honestyFooter: FRONTIER_HONESTY_FOOTER,
  };
  return Object.freeze({ ...body, l3GateSha256: sha256Json(body) });
}

export function verifyM612GateManifest(candidate: unknown): { accepted: boolean; reasons: string[] } {
  if (!isRecord(candidate)) return { accepted: false, reasons: ["NOT_AN_OBJECT"] };
  const expected = buildM612GateManifest();
  const reasons: string[] = [];
  if (candidate.l3GateSha256 !== expected.l3GateSha256) reasons.push("GATE_SHA256_MISMATCH");
  if (candidate.verdict !== expected.verdict) reasons.push("VERDICT_MISMATCH");
  const { l3GateSha256, ...rest } = candidate;
  if (sha256Json(rest) !== l3GateSha256) reasons.push("BODY_HASH_MISMATCH");
  if (candidate.cL3Construct !== expected.cL3Construct) reasons.push("C_L3_CONSTRUCT_MISMATCH");
  return { accepted: reasons.length === 0, reasons };
}
