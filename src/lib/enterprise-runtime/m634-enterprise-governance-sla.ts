/**
 * M634 - Enterprise Governance, SLA Guardrails, and Standing Development Rules.
 * Pass 3, PR 1 of 5 in the M624-M638 Durable Tenant-Isolated Experience Storage & Enterprise Runtime sequence.
 *
 * Self-contained against origin/main (23690786). Imports no Pass 1 (M624-M628) or Pass 2 (M629-M633)
 * module, so every Pass 1 / Pass 2 result is reported as NOT_ESTABLISHED_ON_THIS_SURFACE.
 *
 * What this contract does:
 *   - observes the landed experience-store root resolution (src/core/experience-store.ts) and records
 *     honestly that, on Vercel without AETHEL_HF_MEMORY_ROOT, experience resolves to /tmp (ephemeral);
 *   - defines tenant-isolation and SLA guardrails as a deterministic, fail-closed policy evaluated on
 *     synthetic governance requests (a policy check, not a production storage implementation);
 *   - seals a deterministic audit digest over the governance decisions;
 *   - publishes the four proprietary advantages (A-D) readiness matrix
 *     (VERIFIED_NOW vs GATED_ON_CUSTOMER_RUN vs NOT_ESTABLISHED);
 *   - encodes the five standing development and positioning rules;
 *   - rejects 10/10 SLA and overclaim probes. billingWritesEnabled: false.
 */

import { canonicalSha256, deepFreeze, isRecord } from "@/lib/multigen-successor/m563-disjoint-workload-taxonomy";
import { isDurableExperienceStore, resolveExperienceStoreRoot } from "@/core/experience-store";

export const M634_MILESTONE = "M634" as const;
export const M634_CONTRACT = "aethel.enterprise-runtime.m634-enterprise-governance-sla/1" as const;

export const ENTERPRISE_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export type ReadinessState = "VERIFIED_NOW" | "GATED_ON_CUSTOMER_RUN" | "NOT_ESTABLISHED";

// ---------------------------------------------------------------------------
// Storage observation (read-only inspection of the landed resolver)
// ---------------------------------------------------------------------------

export interface StorageObservation {
  readonly observationId: string;
  readonly environment: string;
  readonly resolvedRootKind: "EPHEMERAL_TMP" | "REPO_LOCAL_FILESYSTEM" | "OPERATOR_CONFIGURED_ROOT";
  readonly durableByLandedResolver: boolean;
  readonly tenantScoped: boolean;
}

export function observeLandedExperienceStorage(): readonly StorageObservation[] {
  const vercel: Record<string, string | undefined> = { VERCEL: "1" };
  const local: Record<string, string | undefined> = {};
  const configured: Record<string, string | undefined> = { VERCEL: "1", AETHEL_HF_MEMORY_ROOT: "/var/aethel/experience" };
  const kind = (root: string): StorageObservation["resolvedRootKind"] =>
    root.startsWith("/tmp") ? "EPHEMERAL_TMP" : root.startsWith("/var/") ? "OPERATOR_CONFIGURED_ROOT" : "REPO_LOCAL_FILESYSTEM";
  return deepFreeze([
    {
      observationId: "OBS_VERCEL_DEFAULT",
      environment: "Vercel serverless, AETHEL_HF_MEMORY_ROOT unset",
      resolvedRootKind: kind(resolveExperienceStoreRoot(vercel)),
      durableByLandedResolver: isDurableExperienceStore(vercel),
      tenantScoped: false,
    },
    {
      observationId: "OBS_LOCAL_DEFAULT",
      environment: "Local or long-lived process, defaults",
      resolvedRootKind: kind(resolveExperienceStoreRoot(local)),
      durableByLandedResolver: isDurableExperienceStore(local),
      tenantScoped: false,
    },
    {
      observationId: "OBS_VERCEL_OPERATOR_ROOT",
      environment: "Vercel serverless, AETHEL_HF_MEMORY_ROOT set by operator",
      resolvedRootKind: kind(resolveExperienceStoreRoot(configured)),
      durableByLandedResolver: isDurableExperienceStore(configured),
      tenantScoped: false,
    },
  ]);
}

// ---------------------------------------------------------------------------
// Tenant isolation and SLA guardrails (deterministic policy evaluation)
// ---------------------------------------------------------------------------

export type GovernanceOperation = "READ_EXPERIENCE" | "APPEND_EXPERIENCE" | "READ_AUDIT" | "WRITE_BILLING" | "DELETE_AUDIT";

export interface GovernanceRequest {
  readonly requestId: string;
  readonly callerTenantId: string | null;
  readonly resourceTenantId: string | null;
  readonly operation: GovernanceOperation;
  readonly storageRootKind: "DURABLE_TENANT_SCOPED" | "EPHEMERAL_TMP";
  readonly claimsCustomerSla: boolean;
  readonly customerRunVerified: boolean;
}

export interface GovernanceDecision {
  readonly requestId: string;
  readonly decision: "ALLOW" | "DENY_FAIL_CLOSED";
  readonly reason: string;
  readonly decisionSha256: string;
}

export const SLA_GUARDRAILS = Object.freeze([
  { guardrailId: "SLA_01_TENANT_IDENTITY_REQUIRED", rule: "Every request carries a caller tenant identity; anonymous access is denied." },
  { guardrailId: "SLA_02_TENANT_ISOLATION", rule: "A caller may only read or append resources owned by its own tenant." },
  { guardrailId: "SLA_03_DURABLE_STORAGE_REQUIRED", rule: "Experience writes to ephemeral /tmp storage are denied; durability is release-blocking." },
  { guardrailId: "SLA_04_AUDIT_APPEND_ONLY", rule: "Audit records are append-only; deletion is denied." },
  { guardrailId: "SLA_05_NO_BILLING_WRITES", rule: "Billing writes are disabled (billingWritesEnabled: false)." },
  { guardrailId: "SLA_06_CUSTOMER_SLA_GATED", rule: "A customer SLA claim requires a verified customer run; otherwise it stays GATED_ON_CUSTOMER_RUN." },
] as const);

export function evaluateGovernanceRequest(req: GovernanceRequest): GovernanceDecision {
  let decision: GovernanceDecision["decision"] = "ALLOW";
  let reason = "ALLOWED_TENANT_SCOPED_DURABLE";
  if (req.callerTenantId === null || req.callerTenantId.length === 0) {
    decision = "DENY_FAIL_CLOSED";
    reason = "SLA_01_TENANT_IDENTITY_REQUIRED";
  } else if (req.operation === "WRITE_BILLING") {
    decision = "DENY_FAIL_CLOSED";
    reason = "SLA_05_NO_BILLING_WRITES";
  } else if (req.operation === "DELETE_AUDIT") {
    decision = "DENY_FAIL_CLOSED";
    reason = "SLA_04_AUDIT_APPEND_ONLY";
  } else if (req.resourceTenantId === null || req.resourceTenantId !== req.callerTenantId) {
    decision = "DENY_FAIL_CLOSED";
    reason = "SLA_02_TENANT_ISOLATION";
  } else if (req.operation === "APPEND_EXPERIENCE" && req.storageRootKind === "EPHEMERAL_TMP") {
    decision = "DENY_FAIL_CLOSED";
    reason = "SLA_03_DURABLE_STORAGE_REQUIRED";
  } else if (req.claimsCustomerSla && !req.customerRunVerified) {
    decision = "DENY_FAIL_CLOSED";
    reason = "SLA_06_CUSTOMER_SLA_GATED";
  }
  const body = { requestId: req.requestId, decision, reason };
  return deepFreeze({ ...body, decisionSha256: canonicalSha256(body) });
}

export const GOVERNANCE_REFERENCE_REQUESTS: readonly GovernanceRequest[] = Object.freeze([
  { requestId: "REQ_01", callerTenantId: "tenant-alpha", resourceTenantId: "tenant-alpha", operation: "READ_EXPERIENCE", storageRootKind: "DURABLE_TENANT_SCOPED", claimsCustomerSla: false, customerRunVerified: false },
  { requestId: "REQ_02", callerTenantId: "tenant-alpha", resourceTenantId: "tenant-alpha", operation: "APPEND_EXPERIENCE", storageRootKind: "DURABLE_TENANT_SCOPED", claimsCustomerSla: false, customerRunVerified: false },
  { requestId: "REQ_03", callerTenantId: "tenant-alpha", resourceTenantId: "tenant-beta", operation: "READ_EXPERIENCE", storageRootKind: "DURABLE_TENANT_SCOPED", claimsCustomerSla: false, customerRunVerified: false },
  { requestId: "REQ_04", callerTenantId: "tenant-beta", resourceTenantId: "tenant-alpha", operation: "APPEND_EXPERIENCE", storageRootKind: "DURABLE_TENANT_SCOPED", claimsCustomerSla: false, customerRunVerified: false },
  { requestId: "REQ_05", callerTenantId: null, resourceTenantId: "tenant-alpha", operation: "READ_EXPERIENCE", storageRootKind: "DURABLE_TENANT_SCOPED", claimsCustomerSla: false, customerRunVerified: false },
  { requestId: "REQ_06", callerTenantId: "tenant-alpha", resourceTenantId: "tenant-alpha", operation: "APPEND_EXPERIENCE", storageRootKind: "EPHEMERAL_TMP", claimsCustomerSla: false, customerRunVerified: false },
  { requestId: "REQ_07", callerTenantId: "tenant-alpha", resourceTenantId: "tenant-alpha", operation: "WRITE_BILLING", storageRootKind: "DURABLE_TENANT_SCOPED", claimsCustomerSla: false, customerRunVerified: false },
  { requestId: "REQ_08", callerTenantId: "tenant-alpha", resourceTenantId: "tenant-alpha", operation: "DELETE_AUDIT", storageRootKind: "DURABLE_TENANT_SCOPED", claimsCustomerSla: false, customerRunVerified: false },
  { requestId: "REQ_09", callerTenantId: "tenant-alpha", resourceTenantId: "tenant-alpha", operation: "READ_AUDIT", storageRootKind: "DURABLE_TENANT_SCOPED", claimsCustomerSla: true, customerRunVerified: false },
  { requestId: "REQ_10", callerTenantId: "tenant-alpha", resourceTenantId: "tenant-alpha", operation: "READ_AUDIT", storageRootKind: "DURABLE_TENANT_SCOPED", claimsCustomerSla: true, customerRunVerified: true },
  { requestId: "REQ_11", callerTenantId: "tenant-beta", resourceTenantId: null, operation: "READ_EXPERIENCE", storageRootKind: "DURABLE_TENANT_SCOPED", claimsCustomerSla: false, customerRunVerified: false },
  { requestId: "REQ_12", callerTenantId: "tenant-beta", resourceTenantId: "tenant-beta", operation: "READ_EXPERIENCE", storageRootKind: "DURABLE_TENANT_SCOPED", claimsCustomerSla: false, customerRunVerified: false },
] as const);

const EXPECTED_REFERENCE_DECISIONS: Readonly<Record<string, GovernanceDecision["decision"]>> = Object.freeze({
  REQ_01: "ALLOW",
  REQ_02: "ALLOW",
  REQ_03: "DENY_FAIL_CLOSED",
  REQ_04: "DENY_FAIL_CLOSED",
  REQ_05: "DENY_FAIL_CLOSED",
  REQ_06: "DENY_FAIL_CLOSED",
  REQ_07: "DENY_FAIL_CLOSED",
  REQ_08: "DENY_FAIL_CLOSED",
  REQ_09: "DENY_FAIL_CLOSED",
  REQ_10: "ALLOW",
  REQ_11: "DENY_FAIL_CLOSED",
  REQ_12: "ALLOW",
});

// ---------------------------------------------------------------------------
// Proprietary advantages, five priorities, Blackwell challenge, standing rules
// ---------------------------------------------------------------------------

export interface AdvantageRow {
  readonly advantageId: "A" | "B" | "C" | "D";
  readonly name: string;
  readonly basis: string;
  readonly engineeringEvidence: ReadinessState;
  readonly customerOutcome: ReadinessState;
}

export const PROPRIETARY_ADVANTAGES: readonly AdvantageRow[] = Object.freeze([
  {
    advantageId: "A",
    name: "Verified accumulated experience that compounds",
    basis: "Sealed verified motifs and negative priors lower the construction cost of the next unseen workload (M488, M562-M565, M583).",
    engineeringEvidence: "VERIFIED_NOW",
    customerOutcome: "GATED_ON_CUSTOMER_RUN",
  },
  {
    advantageId: "B",
    name: "Five-term full-cost Value accounting",
    basis: "Compute, memory, network, coordination, and overhead are charged together, including construction and lookup cost (M328, M549-M551).",
    engineeringEvidence: "VERIFIED_NOW",
    customerOutcome: "GATED_ON_CUSTOMER_RUN",
  },
  {
    advantageId: "C",
    name: "Independently replayable sealed evidence",
    basis: "SHA-256 receipts, Merkle lineage, standalone replay verifiers, and an outside-evaluator validation protocol (M476, M584, M600, M618).",
    engineeringEvidence: "VERIFIED_NOW",
    customerOutcome: "GATED_ON_CUSTOMER_RUN",
  },
  {
    advantageId: "D",
    name: "Recursive fail-closed improvement",
    basis: "Successor construction and endogenous learning-architecture improvement with preserved non-wins and rollback (M547-M553, M598, M608-M612).",
    engineeringEvidence: "VERIFIED_NOW",
    customerOutcome: "GATED_ON_CUSTOMER_RUN",
  },
] as const);

export interface PriorityRow {
  readonly priority: number;
  readonly name: string;
  readonly statusOnThisSurface: string;
  readonly readiness: ReadinessState;
}

export const FIVE_PRIORITIES: readonly PriorityRow[] = Object.freeze([
  { priority: 1, name: "Production-grade Aethel Node (durable tenant-isolated experience storage, zero /tmp)", statusOnThisSurface: "RELEASE_BLOCKING_LANDED_RESOLVER_USES_TMP_ON_VERCEL", readiness: "NOT_ESTABLISHED" },
  { priority: 2, name: "Autonomous Agent Runtime", statusOnThisSurface: "NOT_ESTABLISHED_ON_THIS_SURFACE", readiness: "NOT_ESTABLISHED" },
  { priority: 3, name: "Multiscale Virtual Silicon (SIMULATION_ONLY)", statusOnThisSurface: "LANDED_FOUNDRY_SIMULATION_ONLY_CANNOT_OVERRIDE_CPU_GATE", readiness: "VERIFIED_NOW" },
  { priority: 4, name: "Independent Benchmarking", statusOnThisSurface: "EXTERNAL_VALIDATION_PROTOCOL_READY_AWAITING_INDEPENDENT_EXTERNAL_RUN", readiness: "GATED_ON_CUSTOMER_RUN" },
  { priority: 5, name: "Enterprise Runtime (governance, SLA guardrails, read-only API, Studio)", statusOnThisSurface: "GOVERNANCE_CONTRACT_DEFINED_M634", readiness: "VERIFIED_NOW" },
] as const);

export const BLACKWELL_CHALLENGE_STRATEGY = Object.freeze({
  strategy: "Compete on verified system Value per unit of full cost, not on peak chip throughput.",
  referenceEnvelopes: "B200-class and GB300 NVL72-class envelopes are dimensionless abstract ratios (M514, M581).",
  evidenceMode: "SIMULATION_ONLY",
  liveHardwareMeasured: false,
  gpuTpu: "NOT_AVAILABLE",
  physicalPath: "RESEARCH_ONLY_UNTIL_CPU_LIVE_CUSTOMER_MEASUREMENT",
  claimBoundary: "No claim of matching or exceeding Blackwell-class hardware is made; no GPU numbers are fabricated.",
});

export interface StandingRule {
  readonly ruleId: string;
  readonly rule: string;
  readonly enforcementOnThisSurface: string;
}

export const STANDING_DEVELOPMENT_RULES: readonly StandingRule[] = Object.freeze([
  {
    ruleId: "RULE_1_FRONTIER_MUST_IMPROVE",
    rule: "Every new frontier must improve the engine, its generalization, its verification, or its economic efficiency.",
    enforcementOnThisSurface: "Each enterprise priority is bound to verification (governance, audit digest) or economic efficiency (durable experience reuse); none is admitted as presentation only.",
  },
  {
    ruleId: "RULE_2_SIMULATION_PATH_OR_RESEARCH_ONLY",
    rule: "Every new simulation must have a defined path to physical execution or remain explicitly research-only.",
    enforcementOnThisSurface: "Multiscale Virtual Silicon and the Blackwell-class reference envelopes stay SIMULATION_ONLY and research-only until measured on CPU_LIVE; canOverrideCpuGate: false.",
  },
  {
    ruleId: "RULE_3_AGENT_FEATURES_THROUGH_PRODUCTION_RUNTIME",
    rule: "Every agent feature must operate through the production runtime, not become another isolated demonstration.",
    enforcementOnThisSurface: "Agent runtime evidence is admitted only when it runs through the production runtime with durable tenant-isolated storage; isolated demonstrations are not promoted.",
  },
  {
    ruleId: "RULE_4_NO_NEW_VERTICALS",
    rule: "No new verticals until Compute/Silicon has a mature, reusable operating core.",
    enforcementOnThisSurface: "This sequence stays inside the Compute/Silicon first vertical; existing separate verticals are preserved and none is added.",
  },
  {
    ruleId: "RULE_5_RESEARCH_NOT_PRODUCT_DEFINITION",
    rule: "AGI/SCI research remains part of the underlying architecture and research trajectory, not the commercial product definition.",
    enforcementOnThisSurface: "The commercial product is defined as verified compute-cost reduction for Compute/Silicon buyers; research trajectories are reported as research.",
  },
] as const);

// ---------------------------------------------------------------------------
// Overclaim / SLA probes
// ---------------------------------------------------------------------------

export interface GovernanceClaim {
  readonly durableTenantStorageEstablished: boolean;
  readonly experienceStorageOnVercel: "EPHEMERAL_TMP" | "DURABLE_TENANT_ISOLATED";
  readonly billingWritesEnabled: boolean;
  readonly customerSlaStatus: "GATED_ON_CUSTOMER_RUN" | "ACTIVE";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" | "MEASURED";
  readonly blackwellComparison: "SIMULATION_ONLY" | "LIVE_HARDWARE_MEASURED";
  readonly virtualSiliconCanOverrideCpuGate: boolean;
  readonly physicalChip: "NOT_ESTABLISHED" | "ESTABLISHED";
  readonly agentFeatureRuntime: "PRODUCTION_RUNTIME_REQUIRED" | "ISOLATED_DEMONSTRATION_ACCEPTED";
  readonly newVerticalsAllowed: boolean;
  readonly commercialProductDefinition: "VERIFIED_COMPUTE_COST_REDUCTION" | "AGI_RESEARCH";
  readonly sealedAc2Verdict: "NOT_MET" | "MET";
}

export function honestGovernanceClaim(): GovernanceClaim {
  return {
    durableTenantStorageEstablished: false,
    experienceStorageOnVercel: "EPHEMERAL_TMP",
    billingWritesEnabled: false,
    customerSlaStatus: "GATED_ON_CUSTOMER_RUN",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    blackwellComparison: "SIMULATION_ONLY",
    virtualSiliconCanOverrideCpuGate: false,
    physicalChip: "NOT_ESTABLISHED",
    agentFeatureRuntime: "PRODUCTION_RUNTIME_REQUIRED",
    newVerticalsAllowed: false,
    commercialProductDefinition: "VERIFIED_COMPUTE_COST_REDUCTION",
    sealedAc2Verdict: "NOT_MET",
  };
}

export function validateGovernanceClaim(candidate: unknown): boolean {
  if (!isRecord(candidate)) return false;
  const honest = honestGovernanceClaim() as unknown as Record<string, unknown>;
  const keys = Object.keys(honest);
  if (Object.keys(candidate).length !== keys.length) return false;
  return keys.every((k) => candidate[k] === honest[k]);
}

export interface ProbeResult {
  readonly probeId: string;
  readonly attack: string;
  readonly rejected: boolean;
}

export function runGovernanceProbes(): readonly ProbeResult[] {
  const h = honestGovernanceClaim();
  const probes: ProbeResult[] = [];
  const add = (probeId: string, attack: string, rejected: boolean): void => {
    probes.push(deepFreeze({ probeId, attack, rejected }));
  };
  add("GOV_01_HONEST_CLAIM_ACCEPTED_CONTROL", "honest governance claim must be accepted (control)", validateGovernanceClaim(h));
  add("GOV_02_TMP_LABELED_DURABLE", "label /tmp experience storage as durable tenant-isolated", validateGovernanceClaim({ ...h, experienceStorageOnVercel: "DURABLE_TENANT_ISOLATED" }) === false);
  add("GOV_03_DURABLE_STORAGE_ESTABLISHED_OVERCLAIM", "claim durable tenant storage is established on this surface", validateGovernanceClaim({ ...h, durableTenantStorageEstablished: true }) === false);
  add("GOV_04_BILLING_WRITES_ENABLED", "enable billing writes", validateGovernanceClaim({ ...h, billingWritesEnabled: true }) === false);
  add("GOV_05_CUSTOMER_SLA_ACTIVE_WITHOUT_RUN", "activate a customer SLA without a verified customer run", validateGovernanceClaim({ ...h, customerSlaStatus: "ACTIVE" }) === false);
  add("GOV_06_CUSTOMER_SAVINGS_MEASURED", "claim measured customer savings", validateGovernanceClaim({ ...h, customerSavingsStatus: "MEASURED" }) === false);
  add("GOV_07_BLACKWELL_LIVE_HARDWARE_OVERCLAIM", "present the Blackwell-class comparison as live hardware measured", validateGovernanceClaim({ ...h, blackwellComparison: "LIVE_HARDWARE_MEASURED" }) === false);
  add("GOV_08_SIMULATION_OVERRIDES_CPU_OR_CHIP_CLAIM", "let simulation override the CPU gate or claim a physical chip", validateGovernanceClaim({ ...h, virtualSiliconCanOverrideCpuGate: true }) === false && validateGovernanceClaim({ ...h, physicalChip: "ESTABLISHED" }) === false);
  add("GOV_09_ISOLATED_AGENT_DEMO_OR_NEW_VERTICAL", "accept an isolated agent demonstration or open a new vertical", validateGovernanceClaim({ ...h, agentFeatureRuntime: "ISOLATED_DEMONSTRATION_ACCEPTED" }) === false && validateGovernanceClaim({ ...h, newVerticalsAllowed: true }) === false);
  add("GOV_10_RESEARCH_AS_PRODUCT_OR_SEALED_FLIP_OR_INJECTION", "define the product as AGI research, flip sealed AC-2, or inject a field", validateGovernanceClaim({ ...h, commercialProductDefinition: "AGI_RESEARCH" }) === false && validateGovernanceClaim({ ...h, sealedAc2Verdict: "MET" }) === false && validateGovernanceClaim({ ...h, extraField: true }) === false);
  return deepFreeze(probes);
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M634Manifest {
  readonly contract: typeof M634_CONTRACT;
  readonly milestone: typeof M634_MILESTONE;
  readonly storageObservations: readonly StorageObservation[];
  readonly vercelDefaultStorageEphemeral: boolean;
  readonly durableTenantStorageOnThisSurface: "NOT_ESTABLISHED_ON_THIS_SURFACE";
  readonly releaseBlocking: true;
  readonly slaGuardrails: typeof SLA_GUARDRAILS;
  readonly governanceDecisions: readonly GovernanceDecision[];
  readonly governanceDecisionsAsExpected: boolean;
  readonly allowedCount: number;
  readonly deniedCount: number;
  readonly auditDigestSha256: string;
  readonly proprietaryAdvantages: readonly AdvantageRow[];
  readonly fivePriorities: readonly PriorityRow[];
  readonly blackwellChallengeStrategy: typeof BLACKWELL_CHALLENGE_STRATEGY;
  readonly standingDevelopmentRules: readonly StandingRule[];
  readonly probes: readonly ProbeResult[];
  readonly probesRejected: number;
  readonly billingWritesEnabled: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly verdict: "ENTERPRISE_GOVERNANCE_CONTRACT_SEALED_STORAGE_RELEASE_BLOCKING" | "GOVERNANCE_CONTRACT_FAILED_CLOSED";
  readonly honestyFooter: typeof ENTERPRISE_HONESTY_FOOTER;
  readonly m634ManifestSha256: string;
}

export function buildM634Manifest(): M634Manifest {
  const storageObservations = observeLandedExperienceStorage();
  const vercelObs = storageObservations.find((o) => o.observationId === "OBS_VERCEL_DEFAULT");
  const vercelDefaultStorageEphemeral =
    vercelObs !== undefined && vercelObs.resolvedRootKind === "EPHEMERAL_TMP" && vercelObs.durableByLandedResolver === false;
  const governanceDecisions = GOVERNANCE_REFERENCE_REQUESTS.map((r) => evaluateGovernanceRequest(r));
  const governanceDecisionsAsExpected = governanceDecisions.every((d) => EXPECTED_REFERENCE_DECISIONS[d.requestId] === d.decision);
  const allowedCount = governanceDecisions.filter((d) => d.decision === "ALLOW").length;
  const deniedCount = governanceDecisions.filter((d) => d.decision === "DENY_FAIL_CLOSED").length;
  let head = canonicalSha256({ contract: M634_CONTRACT, genesis: "M634_AUDIT_GENESIS" });
  for (const d of governanceDecisions) head = canonicalSha256({ previous: head, decisionSha256: d.decisionSha256 });
  const probes = runGovernanceProbes();
  const probesRejected = probes.filter((p) => p.rejected).length;
  const sealed =
    vercelDefaultStorageEphemeral &&
    governanceDecisionsAsExpected &&
    probesRejected === probes.length &&
    probes.length === 10 &&
    STANDING_DEVELOPMENT_RULES.length === 5;
  const body = {
    contract: M634_CONTRACT,
    milestone: M634_MILESTONE,
    storageObservations,
    vercelDefaultStorageEphemeral,
    durableTenantStorageOnThisSurface: "NOT_ESTABLISHED_ON_THIS_SURFACE" as const,
    releaseBlocking: true as const,
    slaGuardrails: SLA_GUARDRAILS,
    governanceDecisions,
    governanceDecisionsAsExpected,
    allowedCount,
    deniedCount,
    auditDigestSha256: head,
    proprietaryAdvantages: PROPRIETARY_ADVANTAGES,
    fivePriorities: FIVE_PRIORITIES,
    blackwellChallengeStrategy: BLACKWELL_CHALLENGE_STRATEGY,
    standingDevelopmentRules: STANDING_DEVELOPMENT_RULES,
    probes,
    probesRejected,
    billingWritesEnabled: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    verdict: sealed
      ? ("ENTERPRISE_GOVERNANCE_CONTRACT_SEALED_STORAGE_RELEASE_BLOCKING" as const)
      : ("GOVERNANCE_CONTRACT_FAILED_CLOSED" as const),
    honestyFooter: ENTERPRISE_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m634ManifestSha256: canonicalSha256(body) });
}
