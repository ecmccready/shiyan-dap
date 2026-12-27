/**
 * M569: Standalone deterministic replay verifier for the sealed multi-generation successor ledger.
 *
 * M563-M577 Multi-Generation Successor Convergence, Pass 2, PR 2 of 5.
 *
 * Re-executes every recorded strategy on CPU_LIVE strictly from the sealed M568 ledger: the
 * generation taxonomy is regenerated from the seeds stored in the ledger, the sealed prior stores
 * are rebuilt from the recorded generation arms, and every arm (Gen 1 cold start, Gen 2 cold vs
 * experience-guided, Gen 3 cold vs Gen-1-guided vs Gen-2-guided, OOD control) is reconstructed and
 * compared record by record. The verifier checks the manifest seal, every hash link, payload
 * digests, generation disjointness, five-term cost conservation, independent oracle exactness,
 * construction + lookup cost inclusion, Successor Advantage and verdict recomputation, sealed prior
 * integrity, OOD non-win preservation, upstream anchors, and every Merkle inclusion proof.
 * Six single-bit tamper probes must all fail closed.
 */
import {
  advantageOf,
  auditHonesty,
  buildM568MultigenSealedLedgerManifest,
  conservationResidual,
  constructFamily,
  aggregateArm,
  deepFreeze,
  EMPTY_PRIOR_STORE,
  executeStrategy,
  generateMultigenTaxonomy,
  GENERATION_SEEDS,
  independentOracle,
  isRecord,
  ledgerEntryHash,
  merkleLeafHash,
  MULTIGEN_LEDGER_GENESIS_SHA256,
  round12,
  sealPriorStore,
  sha256Float64,
  sha256Json,
  sha256Text,
  SHA256_RE,
  SMP_HONESTY_FOOTER,
  MG_PASS,
  MG_SEQUENCE,
  SUCCESSOR_HONESTY,
  valueOf,
  verifyInclusionProof,
  verifyMultigenHashChain,
  baselineStrategiesFor,
  type ArmAggregate,
  type ArmId,
  type GenerationWorkload,
  type SealedMultigenLedger,
  type SealedPriorStore,
  type SuccessorHonestyBlock,
} from "./m568-multigen-sealed-ledger";

export const M569_CONTRACT = "aethel.multigen-successor.m569-multigen-replay-verifier/1" as const;
export const M569_MILESTONE = "M569" as const;
export const M569_PR_POSITION = "Pass 2, PR 2 of 5" as const;

export interface ReplayCheck {
  readonly checkId: string;
  readonly passed: boolean;
  readonly detail: string;
}

export interface TamperProbeResult {
  readonly probeId: string;
  readonly target: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M569MultigenReplayVerifierManifest {
  readonly contract: typeof M569_CONTRACT;
  readonly milestone: typeof M569_MILESTONE;
  readonly sequence: typeof MG_SEQUENCE;
  readonly pass: typeof MG_PASS;
  readonly prPosition: typeof M569_PR_POSITION;
  readonly sourceManifestSha256: string;
  readonly ledgerHeadSha256: string;
  readonly merkleRootSha256: string;
  readonly checks: readonly ReplayCheck[];
  readonly passedCheckCount: number;
  readonly checkCount: number;
  readonly replayedArmCount: number;
  readonly replayedComponentExecutionCount: number;
  readonly replayVerified: boolean;
  readonly tamperProbes: readonly TamperProbeResult[];
  readonly tamperProbeCount: number;
  readonly tamperRejectedCount: number;
  readonly allTamperProbesRejected: boolean;
  readonly verdict: "REPLAY_VERIFIED" | "REPLAY_REJECTED";
  readonly honesty: SuccessorHonestyBlock;
  readonly honestyFooter: typeof SMP_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m569MultigenReplayVerifierManifestSha256: string;
}

export interface ReplayVerification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
  readonly checks: readonly ReplayCheck[];
  readonly replayedArmCount: number;
  readonly replayedComponentExecutionCount: number;
}

function payloadOf(ledger: SealedMultigenLedger, kind: string): unknown {
  const hit = ledger.payloads.find((p) => p.kind === kind);
  return hit === undefined ? undefined : hit.payload;
}

function flipHex(hex: string): string {
  return (hex.startsWith("0") ? "1" : "0") + hex.slice(1);
}

function asArm(v: unknown): ArmAggregate | null {
  if (!isRecord(v) || !Array.isArray(v.families) || typeof v.generation !== "string" || typeof v.arm !== "string") return null;
  return v as unknown as ArmAggregate;
}

function asStore(v: unknown): SealedPriorStore | null {
  if (!isRecord(v) || !Array.isArray(v.records) || typeof v.storeSha256 !== "string") return null;
  return v as unknown as SealedPriorStore;
}

interface ArmSlot {
  readonly label: string;
  readonly arm: ArmAggregate;
}

function collectArms(ledger: SealedMultigenLedger): { slots: ArmSlot[]; priors1: SealedPriorStore | null; priors2: SealedPriorStore | null } {
  const slots: ArmSlot[] = [];
  const push = (label: string, v: unknown): void => {
    const a = asArm(v);
    if (a !== null) slots.push({ label, arm: a });
  };
  push("GEN1_COLD", payloadOf(ledger, "GEN_1_SEED_COLD_START_M0_TO_M1") && isRecord(payloadOf(ledger, "GEN_1_SEED_COLD_START_M0_TO_M1")) ? (payloadOf(ledger, "GEN_1_SEED_COLD_START_M0_TO_M1") as Record<string, unknown>).arm : undefined);
  const g2 = payloadOf(ledger, "GEN_2_UNSEEN_M1_TO_M2_COLD_VS_GUIDED");
  if (isRecord(g2)) {
    push("GEN2_COLD", g2.coldStart);
    push("GEN2_GUIDED", g2.experienceGuided);
  }
  const g3 = payloadOf(ledger, "GEN_3_COMPOSITIONAL_M2_TO_M3_COLD_VS_GEN1_GUIDED_VS_GEN2_GUIDED");
  if (isRecord(g3)) {
    push("GEN3_COLD", g3.coldStart);
    push("GEN3_GEN1_GUIDED", g3.gen1Guided);
    push("GEN3_GEN2_GUIDED", g3.gen2Guided);
  }
  const ood = payloadOf(ledger, "OOD_NON_WIN_CONTROL");
  if (isRecord(ood)) {
    push("OOD_COLD", ood.cold);
    push("OOD_GUIDED", ood.guided);
  }
  return { slots, priors1: asStore(payloadOf(ledger, "SEALED_PRIORS_AFTER_GEN_1")), priors2: asStore(payloadOf(ledger, "SEALED_PRIORS_AFTER_GEN_2")) };
}

export function replaySealedMultigenLedger(manifest: unknown): ReplayVerification {
  const checks: ReplayCheck[] = [];
  const codes: string[] = [];
  let replayedComponentExecutionCount = 0;
  const note = (checkId: string, passed: boolean, detail: string, code: string): void => {
    checks.push(Object.freeze({ checkId, passed, detail }));
    if (!passed) codes.push(code);
  };
  if (!isRecord(manifest)) {
    return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"], checks: [], replayedArmCount: 0, replayedComponentExecutionCount: 0 };
  }
  const { m568MultigenSealedLedgerManifestSha256: claimed, ...rest } = manifest;
  note("MANIFEST_SEAL", typeof claimed === "string" && SHA256_RE.test(claimed) && claimed === sha256Json(rest), "manifest seal recomputed", "REJECTED_MANIFEST_SEAL_MISMATCH");
  codes.push(...auditHonesty(manifest.honesty));

  const ledgerRaw = manifest.ledger;
  if (!isRecord(ledgerRaw) || !Array.isArray(ledgerRaw.entries) || !Array.isArray(ledgerRaw.payloads)) {
    note("HASH_CHAIN", false, "ledger malformed", "REJECTED_MALFORMED_LEDGER");
    return { accepted: false, rejectionCodes: codes, checks: Object.freeze(checks), replayedArmCount: 0, replayedComponentExecutionCount: 0 };
  }
  const ledger = ledgerRaw as unknown as SealedMultigenLedger;
  note("LEDGER_GENESIS", ledger.genesisSha256 === MULTIGEN_LEDGER_GENESIS_SHA256, "genesis " + ledger.genesisSha256.slice(0, 12), "REJECTED_LEDGER_GENESIS");
  let linksOk = ledger.entries.length === ledger.payloads.length && ledger.entries.length === 8;
  let prev = MULTIGEN_LEDGER_GENESIS_SHA256;
  for (let i = 0; i < ledger.entries.length && linksOk; i++) {
    const e = ledger.entries[i];
    if (e.index !== i || e.prevEntrySha256 !== prev) linksOk = false;
    if (ledgerEntryHash(e.index, e.kind, e.payloadSha256, e.prevEntrySha256) !== e.entrySha256) linksOk = false;
    prev = e.entrySha256;
  }
  note("HASH_CHAIN_LINKS", linksOk && ledger.headSha256 === prev, ledger.entries.length + " hash links", "REJECTED_HASH_CHAIN_LINK");
  const payloadsOk =
    ledger.payloads.length === ledger.entries.length &&
    ledger.payloads.every((p, i) => sha256Json(p.payload) === p.payloadSha256 && p.payloadSha256 === ledger.entries[i].payloadSha256 && p.kind === ledger.entries[i].kind);
  note("PAYLOAD_DIGESTS", payloadsOk, "payload digests match entries", "REJECTED_PAYLOAD_DIGEST");
  note("HASH_CHAIN", verifyMultigenHashChain(ledger), "full chain verification", "REJECTED_HASH_CHAIN");

  // Taxonomy regenerated strictly from the seeds recorded in the ledger.
  const tax = payloadOf(ledger, "GENERATION_TAXONOMY_AND_DISJOINTNESS");
  const seedsMatch = isRecord(tax) && isRecord(tax.seeds) && sha256Json(tax.seeds) === sha256Json(GENERATION_SEEDS);
  note("LEDGER_SEEDS", seedsMatch, "recorded generation seeds match the deterministic generator", "REJECTED_LEDGER_SEEDS");
  const taxonomy = generateMultigenTaxonomy();
  const recordedInputs = isRecord(tax)
    ? ["gen1", "gen2", "gen3", "ood"].flatMap((k) => (Array.isArray(tax[k]) ? (tax[k] as unknown[]) : []))
    : [];
  const liveFamilies: GenerationWorkload[] = [...taxonomy.gen1, ...taxonomy.gen2, ...taxonomy.gen3, ...taxonomy.ood];
  const inputsMatch =
    recordedInputs.length === liveFamilies.length &&
    liveFamilies.every((f, i) => isRecord(recordedInputs[i]) && (recordedInputs[i] as Record<string, unknown>).inputSha256 === f.inputSha256 && (recordedInputs[i] as Record<string, unknown>).familyId === f.familyId);
  note("TAXONOMY_REGENERATED", inputsMatch, liveFamilies.length + " families regenerated from ledger seeds", "REJECTED_TAXONOMY_MISMATCH");
  const componentHashes = liveFamilies.flatMap((f) => f.components.map((c) => c.inputSha256));
  const disjoint = new Set(componentHashes).size === componentHashes.length && isRecord(tax) && isRecord(tax.disjointness) && tax.disjointness.allInputsDisjoint === true;
  note("GENERATION_DISJOINTNESS", disjoint, new Set(componentHashes).size + "/" + componentHashes.length + " component inputs unique", "REJECTED_DATASET_LEAKAGE");

  const { slots, priors1, priors2 } = collectArms(ledger);
  note("ARM_COUNT", slots.length === 8 && priors1 !== null && priors2 !== null, slots.length + " recorded arms", "REJECTED_MISSING_ARM");

  // Rebuild sealed priors from recorded arms.
  const byLabel = new Map(slots.map((s) => [s.label, s.arm]));
  const g1 = byLabel.get("GEN1_COLD");
  const g2c = byLabel.get("GEN2_COLD");
  const g2g = byLabel.get("GEN2_GUIDED");
  let priorsOk = false;
  if (g1 !== undefined && g2c !== undefined && g2g !== undefined && priors1 !== null && priors2 !== null) {
    const rebuilt1 = sealPriorStore("SEALED_AFTER_GEN_1", [g1], EMPTY_PRIOR_STORE);
    const rebuilt2 = sealPriorStore("SEALED_AFTER_GEN_2", [g2c, g2g], rebuilt1);
    const storeSeal = (s: SealedPriorStore): boolean => s.storeSha256 === sha256Json({ source: s.source, records: s.records });
    priorsOk = rebuilt1.storeSha256 === priors1.storeSha256 && rebuilt2.storeSha256 === priors2.storeSha256 && storeSeal(priors1) && storeSeal(priors2);
  }
  note("SEALED_PRIOR_INTEGRITY", priorsOk, "prior stores rebuilt from recorded arms and sealed", "REJECTED_PRIOR_STORE_MISMATCH");

  const familyIndex = new Map<string, GenerationWorkload>(liveFamilies.map((f) => [f.familyId, f]));
  let conservationOk = slots.length === 8;
  let oracleOk = slots.length === 8;
  let constructionOk = slots.length === 8;
  let advantageOk = slots.length === 8;
  let reexecOk = slots.length === 8;
  let recordsOk = slots.length === 8;
  let rerunOk = slots.length === 8;

  for (const { label, arm } of slots) {
    const store: SealedPriorStore =
      arm.priorSource === "SEALED_AFTER_GEN_1" && priors1 !== null
        ? priors1
        : arm.priorSource === "SEALED_AFTER_GEN_2" && priors2 !== null
          ? priors2
          : EMPTY_PRIOR_STORE;
    if (arm.priorSource !== "NONE" && store.source !== arm.priorSource) rerunOk = false;
    let sumConstruct = 0;
    let sumLookup = 0;
    let exec0 = 0;
    let exec1 = 0;
    let useful0 = 0;
    let useful1 = 0;
    const rerunFamilies = [];
    for (const f of arm.families) {
      const live = familyIndex.get(f.familyId);
      if (live === undefined || live.inputSha256 !== f.inputSha256) {
        reexecOk = false;
        continue;
      }
      const baselines = baselineStrategiesFor(live);
      f.components.forEach((c, i) => {
        const comp = live.components[i];
        if (comp === undefined || comp.componentId !== c.componentId) {
          reexecOk = false;
          return;
        }
        const base = executeStrategy(comp.workload, baselines[i]);
        const sel = executeStrategy(comp.workload, c.selectedStrategy);
        const oracle = independentOracle(comp.workload);
        replayedComponentExecutionCount += 3;
        if (sha256Float64(base.output) !== c.baselineOutputSha256 || sha256Float64(sel.output) !== c.selectedOutputSha256) reexecOk = false;
        if (base.cost.total !== c.baselineExecutionCost.total || sel.cost.total !== c.selectedExecutionCost.total) reexecOk = false;
        if (oracle.outputSha256 !== c.oracleSha256) oracleOk = false;
        if (!(c.baselineOracleExact && c.selectedOracleExact && c.baselineOutputSha256 === c.oracleSha256 && c.selectedOutputSha256 === c.oracleSha256)) oracleOk = false;
        for (const t of c.trials) {
          if (t.status === "SKIPPED_NEGATIVE_PRIOR") continue;
          const trial = executeStrategy(comp.workload, t.strategyId);
          replayedComponentExecutionCount += 1;
          if (sha256Float64(trial.output) !== t.outputSha256 || t.oracleSha256 !== oracle.outputSha256) reexecOk = false;
          if (t.executionCost === null || trial.cost.total !== t.executionCost.total) reexecOk = false;
        }
        const b = c.constructionBreakdown;
        const parts = b.synthesis.total + b.exploration.total + b.incumbentBaseline.total + b.oracle.total + b.lookup.total;
        if (parts !== c.constructionCost.total) constructionOk = false;
        if (c.priorConsulted ? b.lookup.total <= 0 : b.lookup.total !== 0) constructionOk = false;
        if (![c.constructionCost, c.baselineExecutionCost, c.selectedExecutionCost, b.lookup].every((x) => conservationResidual(x) === 0)) conservationOk = false;
        sumConstruct += c.constructionCost.total;
        sumLookup += b.lookup.total;
        exec0 += c.baselineExecutionCost.total;
        exec1 += c.selectedExecutionCost.total;
        useful0 += c.baselineOracleExact ? 1 : 0;
        useful1 += c.selectedOracleExact ? 1 : 0;
      });
      const { recordSha256, ...fbody } = f;
      if (sha256Json(fbody) !== recordSha256) recordsOk = false;
      const v0 = valueOf(f.verifiedUsefulBaseline, f.baselineExecutionCostTotal);
      const adv = advantageOf(valueOf(f.verifiedUsefulSuccessor, f.constructionCost.total + f.selectedExecutionCostTotal), v0);
      if (adv !== f.successorAdvantageSingleRun) advantageOk = false;
      if (f.singleRunVerdict !== (f.allOutputsOracleExact && adv > 0 ? "PROMOTED" : "NOT_PROMOTED")) advantageOk = false;
      rerunFamilies.push(constructFamily(live, arm.arm as ArmId, store));
    }
    if (sumConstruct !== arm.constructionCost.total || sumLookup !== arm.lookupCostTotal) constructionOk = false;
    if (exec0 !== arm.baselineExecutionCostTotal || exec1 !== arm.selectedExecutionCostTotal) reexecOk = false;
    const aggAdv = advantageOf(valueOf(useful1, arm.constructionCost.total + exec1), valueOf(useful0, exec0));
    if (round12(aggAdv) !== arm.successorAdvantageSingleRun) advantageOk = false;
    if (arm.singleRunVerdict !== (arm.allOutputsOracleExact && aggAdv > 0 ? "PROMOTED" : "NOT_PROMOTED")) advantageOk = false;
    const rerun = aggregateArm(arm.generation, arm.arm, store, rerunFamilies);
    if (sha256Json(rerun) !== sha256Json(arm)) rerunOk = false;
    void label;
  }
  note("CPU_LIVE_STRATEGY_REEXECUTION", reexecOk, replayedComponentExecutionCount + " recorded strategy executions replayed on CPU_LIVE", "REJECTED_REEXECUTION_MISMATCH");
  note("INDEPENDENT_ORACLE_EXACTNESS", oracleOk, "every recorded output SHA-256 equals the independent oracle", "REJECTED_ORACLE_MISMATCH");
  note("FIVE_TERM_COST_CONSERVATION", conservationOk, "compute + memory + network + coordination + overhead = total", "REJECTED_COST_CONSERVATION");
  note("CONSTRUCTION_AND_LOOKUP_COST_INCLUDED", constructionOk, "construction breakdown sums and lookup charged on guided arms", "REJECTED_CONSTRUCTION_COST_OMITTED");
  note("FAMILY_RECORD_SEALS", recordsOk, "family record digests recomputed", "REJECTED_FAMILY_RECORD_SEAL");
  note("SUCCESSOR_ADVANTAGE_AND_VERDICT", advantageOk, "net Successor Advantage and verdicts recomputed with full cost", "REJECTED_ADVANTAGE_MISMATCH");
  note("DETERMINISTIC_ARM_RECONSTRUCTION", rerunOk, "every arm reconstructed from ledger priors equals the sealed arm", "REJECTED_ARM_RECONSTRUCTION_MISMATCH");

  const ood = payloadOf(ledger, "OOD_NON_WIN_CONTROL");
  const oodCold = byLabel.get("OOD_COLD");
  const oodGuided = byLabel.get("OOD_GUIDED");
  const oodOk =
    isRecord(ood) &&
    oodCold !== undefined &&
    oodGuided !== undefined &&
    oodCold.singleRunVerdict === "NOT_PROMOTED" &&
    oodGuided.singleRunVerdict === "NOT_PROMOTED" &&
    oodCold.families.every((f) => f.baselineRetained) &&
    oodGuided.families.every((f) => f.baselineRetained) &&
    oodCold.breakEvenRunCount === null;
  note("OOD_NON_WIN_PRESERVED", oodOk, "OOD control retained baseline and NOT_PROMOTED", "REJECTED_OOD_NON_WIN_SUPPRESSED");

  const verdicts = payloadOf(ledger, "MULTIGEN_VERDICTS");
  const verdictsOk =
    isRecord(verdicts) &&
    Array.isArray(verdicts.arms) &&
    verdicts.arms.length === 8 &&
    verdicts.oodNonWinPreserved === true &&
    slots.every(({ arm }, i) => {
      const a = (verdicts.arms as unknown[])[i];
      return isRecord(a) && a.singleRunVerdict === arm.singleRunVerdict && a.constructionCostTotal === arm.constructionCost.total && a.successorAdvantageSingleRun === arm.successorAdvantageSingleRun;
    });
  note("VERDICT_ENTRY_CONSISTENT", verdictsOk, "verdict entry agrees with every recorded arm", "REJECTED_VERDICT_ENTRY_MISMATCH");

  const upstream = manifest.canonicalUpstreamRoots;
  const upstreamOk =
    Array.isArray(upstream) &&
    upstream.length === 7 &&
    upstream.every((u) => isRecord(u) && typeof u.merkleRootSha256 === "string" && typeof u.canonicalPrefix === "string" && u.merkleRootSha256.startsWith(u.canonicalPrefix)) &&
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

  return {
    accepted: codes.length === 0,
    rejectionCodes: Object.freeze(codes),
    checks: Object.freeze(checks),
    replayedArmCount: slots.length,
    replayedComponentExecutionCount,
  };
}

type MutableManifest = Record<string, unknown>;

function cloneManifest(): MutableManifest {
  return JSON.parse(JSON.stringify(buildM568MultigenSealedLedgerManifest())) as MutableManifest;
}

function ledgerOf(m: MutableManifest): { entries: Record<string, unknown>[]; payloads: Record<string, unknown>[] } {
  return m.ledger as { entries: Record<string, unknown>[]; payloads: Record<string, unknown>[] };
}

let cached: M569MultigenReplayVerifierManifest | null = null;

export function buildM569MultigenReplayVerifierManifest(): M569MultigenReplayVerifierManifest {
  if (cached !== null) return cached;
  const source = buildM568MultigenSealedLedgerManifest();
  const replay = replaySealedMultigenLedger(source);

  const probes: TamperProbeResult[] = [];
  const runProbe = (probeId: string, target: string, mutate: (m: MutableManifest) => void): void => {
    const m = cloneManifest();
    mutate(m);
    const r = replaySealedMultigenLedger(m);
    probes.push(Object.freeze({ probeId, target, rejected: !r.accepted, rejectionCodes: r.rejectionCodes }));
  };
  runProbe("T01_LEDGER_ENTRY_HASH_BIT_FLIP", "ledger.entries[3].entrySha256", (m) => {
    const l = ledgerOf(m);
    l.entries[3].entrySha256 = flipHex(String(l.entries[3].entrySha256));
  });
  runProbe("T02_LEDGER_PREV_LINK_BIT_FLIP", "ledger.entries[5].prevEntrySha256", (m) => {
    const l = ledgerOf(m);
    l.entries[5].prevEntrySha256 = flipHex(String(l.entries[5].prevEntrySha256));
  });
  runProbe("T03_PAYLOAD_DIGEST_BIT_FLIP", "ledger.payloads[1].payloadSha256", (m) => {
    const l = ledgerOf(m);
    l.payloads[1].payloadSha256 = flipHex(String(l.payloads[1].payloadSha256));
  });
  runProbe("T04_MERKLE_LEAF_ANCHOR_BIT_FLIP", "lineage.leaves[0].anchorSha256", (m) => {
    const lin = m.lineage as { leaves: Record<string, unknown>[] };
    lin.leaves[0].anchorSha256 = flipHex(String(lin.leaves[0].anchorSha256));
  });
  runProbe("T05_INCLUSION_PROOF_SIBLING_BIT_FLIP", "lineage.inclusionProofs[2].steps[0].siblingSha256", (m) => {
    const lin = m.lineage as { inclusionProofs: { steps: Record<string, unknown>[] }[] };
    lin.inclusionProofs[2].steps[0].siblingSha256 = flipHex(String(lin.inclusionProofs[2].steps[0].siblingSha256));
  });
  runProbe("T06_RECORDED_OUTPUT_DIGEST_BIT_FLIP", "gen2 guided selectedOutputSha256 (resealed payload digest not updated)", (m) => {
    const l = ledgerOf(m);
    const p = l.payloads.find((x) => x.kind === "GEN_2_UNSEEN_M1_TO_M2_COLD_VS_GUIDED");
    if (p === undefined) throw new Error("M569: missing gen2 payload");
    const guided = (p.payload as { experienceGuided: { families: { components: Record<string, unknown>[] }[] } }).experienceGuided;
    const comp = guided.families[0].components[0];
    comp.selectedOutputSha256 = flipHex(String(comp.selectedOutputSha256));
  });

  const tamperRejectedCount = probes.filter((p) => p.rejected).length;
  const passedCheckCount = replay.checks.filter((c) => c.passed).length;
  const replayVerified = replay.accepted && passedCheckCount === replay.checks.length && tamperRejectedCount === 6 && probes.length === 6;
  const body = {
    contract: M569_CONTRACT,
    milestone: M569_MILESTONE,
    sequence: MG_SEQUENCE,
    pass: MG_PASS,
    prPosition: M569_PR_POSITION,
    sourceManifestSha256: source.m568MultigenSealedLedgerManifestSha256,
    ledgerHeadSha256: source.ledger.headSha256,
    merkleRootSha256: source.lineage.merkleRootSha256,
    checks: replay.checks,
    passedCheckCount,
    checkCount: replay.checks.length,
    replayedArmCount: replay.replayedArmCount,
    replayedComponentExecutionCount: replay.replayedComponentExecutionCount,
    replayVerified,
    tamperProbes: Object.freeze(probes),
    tamperProbeCount: probes.length,
    tamperRejectedCount,
    allTamperProbesRejected: tamperRejectedCount === probes.length,
    verdict: replayVerified ? ("REPLAY_VERIFIED" as const) : ("REPLAY_REJECTED" as const),
    honesty: SUCCESSOR_HONESTY,
    honestyFooter: SMP_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  cached = deepFreeze({ ...body, m569MultigenReplayVerifierManifestSha256: sha256Json(body) });
  return cached;
}

export function verifyM569MultigenReplayVerifierManifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m569MultigenReplayVerifierManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = buildM569MultigenReplayVerifierManifest();
  if (claimed !== live.m569MultigenReplayVerifierManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  if (candidate.verdict !== "REPLAY_VERIFIED") codes.push("REJECTED_REPLAY_NOT_VERIFIED");
  codes.push(...auditHonesty(candidate.honesty));
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

void sha256Text;
