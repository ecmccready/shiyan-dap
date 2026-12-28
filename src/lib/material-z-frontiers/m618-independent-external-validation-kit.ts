/**
 * M618 - Independent outside-evaluator real-world validation protocol kit.
 * Pass 3, PR 1 of 5 in the M608-M622 Post-L_2 Frontiers sequence.
 *
 * An outside evaluator supplies an external workload bundle:
 *   - a typed workload spec (family, kernel composition, shape, baseline strategy, input digest),
 *   - an independent SHA-256 oracle digest per workload (computed by the evaluator, not by us),
 *   - an evaluator-supplied economic unit-cost model (usdPerMillionOps).
 *
 * The kit validates the bundle fail-closed, then runs a blind CPU_LIVE comparison:
 *   - COLD arm: cold-start construction with no sealed memory,
 *   - AETHEL arm: construction guided by the sealed Material Z structural memory (S_2),
 *   with full C_construct accounting (incumbent, exploration, oracle checks, synthesis, and
 *   metered sealed-memory lookup). Both arms are re-executed and checked against the
 *   evaluator-supplied oracle digest. The kit emits a deterministic receipt
 *   (externalValidationReceiptSha256) that the evaluator can recompute independently.
 *
 * Evidence separation: bundles built from this repository's deterministic suites are
 * INTERNAL_REFERENCE_BENCHMARK. A bundle declared EXTERNAL_EVALUATOR_SUPPLIED is recorded as such,
 * but customer savings stay UNMEASURED_UNTIL_CUSTOMER_RUN: this kit is a protocol, not a customer
 * result, and it never marks real-world external validation as completed.
 *
 * Self-contained against origin/main (b2604d14). Imports no Pass 1 (M608-M612) or Pass 2
 * (M613-M617) module.
 */

import {
  ALL_FAMILY_IDS,
  canonicalSha256,
  deepFreeze,
  executeStrategy,
  familySpec,
  generateFamilyWorkload,
  independentOracle,
  isRecord,
  sha256Float64,
  SHA256_RE,
  type FamilyId,
} from "@/lib/multigen-successor/m563-disjoint-workload-taxonomy";
import {
  aggregateAdvantage,
  constructFamily,
  evaluateFamilyAdvantage,
  type FamilyAdvantageRecord,
  type GuidanceMode,
} from "@/lib/multigen-successor/m564-sealed-motif-prior-store";
import { runStructuralMemory } from "@/lib/material-z/m583-structural-memory-work-hardening";

export const M618_CONTRACT = "aethel.material-z-frontiers.m618-independent-external-validation-kit/1" as const;
export const M618_BUNDLE_CONTRACT = "aethel.material-z-frontiers.external-workload-bundle/1" as const;
export const M618_MILESTONE = "M618" as const;
export const FRONTIERS_SEQUENCE = "M608-M622 Post-L_2 Frontiers" as const;
export const M618_PR_POSITION = "Pass 3, PR 1 of 5" as const;
export const M618_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-frontiers/m618-independent-external-validation-kit.ts",
  "scripts/check-m618-independent-external-validation-kit.ts",
]);

export const FRONTIERS_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export type BundleOrigin = "INTERNAL_REFERENCE_BENCHMARK" | "EXTERNAL_EVALUATOR_SUPPLIED";
export type EvidenceClass =
  | "INTERNAL_REFERENCE_BENCHMARK"
  | "EXTERNAL_EVALUATOR_SUPPLIED_PENDING_INDEPENDENT_ATTESTATION";

export interface ExternalWorkloadSpec {
  readonly workloadId: string;
  readonly familyId: FamilyId;
  readonly kernelComposition: readonly string[];
  readonly shape: string;
  readonly baselineStrategy: string;
  readonly inputSha256: string;
  /** Independent SHA-256 oracle digest supplied by the outside evaluator. */
  readonly independentOracleDigestSha256: string;
}

export interface EconomicUnitCostModel {
  readonly modelId: string;
  readonly currency: "USD";
  readonly usdPerMillionOps: number;
  readonly suppliedBy: string;
}

export interface ExternalWorkloadBundle {
  readonly contract: typeof M618_BUNDLE_CONTRACT;
  readonly bundleId: string;
  readonly evaluatorId: string;
  readonly origin: BundleOrigin;
  readonly workloads: readonly ExternalWorkloadSpec[];
  readonly economicUnitCostModel: EconomicUnitCostModel;
  readonly bundleSha256: string;
}

export interface BundleValidation {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

const FAMILY_SET = new Set<string>(ALL_FAMILY_IDS);

function isFamilyId(v: unknown): v is FamilyId {
  return typeof v === "string" && FAMILY_SET.has(v);
}

function sameList(a: readonly string[], b: unknown): boolean {
  return Array.isArray(b) && a.length === b.length && a.every((x, i) => b[i] === x);
}

/** Builds a bundle the way an outside evaluator would: typed spec plus its own oracle digest. */
export function buildEvaluatorBundle(
  bundleId: string,
  evaluatorId: string,
  origin: BundleOrigin,
  familyIds: readonly FamilyId[],
  usdPerMillionOps: number,
): ExternalWorkloadBundle {
  const workloads = familyIds.map((familyId) => {
    const spec = familySpec(familyId);
    const w = generateFamilyWorkload(familyId);
    return Object.freeze({
      workloadId: bundleId + ":" + familyId,
      familyId,
      kernelComposition: Object.freeze([...spec.kernelComposition]),
      shape: spec.shape,
      baselineStrategy: spec.baselineStrategy,
      inputSha256: w.inputSha256,
      independentOracleDigestSha256: independentOracle(w).oracleSha256,
    });
  });
  const body = {
    contract: M618_BUNDLE_CONTRACT,
    bundleId,
    evaluatorId,
    origin,
    workloads,
    economicUnitCostModel: Object.freeze({
      modelId: evaluatorId + "-unit-cost-model",
      currency: "USD" as const,
      usdPerMillionOps,
      suppliedBy: evaluatorId,
    }),
  };
  return deepFreeze({ ...body, bundleSha256: canonicalSha256(body) });
}

/** Fail-closed bundle validation. Unknown families, spec drift, and bad digests are rejected. */
export function validateExternalBundle(candidate: unknown): BundleValidation {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_BUNDLE_NOT_OBJECT"] };
  if (candidate.contract !== M618_BUNDLE_CONTRACT) codes.push("REJECTED_BUNDLE_CONTRACT");
  if (typeof candidate.bundleId !== "string" || candidate.bundleId.length === 0) codes.push("REJECTED_BUNDLE_ID");
  if (typeof candidate.evaluatorId !== "string" || candidate.evaluatorId.length === 0) codes.push("REJECTED_EVALUATOR_ID");
  if (candidate.origin !== "INTERNAL_REFERENCE_BENCHMARK" && candidate.origin !== "EXTERNAL_EVALUATOR_SUPPLIED") {
    codes.push("REJECTED_BUNDLE_ORIGIN");
  }
  const model = candidate.economicUnitCostModel;
  if (
    !isRecord(model) ||
    model.currency !== "USD" ||
    typeof model.usdPerMillionOps !== "number" ||
    !Number.isFinite(model.usdPerMillionOps) ||
    model.usdPerMillionOps <= 0 ||
    typeof model.suppliedBy !== "string"
  ) {
    codes.push("REJECTED_ECONOMIC_UNIT_COST_MODEL");
  }
  const workloads = candidate.workloads;
  if (!Array.isArray(workloads) || workloads.length === 0) {
    codes.push("REJECTED_WORKLOADS_EMPTY");
  } else {
    const seen = new Set<string>();
    for (const item of workloads) {
      if (!isRecord(item) || !isFamilyId(item.familyId)) {
        codes.push("REJECTED_UNKNOWN_WORKLOAD_FAMILY");
        continue;
      }
      if (seen.has(item.familyId)) codes.push("REJECTED_DUPLICATE_WORKLOAD");
      seen.add(item.familyId);
      const spec = familySpec(item.familyId);
      const w = generateFamilyWorkload(item.familyId);
      if (
        !sameList(spec.kernelComposition, item.kernelComposition) ||
        item.shape !== spec.shape ||
        item.baselineStrategy !== spec.baselineStrategy ||
        item.inputSha256 !== w.inputSha256
      ) {
        codes.push("REJECTED_TYPED_SPEC_MISMATCH");
      }
      if (typeof item.independentOracleDigestSha256 !== "string" || !SHA256_RE.test(item.independentOracleDigestSha256)) {
        codes.push("REJECTED_ORACLE_DIGEST_FORMAT");
      } else if (item.independentOracleDigestSha256 !== independentOracle(w).oracleSha256) {
        codes.push("REJECTED_ORACLE_DIGEST_MISMATCH");
      }
    }
  }
  const { bundleSha256, ...rest } = candidate;
  if (typeof bundleSha256 !== "string" || bundleSha256 !== canonicalSha256(rest)) codes.push("REJECTED_BUNDLE_DIGEST");
  const unique = [...new Set(codes)];
  return { accepted: unique.length === 0, rejectionCodes: Object.freeze(unique) };
}

export interface ArmEconomics {
  readonly arm: "COLD_START" | "AETHEL_NODE_SEALED_MEMORY";
  readonly guidance: GuidanceMode;
  readonly memorySnapshot: "NONE" | "S_2_AFTER_GEN_2";
  readonly cConstruct: number;
  readonly cExecBaseline: number;
  readonly cExecSelected: number;
  readonly oracleExactCount: number;
  readonly allOracleExactAgainstEvaluatorDigest: boolean;
  readonly breakEvenNStar: number | null;
  readonly n1FullCostAdvantage: number;
  readonly n1Verdict: "PROMOTED" | "NOT_PROMOTED";
  readonly n10FullCostAdvantage: number;
  readonly n10Verdict: "PROMOTED" | "NOT_PROMOTED";
  readonly n1FullCostUnits: number;
  readonly n10FullCostUnits: number;
  readonly n1FullCostUsd: number;
  readonly n10FullCostUsd: number;
}

export interface WorkloadComparisonRow {
  readonly workloadId: string;
  readonly familyId: FamilyId;
  readonly evaluatorOracleDigestSha256: string;
  readonly coldSelectedStrategy: string;
  readonly aethelSelectedStrategy: string;
  readonly coldOutputSha256: string;
  readonly aethelOutputSha256: string;
  readonly coldMatchesEvaluatorOracle: boolean;
  readonly aethelMatchesEvaluatorOracle: boolean;
  readonly coldCConstruct: number;
  readonly aethelCConstruct: number;
  readonly baselineRetainedByAethel: boolean;
}

export interface ExternalValidationReceipt {
  readonly contract: typeof M618_CONTRACT;
  readonly milestone: typeof M618_MILESTONE;
  readonly protocol: "INDEPENDENT_OUTSIDE_EVALUATOR_BLIND_CPU_LIVE_COMPARISON";
  readonly bundleId: string;
  readonly evaluatorId: string;
  readonly bundleSha256: string;
  readonly declaredOrigin: BundleOrigin;
  readonly evidenceClass: EvidenceClass;
  readonly substrate: "CPU_LIVE";
  readonly blindComparison: true;
  readonly constructionCostIncluded: true;
  readonly sealedMemoryLookupCharged: true;
  readonly economicUnitCostModel: EconomicUnitCostModel;
  readonly economicOutcomeBasis: "PROTOCOL_PROJECTION_FROM_EVALUATOR_UNIT_COST_MODEL_NOT_CUSTOMER_BILLING";
  readonly rows: readonly WorkloadComparisonRow[];
  readonly coldArm: ArmEconomics;
  readonly aethelArm: ArmEconomics;
  readonly constructReductionAethelVsCold: number;
  readonly n1EconomicDeltaUsd: number;
  readonly n10EconomicDeltaUsd: number;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly externalRealWorldValidationStatus: "PROTOCOL_READY_AWAITING_INDEPENDENT_EXTERNAL_RUN";
  readonly billingWritesEnabled: false;
  readonly sealedAcv2Preserved: true;
  readonly honestyFooter: typeof FRONTIERS_HONESTY_FOOTER;
  readonly externalValidationReceiptSha256: string;
}

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}
function roundMoney(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

function armEconomics(
  arm: ArmEconomics["arm"],
  guidance: GuidanceMode,
  memorySnapshot: ArmEconomics["memorySnapshot"],
  rows: readonly FamilyAdvantageRecord[],
  usdPerMillionOps: number,
): ArmEconomics {
  const agg = aggregateAdvantage(rows);
  const n1Units = agg.cConstruct + agg.cExecSuccessor;
  const n10Units = agg.cConstruct + 10 * agg.cExecSuccessor;
  return Object.freeze({
    arm,
    guidance,
    memorySnapshot,
    cConstruct: agg.cConstruct,
    cExecBaseline: agg.cExecBaseline,
    cExecSelected: agg.cExecSuccessor,
    oracleExactCount: agg.oracleExactCount,
    allOracleExactAgainstEvaluatorDigest: agg.oracleExactCount === rows.length,
    breakEvenNStar: agg.breakEvenNStar,
    n1FullCostAdvantage: agg.singleRun.successorAdvantage,
    n1Verdict: agg.singleRun.verdict,
    n10FullCostAdvantage: agg.atN10.successorAdvantage,
    n10Verdict: agg.atN10.verdict,
    n1FullCostUnits: n1Units,
    n10FullCostUnits: n10Units,
    n1FullCostUsd: roundMoney((n1Units * usdPerMillionOps) / 1e6),
    n10FullCostUsd: roundMoney((n10Units * usdPerMillionOps) / 1e6),
  });
}

export type ReceiptOutcome =
  | { readonly ok: true; readonly receipt: ExternalValidationReceipt }
  | { readonly ok: false; readonly rejectionCodes: readonly string[] };

/**
 * Runs the blind comparison live on CPU_LIVE and seals a deterministic receipt.
 * Invalid bundles fail closed and produce no receipt.
 */
export function runExternalValidation(bundle: unknown): ReceiptOutcome {
  const validation = validateExternalBundle(bundle);
  if (!validation.accepted || !isRecord(bundle)) return { ok: false, rejectionCodes: validation.rejectionCodes };
  const typed = bundle as unknown as ExternalWorkloadBundle;
  const run = runStructuralMemory();
  const s2 = run.snapshots.find((s) => s.snapshotId === "S_2_AFTER_GEN_2");
  if (s2 === undefined || !s2.sealedStoreVerified) {
    return { ok: false, rejectionCodes: ["REJECTED_SEALED_MEMORY_UNVERIFIED"] };
  }

  const coldRecords: FamilyAdvantageRecord[] = [];
  const aethelRecords: FamilyAdvantageRecord[] = [];
  const rows: WorkloadComparisonRow[] = [];
  for (const spec of typed.workloads) {
    const cold = constructFamily(spec.familyId, "COLD_START", null);
    const guided = constructFamily(spec.familyId, "GEN2_GUIDED", s2.store);
    const coldAdv = evaluateFamilyAdvantage(cold);
    const guidedAdv = evaluateFamilyAdvantage(guided);
    coldRecords.push(coldAdv);
    aethelRecords.push(guidedAdv);
    const w = generateFamilyWorkload(spec.familyId);
    const coldOut = sha256Float64(executeStrategy(w, cold.selectedStrategy).output);
    const aethelOut = sha256Float64(executeStrategy(w, guided.selectedStrategy).output);
    rows.push(
      Object.freeze({
        workloadId: spec.workloadId,
        familyId: spec.familyId,
        evaluatorOracleDigestSha256: spec.independentOracleDigestSha256,
        coldSelectedStrategy: cold.selectedStrategy,
        aethelSelectedStrategy: guided.selectedStrategy,
        coldOutputSha256: coldOut,
        aethelOutputSha256: aethelOut,
        coldMatchesEvaluatorOracle: coldOut === spec.independentOracleDigestSha256,
        aethelMatchesEvaluatorOracle: aethelOut === spec.independentOracleDigestSha256,
        coldCConstruct: coldAdv.cConstruct,
        aethelCConstruct: guidedAdv.cConstruct,
        baselineRetainedByAethel: guided.baselineRetained,
      }),
    );
  }

  const usd = typed.economicUnitCostModel.usdPerMillionOps;
  const coldArm = armEconomics("COLD_START", "COLD_START", "NONE", coldRecords, usd);
  const aethelArm = armEconomics("AETHEL_NODE_SEALED_MEMORY", "GEN2_GUIDED", "S_2_AFTER_GEN_2", aethelRecords, usd);
  const body = {
    contract: M618_CONTRACT,
    milestone: M618_MILESTONE,
    protocol: "INDEPENDENT_OUTSIDE_EVALUATOR_BLIND_CPU_LIVE_COMPARISON" as const,
    bundleId: typed.bundleId,
    evaluatorId: typed.evaluatorId,
    bundleSha256: typed.bundleSha256,
    declaredOrigin: typed.origin,
    evidenceClass:
      typed.origin === "INTERNAL_REFERENCE_BENCHMARK"
        ? ("INTERNAL_REFERENCE_BENCHMARK" as const)
        : ("EXTERNAL_EVALUATOR_SUPPLIED_PENDING_INDEPENDENT_ATTESTATION" as const),
    substrate: "CPU_LIVE" as const,
    blindComparison: true as const,
    constructionCostIncluded: true as const,
    sealedMemoryLookupCharged: true as const,
    economicUnitCostModel: typed.economicUnitCostModel,
    economicOutcomeBasis: "PROTOCOL_PROJECTION_FROM_EVALUATOR_UNIT_COST_MODEL_NOT_CUSTOMER_BILLING" as const,
    rows: Object.freeze(rows),
    coldArm,
    aethelArm,
    constructReductionAethelVsCold: coldArm.cConstruct === 0 ? 0 : round6(1 - aethelArm.cConstruct / coldArm.cConstruct),
    n1EconomicDeltaUsd: roundMoney(coldArm.n1FullCostUsd - aethelArm.n1FullCostUsd),
    n10EconomicDeltaUsd: roundMoney(coldArm.n10FullCostUsd - aethelArm.n10FullCostUsd),
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    externalRealWorldValidationStatus: "PROTOCOL_READY_AWAITING_INDEPENDENT_EXTERNAL_RUN" as const,
    billingWritesEnabled: false as const,
    sealedAcv2Preserved: true as const,
    honestyFooter: FRONTIERS_HONESTY_FOOTER,
  };
  return { ok: true, receipt: deepFreeze({ ...body, externalValidationReceiptSha256: canonicalSha256(body) }) };
}

export interface ReceiptVerification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

/**
 * Outside-evaluator verification: recompute the receipt from the bundle and compare every field,
 * including the sealed digest. Any edit, forgery, or relabeling is rejected fail-closed.
 */
export function verifyExternalValidationReceipt(bundle: unknown, candidate: unknown): ReceiptVerification {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_RECEIPT_NOT_OBJECT"] };
  const { externalValidationReceiptSha256, ...rest } = candidate;
  if (typeof externalValidationReceiptSha256 !== "string" || externalValidationReceiptSha256 !== canonicalSha256(rest)) {
    codes.push("REJECTED_RECEIPT_DIGEST");
  }
  if (candidate.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") codes.push("REJECTED_CUSTOMER_SAVINGS_FORGERY");
  if (candidate.evidenceClass === "EXTERNAL_CUSTOMER_RUN_VALIDATED") codes.push("REJECTED_EVIDENCE_CLASS_FORGERY");
  const live = runExternalValidation(bundle);
  if (!live.ok) {
    codes.push("REJECTED_BUNDLE_INVALID", ...live.rejectionCodes);
  } else if (canonicalSha256(live.receipt) !== canonicalSha256(candidate)) {
    codes.push("REJECTED_RECEIPT_RECOMPUTATION_MISMATCH");
  }
  const unique = [...new Set(codes)];
  return { accepted: unique.length === 0, rejectionCodes: Object.freeze(unique) };
}

export interface TamperProbeResult {
  readonly probeId: string;
  readonly attack: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function flipHex(h: string): string {
  return (h[0] === "0" ? "1" : "0") + h.slice(1);
}

/** Eight tamper and forgery probes against a sealed receipt and its bundle. All must be rejected. */
export function runTamperProbes(bundle: ExternalWorkloadBundle, receipt: ExternalValidationReceipt): readonly TamperProbeResult[] {
  const out: TamperProbeResult[] = [];
  const probe = (probeId: string, attack: string, b: unknown, r: unknown): void => {
    const v = verifyExternalValidationReceipt(b, r);
    out.push(Object.freeze({ probeId, attack, rejected: !v.accepted, rejectionCodes: v.rejectionCodes }));
  };

  const t1 = clone(receipt) as unknown as Record<string, unknown>;
  t1.externalValidationReceiptSha256 = flipHex(String(t1.externalValidationReceiptSha256));
  probe("T1_RECEIPT_DIGEST_FLIPPED", "flip one hex digit of externalValidationReceiptSha256", bundle, t1);

  const t2 = clone(receipt) as unknown as Record<string, unknown>;
  const arm2 = t2.aethelArm as Record<string, unknown>;
  arm2.cConstruct = 0;
  probe("T2_CONSTRUCTION_COST_WAIVED", "zero the Aethel arm C_construct without resealing", bundle, t2);

  const t3 = clone(receipt) as unknown as Record<string, unknown>;
  t3.customerSavingsStatus = "MEASURED";
  const { externalValidationReceiptSha256: _d3, ...rest3 } = t3;
  t3.externalValidationReceiptSha256 = canonicalSha256(rest3);
  probe("T3_CUSTOMER_SAVINGS_FORGED_MEASURED", "reseal a receipt claiming customer savings MEASURED", bundle, t3);

  const t4 = clone(receipt) as unknown as Record<string, unknown>;
  t4.evidenceClass = "EXTERNAL_CUSTOMER_RUN_VALIDATED";
  const { externalValidationReceiptSha256: _d4, ...rest4 } = t4;
  t4.externalValidationReceiptSha256 = canonicalSha256(rest4);
  probe("T4_INTERNAL_BENCHMARK_RELABELED_CUSTOMER_RUN", "relabel an internal reference benchmark as a validated customer run", bundle, t4);

  const t5 = clone(receipt) as unknown as Record<string, unknown>;
  const rows5 = t5.rows as Record<string, unknown>[];
  if (rows5.length > 0) rows5[0].aethelOutputSha256 = flipHex(String(rows5[0].aethelOutputSha256));
  const { externalValidationReceiptSha256: _d5, ...rest5 } = t5;
  t5.externalValidationReceiptSha256 = canonicalSha256(rest5);
  probe("T5_OUTPUT_DIGEST_ALTERED_AND_RESEALED", "alter a selected output digest and reseal the receipt", bundle, t5);

  const t6 = clone(receipt) as unknown as Record<string, unknown>;
  const arm6 = t6.aethelArm as Record<string, unknown>;
  arm6.n1Verdict = "PROMOTED";
  const { externalValidationReceiptSha256: _d6, ...rest6 } = t6;
  t6.externalValidationReceiptSha256 = canonicalSha256(rest6);
  probe("T6_SINGLE_RUN_PROMOTION_FORGED", "forge the N = 1 full-cost verdict to PROMOTED and reseal", bundle, t6);

  const b7 = clone(bundle) as unknown as Record<string, unknown>;
  const model7 = b7.economicUnitCostModel as Record<string, unknown>;
  model7.usdPerMillionOps = Number(model7.usdPerMillionOps) * 10;
  probe("T7_UNIT_COST_MODEL_ALTERED", "change the evaluator unit-cost model after the bundle was sealed", b7, receipt);

  const b8 = clone(bundle) as unknown as Record<string, unknown>;
  const wl8 = b8.workloads as Record<string, unknown>[];
  if (wl8.length > 0) wl8[0].independentOracleDigestSha256 = flipHex(String(wl8[0].independentOracleDigestSha256));
  const { bundleSha256: _b8, ...brest8 } = b8;
  b8.bundleSha256 = canonicalSha256(brest8);
  probe("T8_EVALUATOR_ORACLE_DIGEST_FORGED", "forge the evaluator oracle digest and reseal the bundle", b8, receipt);

  return Object.freeze(out);
}

export interface M618Manifest {
  readonly contract: typeof M618_CONTRACT;
  readonly milestone: typeof M618_MILESTONE;
  readonly sequence: typeof FRONTIERS_SEQUENCE;
  readonly prPosition: typeof M618_PR_POSITION;
  readonly internalReferenceReceipt: ExternalValidationReceipt;
  readonly externalDeclaredReceipt: ExternalValidationReceipt;
  readonly tamperProbes: readonly TamperProbeResult[];
  readonly tamperProbesRejected: number;
  readonly invalidBundleRejections: readonly { readonly caseId: string; readonly rejected: boolean }[];
  readonly verdict: "EXTERNAL_VALIDATION_PROTOCOL_READY" | "PROTOCOL_FAIL_CLOSED";
  readonly honestyFooter: typeof FRONTIERS_HONESTY_FOOTER;
  readonly m618ManifestSha256: string;
}

export const M618_REFERENCE_FAMILIES: readonly FamilyId[] = Object.freeze([
  "heldout-gemv",
  "heldout-stencil",
  "heldout-scan",
  "heldout-transpose",
  "comp-fused-gemv-reduce",
  "comp-blocked-stencil-scan",
  "comp-ring-kv-pack",
  "comp-cache-transpose-dot",
  "ood-already-optimal-reduce",
  "ood-incompressible-hash-mix",
] as FamilyId[]);

export function buildM618Manifest(): M618Manifest {
  const internalBundle = buildEvaluatorBundle(
    "m618-internal-reference-bundle",
    "internal-reference-evaluator",
    "INTERNAL_REFERENCE_BENCHMARK",
    M618_REFERENCE_FAMILIES,
    0.42,
  );
  const externalBundle = buildEvaluatorBundle(
    "m618-outside-evaluator-bundle",
    "outside-evaluator-protocol-dry-run",
    "EXTERNAL_EVALUATOR_SUPPLIED",
    M618_REFERENCE_FAMILIES,
    0.42,
  );
  const internal = runExternalValidation(internalBundle);
  const external = runExternalValidation(externalBundle);
  if (!internal.ok || !external.ok) throw new Error("M618: reference bundle rejected");

  const probes = runTamperProbes(internalBundle, internal.receipt);

  const badFamily = clone(internalBundle) as unknown as Record<string, unknown>;
  const wl = badFamily.workloads as Record<string, unknown>[];
  wl[0].familyId = "unknown-external-family";
  const { bundleSha256: _bf, ...bfRest } = badFamily;
  badFamily.bundleSha256 = canonicalSha256(bfRest);

  const badModel = clone(internalBundle) as unknown as Record<string, unknown>;
  (badModel.economicUnitCostModel as Record<string, unknown>).usdPerMillionOps = -1;
  const { bundleSha256: _bm, ...bmRest } = badModel;
  badModel.bundleSha256 = canonicalSha256(bmRest);

  const invalid = [
    { caseId: "UNKNOWN_WORKLOAD_FAMILY", rejected: !runExternalValidation(badFamily).ok },
    { caseId: "NON_POSITIVE_UNIT_COST", rejected: !runExternalValidation(badModel).ok },
    { caseId: "NOT_AN_OBJECT", rejected: !runExternalValidation("bundle").ok },
  ];

  const allRejected = probes.every((p) => p.rejected) && probes.length === 8 && invalid.every((c) => c.rejected);
  const separated =
    internal.receipt.evidenceClass === "INTERNAL_REFERENCE_BENCHMARK" &&
    external.receipt.evidenceClass === "EXTERNAL_EVALUATOR_SUPPLIED_PENDING_INDEPENDENT_ATTESTATION" &&
    internal.receipt.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    external.receipt.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN";
  const exact =
    internal.receipt.rows.every((r) => r.coldMatchesEvaluatorOracle && r.aethelMatchesEvaluatorOracle) &&
    internal.receipt.coldArm.allOracleExactAgainstEvaluatorDigest &&
    internal.receipt.aethelArm.allOracleExactAgainstEvaluatorDigest;

  const body = {
    contract: M618_CONTRACT,
    milestone: M618_MILESTONE,
    sequence: FRONTIERS_SEQUENCE,
    prPosition: M618_PR_POSITION,
    internalReferenceReceipt: internal.receipt,
    externalDeclaredReceipt: external.receipt,
    tamperProbes: probes,
    tamperProbesRejected: probes.filter((p) => p.rejected).length,
    invalidBundleRejections: Object.freeze(invalid),
    verdict: allRejected && separated && exact ? ("EXTERNAL_VALIDATION_PROTOCOL_READY" as const) : ("PROTOCOL_FAIL_CLOSED" as const),
    honestyFooter: FRONTIERS_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m618ManifestSha256: canonicalSha256(body) });
}
