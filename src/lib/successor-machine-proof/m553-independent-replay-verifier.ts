/**
 * M553: Standalone deterministic replay verifier for the sealed successor ledger.
 *
 * M547-M561 Autonomous Successor Machine Proof, Pass 2, PR 2 of 5.
 *
 * Reconstructs and verifies the entire M_0 -> M_1 proof from the sealed ledger:
 * every hash link, payload digest, five-term cost conservation, independent oracle exactness,
 * construction-cost inclusion, Successor Advantage, and the promotion verdict.
 * The verifier also re-executes the recorded strategies on CPU_LIVE from the workload seed
 * stored in the ledger and requires the replayed digests and costs to match the sealed entries.
 * Any single-bit tamper fails closed.
 */
import {
  addCosts,
  auditHonesty,
  buildM552SealedSuccessorLedgerManifest,
  CANDIDATE_STRATEGIES,
  conservationResidual,
  describeWorkload,
  executeStrategy,
  generateWorkloads,
  independentOracle,
  isRecord,
  ledgerEntryHash,
  LEDGER_GENESIS_SHA256,
  M0_STRATEGY,
  round12,
  sha256Float64,
  sha256Json,
  sha256Text,
  SMP_CLASS_IDS,
  SMP_HONESTY_FOOTER,
  SMP_SEQUENCE,
  SUCCESSOR_HONESTY,
  verifyHashChain,
  verifyInclusionProof,
  type ClassSuccessorRecord,
  type FiveTermCost,
  type M552SealedSuccessorLedgerManifest,
  type SealedSuccessorLedger,
  type SmpClassId,
  type StrategyId,
  type SuccessorHonestyBlock,
} from "./m552-sealed-successor-ledger";

export const M553_CONTRACT = "aethel.successor-machine-proof.m553-independent-replay-verifier/1" as const;
export const M553_MILESTONE = "M553" as const;
export const M553_PASS = "PASS_2_SEALED_LEDGER_REPLAY_AMORTIZATION_ANTI_OVERCLAIM_API" as const;
export const M553_PR_POSITION = "Pass 2, PR 2 of 5" as const;

export interface ReplayCheck {
  readonly checkId: string;
  readonly passed: boolean;
  readonly detail: string;
}

export interface M553ReplayVerifierManifest {
  readonly contract: typeof M553_CONTRACT;
  readonly milestone: typeof M553_MILESTONE;
  readonly sequence: typeof SMP_SEQUENCE;
  readonly pass: typeof M553_PASS;
  readonly prPosition: typeof M553_PR_POSITION;
  readonly sourceManifestSha256: string;
  readonly ledgerHeadSha256: string;
  readonly merkleRootSha256: string;
  readonly checks: readonly ReplayCheck[];
  readonly passedCheckCount: number;
  readonly checkCount: number;
  readonly replayVerified: boolean;
  readonly tamperProbes: readonly Readonly<{ probeId: string; rejected: boolean; rejectionCodes: readonly string[] }>[];
  readonly tamperProbeCount: number;
  readonly tamperRejectedCount: number;
  readonly allTamperProbesRejected: boolean;
  readonly verdict: "REPLAY_VERIFIED" | "REPLAY_REJECTED";
  readonly honesty: SuccessorHonestyBlock;
  readonly honestyFooter: typeof SMP_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m553IndependentReplayVerifierManifestSha256: string;
}

function payloadOf(ledger: SealedSuccessorLedger, kind: string): unknown {
  const hit = ledger.payloads.find((p) => p.kind === kind);
  return hit === undefined ? undefined : hit.payload;
}

function costTotal(value: unknown): number | null {
  if (!isRecord(value) || typeof value.total !== "number") return null;
  return value.total;
}

function flipHex(hex: string): string {
  return (hex.startsWith("0") ? "1" : "0") + hex.slice(1);
}

export interface ReplayVerification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
  readonly checks: readonly ReplayCheck[];
}

export function replaySealedSuccessorLedger(manifest: unknown): ReplayVerification {
  const checks: ReplayCheck[] = [];
  const codes: string[] = [];
  const note = (checkId: string, passed: boolean, detail: string, code: string): void => {
    checks.push(Object.freeze({ checkId, passed, detail }));
    if (!passed) codes.push(code);
  };

  if (!isRecord(manifest)) {
    return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"], checks: [] };
  }
  const { m552SealedSuccessorLedgerManifestSha256: claimed, ...rest } = manifest;
  note(
    "MANIFEST_SEAL",
    typeof claimed === "string" && claimed === sha256Json(rest),
    "manifest seal recomputed",
    "REJECTED_MANIFEST_SEAL_MISMATCH",
  );

  const ledgerUnknown = manifest.ledger;
  if (!isRecord(ledgerUnknown)) {
    note("LEDGER_PRESENT", false, "ledger missing", "REJECTED_MALFORMED_LEDGER");
    return { accepted: false, rejectionCodes: codes, checks };
  }
  const ledger = ledgerUnknown as unknown as SealedSuccessorLedger;
  note("HASH_CHAIN", verifyHashChain(ledger), "every hash link and payload digest", "REJECTED_HASH_CHAIN");
  note("GENESIS", ledger.genesisSha256 === LEDGER_GENESIS_SHA256, "genesis anchor", "REJECTED_GENESIS");

  const expectedKinds = [
    "WORKLOAD_SET",
    "M0_GENOME",
    "M0_CPU_LIVE_BENCHMARK",
    "DELTA_CONSTRUCTION_METERED",
    "M1_GENOME",
    "M1_CPU_LIVE_EXECUTION_AND_ORACLE",
    "VALUE_AND_SUCCESSOR_ADVANTAGE",
    "PROMOTION_VERDICT",
  ];
  const kinds = Array.isArray(ledger.entries) ? ledger.entries.map((e) => e.kind) : [];
  note("LEDGER_ORDER", stableKinds(kinds, expectedKinds), "ledger records M_0 through promotion in order", "REJECTED_LEDGER_ORDER");

  const workloads = generateWorkloads();
  const workloadPayload = payloadOf(ledger, "WORKLOAD_SET");
  let workloadMatch = isRecord(workloadPayload) && Array.isArray(workloadPayload.classes);
  if (workloadMatch && isRecord(workloadPayload) && Array.isArray(workloadPayload.classes)) {
    const described = workloads.map((w) => describeWorkload(w));
    workloadMatch = sha256Json(workloadPayload.classes) === sha256Json(described);
  }
  note("WORKLOAD_REPLAY", workloadMatch, "workload descriptors regenerated from the sealed seed", "REJECTED_WORKLOAD_MISMATCH");

  const classesUnknown = manifest.classes;
  if (!Array.isArray(classesUnknown) || classesUnknown.length !== SMP_CLASS_IDS.length) {
    note("CLASS_RECORDS", false, "class records missing", "REJECTED_CLASS_RECORDS");
    return { accepted: codes.length === 0, rejectionCodes: codes, checks };
  }
  const classes = classesUnknown as unknown as ClassSuccessorRecord[];

  let conservation = true;
  let oracleExact = true;
  let constructionIncluded = true;
  let advantageOk = true;
  let verdictOk = true;
  let executionReplay = true;

  for (let i = 0; i < classes.length; i++) {
    const c = classes[i];
    const workload = workloads.find((w) => w.classId === c.classId);
    if (workload === undefined) {
      executionReplay = false;
      continue;
    }
    if (conservationResidual(c.m0ExecutionCost) !== 0 || conservationResidual(c.m1ExecutionCost) !== 0 || conservationResidual(c.constructionCost) !== 0) {
      conservation = false;
    }
    const parts = c.constructionBreakdown;
    const partSum =
      parts.synthesis.total + parts.exploration.total + parts.incumbentBaseline.total + parts.oracle.total;
    if (partSum !== c.constructionCost.total || c.constructionCost.total <= 0) constructionIncluded = false;

    const m0 = executeStrategy(workload, c.m0Strategy);
    const m1 = executeStrategy(workload, c.m1Strategy);
    const oracle = independentOracle(workload);
    if (sha256Float64(m0.output) !== c.m0OutputSha256 || sha256Float64(m1.output) !== c.m1OutputSha256) executionReplay = false;
    if (m0.cost.total !== c.m0ExecutionCost.total || m1.cost.total !== c.m1ExecutionCost.total) executionReplay = false;
    if (oracle.outputSha256 !== c.oracleSha256) oracleExact = false;
    if (!(c.m0OracleExact && c.m1OracleExact && c.m0OutputSha256 === c.oracleSha256 && c.m1OutputSha256 === c.oracleSha256)) oracleExact = false;

    let synthesis = 0;
    let exploration = 0;
    for (const strategy of CANDIDATE_STRATEGIES[c.classId as SmpClassId]) {
      const descriptor = "delta-A:" + c.classId + ":" + M0_STRATEGY[c.classId as SmpClassId] + "->" + strategy;
      synthesis += descriptor.length + 1;
      exploration += executeStrategy(workload, strategy).cost.total;
    }
    const replayConstruct =
      synthesis + exploration + c.constructionBreakdown.incumbentBaseline.total + c.constructionBreakdown.oracle.total;
    if (replayConstruct !== c.constructionCost.total) constructionIncluded = false;

    const net = c.m1ExecutionCost.total + c.constructionCost.total;
    const valueNet = round12(c.verifiedUsefulComputationM1 / net);
    const adv = round12((c.valueNetM1SingleRun - c.valueM0) / c.valueM0);
    if (Math.abs(valueNet - c.valueNetM1SingleRun) > 1e-12 || adv !== c.successorAdvantageSingleRun) advantageOk = false;
    const expectedVerdict = c.m0OracleExact && c.m1OracleExact && c.successorAdvantageSingleRun > 0 ? "PROMOTED" : "NOT_PROMOTED";
    if (c.singleRunVerdict !== expectedVerdict) verdictOk = false;
  }

  note("FIVE_TERM_CONSERVATION", conservation, "Compute + Memory + Network + Coordination + Overhead equals total", "REJECTED_CONSERVATION");
  note("ORACLE_EXACTNESS", oracleExact, "independent SHA-256 oracle matches M_0 and M_1 outputs", "REJECTED_ORACLE");
  note("CONSTRUCTION_COST_INCLUDED", constructionIncluded, "C_construct equals synthesis + exploration + incumbent baseline + oracle", "REJECTED_CONSTRUCTION_COST");
  note("CPU_LIVE_EXECUTION_REPLAY", executionReplay, "recorded strategies re-executed on CPU_LIVE", "REJECTED_EXECUTION_REPLAY");
  note("SUCCESSOR_ADVANTAGE", advantageOk, "Successor Advantage recomputed from sealed values", "REJECTED_ADVANTAGE");
  note("PROMOTION_VERDICT", verdictOk, "promotion follows the fail-closed rule", "REJECTED_PROMOTION_VERDICT");

  const valuePayload = payloadOf(ledger, "VALUE_AND_SUCCESSOR_ADVANTAGE");
  const promotionPayload = payloadOf(ledger, "PROMOTION_VERDICT");
  const aggregate = manifest.aggregate;
  let ledgerAgrees = isRecord(valuePayload) && isRecord(promotionPayload) && isRecord(aggregate);
  if (ledgerAgrees && isRecord(valuePayload) && isRecord(aggregate)) {
    ledgerAgrees = sha256Json(valuePayload.aggregate) === sha256Json(aggregate);
  }
  if (ledgerAgrees && isRecord(promotionPayload) && isRecord(aggregate)) {
    ledgerAgrees = promotionPayload.aggregateVerdict === aggregate.singleRunVerdict;
  }
  note("LEDGER_AGREES_WITH_RECORDS", ledgerAgrees, "value and promotion entries match the class records", "REJECTED_LEDGER_RECORD_MISMATCH");

  const lineage = manifest.lineage;
  let proofsOk = isRecord(lineage) && Array.isArray(lineage.inclusionProofs) && typeof lineage.merkleRootSha256 === "string" && typeof lineage.leafCount === "number";
  if (proofsOk && isRecord(lineage) && Array.isArray(lineage.inclusionProofs) && typeof lineage.merkleRootSha256 === "string" && typeof lineage.leafCount === "number") {
    for (const proof of lineage.inclusionProofs) {
      if (!verifyInclusionProof(proof, lineage.merkleRootSha256, lineage.leafCount)) proofsOk = false;
    }
    if (lineage.inclusionProofs.length !== lineage.leafCount) proofsOk = false;
  }
  note("MERKLE_INCLUSION", proofsOk, "every inclusion proof recomputes the sealed root", "REJECTED_MERKLE_PROOF");

  codes.push(...auditHonesty(manifest.honesty).map((c) => "REJECTED_" + c));
  note("HONESTY", auditHonesty(manifest.honesty).length === 0, "Profile A/B/C honesty intact", "REJECTED_HONESTY");

  return { accepted: codes.length === 0, rejectionCodes: codes, checks: Object.freeze(checks) };
}

function stableKinds(actual: readonly string[], expected: readonly string[]): boolean {
  if (actual.length !== expected.length) return false;
  return actual.every((k, i) => k === expected[i]);
}

function cloneManifest(m: M552SealedSuccessorLedgerManifest): M552SealedSuccessorLedgerManifest {
  return JSON.parse(JSON.stringify(m)) as M552SealedSuccessorLedgerManifest;
}

function reseal(m: M552SealedSuccessorLedgerManifest): M552SealedSuccessorLedgerManifest {
  const { m552SealedSuccessorLedgerManifestSha256: _old, ...rest } = m;
  return { ...rest, m552SealedSuccessorLedgerManifestSha256: sha256Json(rest) };
}

export function runReplayTamperProbes(base: M552SealedSuccessorLedgerManifest): readonly Readonly<{ probeId: string; rejected: boolean; rejectionCodes: readonly string[] }>[] {
  const probes: { probeId: string; rejected: boolean; rejectionCodes: readonly string[] }[] = [];

  const entryTamper = cloneManifest(base);
  const entries = entryTamper.ledger.entries.map((e, i) => (i === 3 ? { ...e, entrySha256: flipHex(e.entrySha256) } : e));
  const tamperedLedger = { ...entryTamper, ledger: { ...entryTamper.ledger, entries } };
  const r1 = replaySealedSuccessorLedger(reseal(tamperedLedger));
  probes.push({ probeId: "TAMPER_LEDGER_ENTRY_HASH", rejected: !r1.accepted, rejectionCodes: r1.rejectionCodes });

  const payloadTamper = cloneManifest(base);
  const payloads = payloadTamper.ledger.payloads.map((p, i) =>
    i === 6 ? { ...p, payloadSha256: flipHex(p.payloadSha256) } : p,
  );
  const r2 = replaySealedSuccessorLedger(reseal({ ...payloadTamper, ledger: { ...payloadTamper.ledger, payloads } }));
  probes.push({ probeId: "TAMPER_PAYLOAD_DIGEST", rejected: !r2.accepted, rejectionCodes: r2.rejectionCodes });

  const costTamper = cloneManifest(base);
  const classes = costTamper.classes.map((c, i) =>
    i === 0
      ? {
          ...c,
          constructionCost: { ...c.constructionCost, total: 0, overhead: 0, compute: 0, memory: 0, network: 0, coordination: 0 },
        }
      : c,
  );
  const r3 = replaySealedSuccessorLedger(reseal({ ...costTamper, classes }));
  probes.push({ probeId: "TAMPER_HIDDEN_CONSTRUCTION_COST", rejected: !r3.accepted, rejectionCodes: r3.rejectionCodes });

  const verdictTamper = cloneManifest(base);
  const flippedClasses = verdictTamper.classes.map((c, i) =>
    i === 0 ? { ...c, singleRunVerdict: c.singleRunVerdict === "PROMOTED" ? ("NOT_PROMOTED" as const) : ("PROMOTED" as const) } : c,
  );
  const r4 = replaySealedSuccessorLedger(reseal({ ...verdictTamper, classes: flippedClasses }));
  probes.push({ probeId: "TAMPER_PROMOTION_VERDICT", rejected: !r4.accepted, rejectionCodes: r4.rejectionCodes });

  const proofTamper = cloneManifest(base);
  const proofs = proofTamper.lineage.inclusionProofs.map((p, i) =>
    i === 0 && p.steps.length > 0
      ? { ...p, steps: p.steps.map((s, j) => (j === 0 ? { ...s, siblingSha256: flipHex(s.siblingSha256) } : s)) }
      : p,
  );
  const r5 = replaySealedSuccessorLedger(reseal({ ...proofTamper, lineage: { ...proofTamper.lineage, inclusionProofs: proofs } }));
  probes.push({ probeId: "TAMPER_MERKLE_PROOF", rejected: !r5.accepted, rejectionCodes: r5.rejectionCodes });

  const honestyTamper = cloneManifest(base);
  const r6 = replaySealedSuccessorLedger(reseal({ ...honestyTamper, honesty: { ...honestyTamper.honesty, claimedAchievedSavings: true as unknown as false } }));
  probes.push({ probeId: "TAMPER_SAVINGS_CLAIM", rejected: !r6.accepted, rejectionCodes: r6.rejectionCodes });

  return Object.freeze(probes.map((p) => Object.freeze(p)));
}

let cached: M553ReplayVerifierManifest | null = null;

export function buildM553IndependentReplayVerifierManifest(): M553ReplayVerifierManifest {
  if (cached !== null) return cached;
  const source = buildM552SealedSuccessorLedgerManifest();
  const replay = replaySealedSuccessorLedger(source);
  const tamperProbes = runReplayTamperProbes(source);
  const tamperRejectedCount = tamperProbes.filter((p) => p.rejected).length;
  const passedCheckCount = replay.checks.filter((c) => c.passed).length;
  const replayVerified = replay.accepted && tamperRejectedCount === tamperProbes.length;
  const body = {
    contract: M553_CONTRACT,
    milestone: M553_MILESTONE,
    sequence: SMP_SEQUENCE,
    pass: M553_PASS,
    prPosition: M553_PR_POSITION,
    sourceManifestSha256: source.m552SealedSuccessorLedgerManifestSha256,
    ledgerHeadSha256: source.ledger.headSha256,
    merkleRootSha256: source.lineage.merkleRootSha256,
    checks: replay.checks,
    passedCheckCount,
    checkCount: replay.checks.length,
    replayVerified: replay.accepted,
    tamperProbes,
    tamperProbeCount: tamperProbes.length,
    tamperRejectedCount,
    allTamperProbesRejected: tamperRejectedCount === tamperProbes.length,
    verdict: replayVerified ? ("REPLAY_VERIFIED" as const) : ("REPLAY_REJECTED" as const),
    honesty: SUCCESSOR_HONESTY,
    honestyFooter: SMP_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  cached = Object.freeze({ ...body, m553IndependentReplayVerifierManifestSha256: sha256Json(body) });
  return cached;
}

export function verifyM553IndependentReplayVerifierManifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m553IndependentReplayVerifierManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = buildM553IndependentReplayVerifierManifest();
  if (claimed !== live.m553IndependentReplayVerifierManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  if (candidate.verdict !== "REPLAY_VERIFIED") codes.push("REJECTED_REPLAY_NOT_VERIFIED");
  codes.push(...auditHonesty(candidate.honesty));
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

void addCosts;
void costTotal;
void ledgerEntryHash;
void sha256Text;
void (null as unknown as FiveTermCost | null);
void (null as unknown as StrategyId | null);
