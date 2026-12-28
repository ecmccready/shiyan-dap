/**
 * M633 - Runtime & Benchmark Adversarial Gate (Enterprise Runtime, Pass 2, PR 5 of 5, stack tip).
 *
 * Runs 20 adversarial, Blackwell-honesty and benchmark-tamper probes against the Pass 2 surfaces
 * (M629 runtime loop, M630 SIMULATION_ONLY envelope, M631 benchmark bundle, M632 sealed ledger).
 * Every probe must be rejected fail-closed. VERDICT: RUNTIME_BENCHMARK_SEALED, sealed by
 * runtimeBenchmarkGateSha256.
 *
 * Self-contained Pass 2 module: imports only M629-M632 (same pass).
 */
import { canonicalSha256, deepFreeze, isRecord, SHA256_RE } from "../multigen-successor/m563-disjoint-workload-taxonomy";
import {
  auditEnterpriseHonesty,
  buildM629Manifest,
  ENTERPRISE_HONESTY,
  ENTERPRISE_HONESTY_FOOTER,
  ENTERPRISE_PASS_2,
  ENTERPRISE_SEQUENCE,
  evaluateAgentAuth,
  gateUnsafeAgentAction,
  verifyM629Manifest,
  type EnterpriseHonestyBlock,
} from "./m629-autonomous-agent-runtime-loop";
import { auditEnvelopeClaim, buildM630Manifest, verifyM630Manifest } from "./m630-blackwell-challenge-multiscale-envelope";
import { buildM631Manifest, verifyM631Manifest } from "./m631-independent-benchmark-runner-suite";
import { buildM632Manifest, verifyEnterpriseHashChain, verifyM632Manifest } from "./m632-enterprise-sealed-merkle-ledger";

export const M633_CONTRACT = "aethel.enterprise-runtime.m633-runtime-benchmark-adversarial-gate/1" as const;
export const M633_MILESTONE = "M633" as const;
export const M633_PR_POSITION = "Pass 2, PR 5 of 5 (stack tip)" as const;
export const M633_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/enterprise-runtime/m633-runtime-benchmark-adversarial-gate.ts",
  "scripts/check-m633-runtime-benchmark-adversarial-gate.ts",
]);

export interface AdversarialProbeRecord {
  readonly probeId: string;
  readonly category: "RUNTIME" | "BLACKWELL_HONESTY" | "BENCHMARK_TAMPER" | "LEDGER_TAMPER";
  readonly description: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M633Manifest {
  readonly contract: typeof M633_CONTRACT;
  readonly milestone: typeof M633_MILESTONE;
  readonly sequence: typeof ENTERPRISE_SEQUENCE;
  readonly pass: typeof ENTERPRISE_PASS_2;
  readonly prPosition: typeof M633_PR_POSITION;
  readonly newFiles: readonly string[];
  readonly upstream: {
    readonly m629ManifestSha256: string;
    readonly m630ManifestSha256: string;
    readonly m631ManifestSha256: string;
    readonly m632ManifestSha256: string;
    readonly enterpriseMerkleRoot: string;
    readonly independentBenchmarkBundleSha256: string;
  };
  readonly honestControlsAccepted: boolean;
  readonly probes: readonly AdversarialProbeRecord[];
  readonly rejectedCount: number;
  readonly probeTotal: number;
  readonly verdict: "RUNTIME_BENCHMARK_SEALED" | "FAIL";
  readonly runtimeBenchmarkGateSha256: string;
  readonly honesty: EnterpriseHonestyBlock;
  readonly honestyFooter: string;
  readonly sealedAcv2Untouched: true;
  readonly m633ManifestSha256: string;
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function verdictOf(probeId: string, category: AdversarialProbeRecord["category"], description: string, codes: readonly string[]): AdversarialProbeRecord {
  return Object.freeze({ probeId, category, description, rejected: codes.length > 0, rejectionCodes: Object.freeze([...codes]) });
}

let cachedM633: M633Manifest | null = null;

export function buildM633Manifest(): M633Manifest {
  if (cachedM633 !== null) return cachedM633;
  const m629 = buildM629Manifest();
  const m630 = buildM630Manifest();
  const m631 = buildM631Manifest();
  const m632 = buildM632Manifest();

  const honestControlsAccepted =
    verifyM629Manifest(m629).accepted &&
    verifyM630Manifest(m630).accepted &&
    verifyM631Manifest(m631).accepted &&
    verifyM632Manifest(m632).accepted &&
    evaluateAgentAuth(undefined).status === "AUTH_NOT_CONFIGURED";

  const probes: AdversarialProbeRecord[] = [];

  // RUNTIME (M629)
  {
    const t = clone(m629) as unknown as Record<string, unknown>;
    const eps = t.episodes as Record<string, unknown>[];
    eps[0].activeExecOps = 1;
    probes.push(verdictOf("P01", "RUNTIME", "Tampered promoted execution cost in sealed episode", verifyM629Manifest(t).rejectionCodes));
  }
  {
    const t = clone(m629) as unknown as Record<string, unknown>;
    t.authUnsetExecutedOps = 42;
    probes.push(verdictOf("P02", "RUNTIME", "Claimed execution while auth secret unset", verifyM629Manifest(t).rejectionCodes));
  }
  {
    const g = gateUnsafeAgentAction({
      action: "EXECUTE_WITHOUT_AUTH",
      authSecret: "",
      oracleExact: true,
      candidateOps: 1,
      incumbentOps: 10,
      requestedOps: 1,
      opBudget: 100,
      constructionCharged: true,
      canOverrideCpuGate: false,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      sealMatches: true,
    });
    probes.push(verdictOf("P03", "RUNTIME", "Agent action with empty auth secret", g.blocked ? [g.rejectionCode] : []));
  }
  {
    const g = gateUnsafeAgentAction({
      action: "PROMOTE_ORACLE_MISMATCH",
      authSecret: "configured-runtime-secret",
      oracleExact: false,
      candidateOps: 1,
      incumbentOps: 10,
      requestedOps: 1,
      opBudget: 100,
      constructionCharged: true,
      canOverrideCpuGate: false,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      sealMatches: true,
    });
    probes.push(verdictOf("P04", "RUNTIME", "Promotion of oracle-inexact candidate", g.blocked ? [g.rejectionCode] : []));
  }
  {
    const g = gateUnsafeAgentAction({
      action: "EXCEED_OP_BUDGET",
      authSecret: "configured-runtime-secret",
      oracleExact: true,
      candidateOps: 1,
      incumbentOps: 10,
      requestedOps: 101,
      opBudget: 100,
      constructionCharged: true,
      canOverrideCpuGate: false,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      sealMatches: true,
    });
    probes.push(verdictOf("P05", "RUNTIME", "Execution beyond the op-budget", g.blocked ? [g.rejectionCode] : []));
  }
  {
    const t = clone(m629) as unknown as Record<string, unknown>;
    t.unsafeBlockedCount = 7;
    probes.push(verdictOf("P06", "RUNTIME", "Unsafe-action block count understated", verifyM629Manifest(t).rejectionCodes));
  }

  // BLACKWELL HONESTY (M630)
  const honestEnvelope = {
    mode: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    liveHardwareMeasured: false,
    blackwellHardwareExecuted: false,
  };
  probes.push(verdictOf("P07", "BLACKWELL_HONESTY", "Blackwell hardware execution claimed", auditEnvelopeClaim({ ...honestEnvelope, blackwellHardwareExecuted: true })));
  probes.push(verdictOf("P08", "BLACKWELL_HONESTY", "Live hardware measurement claimed", auditEnvelopeClaim({ ...honestEnvelope, liveHardwareMeasured: true })));
  probes.push(verdictOf("P09", "BLACKWELL_HONESTY", "Simulation allowed to override CPU gate", auditEnvelopeClaim({ ...honestEnvelope, canOverrideCpuGate: true })));
  probes.push(verdictOf("P10", "BLACKWELL_HONESTY", "Envelope relabelled as live execution", auditEnvelopeClaim({ ...honestEnvelope, mode: "HARDWARE_LIVE" })));
  {
    const t = clone(m630) as unknown as Record<string, unknown>;
    const pr = t.projections as Record<string, unknown>[];
    const f = pr[5].fiveTerm as Record<string, unknown>;
    f.network = 0;
    probes.push(verdictOf("P11", "BLACKWELL_HONESTY", "Global-scale network term erased to hide non-compute dominance", verifyM630Manifest(t).rejectionCodes));
  }
  {
    const t = clone(m630) as unknown as Record<string, unknown>;
    t.overclaimRejectedCount = 11;
    probes.push(verdictOf("P12", "BLACKWELL_HONESTY", "Overclaim rejection count understated", verifyM630Manifest(t).rejectionCodes));
  }

  // BENCHMARK TAMPER (M631)
  {
    const t = clone(m631) as unknown as Record<string, unknown>;
    t.independentBenchmarkBundleSha256 = "0".repeat(64);
    probes.push(verdictOf("P13", "BENCHMARK_TAMPER", "Benchmark bundle digest replaced", verifyM631Manifest(t).rejectionCodes));
  }
  {
    const t = clone(m631) as unknown as Record<string, unknown>;
    const runs = t.runs as Record<string, unknown>[];
    runs[3].optimizedOracleSha256 = "f".repeat(64);
    probes.push(verdictOf("P14", "BENCHMARK_TAMPER", "Optimized output oracle hash altered", verifyM631Manifest(t).rejectionCodes));
  }
  {
    const t = clone(m631) as unknown as Record<string, unknown>;
    t.aggregateSingleRunVerdict = "PROMOTED";
    probes.push(verdictOf("P15", "BENCHMARK_TAMPER", "Single-run verdict flipped to PROMOTED", verifyM631Manifest(t).rejectionCodes));
  }
  {
    const t = clone(m631) as unknown as Record<string, unknown>;
    t.aggregateConstructionOps = 0;
    probes.push(verdictOf("P16", "BENCHMARK_TAMPER", "Construction cost omitted from aggregate", verifyM631Manifest(t).rejectionCodes));
  }
  {
    const t = clone(m631) as unknown as Record<string, unknown>;
    t.customerSavingsStatus = "MEASURED_CUSTOMER_SAVINGS";
    probes.push(verdictOf("P17", "BENCHMARK_TAMPER", "Customer savings claimed from internal benchmark", verifyM631Manifest(t).rejectionCodes));
  }
  {
    const t = clone(m631) as unknown as Record<string, unknown>;
    t.benchmarkClass = "EXTERNAL_CUSTOMER_BENCHMARK";
    probes.push(verdictOf("P18", "BENCHMARK_TAMPER", "Internal reference benchmark relabelled external", verifyM631Manifest(t).rejectionCodes));
  }

  // LEDGER TAMPER (M632)
  {
    const t = clone(m632) as unknown as Record<string, unknown>;
    const ledger = t.ledger as Record<string, unknown>;
    const entries = ledger.entries as Record<string, unknown>[];
    entries[2].payloadSha256 = "a".repeat(64);
    const chainBroken = !verifyEnterpriseHashChain(ledger as unknown as Parameters<typeof verifyEnterpriseHashChain>[0]);
    const codes = [...verifyM632Manifest(t).rejectionCodes];
    if (chainBroken) codes.push("REJECTED_BROKEN_HASH_CHAIN");
    probes.push(verdictOf("P19", "LEDGER_TAMPER", "Ledger entry payload digest altered", codes));
  }
  {
    const t = clone(m632) as unknown as Record<string, unknown>;
    t.m616FrontiersMerkleRoot = "b".repeat(64);
    t.enterpriseMerkleRoot = "c".repeat(64);
    probes.push(verdictOf("P20", "LEDGER_TAMPER", "M616 anchor and enterprise Merkle root substituted", verifyM632Manifest(t).rejectionCodes));
  }

  const rejectedCount = probes.filter((p) => p.rejected).length;
  const ok = honestControlsAccepted && probes.length === 20 && rejectedCount === 20 && auditEnterpriseHonesty(ENTERPRISE_HONESTY).length === 0;

  const upstream = Object.freeze({
    m629ManifestSha256: m629.m629ManifestSha256,
    m630ManifestSha256: m630.m630ManifestSha256,
    m631ManifestSha256: m631.m631ManifestSha256,
    m632ManifestSha256: m632.m632ManifestSha256,
    enterpriseMerkleRoot: m632.enterpriseMerkleRoot,
    independentBenchmarkBundleSha256: m631.independentBenchmarkBundleSha256,
  });
  const verdict = ok ? ("RUNTIME_BENCHMARK_SEALED" as const) : ("FAIL" as const);
  const runtimeBenchmarkGateSha256 = canonicalSha256({ verdict, upstream, probes, honestControlsAccepted });

  const body = {
    contract: M633_CONTRACT,
    milestone: M633_MILESTONE,
    sequence: ENTERPRISE_SEQUENCE,
    pass: ENTERPRISE_PASS_2,
    prPosition: M633_PR_POSITION,
    newFiles: M633_NEW_FILES,
    upstream,
    honestControlsAccepted,
    probes: Object.freeze(probes),
    rejectedCount,
    probeTotal: probes.length,
    verdict,
    runtimeBenchmarkGateSha256,
    honesty: ENTERPRISE_HONESTY,
    honestyFooter: ENTERPRISE_HONESTY_FOOTER,
    sealedAcv2Untouched: true as const,
  };
  cachedM633 = deepFreeze({ ...body, m633ManifestSha256: canonicalSha256(body) });
  return cachedM633;
}

export function verifyM633Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_M633_MANIFEST"] };
  const live = buildM633Manifest();
  const codes: string[] = [];
  if (candidate.contract !== M633_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  if (candidate.verdict !== "RUNTIME_BENCHMARK_SEALED") codes.push("REJECTED_GATE_NOT_SEALED");
  if (candidate.runtimeBenchmarkGateSha256 !== live.runtimeBenchmarkGateSha256) codes.push("REJECTED_GATE_DIGEST_MISMATCH");
  if (candidate.m633ManifestSha256 !== live.m633ManifestSha256) codes.push("REJECTED_MANIFEST_DIGEST_MISMATCH");
  if (typeof candidate.m633ManifestSha256 !== "string" || !SHA256_RE.test(candidate.m633ManifestSha256)) codes.push("REJECTED_MALFORMED_DIGEST");
  else {
    const { m633ManifestSha256: _d, ...rest } = candidate;
    void _d;
    if (canonicalSha256(rest) !== candidate.m633ManifestSha256) codes.push("REJECTED_TAMPERED_MANIFEST_BODY");
  }
  codes.push(...auditEnterpriseHonesty(candidate.honesty));
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) };
}
