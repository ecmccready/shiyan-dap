/**
 * M635 - Deterministic Enterprise Runtime payload builder.
 * Pass 3, PR 2 of 5 in the M624-M638 Durable Tenant-Isolated Experience Storage & Enterprise Runtime sequence.
 *
 * Lives outside route.ts because Next.js route modules may export only handlers and route config.
 * Self-contained against origin/main plus M634 (same pass). Imports no Pass 1 (M624-M628) or
 * Pass 2 (M629-M633) module, so their results are reported as NOT_ESTABLISHED_ON_THIS_SURFACE.
 *
 * Sections: summary, storage, runtime, blackwell, benchmark, governance, honesty.
 */

import { canonicalSha256, deepFreeze } from "@/lib/multigen-successor/m563-disjoint-workload-taxonomy";
import { buildM618Manifest } from "@/lib/material-z-frontiers/m618-independent-external-validation-kit";
import {
  buildM634Manifest,
  ENTERPRISE_HONESTY_FOOTER,
  M634_CONTRACT,
} from "@/lib/enterprise-runtime/m634-enterprise-governance-sla";

export const M635_CONTRACT = "aethel.enterprise-runtime.m635-enterprise-runtime-api/1" as const;

export const ENTERPRISE_SECTIONS = Object.freeze([
  "summary",
  "storage",
  "runtime",
  "blackwell",
  "benchmark",
  "governance",
  "honesty",
] as const);
export type EnterpriseSection = "full" | (typeof ENTERPRISE_SECTIONS)[number];

const ALLOWED_SECTIONS = new Set<string>(["full", ...ENTERPRISE_SECTIONS]);

type ParsedQuery =
  | { readonly ok: true; readonly section: EnterpriseSection }
  | { readonly ok: false; readonly errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED"; readonly reason: string };

export function parseEnterpriseQuery(searchParams: URLSearchParams): ParsedQuery {
  const seen = new Set<string>();
  for (const [key] of searchParams.entries()) {
    if (key !== "section") {
      return { ok: false, errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED", reason: "Unknown query parameter: " + key };
    }
    if (seen.has(key)) {
      return { ok: false, errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED", reason: "Duplicate query parameter: " + key };
    }
    seen.add(key);
  }
  const rawSection = searchParams.get("section");
  if (rawSection === null) return { ok: true, section: "full" };
  if (!ALLOWED_SECTIONS.has(rawSection)) {
    return { ok: false, errorCode: "INVALID_QUERY_PARAMETERS_FAIL_CLOSED", reason: "Invalid section value: " + rawSection };
  }
  return { ok: true, section: rawSection as EnterpriseSection };
}

function buildEnterprisePayloadUncached(): Record<string, unknown> {
  const m634 = buildM634Manifest();
  const m618 = buildM618Manifest();
  const internal = m618.internalReferenceReceipt;

  const storage = {
    priority: 1,
    name: "Production-grade Aethel Node: durable tenant-isolated experience storage",
    releaseBlocking: true,
    landedResolver: "src/core/experience-store.ts resolveExperienceStoreRoot",
    observations: m634.storageObservations,
    vercelDefaultStorageEphemeral: m634.vercelDefaultStorageEphemeral,
    weakness:
      "On Vercel without AETHEL_HF_MEMORY_ROOT, the landed experience store resolves to /tmp, which is writable but ephemeral per instance, and the root is not tenant-scoped.",
    durableTenantStorageOnThisSurface: m634.durableTenantStorageOnThisSurface,
    zeroTmpRequirement: "Production experience must never resolve to /tmp and must be isolated per tenant.",
    scopeBoundary:
      "This read-only surface observes the landed resolver and states the requirement. It does not implement or claim durable tenant-isolated storage.",
  };

  const runtime = {
    priority: 2,
    name: "Autonomous Agent Runtime",
    statusOnThisSurface: "NOT_ESTABLISHED_ON_THIS_SURFACE",
    standingRule: "RULE_3_AGENT_FEATURES_THROUGH_PRODUCTION_RUNTIME",
    requirement:
      "Every agent feature must operate through the production runtime with durable tenant-isolated storage, not as an isolated demonstration.",
    scopeBoundary: "No autonomous agent runtime result is claimed by this self-contained surface.",
  };

  const blackwell = {
    priority: 3,
    name: "Multiscale Virtual Silicon",
    ...m634.blackwellChallengeStrategy,
    canOverrideCpuGate: false,
    standingRule: "RULE_2_SIMULATION_PATH_OR_RESEARCH_ONLY",
  };

  const benchmark = {
    priority: 4,
    name: "Independent Benchmarking",
    protocolMilestone: "M618",
    protocolVerdict: m618.verdict,
    evidenceClass: internal.evidenceClass,
    workloadCount: internal.rows.length,
    allOutputsMatchEvaluatorOracle: internal.rows.every((row) => row.coldMatchesEvaluatorOracle && row.aethelMatchesEvaluatorOracle),
    constructReductionAethelVsCold: internal.constructReductionAethelVsCold,
    n1Verdict: internal.aethelArm.n1Verdict,
    n10Verdict: internal.aethelArm.n10Verdict,
    tamperProbesRejected: m618.tamperProbesRejected,
    externalValidationReceiptSha256: internal.externalValidationReceiptSha256,
    externalRealWorldValidationStatus: "PROTOCOL_READY_AWAITING_INDEPENDENT_EXTERNAL_RUN",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    scopeBoundary:
      "Internal reference benchmarks are engineering evidence. Dollar figures from the protocol are projections, not customer billing and not measured customer savings.",
  };

  const governance = {
    priority: 5,
    name: "Enterprise Runtime governance",
    contract: M634_CONTRACT,
    verdict: m634.verdict,
    slaGuardrails: m634.slaGuardrails,
    governanceDecisions: m634.governanceDecisions.map((d) => ({ requestId: d.requestId, decision: d.decision, reason: d.reason })),
    allowedCount: m634.allowedCount,
    deniedCount: m634.deniedCount,
    auditDigestSha256: m634.auditDigestSha256,
    proprietaryAdvantages: m634.proprietaryAdvantages,
    standingDevelopmentRules: m634.standingDevelopmentRules,
    probesRejected: m634.probesRejected,
    probeCount: m634.probes.length,
    m634ManifestSha256: m634.m634ManifestSha256,
    billingWritesEnabled: false,
  };

  const honesty = {
    liveExecutionSubstrate: "CPU_LIVE",
    gpuTpu: "NOT_AVAILABLE",
    virtualSilicon: "SIMULATION_ONLY",
    canOverrideCpuGate: false,
    scp4d: "STUB_ONLY",
    physicalChip: "NOT_ESTABLISHED",
    physicalBoard: "needs real board",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    acquisitionGate: "LOCKED (0 of 5)",
    billingWritesEnabled: false,
    sealedAcv2Preserved: true,
    sealedAc2Verdict: "NOT_MET",
    durableTenantStorage: "NOT_ESTABLISHED_ON_THIS_SURFACE",
    autonomousAgentRuntime: "NOT_ESTABLISHED_ON_THIS_SURFACE",
    customerSlaStatus: "GATED_ON_CUSTOMER_RUN",
    standingDevelopmentRules: m634.standingDevelopmentRules,
    honestyFooter: ENTERPRISE_HONESTY_FOOTER,
  };

  const summary = {
    priorities: m634.fivePriorities,
    storageReleaseBlocking: true,
    vercelDefaultStorageEphemeral: m634.vercelDefaultStorageEphemeral,
    governanceVerdict: m634.verdict,
    governanceDeniedCount: m634.deniedCount,
    governanceAllowedCount: m634.allowedCount,
    auditDigestSha256: m634.auditDigestSha256,
    governanceProbesRejected: m634.probesRejected,
    advantages: m634.proprietaryAdvantages.map((a) => ({
      advantageId: a.advantageId,
      name: a.name,
      engineeringEvidence: a.engineeringEvidence,
      customerOutcome: a.customerOutcome,
    })),
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    sealedAc2Verdict: "NOT_MET",
  };

  return deepFreeze({ storage, runtime, blackwell, benchmark, governance, honesty, summary }) as unknown as Record<string, unknown>;
}

let cachedPayload: Record<string, unknown> | null = null;

/** Memoized deterministic payload. Failures are never cached. */
export function buildM635EnterprisePayload(): Record<string, unknown> {
  if (cachedPayload === null) cachedPayload = buildEnterprisePayloadUncached();
  return cachedPayload;
}

export function buildM635EnterpriseResponse(section: EnterpriseSection): Record<string, unknown> {
  const p = buildM635EnterprisePayload();
  const base: Record<string, unknown> = {
    ok: true,
    contract: M635_CONTRACT,
    milestone: "M635",
    sequence: "M624-M638 Durable Tenant-Isolated Experience Storage & Enterprise Runtime",
    pass: "PASS_3_ENTERPRISE_GOVERNANCE_API_STUDIO_CONVERGENCE_GATE_README",
    prPosition: "Pass 3, PR 2 of 5",
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL",
    readOnly: true,
    section,
    billingWritesEnabled: false,
    sealedAcv2Preserved: true,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  };
  if (section === "full") {
    base.summary = p.summary;
    base.storage = p.storage;
    base.runtime = p.runtime;
    base.blackwell = p.blackwell;
    base.benchmark = p.benchmark;
    base.governance = p.governance;
  } else {
    base[section] = p[section];
  }
  base.honesty = p.honesty;
  base.honestyFooter = ENTERPRISE_HONESTY_FOOTER;
  base.wallClockExcludedFromDigest = true;
  return { ...base, payloadSha256: canonicalSha256(base) };
}
