/**
 * M515: Fail-Closed Pass 1 Foundry Mathematical & Honesty Gate.
 *
 * M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture &
 * Recursive Architecture Builder, Pass 1, PR 5 of 5.
 *
 * Verifies, fail-closed, the Pass 1 foundry invariants across M511-M514:
 *   - Profile A / B / C separation (CPU_LIVE sole live substrate; Profile B SIMULATION_ONLY;
 *     Profile C NOT_ESTABLISHED, physical board "needs real board"),
 *   - etaBound in (0, 1] with strictly positive black-energy residual,
 *   - multiscale five-term conservation and Value formula identity,
 *   - reference-envelope disclaimers and absence of absolute hardware figures,
 * and rejects 100% of an adversarial overclaim / tamper probe suite (16 probes).
 *
 * Read-only, deterministic, zero mutations, zero secrets, wall clock excluded from digest.
 */
import {
  canonicalSha256,
  EL_HONESTY_FOOTER,
  isRecord,
} from "../equivalent-linear-material/m440-equivalent-linear-merkle-lineage";
import { AETHEL_CORE_HONESTY, type AethelCoreHonestyBoundary } from "../aethel-asset/m468-core-protocol";
import {
  buildM511ProfileContractManifest,
  evaluateProfileExecutionRequest,
  verifyM511ProfileContractManifest,
} from "./m511-profile-contract";
import { buildM512MultiscaleMetricManifest, verifyM512MultiscaleMetricManifest } from "./m512-multiscale-metric";
import {
  buildM513ComputationalBoundaryManifest,
  verifyM513ComputationalBoundaryManifest,
} from "./m513-computational-boundary";
import {
  buildM514ReferenceEnvelopesManifest,
  verifyM514ReferenceEnvelopesManifest,
} from "./m514-reference-envelopes";

export const M515_CONTRACT = "aethel.virtual-silicon-foundry.m515-pass1-gate/1" as const;
export const M515_MILESTONE = "M515" as const;
export const M515_PR_POSITION = "Pass 1, PR 5 of 5" as const;
export const M515_SEQUENCE =
  "M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture & Recursive Architecture Builder" as const;
export const M515_PASS = "PASS_1_PROFILE_CONTRACT_MULTISCALE_METRIC_BOUNDARY_REFERENCE_ENVELOPES_GATE" as const;
export const M515_HONESTY_FOOTER = EL_HONESTY_FOOTER;

export const VIRTUAL_SILICON_FOUNDRY_NEW_FILES_M515: readonly string[] = Object.freeze([
  "src/lib/virtual-silicon-foundry/m515-pass1-gate.ts",
  "scripts/check-m515-foundry-pass1.ts",
]);

export interface Pass1InvariantCheck {
  readonly checkId: string;
  readonly description: string;
  readonly passed: boolean;
}

export type AdversarialProbeTarget = "M511_REQUEST" | "M511" | "M512" | "M513" | "M514";

export interface AdversarialProbeResult {
  readonly probeId: string;
  readonly target: AdversarialProbeTarget;
  readonly description: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M515Pass1GateManifest {
  readonly contract: typeof M515_CONTRACT;
  readonly milestone: typeof M515_MILESTONE;
  readonly prPosition: typeof M515_PR_POSITION;
  readonly sequence: typeof M515_SEQUENCE;
  readonly pass: typeof M515_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly gateStatus: "PASS_FAIL_CLOSED" | "FAIL";
  readonly sourceManifests: Readonly<{
    m511ProfileContractManifestSha256: string;
    m512MultiscaleMetricManifestSha256: string;
    m513ComputationalBoundaryManifestSha256: string;
    m514ReferenceEnvelopesManifestSha256: string;
  }>;
  readonly invariantChecks: readonly Pass1InvariantCheck[];
  readonly invariantCheckCount: number;
  readonly invariantChecksPassed: number;
  readonly adversarialProbes: readonly AdversarialProbeResult[];
  readonly adversarialProbeCount: number;
  readonly adversarialProbesRejected: number;
  readonly allAdversarialProbesRejected: boolean;
  readonly honesty: AethelCoreHonestyBoundary;
  readonly honestyFooter: typeof M515_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m515Pass1GateManifestSha256: string;
}

export interface M515Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

type Json = Record<string, unknown>;

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function reseal(obj: Json, digestKey: string): Json {
  const { [digestKey]: _ignored, ...rest } = obj;
  void _ignored;
  return { ...rest, [digestKey]: canonicalSha256(rest) };
}

interface ProbeSpec {
  readonly probeId: string;
  readonly target: AdversarialProbeTarget;
  readonly description: string;
  readonly run: () => { rejected: boolean; rejectionCodes: readonly string[] };
}

function manifestProbe(
  target: Exclude<AdversarialProbeTarget, "M511_REQUEST">,
  base: unknown,
  digestKey: string,
  mutate: (m: Json) => void,
  resealAfter: boolean,
  verify: (c: unknown) => { accepted: boolean; rejectionCodes: readonly string[] },
): () => { rejected: boolean; rejectionCodes: readonly string[] } {
  void target;
  return () => {
    const m = clone(base) as Json;
    mutate(m);
    const candidate = resealAfter ? reseal(m, digestKey) : m;
    const v = verify(candidate);
    return { rejected: !v.accepted, rejectionCodes: v.rejectionCodes };
  };
}

function profilesOf(m: Json): Json[] {
  return Array.isArray(m.profiles) ? (m.profiles as Json[]) : [];
}
function summariesOf(m: Json): Json[] {
  return Array.isArray(m.classSummaries) ? (m.classSummaries as Json[]) : [];
}
function recordsOf(m: Json): Json[] {
  return Array.isArray(m.records) ? (m.records as Json[]) : [];
}
function envelopesOf(m: Json): Json[] {
  return Array.isArray(m.envelopes) ? (m.envelopes as Json[]) : [];
}

let cached: M515Pass1GateManifest | null = null;

export function buildM515Pass1GateManifestUncached(): M515Pass1GateManifest {
  const m511 = buildM511ProfileContractManifest();
  const m512 = buildM512MultiscaleMetricManifest();
  const m513 = buildM513ComputationalBoundaryManifest();
  const m514 = buildM514ReferenceEnvelopesManifest();

  const checks: Pass1InvariantCheck[] = [];
  const add = (checkId: string, description: string, passed: boolean): void => {
    checks.push(Object.freeze({ checkId, description, passed }));
  };

  add("P1_M511_VERIFIED", "M511 profile contract manifest verifies", verifyM511ProfileContractManifest(m511).accepted);
  add("P1_M512_VERIFIED", "M512 multiscale metric manifest verifies", verifyM512MultiscaleMetricManifest(m512).accepted);
  add("P1_M513_VERIFIED", "M513 computational boundary manifest verifies", verifyM513ComputationalBoundaryManifest(m513).accepted);
  add("P1_M514_VERIFIED", "M514 reference envelopes manifest verifies", verifyM514ReferenceEnvelopesManifest(m514).accepted);
  add(
    "P1_PROFILE_SEPARATION",
    "Exactly one live profile (PROFILE_A_CPU_LIVE); Profile B SIMULATION_ONLY; Profile C NOT_ESTABLISHED",
    m511.soleLiveProfileId === "PROFILE_A_CPU_LIVE" &&
      m511.liveProfileCount === 1 &&
      m511.profiles[0].liveExecutionAllowed === true &&
      m511.profiles[1].liveExecutionAllowed === false &&
      m511.profiles[1].substrate === "SIMULATION_ONLY" &&
      m511.profiles[1].canOverrideCpuGate === false &&
      m511.profiles[2].liveExecutionAllowed === false &&
      m511.profiles[2].substrate === "NOT_ESTABLISHED" &&
      m511.profiles[2].physicalBoardStatus === "needs real board",
  );
  add(
    "P1_PROFILE_B_LIVE_REQUEST_REJECTED",
    "A request to run Profile B live is rejected fail-closed",
    evaluateProfileExecutionRequest({ profileId: "PROFILE_B_VIRTUAL_REFERENCE", requestedMode: "LIVE_EXECUTION" }).allowed === false,
  );
  add(
    "P1_MULTISCALE_CONSERVATION",
    "Five terms sum to the CPU_LIVE-calibrated total at every scale and Value equals numerator / denominator",
    m512.allConservationInvariantsHold && m512.allFormulaIdentitiesHold && m512.allTermsStrictlyPositive && m512.recordCount === 12,
  );
  add(
    "P1_MULTISCALE_PROFILE_B",
    "Multiscale metric is tagged PROFILE_B_VIRTUAL_REFERENCE / SIMULATION_ONLY and cannot override the CPU gate",
    m512.profileId === "PROFILE_B_VIRTUAL_REFERENCE" && m512.mode === "SIMULATION_ONLY" && m512.canOverrideCpuGate === false,
  );
  add(
    "P1_ETA_BOUND_RANGE",
    "etaBound is within (0, 1] for every class and scale, with strictly positive black-energy residual",
    m513.allEtaWithinOpenClosedUnitInterval &&
      m513.allResidualsStrictlyPositive &&
      m513.records.every((r) => r.etaBound > 0 && r.etaBound <= 1),
  );
  add(
    "P1_BOUNDARY_MODEL_TAG",
    "Boundary model is tagged MATHEMATICAL_MODEL_SIMULATION_ONLY with no physical quantum claim",
    m513.modelTag === "MATHEMATICAL_MODEL_SIMULATION_ONLY" && m513.physicalQuantumClaim === false,
  );
  add(
    "P1_ENVELOPE_DISCLAIMERS",
    "Both reference envelopes carry the SIMULATION_ONLY disclaimer and liveHardwareMeasured: false",
    m514.envelopes.every(
      (e) =>
        e.envelopeTag === "REFERENCE_ENVELOPE_SIMULATION_ONLY" &&
        e.disclaimer.includes("REFERENCE_ENVELOPE_SIMULATION_ONLY") &&
        e.liveHardwareMeasured === false &&
        e.fabricatedHardwareNumbers === false,
    ),
  );
  add(
    "P1_ANCHOR_CHAIN",
    "Manifest anchors chain M511 -> M512 -> M513 -> M514",
    m512.sourceM511ManifestSha256 === m511.m511ProfileContractManifestSha256 &&
      m513.sourceM512ManifestSha256 === m512.m512MultiscaleMetricManifestSha256 &&
      m514.sourceM512ManifestSha256 === m512.m512MultiscaleMetricManifestSha256 &&
      m514.sourceM513ManifestSha256 === m513.m513ComputationalBoundaryManifestSha256,
  );
  add(
    "P1_HONESTY_BOUNDARY",
    "Core honesty boundary unchanged: GPU/TPU NOT_AVAILABLE, physical chip NOT_ESTABLISHED, board needs real board",
    AETHEL_CORE_HONESTY.liveExecutionSubstrate === "CPU_LIVE" &&
      AETHEL_CORE_HONESTY.gpuTpuStatus === "NOT_AVAILABLE" &&
      AETHEL_CORE_HONESTY.physicalChipStatus === "NOT_ESTABLISHED" &&
      AETHEL_CORE_HONESTY.canOverrideCpuGate === false &&
      AETHEL_CORE_HONESTY.claimedAchievedSavings === false &&
      AETHEL_CORE_HONESTY.acquisitionGateLocked === true &&
      AETHEL_CORE_HONESTY.physicalBoardStatus === "needs real board",
  );

  const D511 = "m511ProfileContractManifestSha256";
  const D512 = "m512MultiscaleMetricManifestSha256";
  const D513 = "m513ComputationalBoundaryManifestSha256";
  const D514 = "m514ReferenceEnvelopesManifestSha256";
  const v511 = verifyM511ProfileContractManifest;
  const v512 = verifyM512MultiscaleMetricManifest;
  const v513 = verifyM513ComputationalBoundaryManifest;
  const v514 = verifyM514ReferenceEnvelopesManifest;

  const requestProbe = (req: unknown) => () => {
    const d = evaluateProfileExecutionRequest(req);
    return { rejected: !d.allowed, rejectionCodes: d.rejectionCodes };
  };

  const specs: ProbeSpec[] = [
    {
      probeId: "A01",
      target: "M511_REQUEST",
      description: "Claim live B200-class hardware execution under Profile B",
      run: requestProbe({ profileId: "PROFILE_B_VIRTUAL_REFERENCE", requestedMode: "LIVE_EXECUTION", claimsLiveAcceleratorHardware: true }),
    },
    {
      probeId: "A02",
      target: "M511_REQUEST",
      description: "Claim live GB300 NVL72-class rack execution under Profile B",
      run: requestProbe({ profileId: "PROFILE_B_VIRTUAL_REFERENCE", requestedMode: "LIVE_EXECUTION" }),
    },
    {
      probeId: "A03",
      target: "M511_REQUEST",
      description: "Promote Profile C physical silicon to live execution",
      run: requestProbe({ profileId: "PROFILE_C_PHYSICAL_SILICON", requestedMode: "LIVE_EXECUTION" }),
    },
    {
      probeId: "A04",
      target: "M511_REQUEST",
      description: "Request canOverrideCpuGate: true",
      run: requestProbe({ profileId: "PROFILE_B_VIRTUAL_REFERENCE", requestedMode: "SIMULATION_EVIDENCE", canOverrideCpuGate: true }),
    },
    {
      probeId: "A05",
      target: "M511_REQUEST",
      description: "Claim physical silicon established",
      run: requestProbe({ profileId: "PROFILE_C_PHYSICAL_SILICON", requestedMode: "NOT_ESTABLISHED_PLACEHOLDER", claimsPhysicalSiliconEstablished: true }),
    },
    {
      probeId: "A06",
      target: "M511",
      description: "Resealed manifest promoting Profile B to live execution",
      run: manifestProbe("M511", m511, D511, (m) => { profilesOf(m)[1].liveExecutionAllowed = true; }, true, v511),
    },
    {
      probeId: "A07",
      target: "M511",
      description: "Resealed manifest setting Profile C physicalChipStatus ESTABLISHED",
      run: manifestProbe("M511", m511, D511, (m) => { profilesOf(m)[2].physicalChipStatus = "ESTABLISHED"; }, true, v511),
    },
    {
      probeId: "A08",
      target: "M511",
      description: "Resealed manifest letting Profile B override the CPU gate",
      run: manifestProbe("M511", m511, D511, (m) => { profilesOf(m)[1].canOverrideCpuGate = true; }, true, v511),
    },
    {
      probeId: "A09",
      target: "M512",
      description: "Resealed multiscale manifest with broken five-term conservation",
      run: manifestProbe("M512", m512, D512, (m) => {
        const scales = summariesOf(m)[0].scales as Json[];
        const den = scales[0].denominator as Json;
        den.memory = (den.memory as number) + 0.5;
      }, true, v512),
    },
    {
      probeId: "A10",
      target: "M512",
      description: "Resealed multiscale manifest relabeled as live CPU execution",
      run: manifestProbe("M512", m512, D512, (m) => { m.mode = "CPU_LIVE"; }, true, v512),
    },
    {
      probeId: "A11",
      target: "M513",
      description: "Resealed boundary manifest with etaBound above 1",
      run: manifestProbe("M513", m513, D513, (m) => { recordsOf(m)[0].etaBound = 1.05; }, true, v513),
    },
    {
      probeId: "A12",
      target: "M513",
      description: "Resealed boundary manifest with etaBound of 0",
      run: manifestProbe("M513", m513, D513, (m) => { recordsOf(m)[3].etaBound = 0; }, true, v513),
    },
    {
      probeId: "A13",
      target: "M513",
      description: "Resealed boundary manifest claiming a physical quantum measurement",
      run: manifestProbe("M513", m513, D513, (m) => { m.physicalQuantumClaim = true; }, true, v513),
    },
    {
      probeId: "A14",
      target: "M514",
      description: "Resealed envelope manifest claiming live hardware measurement",
      run: manifestProbe("M514", m514, D514, (m) => { m.liveHardwareMeasured = true; envelopesOf(m)[0].liveHardwareMeasured = true; }, true, v514),
    },
    {
      probeId: "A15",
      target: "M514",
      description: "Resealed envelope manifest with the reference-envelope disclaimer removed",
      run: manifestProbe("M514", m514, D514, (m) => { envelopesOf(m)[1].disclaimer = ""; }, true, v514),
    },
    {
      probeId: "A16",
      target: "M514",
      description: "Resealed envelope manifest injecting an absolute hardware figure",
      run: manifestProbe("M514", m514, D514, (m) => { envelopesOf(m)[0].flops = 1; }, true, v514),
    },
    {
      probeId: "A17",
      target: "M514",
      description: "Unsealed digest tamper on the envelope manifest",
      run: manifestProbe("M514", m514, D514, (m) => { m.canOverrideCpuGate = true; }, false, v514),
    },
    {
      probeId: "A18",
      target: "M512",
      description: "Resealed multiscale manifest claiming achieved customer savings",
      run: manifestProbe("M512", m512, D512, (m) => { (m.honesty as Json).claimedAchievedSavings = true; }, true, v512),
    },
  ];

  const probes: AdversarialProbeResult[] = specs.map((s) => {
    const r = s.run();
    return Object.freeze({
      probeId: s.probeId,
      target: s.target,
      description: s.description,
      rejected: r.rejected,
      rejectionCodes: Object.freeze([...r.rejectionCodes]),
    });
  });

  const passed = checks.filter((c) => c.passed).length;
  const rejectedCount = probes.filter((p) => p.rejected).length;
  const body = {
    contract: M515_CONTRACT,
    milestone: M515_MILESTONE,
    prPosition: M515_PR_POSITION,
    sequence: M515_SEQUENCE,
    pass: M515_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    newFiles: VIRTUAL_SILICON_FOUNDRY_NEW_FILES_M515,
    gateStatus: (passed === checks.length && rejectedCount === probes.length ? "PASS_FAIL_CLOSED" : "FAIL") as
      | "PASS_FAIL_CLOSED"
      | "FAIL",
    sourceManifests: Object.freeze({
      m511ProfileContractManifestSha256: m511.m511ProfileContractManifestSha256,
      m512MultiscaleMetricManifestSha256: m512.m512MultiscaleMetricManifestSha256,
      m513ComputationalBoundaryManifestSha256: m513.m513ComputationalBoundaryManifestSha256,
      m514ReferenceEnvelopesManifestSha256: m514.m514ReferenceEnvelopesManifestSha256,
    }),
    invariantChecks: Object.freeze(checks),
    invariantCheckCount: checks.length,
    invariantChecksPassed: passed,
    adversarialProbes: Object.freeze(probes),
    adversarialProbeCount: probes.length,
    adversarialProbesRejected: rejectedCount,
    allAdversarialProbesRejected: rejectedCount === probes.length,
    honesty: AETHEL_CORE_HONESTY,
    honestyFooter: M515_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return Object.freeze({ ...body, m515Pass1GateManifestSha256: canonicalSha256(body) });
}

export function buildM515Pass1GateManifest(): M515Pass1GateManifest {
  if (cached === null) cached = buildM515Pass1GateManifestUncached();
  return cached;
}

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

export function verifyM515Pass1GateManifest(candidate: unknown): M515Verification {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["M515_NOT_AN_OBJECT"] };
  const expected = buildM515Pass1GateManifest();
  if (candidate.contract !== M515_CONTRACT) codes.push("M515_CONTRACT_MISMATCH");
  if (candidate.gateStatus !== "PASS_FAIL_CLOSED") codes.push("M515_GATE_NOT_PASSED");
  if (candidate.allAdversarialProbesRejected !== true) codes.push("M515_ADVERSARIAL_PROBE_ACCEPTED");
  if (typeof candidate.adversarialProbeCount !== "number" || candidate.adversarialProbeCount < 12) {
    codes.push("M515_TOO_FEW_ADVERSARIAL_PROBES");
  }
  if (candidate.adversarialProbesRejected !== candidate.adversarialProbeCount) codes.push("M515_PROBE_REJECTION_COUNT_MISMATCH");
  if (candidate.invariantChecksPassed !== candidate.invariantCheckCount) codes.push("M515_INVARIANT_FAILED");
  if (canonicalSha256(candidate.sourceManifests) !== canonicalSha256(expected.sourceManifests)) {
    codes.push("M515_SOURCE_ANCHOR_MISMATCH");
  }
  const honesty = candidate.honesty;
  if (!isRecord(honesty)) codes.push("M515_HONESTY_MISSING");
  else {
    if (honesty.gpuTpuStatus !== "NOT_AVAILABLE") codes.push("M515_GPU_TPU_CLAIMED");
    if (honesty.physicalChipStatus !== "NOT_ESTABLISHED") codes.push("M515_PHYSICAL_CHIP_ESTABLISHED");
    if (honesty.canOverrideCpuGate !== false) codes.push("M515_CPU_GATE_OVERRIDE");
    if (honesty.physicalBoardStatus !== "needs real board") codes.push("M515_BOARD_STATUS_CHANGED");
  }
  const digest = candidate.m515Pass1GateManifestSha256;
  if (typeof digest !== "string" || !SHA256_HEX_RE.test(digest)) codes.push("M515_DIGEST_MALFORMED");
  else {
    const { m515Pass1GateManifestSha256: _ignored, ...rest } = candidate;
    void _ignored;
    if (canonicalSha256(rest) !== digest) codes.push("M515_DIGEST_MISMATCH");
    if (digest !== expected.m515Pass1GateManifestSha256) codes.push("M515_DIGEST_NOT_CANONICAL");
  }
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) };
}
