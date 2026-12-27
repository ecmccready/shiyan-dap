/**
 * M585 - Standalone deterministic CPU_LIVE replay verifier for the sealed Computational Material Z
 * ledger (Pass 2, PR 3 of 5, M578-M592 Computational Material Z Constitutive Engine).
 *
 * Reconstructs the Material Z structural-memory proof strictly from the sealed M584 ledger: the
 * structural-memory snapshots S_1, S_2, S_3 are re-verified (store seal + internal hash chain), every
 * recorded construction arm is re-executed live on CPU_LIVE from the family ids, guidance mode and
 * memory snapshot recorded in the ledger, and every arm is compared record by record (arm SHA-256).
 *
 * Checks: manifest seal, ledger genesis, every hash link, payload digests, structural-memory seals
 * and accumulation, live re-execution of every arm, five-term conservation, independent oracle
 * exactness, construction + lookup cost inclusion, work-hardening stiffness curve recomputation,
 * OOD non-win preservation, honesty block, upstream anchors M380 (ea7dab4b) .. M523 (ddf4a79d),
 * and every Merkle inclusion proof. Six single-bit tamper probes must all fail closed.
 *
 * Self-contained against origin/main: builds on M583/M584 (same pass) and merged modules only.
 */
import {
  ledgerEntryHash,
  merkleLeafHash,
  verifyInclusionProof,
} from "../successor-machine-proof/m552-sealed-successor-ledger";
import {
  canonicalSha256,
  deepFreeze,
  isRecord,
  SHA256_RE,
  round12,
  type FamilyId,
} from "../multigen-successor/m563-disjoint-workload-taxonomy";
import {
  verifySealedStore,
  type GuidanceMode,
  type SealedMotifPriorStore,
} from "../multigen-successor/m564-sealed-motif-prior-store";
import {
  auditMaterialZHonesty,
  buildMemoryArm,
  MATERIAL_Z_HONESTY,
  MATERIAL_Z_HONESTY_FOOTER,
  MATERIAL_Z_SCOPE,
  MZ_PASS_2,
  MZ_SEQUENCE,
  type MaterialZHonestyBlock,
  type MemoryArm,
  type MemoryArmId,
  type StructuralMemorySnapshot,
} from "./m583-structural-memory-work-hardening";
import {
  buildM584Manifest,
  MATERIAL_Z_LEDGER_GENESIS_SHA256,
  verifyMaterialZHashChain,
  type M584Manifest,
  type SealedMaterialZLedger,
} from "./m584-material-z-sealed-ledger";

export const M585_CONTRACT = "aethel.material-z.m585-material-z-replay-verifier/1" as const;
export const M585_MILESTONE = "M585" as const;
export const M585_PR_POSITION = "Pass 2, PR 3 of 5" as const;
export const M585_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z/m585-material-z-replay-verifier.ts",
  "scripts/check-m585-material-z-replay.ts",
]);

export interface ReplayCheck {
  readonly checkId: string;
  readonly passed: boolean;
  readonly detail: string;
}

export interface ReplayVerification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
  readonly checks: readonly ReplayCheck[];
  readonly replayedArmCount: number;
  readonly replayedFamilyConstructionCount: number;
}

export interface TamperProbeResult {
  readonly probeId: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

function payloadOf(ledger: SealedMaterialZLedger, kind: string): unknown {
  const hit = ledger.payloads.find((p) => p.kind === kind);
  return hit === undefined ? undefined : hit.payload;
}

function flipHex(hex: string): string {
  return (hex.startsWith("0") ? "1" : "0") + hex.slice(1);
}

function asArm(v: unknown): MemoryArm | null {
  if (!isRecord(v) || typeof v.armId !== "string" || !Array.isArray(v.constructions) || !Array.isArray(v.familyIds)) return null;
  return v as unknown as MemoryArm;
}

function asSnapshot(v: unknown): StructuralMemorySnapshot | null {
  if (!isRecord(v) || typeof v.snapshotId !== "string" || !isRecord(v.store) || typeof v.snapshotSha256 !== "string") return null;
  return v as unknown as StructuralMemorySnapshot;
}

interface ArmSlot {
  readonly label: string;
  readonly arm: MemoryArm;
}

function collectArms(ledger: SealedMaterialZLedger): ArmSlot[] {
  const slots: ArmSlot[] = [];
  const push = (label: string, v: unknown): void => {
    const a = asArm(v);
    if (a !== null) slots.push({ label, arm: a });
  };
  const g1 = payloadOf(ledger, "GEN_1_SEED_COLD_START");
  if (isRecord(g1)) push("GEN1_COLD_START", g1.arm);
  const g2 = payloadOf(ledger, "GEN_2_UNSEEN_COLD_VS_S1_GUIDED");
  if (isRecord(g2)) {
    push("GEN2_COLD_START", g2.coldStart);
    push("GEN2_S1_GUIDED", g2.s1Guided);
  }
  const g3 = payloadOf(ledger, "GEN_3_DEEP_UNSEEN_COLD_VS_S1_GUIDED_VS_S2_GUIDED");
  if (isRecord(g3)) {
    push("GEN3_COLD_START", g3.coldStart);
    push("GEN3_S1_GUIDED", g3.s1Guided);
    push("GEN3_S2_GUIDED", g3.s2Guided);
  }
  const ood = payloadOf(ledger, "OOD_NON_WIN_CONTROL");
  if (isRecord(ood)) {
    push("OOD_COLD_START", ood.coldStart);
    push("OOD_S1_GUIDED", ood.s1Guided);
    push("OOD_S2_GUIDED", ood.s2Guided);
  }
  return slots;
}

const EXPECTED_ARM_ORDER: readonly MemoryArmId[] = Object.freeze([
  "GEN1_COLD_START",
  "GEN2_COLD_START",
  "GEN2_S1_GUIDED",
  "GEN3_COLD_START",
  "GEN3_S1_GUIDED",
  "GEN3_S2_GUIDED",
  "OOD_COLD_START",
  "OOD_S1_GUIDED",
  "OOD_S2_GUIDED",
] as const);

export function replaySealedMaterialZLedger(manifest: unknown): ReplayVerification {
  const checks: ReplayCheck[] = [];
  const codes: string[] = [];
  let replayedFamilyConstructionCount = 0;
  const note = (checkId: string, passed: boolean, detail: string, code: string): void => {
    checks.push(Object.freeze({ checkId, passed, detail }));
    if (!passed) codes.push(code);
  };
  const fail = (slots: number): ReplayVerification => ({
    accepted: false,
    rejectionCodes: Object.freeze([...new Set(codes)]),
    checks: Object.freeze(checks),
    replayedArmCount: slots,
    replayedFamilyConstructionCount,
  });
  if (!isRecord(manifest)) {
    codes.push("REJECTED_MALFORMED_MANIFEST");
    return fail(0);
  }
  const { m584ManifestSha256: claimed, ...rest } = manifest;
  note("MANIFEST_SEAL", typeof claimed === "string" && SHA256_RE.test(claimed) && claimed === canonicalSha256(rest), "manifest seal recomputed", "REJECTED_MANIFEST_SEAL_MISMATCH");
  const honestyCodes = auditMaterialZHonesty(manifest.honesty);
  note("HONESTY_BLOCK", honestyCodes.length === 0, honestyCodes.length === 0 ? "computational-material-only honesty block intact" : honestyCodes.join(","), "REJECTED_HONESTY_BLOCK");

  const ledgerRaw = manifest.ledger;
  if (!isRecord(ledgerRaw) || !Array.isArray(ledgerRaw.entries) || !Array.isArray(ledgerRaw.payloads)) {
    note("HASH_CHAIN", false, "ledger malformed", "REJECTED_MALFORMED_LEDGER");
    return fail(0);
  }
  const ledger = ledgerRaw as unknown as SealedMaterialZLedger;
  note("LEDGER_GENESIS", ledger.genesisSha256 === MATERIAL_Z_LEDGER_GENESIS_SHA256, "genesis " + String(ledger.genesisSha256).slice(0, 12), "REJECTED_LEDGER_GENESIS");

  let linksOk = ledger.entries.length === ledger.payloads.length && ledger.entries.length === 11;
  let digestsOk = linksOk;
  let prev = MATERIAL_Z_LEDGER_GENESIS_SHA256;
  for (let i = 0; i < ledger.entries.length; i++) {
    const e = ledger.entries[i];
    const p = ledger.payloads[i];
    if (e.index !== i || e.kind !== p.kind || e.prevEntrySha256 !== prev) linksOk = false;
    if (canonicalSha256(p.payload) !== p.payloadSha256 || p.payloadSha256 !== e.payloadSha256) digestsOk = false;
    if (ledgerEntryHash(e.index, e.kind, e.payloadSha256, e.prevEntrySha256) !== e.entrySha256) linksOk = false;
    prev = e.entrySha256;
  }
  if (ledger.headSha256 !== prev) linksOk = false;
  note("HASH_CHAIN_LINKS", linksOk, ledger.entries.length + " entries linked from genesis to head", "REJECTED_HASH_CHAIN_LINK");
  note("PAYLOAD_DIGESTS", digestsOk, "every payload digest recomputed", "REJECTED_PAYLOAD_DIGEST");
  note("HASH_CHAIN", verifyMaterialZHashChain(ledger), "full chain verification", "REJECTED_HASH_CHAIN");

  // Structural memory snapshots sealed in the ledger.
  const snaps = [
    asSnapshot(payloadOf(ledger, "STRUCTURAL_MEMORY_S1_AFTER_GEN_1")),
    asSnapshot(payloadOf(ledger, "STRUCTURAL_MEMORY_S2_AFTER_GEN_2")),
    asSnapshot(payloadOf(ledger, "STRUCTURAL_MEMORY_S3_AFTER_GEN_3")),
  ];
  const snapsPresent = snaps.every((s) => s !== null);
  let snapsOk = snapsPresent;
  if (snapsPresent) {
    for (const s of snaps) {
      if (s === null) continue;
      const { snapshotSha256, ...body } = s;
      if (canonicalSha256(body) !== snapshotSha256) snapsOk = false;
      if (!verifySealedStore(s.store as SealedMotifPriorStore)) snapsOk = false;
      if (s.storeSha256 !== s.store.storeSha256 || s.recordCount !== s.store.recordCount) snapsOk = false;
    }
    const [a, b, c] = snaps;
    if (a === null || b === null || c === null) snapsOk = false;
    else if (!(a.recordCount < b.recordCount && b.recordCount <= c.recordCount)) snapsOk = false;
  }
  note(
    "STRUCTURAL_MEMORY_SEALS",
    snapsOk,
    snapsPresent ? "S_1/S_2/S_3 records=" + snaps.map((s) => (s === null ? "?" : String(s.recordCount))).join("/") : "snapshots missing",
    "REJECTED_STRUCTURAL_MEMORY_SEAL",
  );

  const ledgerIntact = linksOk && digestsOk && ledger.genesisSha256 === MATERIAL_Z_LEDGER_GENESIS_SHA256;
  const slots = collectArms(ledger);
  const orderOk = slots.length === EXPECTED_ARM_ORDER.length && slots.every((s, i) => s.arm.armId === EXPECTED_ARM_ORDER[i] && s.label === EXPECTED_ARM_ORDER[i]);
  note("ARM_SET_COMPLETE", orderOk, slots.length + "/9 arms present in ledger order", "REJECTED_ARM_SET_INCOMPLETE");

  const storeFor = (snap: MemoryArm["memorySnapshot"]): SealedMotifPriorStore | null => {
    if (snap === "S_1_AFTER_GEN_1") return snaps[0] === null ? null : snaps[0].store;
    if (snap === "S_2_AFTER_GEN_2") return snaps[1] === null ? null : snaps[1].store;
    return null;
  };

  let reexecOk = orderOk;
  let conservationOk = orderOk;
  let oracleOk = orderOk;
  let costInclusionOk = orderOk;
  const replayed = new Map<MemoryArmId, MemoryArm>();
  for (const slot of slots) {
    const rec = slot.arm;
    const mode = rec.mode as GuidanceMode;
    const store = mode === "COLD_START" ? null : storeFor(rec.memorySnapshot);
    if (mode !== "COLD_START" && store === null) {
      reexecOk = false;
      continue;
    }
    if (mode !== "COLD_START" && rec.memoryStoreSha256 !== (store === null ? null : store.storeSha256)) reexecOk = false;
    if (!ledgerIntact) {
      // Ledger integrity already failed closed; live re-execution of untrusted payloads is skipped.
      reexecOk = false;
      continue;
    }
    let fresh: MemoryArm;
    try {
      fresh = buildMemoryArm(rec.armId, rec.generation, rec.familyIds as readonly FamilyId[], mode, rec.memorySnapshot, store);
    } catch {
      reexecOk = false;
      continue;
    }
    replayedFamilyConstructionCount += fresh.constructions.length;
    replayed.set(rec.armId, fresh);
    if (fresh.armSha256 !== rec.armSha256 || canonicalSha256(fresh) !== canonicalSha256(rec)) reexecOk = false;
    if (rec.fiveTermResidual !== 0 || !rec.breakdownConserved) conservationOk = false;
    const five = rec.constructionCostFiveTerm;
    if (five.total !== five.compute + five.memory + five.network + five.coordination + five.overhead) conservationOk = false;
    if (!rec.allOracleExact || rec.oracleExactCount !== rec.constructions.length) oracleOk = false;
    for (const c of rec.constructions) {
      const b = c.constructionBreakdown;
      if (b.synthesis + b.exploration + b.oracleChecks + b.ledgerLookup !== c.constructionCost.total) costInclusionOk = false;
      if (b.hiddenOverhead !== 0) costInclusionOk = false;
      if (mode !== "COLD_START" && b.ledgerLookup <= 0) costInclusionOk = false;
      if (mode === "COLD_START" && b.ledgerLookup !== 0) costInclusionOk = false;
    }
  }
  note("LIVE_REEXECUTION", reexecOk, replayedFamilyConstructionCount + " family constructions re-executed on CPU_LIVE and matched", "REJECTED_REEXECUTION_MISMATCH");
  note("FIVE_TERM_CONSERVATION", conservationOk, "five-term residual 0 and breakdown conserved on every arm", "REJECTED_FIVE_TERM_CONSERVATION");
  note("ORACLE_EXACTNESS", oracleOk, "every counted output SHA-256 exact against the independent oracle", "REJECTED_ORACLE_MISMATCH");
  note("CONSTRUCTION_LOOKUP_COST_INCLUSION", costInclusionOk, "synthesis + exploration + oracle checks + lookup = C_construct; lookup charged on guided arms", "REJECTED_HIDDEN_CONSTRUCTION_OR_LOOKUP_COST");

  // Work-hardening curve recomputation from replayed arms.
  const curve = payloadOf(ledger, "WORK_HARDENING_STIFFNESS_CURVE");
  let curveOk = isRecord(curve) && Array.isArray(curve.curve) && curve.curve.length === 9 && replayed.size === 9;
  if (curveOk && isRecord(curve) && Array.isArray(curve.curve)) {
    const coldOf: Readonly<Record<string, MemoryArmId>> = {
      GEN1_COLD_START: "GEN1_COLD_START",
      GEN2_COLD_START: "GEN2_COLD_START",
      GEN2_S1_GUIDED: "GEN2_COLD_START",
      GEN3_COLD_START: "GEN3_COLD_START",
      GEN3_S1_GUIDED: "GEN3_COLD_START",
      GEN3_S2_GUIDED: "GEN3_COLD_START",
      OOD_COLD_START: "OOD_COLD_START",
      OOD_S1_GUIDED: "OOD_COLD_START",
      OOD_S2_GUIDED: "OOD_COLD_START",
    };
    curve.curve.forEach((row, i) => {
      if (!isRecord(row) || typeof row.armId !== "string") {
        curveOk = false;
        return;
      }
      const a = replayed.get(row.armId as MemoryArmId);
      const cold = replayed.get(coldOf[row.armId]);
      if (a === undefined || cold === undefined || EXPECTED_ARM_ORDER[i] !== row.armId) {
        curveOk = false;
        return;
      }
      const kz = a.arm.cConstruct === 0 ? 0 : round12(cold.arm.cConstruct / a.arm.cConstruct);
      if (row.cConstruct !== a.arm.cConstruct || row.constitutiveStiffnessKZ !== kz) curveOk = false;
      if (row.breakEvenNStar !== a.aggregate.breakEvenNStar) curveOk = false;
      if (row.singleRunVerdict !== a.aggregate.singleRun.verdict || row.atN10Verdict !== a.aggregate.atN10.verdict) curveOk = false;
      if (row.ledgerLookupCost !== a.ledgerLookupCost) curveOk = false;
    });
    const g3 = replayed.get("GEN3_S2_GUIDED");
    const g3c = replayed.get("GEN3_COLD_START");
    if (g3 === undefined || g3c === undefined) curveOk = false;
    else {
      if (curve.gen3StiffnessS2 !== round12(g3c.arm.cConstruct / g3.arm.cConstruct)) curveOk = false;
      if (curve.gen3SingleRunHonestlyNotPromoted !== true || g3.aggregate.singleRun.verdict !== "NOT_PROMOTED") curveOk = false;
    }
  }
  note("WORK_HARDENING_CURVE", curveOk, "K_Z, C_construct, N* and verdicts recomputed from replayed arms", "REJECTED_WORK_HARDENING_CURVE_MISMATCH");

  // OOD non-win preservation.
  const oodPayload = payloadOf(ledger, "OOD_NON_WIN_CONTROL");
  let oodOk = isRecord(oodPayload) && isRecord(oodPayload.preservation);
  if (oodOk && isRecord(oodPayload) && isRecord(oodPayload.preservation)) {
    const p = oodPayload.preservation;
    oodOk = p.nonWinsPreserved === true && p.controlCount === 2 && p.allBaselineRetained === true && p.allHonestlyNotPromoted === true;
    for (const id of ["OOD_COLD_START", "OOD_S1_GUIDED", "OOD_S2_GUIDED"] as const) {
      const a = replayed.get(id);
      if (a === undefined) oodOk = false;
      else if (a.baselineRetainedCount !== a.constructions.length || a.constructions.length !== 2 || a.aggregate.singleRun.verdict !== "NOT_PROMOTED" || a.aggregate.breakEvenNStar !== null) oodOk = false;
    }
    const oc = replayed.get("OOD_COLD_START");
    const os2 = replayed.get("OOD_S2_GUIDED");
    if (oc !== undefined && os2 !== undefined) {
      if (p.coldWastedExplorationCost !== oc.wastedExplorationCost || p.s2GuidedWastedExplorationCost !== os2.wastedExplorationCost) oodOk = false;
    }
  }
  note("OOD_NON_WIN_PRESERVATION", oodOk, "both OOD controls retained baseline and stay NOT_PROMOTED in every arm", "REJECTED_OOD_NON_WIN_NOT_PRESERVED");

  const conservationPayload = payloadOf(ledger, "FIVE_TERM_CONSERVATION_AND_LOOKUP_CHARGING");
  const consOk =
    isRecord(conservationPayload) &&
    conservationPayload.fiveTermConservationHolds === true &&
    conservationPayload.lookupChargedOnEveryGuidedArm === true &&
    Array.isArray(conservationPayload.arms) &&
    conservationPayload.arms.length === 9;
  note("CONSERVATION_RECORD", consOk, "sealed conservation record present", "REJECTED_CONSERVATION_RECORD");

  const honestyPayload = payloadOf(ledger, "MATERIAL_Z_HONESTY_BLOCK");
  const honestyLedgerOk = isRecord(honestyPayload) && auditMaterialZHonesty(honestyPayload.honesty).length === 0;
  note("LEDGER_HONESTY_ENTRY", honestyLedgerOk, "sealed honesty entry intact", "REJECTED_LEDGER_HONESTY_ENTRY");

  const upstream = manifest.canonicalUpstreamRoots;
  const upstreamOk =
    Array.isArray(upstream) &&
    upstream.length === 7 &&
    upstream.every((u) => isRecord(u) && typeof u.merkleRootSha256 === "string" && typeof u.canonicalPrefix === "string" && u.merkleRootSha256.startsWith(u.canonicalPrefix) && u.prefixMatched === true) &&
    isRecord(upstream[0]) &&
    upstream[0].canonicalPrefix === "ea7dab4b" &&
    isRecord(upstream[6]) &&
    upstream[6].canonicalPrefix === "ddf4a79d";
  note("UPSTREAM_ANCHORS", upstreamOk, "canonical upstream roots M380 ea7dab4b through M523 ddf4a79d", "REJECTED_UPSTREAM_ANCHOR");

  const lineage = manifest.lineage;
  let merkleOk = false;
  let proofsVerified = 0;
  let proofCount = 0;
  if (isRecord(lineage) && Array.isArray(lineage.leaves) && Array.isArray(lineage.inclusionProofs) && typeof lineage.merkleRootSha256 === "string") {
    const leaves = lineage.leaves;
    const leafHashesOk = leaves.every(
      (l) => isRecord(l) && typeof l.leafId === "string" && typeof l.anchorSha256 === "string" && l.leafHashSha256 === merkleLeafHash(l.leafId, l.anchorSha256),
    );
    const anchorsOk =
      leaves.length === ledger.entries.length + 7 &&
      ledger.entries.every((e, i) => isRecord(leaves[i]) && (leaves[i] as Record<string, unknown>).anchorSha256 === e.entrySha256) &&
      Array.isArray(upstream) &&
      upstream.every((u, i) => isRecord(u) && isRecord(leaves[ledger.entries.length + i]) && (leaves[ledger.entries.length + i] as Record<string, unknown>).anchorSha256 === u.merkleRootSha256);
    proofCount = lineage.inclusionProofs.length;
    proofsVerified = lineage.inclusionProofs.filter((p) => verifyInclusionProof(p, lineage.merkleRootSha256 as string, leaves.length)).length;
    merkleOk = leafHashesOk && anchorsOk && proofCount === leaves.length && proofsVerified === leaves.length;
  }
  note("MERKLE_INCLUSION_PROOFS", merkleOk, proofsVerified + "/" + proofCount + " inclusion proofs verified", "REJECTED_MERKLE_INCLUSION");

  if (codes.length > 0) return fail(slots.length);
  return {
    accepted: true,
    rejectionCodes: Object.freeze([]),
    checks: Object.freeze(checks),
    replayedArmCount: slots.length,
    replayedFamilyConstructionCount,
  };
}

type Mutable = Record<string, unknown>;

function cloneManifest(): Mutable {
  return JSON.parse(JSON.stringify(buildM584Manifest())) as Mutable;
}

function ledgerOf(m: Mutable): { entries: Mutable[]; payloads: Mutable[] } {
  return m.ledger as { entries: Mutable[]; payloads: Mutable[] };
}

export function runTamperProbes(): readonly TamperProbeResult[] {
  const probes: { id: string; mutate: (m: Mutable) => void }[] = [
    {
      id: "T01_LEDGER_ENTRY_HASH_BIT_FLIP",
      mutate: (m) => {
        const l = ledgerOf(m);
        l.entries[4].entrySha256 = flipHex(String(l.entries[4].entrySha256));
      },
    },
    {
      id: "T02_LEDGER_PREV_LINK_BIT_FLIP",
      mutate: (m) => {
        const l = ledgerOf(m);
        l.entries[6].prevEntrySha256 = flipHex(String(l.entries[6].prevEntrySha256));
      },
    },
    {
      id: "T03_PAYLOAD_DIGEST_BIT_FLIP",
      mutate: (m) => {
        const l = ledgerOf(m);
        l.payloads[3].payloadSha256 = flipHex(String(l.payloads[3].payloadSha256));
      },
    },
    {
      id: "T04_MERKLE_LEAF_ANCHOR_BIT_FLIP",
      mutate: (m) => {
        const lin = m.lineage as { leaves: Mutable[] };
        lin.leaves[1].anchorSha256 = flipHex(String(lin.leaves[1].anchorSha256));
      },
    },
    {
      id: "T05_INCLUSION_PROOF_SIBLING_BIT_FLIP",
      mutate: (m) => {
        const lin = m.lineage as { inclusionProofs: { steps: Mutable[] }[] };
        lin.inclusionProofs[2].steps[0].siblingSha256 = flipHex(String(lin.inclusionProofs[2].steps[0].siblingSha256));
      },
    },
    {
      id: "T06_RECORDED_OUTPUT_DIGEST_BIT_FLIP",
      mutate: (m) => {
        const l = ledgerOf(m);
        const p = l.payloads[6].payload as { s2Guided: { advantages: Mutable[] } };
        p.s2Guided.advantages[0].successorOutputSha256 = flipHex(String(p.s2Guided.advantages[0].successorOutputSha256));
      },
    },
  ];
  return Object.freeze(
    probes.map((p) => {
      const m = cloneManifest();
      p.mutate(m);
      const r = replaySealedMaterialZLedger(m);
      return Object.freeze({ probeId: p.id, rejected: !r.accepted, rejectionCodes: r.rejectionCodes });
    }),
  );
}

export interface M585Manifest {
  readonly contract: typeof M585_CONTRACT;
  readonly milestone: typeof M585_MILESTONE;
  readonly sequence: typeof MZ_SEQUENCE;
  readonly pass: typeof MZ_PASS_2;
  readonly prPosition: typeof M585_PR_POSITION;
  readonly materialZScope: typeof MATERIAL_Z_SCOPE;
  readonly m584ManifestSha256: string;
  readonly ledgerHeadSha256: string;
  readonly merkleRootSha256: string;
  readonly verdict: "REPLAY_VERIFIED" | "REPLAY_REJECTED";
  readonly checks: readonly ReplayCheck[];
  readonly checkCount: number;
  readonly passedCheckCount: number;
  readonly replayedArmCount: number;
  readonly replayedFamilyConstructionCount: number;
  readonly tamperProbes: readonly TamperProbeResult[];
  readonly tamperProbeCount: number;
  readonly tamperRejectedCount: number;
  readonly honesty: MaterialZHonestyBlock;
  readonly honestyFooter: string;
  readonly wallClockExcludedFromDigest: true;
  readonly m585ManifestSha256: string;
}

let cachedM585: M585Manifest | null = null;

export function buildM585Manifest(): M585Manifest {
  if (cachedM585 !== null) return cachedM585;
  const m584: M584Manifest = buildM584Manifest();
  const replay = replaySealedMaterialZLedger(m584);
  const probes = runTamperProbes();
  const rejected = probes.filter((p) => p.rejected).length;
  const passed = replay.checks.filter((c) => c.passed).length;
  const body = {
    contract: M585_CONTRACT,
    milestone: M585_MILESTONE,
    sequence: MZ_SEQUENCE,
    pass: MZ_PASS_2,
    prPosition: M585_PR_POSITION,
    materialZScope: MATERIAL_Z_SCOPE,
    m584ManifestSha256: m584.m584ManifestSha256,
    ledgerHeadSha256: m584.ledger.headSha256,
    merkleRootSha256: m584.lineage.merkleRootSha256,
    verdict: replay.accepted && rejected === probes.length ? ("REPLAY_VERIFIED" as const) : ("REPLAY_REJECTED" as const),
    checks: replay.checks,
    checkCount: replay.checks.length,
    passedCheckCount: passed,
    replayedArmCount: replay.replayedArmCount,
    replayedFamilyConstructionCount: replay.replayedFamilyConstructionCount,
    tamperProbes: probes,
    tamperProbeCount: probes.length,
    tamperRejectedCount: rejected,
    honesty: MATERIAL_Z_HONESTY,
    honestyFooter: MATERIAL_Z_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  cachedM585 = deepFreeze({ ...body, m585ManifestSha256: canonicalSha256(body) });
  return cachedM585;
}

export function verifyM585Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m585ManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = buildM585Manifest();
  if (claimed !== live.m585ManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditMaterialZHonesty(candidate.honesty));
  if (candidate.verdict !== "REPLAY_VERIFIED") codes.push("REJECTED_REPLAY_NOT_VERIFIED");
  if (candidate.tamperRejectedCount !== 6 || candidate.tamperProbeCount !== 6) codes.push("REJECTED_TAMPER_PROBE_NOT_REJECTED");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}
