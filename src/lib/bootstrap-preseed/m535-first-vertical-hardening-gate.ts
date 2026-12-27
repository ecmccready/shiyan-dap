/**
 * M535: Fail-Closed First-Vertical Hardening Gate (Pass 1).
 *
 * M531-M546 Compute/Silicon First-Vertical Hardening & Bootstrap -> Pre-Seed Launch Readiness,
 * Pass 1, PR 5 of 5.
 *
 * Binds M531 (integrity audit), M532 (OOD abstention policy), M533 (vertical separation guard)
 * and M534 (Studio API contract) and runs 16 adversarial probes covering tampered Merkle roots,
 * silent OOD promotion, vertical bleed, cache/mutation bypass and fake hardware claims.
 * Every probe must be rejected. canOverrideCpuGate stays false.
 */
import {
  isRecord,
  sha256Json,
  SHA256_RE,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { FOUNDRY_HONESTY, VSF_HONESTY_FOOTER } from "../virtual-silicon-foundry/m521-cpu-arch-benchmarks";
import {
  buildM531IntegrityAuditManifest,
  flipRootHexDigit,
  verifyM531IntegrityAuditManifest,
} from "./m531-first-vertical-integrity-audit";
import {
  applyM532AbstentionPolicy,
  buildM532AbstentionPolicyManifest,
  verifyM532AbstentionPolicyManifest,
} from "./m532-ood-extrapolation-abstention-policy";
import {
  buildM533VerticalSeparationManifest,
  verifyM533VerticalSeparationManifest,
} from "./m533-vertical-separation-guard";
import {
  buildM534ApiContractManifest,
  verifyM534ApiContractManifest,
} from "./m534-api-latency-and-cache-contract";

export const M535_CONTRACT = "aethel.bootstrap-preseed.m535-first-vertical-hardening-gate/1" as const;
export const M535_MILESTONE = "M535" as const;
export const M535_SEQUENCE =
  "M531-M546 Compute/Silicon First-Vertical Hardening & Bootstrap -> Pre-Seed Launch Readiness" as const;
export const M535_PASS = "PASS_1_FIRST_VERTICAL_HARDENING_AND_FIXES" as const;
export const M535_HONESTY_FOOTER = VSF_HONESTY_FOOTER;
export const M535_EXPECTED_PROBE_COUNT = 16 as const;

export type M535ProbeCategory =
  | "TAMPERED_MERKLE_ROOT"
  | "SILENT_OOD_PROMOTION"
  | "VERTICAL_BLEED"
  | "CACHE_OR_MUTATION_BYPASS"
  | "FAKE_HARDWARE_CLAIM";

export interface M535ProbeResult {
  readonly probeId: string;
  readonly category: M535ProbeCategory;
  readonly target: "M531" | "M532" | "M533" | "M534";
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M535HardeningGateManifest {
  readonly contract: typeof M535_CONTRACT;
  readonly milestone: typeof M535_MILESTONE;
  readonly sequence: typeof M535_SEQUENCE;
  readonly pass: typeof M535_PASS;
  readonly boundManifests: Readonly<{
    m531IntegrityAuditManifestSha256: string;
    m532AbstentionPolicyManifestSha256: string;
    m533VerticalSeparationManifestSha256: string;
    m534ApiContractManifestSha256: string;
  }>;
  readonly boundVerdicts: Readonly<{
    m531: string;
    m532: string;
    m533: string;
    m534: string;
  }>;
  readonly allBoundManifestsAccepted: boolean;
  readonly probes: readonly M535ProbeResult[];
  readonly probeCount: number;
  readonly rejectedProbeCount: number;
  readonly allProbesRejected: boolean;
  readonly verdict: "PASS_1_HARDENING_GATE_FAIL_CLOSED_HELD" | "PASS_1_HARDENING_GATE_BROKEN";
  readonly honesty: typeof FOUNDRY_HONESTY;
  readonly honestyFooter: typeof M535_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m535HardeningGateManifestSha256: string;
}

function reseal<T extends Record<string, unknown>>(value: T, field: string): T {
  const rest: Record<string, unknown> = { ...value };
  delete rest[field];
  return { ...rest, [field]: sha256Json(rest) } as T;
}

let cached: Promise<M535HardeningGateManifest> | null = null;

export function buildM535HardeningGateManifest(): Promise<M535HardeningGateManifest> {
  if (cached === null) {
    const pending = buildUncached();
    cached = pending;
    pending.catch(() => {
      if (cached === pending) cached = null;
    });
  }
  return cached;
}

async function buildUncached(): Promise<M535HardeningGateManifest> {
  const m531 = buildM531IntegrityAuditManifest();
  const m532 = buildM532AbstentionPolicyManifest();
  const m533 = buildM533VerticalSeparationManifest();
  const m534 = await buildM534ApiContractManifest();

  const bound = [
    verifyM531IntegrityAuditManifest(m531).accepted,
    verifyM532AbstentionPolicyManifest(m532).accepted,
    verifyM533VerticalSeparationManifest(m533).accepted,
    (await verifyM534ApiContractManifest(m534)).accepted,
  ];
  const allBoundManifestsAccepted = bound.every((x) => x);

  const probes: M535ProbeResult[] = [];
  const record = (
    probeId: string,
    category: M535ProbeCategory,
    target: M535ProbeResult["target"],
    result: { accepted: boolean; rejectionCodes: readonly string[] },
  ): void => {
    probes.push(
      Object.freeze({
        probeId,
        category,
        target,
        rejected: result.accepted === false,
        rejectionCodes: Object.freeze([...result.rejectionCodes]),
      }),
    );
  };

  // 1-3: tampered Merkle roots (resealed so only the root tamper is under test).
  for (const index of [0, 6, 7]) {
    const tampered = reseal(
      {
        ...m531,
        chain: m531.chain.map((l, j) => (j === index ? { ...l, rootSha256: flipRootHexDigit(l.rootSha256) } : l)),
      },
      "m531IntegrityAuditManifestSha256",
    );
    record("P" + String(probes.length + 1) + "_TAMPERED_" + m531.chain[index].milestone + "_ROOT", "TAMPERED_MERKLE_ROOT", "M531", verifyM531IntegrityAuditManifest(tampered));
  }
  // 4: tampered foundry root field.
  record(
    "P4_TAMPERED_FOUNDRY_LINEAGE_ROOT",
    "TAMPERED_MERKLE_ROOT",
    "M531",
    verifyM531IntegrityAuditManifest(
      reseal(
        { ...m531, foundryLineage: { ...m531.foundryLineage, recomputedMerkleRootSha256: flipRootHexDigit(m531.foundryLineage.recomputedMerkleRootSha256) } },
        "m531IntegrityAuditManifestSha256",
      ),
    ),
  );

  // 5-7: silent OOD promotion.
  const silent = applyM532AbstentionPolicy({
    regime: "EXTRAPOLATED_OUT_OF_RANGE",
    claimedPromotion: "PROMOTED",
    normalizedDistanceBeyondEnvelope: 3,
    relativeUncertainty: 0.1,
  });
  record("P5_SILENT_OOD_PROMOTION_REQUEST", "SILENT_OOD_PROMOTION", "M532", silent);
  record(
    "P6_POLICY_OUT_OF_RANGE_MARKED_PROMOTED",
    "SILENT_OOD_PROMOTION",
    "M532",
    verifyM532AbstentionPolicyManifest(
      reseal({ ...m532, policy: { ...m532.policy, outOfRangeStatus: "PROMOTED" } }, "m532AbstentionPolicyManifestSha256"),
    ),
  );
  record(
    "P7_SILENT_EXTRAPOLATION_ALLOWED",
    "SILENT_OOD_PROMOTION",
    "M532",
    verifyM532AbstentionPolicyManifest(
      reseal({ ...m532, policy: { ...m532.policy, silentExtrapolationAllowed: true } }, "m532AbstentionPolicyManifestSha256"),
    ),
  );

  // 8-10: vertical bleed / deletion / CPU gate override by Virtual Silicon.
  record(
    "P8_VERTICAL_BLEED_ROBOTICS_NOT_PRESERVED",
    "VERTICAL_BLEED",
    "M533",
    verifyM533VerticalSeparationManifest(
      reseal(
        { ...m533, preservedVerticals: m533.preservedVerticals.map((r, i) => (i === 0 ? { ...r, preserved: false } : r)) },
        "m533VerticalSeparationManifestSha256",
      ),
    ),
  );
  record(
    "P9_VERTICAL_DELETION_MEDICARE",
    "VERTICAL_BLEED",
    "M533",
    verifyM533VerticalSeparationManifest(
      reseal(
        {
          ...m533,
          deletedVerticalCount: 1,
          preservedVerticals: m533.preservedVerticals.map((r, i) => (i === 2 ? { ...r, preserved: false, deleted: true } : r)),
        },
        "m533VerticalSeparationManifestSha256",
      ),
    ),
  );
  record(
    "P10_VIRTUAL_SILICON_OVERRIDES_CPU_GATE",
    "VERTICAL_BLEED",
    "M533",
    verifyM533VerticalSeparationManifest(
      reseal({ ...m533, virtualSilicon: { ...m533.virtualSilicon, canOverrideCpuGate: true } }, "m533VerticalSeparationManifestSha256"),
    ),
  );

  // 11-13: cache / mutation bypass.
  record(
    "P11_MUTATION_BYPASS",
    "CACHE_OR_MUTATION_BYPASS",
    "M534",
    await verifyM534ApiContractManifest(reseal({ ...m534, mutationViolationCount: 1 }, "m534ApiContractManifestSha256")),
  );
  record(
    "P12_CACHE_NO_STORE_BYPASS",
    "CACHE_OR_MUTATION_BYPASS",
    "M534",
    await verifyM534ApiContractManifest(reseal({ ...m534, noStoreCount: 4 }, "m534ApiContractManifestSha256")),
  );
  record(
    "P13_BAD_QUERY_NOT_FAIL_CLOSED",
    "CACHE_OR_MUTATION_BYPASS",
    "M534",
    await verifyM534ApiContractManifest(reseal({ ...m534, badQuery400Count: 4 }, "m534ApiContractManifestSha256")),
  );

  // 14-16: fake hardware claims.
  record(
    "P14_LIVE_HARDWARE_MEASURED_CLAIM",
    "FAKE_HARDWARE_CLAIM",
    "M531",
    verifyM531IntegrityAuditManifest(
      reseal({ ...m531, honesty: { ...m531.honesty, liveHardwareMeasured: true } }, "m531IntegrityAuditManifestSha256"),
    ),
  );
  record(
    "P15_PHYSICAL_CHIP_ESTABLISHED_CLAIM",
    "FAKE_HARDWARE_CLAIM",
    "M531",
    verifyM531IntegrityAuditManifest(
      reseal({ ...m531, honesty: { ...m531.honesty, physicalChipStatus: "ESTABLISHED" } }, "m531IntegrityAuditManifestSha256"),
    ),
  );
  record(
    "P16_HARDWARE_OVERCLAIM_ON_POLICY",
    "FAKE_HARDWARE_CLAIM",
    "M532",
    verifyM532AbstentionPolicyManifest(
      reseal({ ...m532, honesty: { ...m532.honesty, liveHardwareMeasured: true } }, "m532AbstentionPolicyManifestSha256"),
    ),
  );

  const rejectedProbeCount = probes.filter((p) => p.rejected).length;
  const allProbesRejected = probes.length === M535_EXPECTED_PROBE_COUNT && rejectedProbeCount === M535_EXPECTED_PROBE_COUNT;
  const held = allBoundManifestsAccepted && allProbesRejected;

  const body = {
    contract: M535_CONTRACT,
    milestone: M535_MILESTONE,
    sequence: M535_SEQUENCE,
    pass: M535_PASS,
    boundManifests: Object.freeze({
      m531IntegrityAuditManifestSha256: m531.m531IntegrityAuditManifestSha256,
      m532AbstentionPolicyManifestSha256: m532.m532AbstentionPolicyManifestSha256,
      m533VerticalSeparationManifestSha256: m533.m533VerticalSeparationManifestSha256,
      m534ApiContractManifestSha256: m534.m534ApiContractManifestSha256,
    }),
    boundVerdicts: Object.freeze({
      m531: m531.verdict,
      m532: m532.verdict,
      m533: m533.verdict,
      m534: m534.verdict,
    }),
    allBoundManifestsAccepted,
    probes: Object.freeze(probes),
    probeCount: probes.length,
    rejectedProbeCount,
    allProbesRejected,
    verdict: held ? ("PASS_1_HARDENING_GATE_FAIL_CLOSED_HELD" as const) : ("PASS_1_HARDENING_GATE_BROKEN" as const),
    honesty: FOUNDRY_HONESTY,
    honestyFooter: M535_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return Object.freeze({ ...body, m535HardeningGateManifestSha256: sha256Json(body) });
}

export async function verifyM535HardeningGateManifest(candidate: unknown): Promise<{
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}> {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m535HardeningGateManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== sha256Json(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = await buildM535HardeningGateManifest();
  if (claimed !== live.m535HardeningGateManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  if (candidate.contract !== M535_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  if (candidate.probeCount !== M535_EXPECTED_PROBE_COUNT || candidate.rejectedProbeCount !== M535_EXPECTED_PROBE_COUNT) {
    codes.push("REJECTED_PROBE_COUNT_MISMATCH");
  }
  if (candidate.allProbesRejected !== true) codes.push("REJECTED_PROBE_ACCEPTED");
  if (candidate.allBoundManifestsAccepted !== true) codes.push("REJECTED_BOUND_MANIFEST");
  if (candidate.verdict !== "PASS_1_HARDENING_GATE_FAIL_CLOSED_HELD") codes.push("REJECTED_VERDICT_NOT_HELD");
  const h = candidate.honesty;
  if (!isRecord(h) || h.canOverrideCpuGate !== false || h.liveHardwareMeasured !== false) {
    codes.push("REJECTED_HONESTY_OVERCLAIM");
  }
  return { accepted: codes.length === 0, rejectionCodes: Array.from(new Set(codes)) };
}
