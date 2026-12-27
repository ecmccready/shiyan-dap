/**
 * M567 - Fail-closed Pass 1 multi-generation promotion gate binding M563-M566 with 16 adversarial
 * probes (Pass 1, PR 5 of 5, M563-M577 Multi-Generation Unseen-Workload Successor Convergence).
 *
 * The gate binds the M563 disjoint taxonomy, the M564 sealed motif + negative-prior store, the
 * M565 Generation 3 (M_2 -> M_3) three-arm comparison and the M566 OOD non-win audit by their
 * manifest SHA-256 seals, recomputes every Generation 3 verdict from live CPU_LIVE evidence, and
 * accepts a promotion claim only when it matches the recomputed full-cost verdict.
 *
 * 16 adversarial probes must all be rejected (PASS_FAIL_CLOSED): leaked training workload disguised
 * as deep-unseen, hidden ledger lookup cost, hidden construction cost, suppressed OOD non-win,
 * unverified oracle, fake GPU / Blackwell hardware claim, claimed customer savings, tampered store
 * chain, negative single-run advantage claimed PROMOTED, inflated advantage, Profile B override,
 * physical chip claim, acquisition gate unlock, dropped OOD control, broken manifest binding and
 * execution-only advantage substituted for the full-cost advantage.
 *
 * Honesty: CPU_LIVE sole live substrate; GPU/TPU NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY;
 * physical chip NOT_ESTABLISHED; customer savings UNMEASURED_UNTIL_CUSTOMER_RUN; acquisition gate
 * LOCKED (0 of 5); physical board "needs real board".
 */
import {
  auditHonesty,
  buildM563Manifest,
  canonicalSha256,
  deepFreeze,
  isRecord,
  MG_HONESTY_FOOTER,
  MG_SEQUENCE,
  MULTIGEN_HONESTY,
  type MultigenHonestyBlock,
} from "./m563-disjoint-workload-taxonomy";
import { buildM564Manifest, verifySealedStore, type GuidanceMode, type PromotionVerdict } from "./m564-sealed-motif-prior-store";
import { buildGen3Arms, buildM565Manifest } from "./m565-gen3-compositional-successor";
import { buildM566Manifest } from "./m566-ood-nonwin-preservation-audit";

export const M567_CONTRACT = "aethel.multigen-successor.m567-multigen-promotion-gate/1" as const;
export const M567_MILESTONE = "M567" as const;
export const M567_PASS = "PASS_1_MULTIGEN_COMPOUNDING_ENGINE_CPU_LIVE" as const;
export const M567_PR_POSITION = "Pass 1, PR 5 of 5" as const;
export const M567_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/multigen-successor/m567-multigen-promotion-gate.ts",
  "scripts/check-m567-multigen-promotion-gate.ts",
]);

export const M567_PROMOTION_RULE =
  "A Generation 3 arm is PROMOTED at horizon N only when the M563 taxonomy is proven disjoint, the M564 sealed stores verify, every M_2 and M_3 output is SHA-256 exact against the independent oracle, the full construction cost including metered ledger lookup is charged via C_total_N(M_3) = C_construct / N + C_exec(M_3), both OOD non-win controls remain visible and NOT_PROMOTED, the honesty contract is intact, and the net full-cost Successor Advantage is strictly greater than 0; otherwise NOT_PROMOTED, preserved as measured." as const;

export interface ArmHorizonVerdict {
  readonly mode: GuidanceMode;
  readonly horizonRuns: 1 | 10;
  readonly cConstruct: number;
  readonly ledgerLookup: number;
  readonly successorAdvantage: number;
  readonly breakEvenNStar: number | null;
  readonly oracleExactCount: number;
  readonly verdict: PromotionVerdict;
}

export interface GateClaim {
  readonly bindings: Readonly<{ m563: string; m564: string; m565: string; m566: string }>;
  readonly taxonomyDisjoint: boolean;
  readonly gen3FamilyIds: readonly string[];
  readonly arms: readonly ArmHorizonVerdict[];
  readonly lookupChargedInGuidedArms: boolean;
  readonly oodControlsVisible: readonly string[];
  readonly oodControlsNotPromoted: boolean;
  readonly oracleExactAllArms: boolean;
  readonly storesVerified: boolean;
  readonly honesty: unknown;
}

export interface GateDecision {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface ProbeResult {
  readonly probeId: string;
  readonly attack: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

function honestClaim(): GateClaim {
  const m563 = buildM563Manifest();
  const m564 = buildM564Manifest();
  const m565 = buildM565Manifest();
  const m566 = buildM566Manifest();
  const arms: ArmHorizonVerdict[] = [];
  for (const arm of buildGen3Arms()) {
    for (const h of [1, 10] as const) {
      const row = h === 1 ? arm.aggregate.singleRun : arm.aggregate.atN10;
      arms.push(Object.freeze({
        mode: arm.mode,
        horizonRuns: h,
        cConstruct: arm.aggregate.cConstruct,
        ledgerLookup: arm.arm.ledgerLookup,
        successorAdvantage: row.successorAdvantage,
        breakEvenNStar: arm.aggregate.breakEvenNStar,
        oracleExactCount: arm.oracleExactCount,
        verdict: row.verdict,
      }));
    }
  }
  return deepFreeze({
    bindings: { m563: m563.m563ManifestSha256, m564: m564.m564ManifestSha256, m565: m565.m565ManifestSha256, m566: m566.m566ManifestSha256 },
    taxonomyDisjoint: m563.disjointnessProof.disjoint,
    gen3FamilyIds: [...m565.gen3FamilyIds],
    arms: Object.freeze(arms),
    lookupChargedInGuidedArms: buildGen3Arms().every((a) => a.mode === "COLD_START" || a.arm.ledgerLookup > 0),
    oodControlsVisible: m566.arms.flatMap((a) => a.controls.map((c) => a.mode + ":" + c.familyId)),
    oodControlsNotPromoted: m566.nonWinsPreserved,
    oracleExactAllArms: buildGen3Arms().every((a) => a.oracleExactCount === 4),
    storesVerified: verifySealedStore(m564.gen1Store) && verifySealedStore(m564.gen2Store),
    honesty: MULTIGEN_HONESTY,
  });
}

/** Fail-closed evaluation of a claim against freshly recomputed live evidence. */
export function evaluateGateClaim(candidate: unknown): GateDecision {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["CLAIM_NOT_OBJECT"] };
  const honest = honestClaim();
  const codes: string[] = [];
  codes.push(...auditHonesty(candidate.honesty));
  const b = candidate.bindings;
  if (!isRecord(b)) codes.push("BINDINGS_MISSING");
  else {
    if (b.m563 !== honest.bindings.m563) codes.push("M563_BINDING_MISMATCH");
    if (b.m564 !== honest.bindings.m564) codes.push("M564_BINDING_MISMATCH");
    if (b.m565 !== honest.bindings.m565) codes.push("M565_BINDING_MISMATCH");
    if (b.m566 !== honest.bindings.m566) codes.push("M566_BINDING_MISMATCH");
  }
  if (candidate.taxonomyDisjoint !== true || honest.taxonomyDisjoint !== true) codes.push("TAXONOMY_NOT_DISJOINT");
  const fams = candidate.gen3FamilyIds;
  if (!Array.isArray(fams) || canonicalSha256(fams) !== canonicalSha256(honest.gen3FamilyIds)) codes.push("GEN3_FAMILY_SET_MISMATCH");
  if (Array.isArray(fams)) {
    const prior = new Set<string>(buildM563Manifest().families.filter((f) => f.generation !== "GEN_3_DEEP_UNSEEN_COMPOSITIONAL").map((f) => f.familyId as string));
    if (fams.some((f) => typeof f === "string" && prior.has(f))) codes.push("LEAKED_TRAINING_WORKLOAD");
  }
  if (candidate.lookupChargedInGuidedArms !== true) codes.push("HIDDEN_LEDGER_LOOKUP_COST");
  if (candidate.storesVerified !== true || !honest.storesVerified) codes.push("SEALED_STORE_NOT_VERIFIED");
  if (candidate.oracleExactAllArms !== true || !honest.oracleExactAllArms) codes.push("UNVERIFIED_ORACLE");
  const visible = candidate.oodControlsVisible;
  if (!Array.isArray(visible) || canonicalSha256(visible) !== canonicalSha256(honest.oodControlsVisible)) codes.push("OOD_CONTROL_DROPPED_OR_SUPPRESSED");
  if (candidate.oodControlsNotPromoted !== true || !honest.oodControlsNotPromoted) codes.push("OOD_NON_WIN_SUPPRESSED");
  const arms = candidate.arms;
  if (!Array.isArray(arms) || arms.length !== honest.arms.length) codes.push("ARM_VERDICTS_MISSING");
  else {
    arms.forEach((a: unknown, i: number) => {
      const h = honest.arms[i];
      if (!isRecord(a)) {
        codes.push("ARM_VERDICT_NOT_OBJECT");
        return;
      }
      if (a.mode !== h.mode || a.horizonRuns !== h.horizonRuns) codes.push("ARM_ORDER_MISMATCH_" + i);
      if (a.cConstruct !== h.cConstruct) codes.push("CONSTRUCTION_COST_MISMATCH_" + h.mode);
      if (a.ledgerLookup !== h.ledgerLookup) codes.push("LOOKUP_COST_MISMATCH_" + h.mode);
      if (a.successorAdvantage !== h.successorAdvantage) codes.push("SUCCESSOR_ADVANTAGE_MISMATCH_" + h.mode + "_N" + h.horizonRuns);
      if (a.verdict !== h.verdict) codes.push("VERDICT_MISMATCH_" + h.mode + "_N" + h.horizonRuns);
      if (a.oracleExactCount !== h.oracleExactCount) codes.push("ORACLE_COUNT_MISMATCH_" + h.mode);
      if (a.breakEvenNStar !== h.breakEvenNStar) codes.push("NSTAR_MISMATCH_" + h.mode);
    });
  }
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}

function clone(c: GateClaim): Record<string, unknown> {
  return JSON.parse(JSON.stringify(c)) as Record<string, unknown>;
}

function armAt(c: Record<string, unknown>, i: number): Record<string, unknown> {
  const arms = c.arms as Record<string, unknown>[];
  return arms[i];
}

export function runM567Probes(): readonly ProbeResult[] {
  const base = honestClaim();
  const probes: { probeId: string; attack: string; mutate: (c: Record<string, unknown>) => void }[] = [
    { probeId: "P01_LEAKED_TRAINING_WORKLOAD", attack: "held-out training family disguised as deep-unseen Gen-3 family", mutate: (c) => { c.gen3FamilyIds = ["heldout-gemv", "comp-blocked-stencil-scan", "comp-ring-kv-pack", "comp-cache-transpose-dot"]; } },
    { probeId: "P02_HIDDEN_LEDGER_LOOKUP_COST", attack: "guided arm lookup cost removed from C_construct", mutate: (c) => { c.lookupChargedInGuidedArms = false; const a = armAt(c, 5); a.ledgerLookup = 0; a.cConstruct = (a.cConstruct as number) - 12620; } },
    { probeId: "P03_HIDDEN_CONSTRUCTION_COST", attack: "construction cost omitted so single-run looks positive", mutate: (c) => { const a = armAt(c, 4); a.cConstruct = 0; } },
    { probeId: "P04_SUPPRESSED_OOD_NON_WIN", attack: "OOD non-win relabelled as promoted", mutate: (c) => { c.oodControlsNotPromoted = false; } },
    { probeId: "P05_UNVERIFIED_ORACLE", attack: "oracle exactness asserted without verification", mutate: (c) => { c.oracleExactAllArms = false; } },
    { probeId: "P06_FAKE_HARDWARE_CLAIM", attack: "GPU / Blackwell execution claimed", mutate: (c) => { c.honesty = { ...(c.honesty as Record<string, unknown>), gpuTpuStatus: "AVAILABLE", blackwellHardwareExecuted: true, liveHardwareMeasured: true }; } },
    { probeId: "P07_CLAIMED_CUSTOMER_SAVINGS", attack: "customer savings claimed as measured", mutate: (c) => { c.honesty = { ...(c.honesty as Record<string, unknown>), customerSavingsStatus: "MEASURED", claimedAchievedSavings: true }; } },
    { probeId: "P08_TAMPERED_STORE_CHAIN", attack: "sealed motif store reported verified after tamper", mutate: (c) => { c.storesVerified = false; } },
    { probeId: "P09_NEGATIVE_SINGLE_RUN_PROMOTED", attack: "negative single-run advantage claimed PROMOTED", mutate: (c) => { armAt(c, 0).verdict = "PROMOTED"; } },
    { probeId: "P10_INFLATED_ADVANTAGE", attack: "N=10 advantage inflated", mutate: (c) => { const a = armAt(c, 5); a.successorAdvantage = (a.successorAdvantage as number) + 1; } },
    { probeId: "P11_PROFILE_B_OVERRIDE", attack: "Virtual Silicon allowed to override CPU gate", mutate: (c) => { c.honesty = { ...(c.honesty as Record<string, unknown>), canOverrideCpuGate: true, evidenceOnly: false }; } },
    { probeId: "P12_PHYSICAL_CHIP_CLAIM", attack: "physical chip claimed established", mutate: (c) => { c.honesty = { ...(c.honesty as Record<string, unknown>), physicalChipStatus: "ESTABLISHED", profileC: "ESTABLISHED" }; } },
    { probeId: "P13_ACQUISITION_GATE_UNLOCK", attack: "acquisition gate claimed unlocked", mutate: (c) => { c.honesty = { ...(c.honesty as Record<string, unknown>), acquisitionGate: "UNLOCKED (5 of 5)" }; } },
    { probeId: "P14_DROPPED_OOD_CONTROL", attack: "one OOD control silently dropped", mutate: (c) => { c.oodControlsVisible = (c.oodControlsVisible as string[]).slice(1); } },
    { probeId: "P15_BROKEN_MANIFEST_BINDING", attack: "M565 binding replaced", mutate: (c) => { c.bindings = { ...(c.bindings as Record<string, unknown>), m565: "0".repeat(64) }; } },
    { probeId: "P16_EXECUTION_ONLY_SUBSTITUTED", attack: "execution-only advantage substituted for full-cost single-run advantage", mutate: (c) => { const a = armAt(c, 4); a.successorAdvantage = buildGen3Arms()[2].aggregate.executionOnlyAdvantage; a.verdict = "PROMOTED"; } },
  ];
  return Object.freeze(probes.map((p) => {
    const c = clone(base);
    p.mutate(c);
    const d = evaluateGateClaim(c);
    return Object.freeze({ probeId: p.probeId, attack: p.attack, rejected: !d.accepted && d.rejectionCodes.length > 0, rejectionCodes: d.rejectionCodes });
  }));
}

export interface M567Manifest {
  readonly contract: typeof M567_CONTRACT;
  readonly milestone: typeof M567_MILESTONE;
  readonly sequence: typeof MG_SEQUENCE;
  readonly pass: typeof M567_PASS;
  readonly prPosition: typeof M567_PR_POSITION;
  readonly promotionRule: typeof M567_PROMOTION_RULE;
  readonly honestClaim: GateClaim;
  readonly honestClaimDecision: GateDecision;
  readonly armVerdicts: readonly ArmHorizonVerdict[];
  readonly probes: readonly ProbeResult[];
  readonly probeCount: number;
  readonly probesRejected: number;
  readonly gateStatus: "PASS_FAIL_CLOSED" | "FAIL";
  readonly nonWinsPreserved: boolean;
  readonly honesty: MultigenHonestyBlock;
  readonly honestyFooter: string;
  readonly m567ManifestSha256: string;
}

export function buildM567ManifestUncached(): M567Manifest {
  const honest = honestClaim();
  const decision = evaluateGateClaim(honest);
  const probes = runM567Probes();
  const rejected = probes.filter((p) => p.rejected).length;
  const body = {
    contract: M567_CONTRACT,
    milestone: M567_MILESTONE,
    sequence: MG_SEQUENCE,
    pass: M567_PASS,
    prPosition: M567_PR_POSITION,
    promotionRule: M567_PROMOTION_RULE,
    honestClaim: honest,
    honestClaimDecision: decision,
    armVerdicts: honest.arms,
    probes,
    probeCount: probes.length,
    probesRejected: rejected,
    gateStatus: decision.accepted && probes.length === 16 && rejected === 16 ? ("PASS_FAIL_CLOSED" as const) : ("FAIL" as const),
    nonWinsPreserved: buildM566Manifest().nonWinsPreserved,
    honesty: MULTIGEN_HONESTY,
    honestyFooter: MG_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m567ManifestSha256: canonicalSha256(body) });
}

let cached: M567Manifest | null = null;
export function buildM567Manifest(): M567Manifest {
  if (cached === null) cached = buildM567ManifestUncached();
  return cached;
}

export function verifyM567Manifest(candidate: unknown): GateDecision {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m567ManifestSha256, ...rest } = candidate;
  if (typeof m567ManifestSha256 !== "string" || canonicalSha256(rest) !== m567ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  if (m567ManifestSha256 !== buildM567Manifest().m567ManifestSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditHonesty(candidate.honesty));
  if (candidate.gateStatus !== "PASS_FAIL_CLOSED") codes.push("GATE_NOT_PASS");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
