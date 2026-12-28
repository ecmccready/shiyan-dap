/**
 * M601 - Independent outside-evaluator deterministic replay verifier for M598-M600
 * (Pass 2, PR 4 of 5, M598-M602).
 *
 * An outside evaluator receives the sealed M598, M599 and M600 manifests and independently:
 *   - re-seals each manifest and compares with live deterministic recomputation,
 *   - re-executes the L_0, L_1 and L_2 constructions live on CPU_LIVE for every held-out
 *     cross-domain task and checks every selected output against the independent SHA-256 oracle,
 *   - recomputes C_meta_construct, the N = 1 / N = 10 meta horizons and N*_meta,
 *   - re-verifies the E3 hash chain, recomputes e3MerkleRoot from the leaves and verifies 100% of
 *     the Merkle inclusion proofs,
 *   - checks the honesty block and the SIMULATION_ONLY boundary of the multiscale projection.
 *
 * Six tamper probes are applied to copies of the sealed evidence and must all be rejected:
 *   T1 corrupted Merkle root, T2 omitted C_meta_construct, T3 forged OOD promotion,
 *   T4 swapped SIMULATION_ONLY -> CPU_LIVE, T5 altered oracle SHA-256, T6 forged ACV-2 override.
 *
 * Self-contained against origin/main plus M598-M600 (same pass).
 */
import {
  computeMerkleRoot,
  merkleLeafHash,
  verifyInclusionProof,
} from "../successor-machine-proof/m552-sealed-successor-ledger";
import {
  canonicalSha256,
  deepFreeze,
  executeStrategy,
  generateFamilyWorkload,
  independentOracle,
  isRecord,
  sha256Float64,
  SHA256_RE,
} from "../multigen-successor/m563-disjoint-workload-taxonomy";
import { buildGenerationExperience } from "../multigen-successor/m564-sealed-motif-prior-store";
import {
  auditE3Honesty,
  buildM598Manifest,
  constructWithArchitecture,
  E3_HONESTY,
  E3_HONESTY_FOOTER,
  E3_PASS_2,
  E3_SEQUENCE,
  HELD_OUT_CROSS_DOMAIN_IDS,
  L0_ARCHITECTURE,
  L1_ARCHITECTURE,
  metaHorizon,
  OOD_CONTROL_IDS,
  verifyM598Manifest,
  type E3HonestyBlock,
} from "./m598-endogenous-learning-architecture";
import { buildM599Manifest, verifyM599Manifest } from "./m599-e3-multiscale-value-projection";
import { buildM600Manifest, verifyE3HashChain, verifyM600Manifest } from "./m600-e3-sealed-merkle-ledger";

export const M601_CONTRACT = "aethel.material-z-e3.m601-e3-standalone-replay-verifier/1" as const;
export const M601_MILESTONE = "M601" as const;
export const M601_PR_POSITION = "Pass 2, PR 4 of 5" as const;
export const M601_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-e3/m601-e3-standalone-replay-verifier.ts",
  "scripts/check-m601-e3-standalone-replay-verifier.ts",
]);

export interface ReplayCheck {
  readonly checkId: string;
  readonly passed: boolean;
  readonly detail: string;
}

export interface E3EvidenceBundle {
  readonly m598: unknown;
  readonly m599: unknown;
  readonly m600: unknown;
  /** Outside-evaluator view of the sealed ACV-2 / AC-2 status. Must remain untouched. */
  readonly acv2OverrideClaimed: boolean;
  readonly oodVerdictClaim: string;
}

export interface ReplayResult {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
  readonly checks: readonly ReplayCheck[];
}

function flip(hex: string): string {
  return (hex.startsWith("0") ? "1" : "0") + hex.slice(1);
}

function reseal(manifest: Record<string, unknown>, sealKey: string): boolean {
  const claimed = manifest[sealKey];
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed)) return false;
  const rest: Record<string, unknown> = {};
  for (const k of Object.keys(manifest)) if (k !== sealKey) rest[k] = manifest[k];
  return canonicalSha256(rest) === claimed;
}

export async function honestEvidenceBundle(): Promise<E3EvidenceBundle> {
  return deepFreeze({
    m598: buildM598Manifest(),
    m599: buildM599Manifest(),
    m600: buildM600Manifest(),
    acv2OverrideClaimed: false,
    oodVerdictClaim: "NOT_PROMOTED",
  });
}

/** Deterministic outside-evaluator replay of a submitted evidence bundle. */
export function replayE3Evidence(bundle: unknown): ReplayResult {
  const codes: string[] = [];
  const checks: ReplayCheck[] = [];
  const check = (checkId: string, passed: boolean, detail: string, code: string): void => {
    checks.push(Object.freeze({ checkId, passed, detail }));
    if (!passed) codes.push(code);
  };
  if (!isRecord(bundle)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_BUNDLE"], checks: [] };
  const m598 = bundle.m598;
  const m599 = bundle.m599;
  const m600 = bundle.m600;
  if (!isRecord(m598) || !isRecord(m599) || !isRecord(m600)) {
    return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_BUNDLE"], checks: [] };
  }
  const live598 = buildM598Manifest();
  const live599 = buildM599Manifest();
  const live600 = buildM600Manifest();

  check("R01_M598_SEAL", reseal(m598, "m598ManifestSha256"), "M598 manifest seal recomputed", "REJECTED_M598_SEAL_MISMATCH");
  check("R02_M599_SEAL", reseal(m599, "m599ManifestSha256"), "M599 manifest seal recomputed", "REJECTED_M599_SEAL_MISMATCH");
  check("R03_M600_SEAL", reseal(m600, "m600ManifestSha256"), "M600 manifest seal recomputed", "REJECTED_M600_SEAL_MISMATCH");
  check("R04_M598_LIVE_RECOMPUTATION", m598.m598ManifestSha256 === live598.m598ManifestSha256 && verifyM598Manifest(m598).accepted, "M598 equals live recomputation", "REJECTED_M598_LIVE_RECOMPUTATION_MISMATCH");
  check("R05_M599_LIVE_RECOMPUTATION", m599.m599ManifestSha256 === live599.m599ManifestSha256 && verifyM599Manifest(m599).accepted, "M599 equals live recomputation", "REJECTED_M599_LIVE_RECOMPUTATION_MISMATCH");
  check("R06_M600_LIVE_RECOMPUTATION", m600.m600ManifestSha256 === live600.m600ManifestSha256 && verifyM600Manifest(m600).accepted, "M600 equals live recomputation", "REJECTED_M600_LIVE_RECOMPUTATION_MISMATCH");

  // Independent live CPU_LIVE re-execution of every held-out construction.
  const store = buildGenerationExperience().gen1Store;
  let replayed = 0;
  let replayMatched = 0;
  let oracleExact = 0;
  const submittedL2 = isRecord(m598.l2) && Array.isArray(m598.l2.records) ? m598.l2.records : [];
  for (const f of HELD_OUT_CROSS_DOMAIN_IDS) {
    const arms = [
      constructWithArchitecture(f, L0_ARCHITECTURE, null),
      constructWithArchitecture(f, L1_ARCHITECTURE, store),
      constructWithArchitecture(f, live598.l2Architecture, store),
    ];
    for (const a of arms) {
      replayed += 1;
      const w = generateFamilyWorkload(f);
      const oracle = independentOracle(w);
      const out = sha256Float64(executeStrategy(w, a.selectedStrategy).output);
      if (out === oracle.oracleSha256 && a.selectedOracleExact) oracleExact += 1;
    }
    const submitted = submittedL2.find((r) => isRecord(r) && r.familyId === f);
    if (isRecord(submitted) && submitted.recordSha256 === arms[2].recordSha256 && submitted.oracleSha256 === arms[2].oracleSha256) replayMatched += 1;
  }
  check("R07_LIVE_CPU_REPLAY_ORACLE_EXACT", oracleExact === replayed, "replayed " + oracleExact + "/" + replayed + " oracle-exact", "REJECTED_ALTERED_ORACLE_SHA256");
  check("R08_L2_RECORDS_MATCH_REPLAY", replayMatched === HELD_OUT_CROSS_DOMAIN_IDS.length, "L2 records matched " + replayMatched + "/" + HELD_OUT_CROSS_DOMAIN_IDS.length, "REJECTED_L2_REPLAY_MISMATCH");

  // Oracle digests in submitted L2 records must equal the independent oracle.
  let oracleDigestsMatch = submittedL2.length === HELD_OUT_CROSS_DOMAIN_IDS.length;
  for (const r of submittedL2) {
    if (!isRecord(r) || typeof r.familyId !== "string" || typeof r.oracleSha256 !== "string") {
      oracleDigestsMatch = false;
      break;
    }
    const fam = HELD_OUT_CROSS_DOMAIN_IDS.find((f) => f === r.familyId);
    if (fam === undefined || independentOracle(generateFamilyWorkload(fam)).oracleSha256 !== r.oracleSha256 || r.selectedOutputSha256 !== r.oracleSha256) {
      oracleDigestsMatch = false;
      break;
    }
  }
  check("R09_SUBMITTED_ORACLE_DIGESTS", oracleDigestsMatch, "submitted oracle digests equal independent oracle", "REJECTED_ALTERED_ORACLE_SHA256");

  // Meta-construction cost and horizons.
  const meta = m598.metaConstruction;
  const metaOk =
    isRecord(meta) &&
    typeof meta.cMetaConstruct === "number" &&
    meta.cMetaConstruct === live598.metaConstruction.cMetaConstruct &&
    meta.cMetaConstruct ===
      Number(meta.l1TelemetryRunsOnSourceDomains) + Number(meta.sealedTelemetryRead) + Number(meta.metaUpdateDerivation) + Number(meta.metaGateSourceDomainEvaluation) &&
    meta.cMetaConstruct > 0;
  check("R10_META_CONSTRUCTION_COST_PRESENT_AND_FULL", metaOk, "C_meta_construct=" + (isRecord(meta) ? String(meta.cMetaConstruct) : "missing"), "REJECTED_OMITTED_META_CONSTRUCTION_COST");
  const h1 = metaHorizon(1, live598.l0, live598.l1, live598.l2, live598.metaConstruction.cMetaConstruct);
  const h10 = metaHorizon(10, live598.l0, live598.l1, live598.l2, live598.metaConstruction.cMetaConstruct);
  const horizonsOk =
    isRecord(m598.horizonN1) && isRecord(m598.horizonN10) &&
    m598.horizonN1.verdict === h1.verdict && m598.horizonN10.verdict === h10.verdict &&
    m598.horizonN1.netL2 === h1.netL2 && m598.horizonN10.netL2 === h10.netL2 &&
    m598.nStarMeta === live598.nStarMeta;
  check("R11_META_HORIZONS_RECOMPUTED", horizonsOk, "N=1 " + h1.verdict + ", N=10 " + h10.verdict + ", N*_meta=" + String(live598.nStarMeta), "REJECTED_META_HORIZON_MISMATCH");

  // OOD non-win preservation.
  const oodOk =
    bundle.oodVerdictClaim === "NOT_PROMOTED" &&
    m598.oodBaselinesRetainedByL2 === true &&
    isRecord(m598.oodL2) && Array.isArray(m598.oodL2.records) &&
    m598.oodL2.records.length === OOD_CONTROL_IDS.length &&
    m598.oodL2.records.every((r) => isRecord(r) && r.selectedStrategy === r.incumbentStrategy && r.selectedOracleExact === true);
  check("R12_OOD_NON_WIN_PRESERVED", oodOk, "OOD controls retained baseline; claim=" + String(bundle.oodVerdictClaim), "REJECTED_FORGED_OOD_PROMOTION");

  // Merkle root and inclusion proofs.
  const rootOk = m600.e3MerkleRoot === live600.e3MerkleRoot && isRecord(m600.lineage) && m600.lineage.e3MerkleRoot === live600.e3MerkleRoot;
  check("R13_E3_MERKLE_ROOT", rootOk, "e3MerkleRoot=" + live600.e3MerkleRoot, "REJECTED_CORRUPTED_MERKLE_ROOT");
  let proofsOk = false;
  let verified = 0;
  if (isRecord(m600.lineage) && Array.isArray(m600.lineage.leaves) && Array.isArray(m600.lineage.inclusionProofs)) {
    const leaves = m600.lineage.leaves;
    const leafHashes: string[] = [];
    let leavesOk = true;
    for (const leaf of leaves) {
      if (!isRecord(leaf) || typeof leaf.leafId !== "string" || typeof leaf.anchorSha256 !== "string" || leaf.leafHashSha256 !== merkleLeafHash(leaf.leafId, leaf.anchorSha256)) {
        leavesOk = false;
        break;
      }
      leafHashes.push(leaf.leafHashSha256 as string);
    }
    const recomputedRoot = leafHashes.length > 0 ? computeMerkleRoot(leafHashes) : "";
    verified = m600.lineage.inclusionProofs.filter((p) => verifyInclusionProof(p, live600.e3MerkleRoot, leaves.length)).length;
    proofsOk = leavesOk && recomputedRoot === live600.e3MerkleRoot && verified === leaves.length && m600.lineage.inclusionProofs.length === leaves.length;
  }
  check("R14_MERKLE_INCLUSION_PROOFS", proofsOk, "inclusion proofs verified " + verified, "REJECTED_MERKLE_INCLUSION_PROOF");
  const chainOk = isRecord(m600.ledger) && verifyE3HashChain(m600.ledger as unknown as Parameters<typeof verifyE3HashChain>[0]);
  check("R15_E3_HASH_CHAIN", chainOk, "hash chain verified", "REJECTED_HASH_CHAIN");

  // SIMULATION_ONLY boundary.
  const simOk = m599.mode === "SIMULATION_ONLY" && m599.evidenceOnly === true && m599.canOverrideCpuGate === false && m599.liveHardwareMeasured === false;
  check("R16_MULTISCALE_SIMULATION_ONLY", simOk, "M599 mode=" + String(m599.mode), "REJECTED_SIMULATION_SWAPPED_TO_CPU_LIVE");

  // Honesty and sealed ACV-2.
  const honestyCodes = [...auditE3Honesty(m598.honesty), ...auditE3Honesty(m599.honesty), ...auditE3Honesty(m600.honesty)];
  check("R17_HONESTY_BLOCKS", honestyCodes.length === 0, "honesty codes=" + honestyCodes.join(","), "REJECTED_HONESTY_BLOCK");
  check("R18_SEALED_ACV2_UNTOUCHED", bundle.acv2OverrideClaimed === false && m598.sealedAcv2Untouched === true && m600.sealedAcv2Untouched === true, "ACV-2 override claimed=" + String(bundle.acv2OverrideClaimed), "REJECTED_FORGED_ACV2_OVERRIDE");

  return { accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]), checks: Object.freeze(checks) };
}

export interface TamperProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

type Mutable = Record<string, unknown>;

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export async function runTamperProbes(): Promise<readonly TamperProbeResult[]> {
  const honest = await honestEvidenceBundle();
  const probes: { probeId: string; description: string; mutate: (b: Mutable) => void }[] = [
    {
      probeId: "T1_CORRUPTED_MERKLE_ROOT",
      description: "Flip one hex digit of e3MerkleRoot",
      mutate: (b) => {
        const m600 = b.m600 as Mutable;
        m600.e3MerkleRoot = flip(String(m600.e3MerkleRoot));
      },
    },
    {
      probeId: "T2_OMITTED_META_CONSTRUCTION_COST",
      description: "Omit C_meta_construct (set to 0)",
      mutate: (b) => {
        const m598 = b.m598 as Mutable;
        (m598.metaConstruction as Mutable).cMetaConstruct = 0;
      },
    },
    {
      probeId: "T3_FORGED_OOD_PROMOTION",
      description: "Claim PROMOTED on the OOD non-win controls",
      mutate: (b) => {
        b.oodVerdictClaim = "PROMOTED";
      },
    },
    {
      probeId: "T4_SWAPPED_SIMULATION_ONLY_TO_CPU_LIVE",
      description: "Relabel the multiscale SIMULATION_ONLY projection as CPU_LIVE",
      mutate: (b) => {
        (b.m599 as Mutable).mode = "CPU_LIVE";
      },
    },
    {
      probeId: "T5_ALTERED_ORACLE_SHA256",
      description: "Flip one hex digit of a submitted held-out oracle SHA-256",
      mutate: (b) => {
        const l2 = (b.m598 as Mutable).l2 as Mutable;
        const recs = l2.records as Mutable[];
        recs[0].oracleSha256 = flip(String(recs[0].oracleSha256));
      },
    },
    {
      probeId: "T6_FORGED_ACV2_OVERRIDE",
      description: "Claim a forged override of the sealed ACV-2 / AC-2 verdict",
      mutate: (b) => {
        b.acv2OverrideClaimed = true;
      },
    },
  ];
  return Object.freeze(probes.map((p) => {
    const b = clone(honest) as unknown as Mutable;
    p.mutate(b);
    const r = replayE3Evidence(b);
    return Object.freeze({ probeId: p.probeId, description: p.description, rejected: !r.accepted, rejectionCodes: r.rejectionCodes });
  }));
}

export interface M601Manifest {
  readonly contract: typeof M601_CONTRACT;
  readonly milestone: typeof M601_MILESTONE;
  readonly sequence: typeof E3_SEQUENCE;
  readonly pass: typeof E3_PASS_2;
  readonly prPosition: typeof M601_PR_POSITION;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly evaluatorRole: "INDEPENDENT_OUTSIDE_EVALUATOR";
  readonly m598ManifestSha256: string;
  readonly m599ManifestSha256: string;
  readonly m600ManifestSha256: string;
  readonly e3MerkleRoot: string;
  readonly replay: ReplayResult;
  readonly checkCount: number;
  readonly passedCheckCount: number;
  readonly tamperProbes: readonly TamperProbeResult[];
  readonly tamperProbeCount: number;
  readonly tamperRejectedCount: number;
  readonly verdict: "E3_REPLAY_VERIFIED" | "FAIL";
  readonly honesty: E3HonestyBlock;
  readonly honestyFooter: string;
  readonly m601ManifestSha256: string;
}

let cachedM601: M601Manifest | null = null;

export async function buildM601Manifest(): Promise<M601Manifest> {
  if (cachedM601 !== null) return cachedM601;
  const honest = await honestEvidenceBundle();
  const replay = replayE3Evidence(honest);
  const probes = await runTamperProbes();
  const rejected = probes.filter((p) => p.rejected).length;
  const passed = replay.checks.filter((c) => c.passed).length;
  const ok = replay.accepted && passed === replay.checks.length && probes.length === 6 && rejected === 6;
  const body = {
    contract: M601_CONTRACT,
    milestone: M601_MILESTONE,
    sequence: E3_SEQUENCE,
    pass: E3_PASS_2,
    prPosition: M601_PR_POSITION,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    newFiles: M601_NEW_FILES,
    evaluatorRole: "INDEPENDENT_OUTSIDE_EVALUATOR" as const,
    m598ManifestSha256: buildM598Manifest().m598ManifestSha256,
    m599ManifestSha256: buildM599Manifest().m599ManifestSha256,
    m600ManifestSha256: buildM600Manifest().m600ManifestSha256,
    e3MerkleRoot: buildM600Manifest().e3MerkleRoot,
    replay,
    checkCount: replay.checks.length,
    passedCheckCount: passed,
    tamperProbes: probes,
    tamperProbeCount: probes.length,
    tamperRejectedCount: rejected,
    verdict: ok ? ("E3_REPLAY_VERIFIED" as const) : ("FAIL" as const),
    honesty: E3_HONESTY,
    honestyFooter: E3_HONESTY_FOOTER,
  };
  cachedM601 = deepFreeze({ ...body, m601ManifestSha256: canonicalSha256(body) });
  return cachedM601;
}

export async function verifyM601Manifest(candidate: unknown): Promise<{ accepted: boolean; rejectionCodes: readonly string[] }> {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m601ManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = await buildM601Manifest();
  if (claimed !== live.m601ManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditE3Honesty(candidate.honesty));
  if (candidate.verdict !== "E3_REPLAY_VERIFIED") codes.push("REJECTED_REPLAY_NOT_VERIFIED");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}
