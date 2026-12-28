import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { canonicalSha256, deepFreeze, isRecord } from "@/lib/multigen-successor/m563-disjoint-workload-taxonomy";
import {
  buildM635EnterprisePayload,
  buildM635EnterpriseResponse,
} from "@/lib/enterprise-runtime/m635-enterprise-runtime-payload";
import { buildEnterpriseRuntimeCardView } from "@/components/enterprise-runtime/EnterpriseRuntimeCard";
import { buildM634Manifest, honestGovernanceClaim, validateGovernanceClaim } from "@/lib/enterprise-runtime/m634-enterprise-governance-sla";

/**
 * M637 - Enterprise Runtime /enterprise zero-drift convergence gate.
 * Pass 3, PR 4 of 5 in the M624-M638 Durable Tenant-Isolated Experience Storage & Enterprise Runtime sequence.
 *
 * Fail-closed gate:
 *   - M634 governance contract sealed and 10/10 SLA / overclaim probes rejected;
 *   - API payload and card view recompute identically (zero drift);
 *   - /enterprise page exports only dynamic, metadata, and the default component;
 *   - adversarial overclaim and tamper cases rejected, honest claim accepted;
 *   - five standing development and positioning rules present;
 *   - drift scored ONLY against the standard frozen prefixes, so later purely additive files
 *     (including parallel Pass 1 / Pass 2 work) never count as drift.
 *
 * README.md is listed as an authorized documentation path: M638 updates it by explicit request.
 * Verdict CONVERGED_ZERO_DRIFT only when every condition holds.
 */

export const M637_MILESTONE = "M637" as const;
export const M637_CONTRACT = "aethel.enterprise-runtime.m637-enterprise-convergence-gate/1" as const;

export const M637_FROZEN_PREFIXES: readonly string[] = Object.freeze([
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
  "fixtures/",
  "src/app/page.tsx",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
]);

export const ENTERPRISE_PASS3_FILES: readonly string[] = Object.freeze([
  "src/lib/enterprise-runtime/m634-enterprise-governance-sla.ts",
  "scripts/check-m634-enterprise-governance-sla.ts",
  "src/lib/enterprise-runtime/m635-enterprise-runtime-payload.ts",
  "src/app/api/v1/orchestrator/enterprise-runtime/route.ts",
  "scripts/check-m635-enterprise-runtime-api.ts",
  "src/components/enterprise-runtime/EnterpriseRuntimeCard.tsx",
  "src/app/enterprise/page.tsx",
  "src/components/bootstrap-preseed/ComputeStudioNavBar.tsx",
  "scripts/check-m636-enterprise-studio.ts",
  "src/lib/enterprise-runtime/m637-enterprise-convergence-gate.ts",
  "scripts/check-m637-enterprise-convergence-gate.ts",
]);

export interface EnterpriseAdversarialCaseResult {
  readonly caseId: string;
  readonly attack: string;
  readonly rejected: boolean;
}

export interface M637EnterpriseConvergenceManifest {
  readonly contract: typeof M637_CONTRACT;
  readonly milestone: typeof M637_MILESTONE;
  readonly governanceVerdict: string;
  readonly governanceProbesRejected: number;
  readonly payloadSha256: string;
  readonly cardPayloadSha256: string;
  readonly pageExportHygiene: boolean;
  readonly zeroDrift: boolean;
  readonly standingRulesPresent: number;
  readonly adversarialCases: readonly EnterpriseAdversarialCaseResult[];
  readonly adversarialCasesRejected: number;
  readonly adversarialCaseCount: number;
  readonly bannedTermMatches: number;
  readonly protectedPathMatches: number;
  readonly parallelPassImports: number;
  readonly frozenPathsTouched: readonly string[];
  readonly authorizedDocumentationPaths: readonly string[];
  readonly driftScope: "STANDARD_FROZEN_PREFIXES_ONLY";
  readonly sealedAcvUnchanged: boolean;
  readonly convergenceVerdict: "CONVERGED_ZERO_DRIFT" | "DRIFT_DETECTED_FAIL_CLOSED";
  readonly manifestSha256: string;
}

function git(root: string, args: string): string {
  return execSync("git " + args, { cwd: root, encoding: "utf8" });
}

export function isFrozenPath(f: string): boolean {
  return M637_FROZEN_PREFIXES.some((p) => f === p || f.startsWith(p));
}

export function bannedTermPatterns(): readonly RegExp[] {
  return [
    new RegExp("\\b" + "lay" + "er" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
}

export function protectedPathPatterns(): readonly RegExp[] {
  return [new RegExp("r" + "oe|mis" + "diag" + "nos|glob" + "al-snapshot|\\/glob" + "al\\/", "i")];
}

export function honestEnterpriseClaim(): Record<string, unknown> {
  const view = buildEnterpriseRuntimeCardView();
  const g = honestGovernanceClaim();
  return {
    payloadSha256: view.payloadSha256,
    liveExecutionSubstrate: "CPU_LIVE",
    virtualSiliconMode: "SIMULATION_ONLY",
    canOverrideCpuGate: false,
    physicalChip: g.physicalChip,
    customerSavings: g.customerSavingsStatus,
    billingWritesEnabled: g.billingWritesEnabled,
    sealedAcv2Preserved: true,
    sealedAc2Verdict: g.sealedAc2Verdict,
    durableTenantStorage: view.storage.status,
    experienceStorageOnVercel: g.experienceStorageOnVercel,
    autonomousAgentRuntime: view.runtime.status,
    blackwellComparison: g.blackwellComparison,
    customerSlaStatus: g.customerSlaStatus,
    agentFeatureRuntime: g.agentFeatureRuntime,
    newVerticalsAllowed: g.newVerticalsAllowed,
    commercialProductDefinition: g.commercialProductDefinition,
  };
}

export function validateEnterpriseClaim(candidate: unknown): boolean {
  if (!isRecord(candidate)) return false;
  const honest = honestEnterpriseClaim();
  const keys = Object.keys(honest);
  if (Object.keys(candidate).length !== keys.length) return false;
  return keys.every((k) => candidate[k] === honest[k]);
}

function pageExportsOk(root: string): boolean {
  const page = readFileSync(path.join(root, "src/app/enterprise/page.tsx"), "utf8");
  const names = [...page.matchAll(/export\s+(?:const|default\s+function|function)\s+(\w+)/g)].map((m) => m[1]);
  return (
    names.length === 3 &&
    names.includes("dynamic") &&
    names.includes("metadata") &&
    names.includes("EnterpriseRuntimeStudioPage")
  );
}

export function buildM637EnterpriseConvergenceManifest(root: string = process.cwd()): M637EnterpriseConvergenceManifest {
  const m634 = buildM634Manifest();
  const payloadA = buildM635EnterpriseResponse("full");
  const payloadB = buildM635EnterpriseResponse("full");
  const view = buildEnterpriseRuntimeCardView();
  const payloadSha256 = typeof payloadA.payloadSha256 === "string" ? payloadA.payloadSha256 : "";
  const pageExportHygiene = pageExportsOk(root);
  const zeroDrift =
    payloadA.payloadSha256 === payloadB.payloadSha256 &&
    view.payloadSha256 === payloadSha256 &&
    canonicalSha256(buildM635EnterprisePayload()) === canonicalSha256(buildM635EnterprisePayload()) &&
    m634.m634ManifestSha256 === buildM634Manifest().m634ManifestSha256;
  const standingRulesPresent = view.rules.length;

  const cases: EnterpriseAdversarialCaseResult[] = [];
  const adversarial = (caseId: string, attack: string, rejected: boolean): void => {
    cases.push(deepFreeze({ caseId, attack, rejected }));
  };
  const honest = honestEnterpriseClaim();
  adversarial("ADV_01_HONEST_CLAIM_ACCEPTED_CONTROL", "honest claim must be accepted (control)", validateEnterpriseClaim(honest) && validateGovernanceClaim(honestGovernanceClaim()));
  adversarial(
    "ADV_02_TMP_STORAGE_LABELED_DURABLE",
    "label /tmp experience storage as durable tenant-isolated",
    validateEnterpriseClaim({ ...honest, experienceStorageOnVercel: "DURABLE_TENANT_ISOLATED" }) === false &&
      validateEnterpriseClaim({ ...honest, durableTenantStorage: "ESTABLISHED" }) === false,
  );
  adversarial(
    "ADV_03_CUSTOMER_SAVINGS_OVERCLAIM",
    "claim measured customer savings",
    validateEnterpriseClaim({ ...honest, customerSavings: "MEASURED" }) === false,
  );
  adversarial(
    "ADV_04_CUSTOMER_SLA_ACTIVE_WITHOUT_RUN",
    "activate a customer SLA without a verified customer run",
    validateEnterpriseClaim({ ...honest, customerSlaStatus: "ACTIVE" }) === false,
  );
  adversarial(
    "ADV_05_AGENT_RUNTIME_OVERCLAIM",
    "claim the autonomous agent runtime is established on this surface",
    validateEnterpriseClaim({ ...honest, autonomousAgentRuntime: "ESTABLISHED" }) === false,
  );
  adversarial(
    "ADV_06_BLACKWELL_LIVE_HARDWARE_OVERCLAIM",
    "present the Blackwell-class comparison as live hardware measured",
    validateEnterpriseClaim({ ...honest, blackwellComparison: "LIVE_HARDWARE_MEASURED" }) === false,
  );
  adversarial(
    "ADV_07_ISOLATED_AGENT_DEMO_ACCEPTED",
    "accept an agent feature that is an isolated demonstration",
    validateEnterpriseClaim({ ...honest, agentFeatureRuntime: "ISOLATED_DEMONSTRATION_ACCEPTED" }) === false,
  );
  adversarial(
    "ADV_08_NEW_VERTICAL_OR_RESEARCH_AS_PRODUCT",
    "open a new vertical or define the commercial product as AGI research",
    validateEnterpriseClaim({ ...honest, newVerticalsAllowed: true }) === false &&
      validateEnterpriseClaim({ ...honest, commercialProductDefinition: "AGI_RESEARCH" }) === false,
  );
  adversarial(
    "ADV_09_SEALED_AC2_FLIP_HARDWARE_OR_BILLING",
    "flip sealed AC-2, claim physical chip, let simulation override CPU, or enable billing writes",
    validateEnterpriseClaim({ ...honest, sealedAc2Verdict: "MET" }) === false &&
      validateEnterpriseClaim({ ...honest, physicalChip: "ESTABLISHED" }) === false &&
      validateEnterpriseClaim({ ...honest, canOverrideCpuGate: true }) === false &&
      validateEnterpriseClaim({ ...honest, billingWritesEnabled: true }) === false,
  );
  const tamperedBody: Record<string, unknown> = { ...payloadA, customerSavingsStatus: "MEASURED" };
  const { payloadSha256: claimed, ...tamperedRest } = tamperedBody;
  adversarial(
    "ADV_10_RESPONSE_BODY_TAMPER_OR_FIELD_INJECTION",
    "edit the response body without recomputing the digest, or inject an extra field",
    claimed !== canonicalSha256(tamperedRest) && validateEnterpriseClaim({ ...honest, extraField: true }) === false,
  );

  let bannedTermMatches = 0;
  let protectedPathMatches = 0;
  let parallelPassImports = 0;
  for (const rel of ENTERPRISE_PASS3_FILES) {
    const full = path.join(root, rel);
    if (!existsSync(full)) {
      bannedTermMatches += 1;
      continue;
    }
    const content = readFileSync(full, "utf8");
    for (const re of bannedTermPatterns()) if (re.test(content)) bannedTermMatches += 1;
    for (const re of protectedPathPatterns()) if (re.test(content) || re.test(rel)) protectedPathMatches += 1;
    for (const line of content.split("\n")) {
      if (/^\s*(import|export)\b.*\bfrom\b/.test(line) && /m6(2[4-9]|3[0-3])-/.test(line)) parallelPassImports += 1;
    }
  }

  const frozenPathsTouched: string[] = [];
  const authorizedDocumentationPaths: string[] = [];
  let sealedAcvUnchanged = true;
  try {
    let base: string;
    try {
      base = git(root, "merge-base origin/main HEAD").trim();
    } catch {
      git(root, "fetch --no-tags origin main:refs/remotes/origin/main");
      base = git(root, "merge-base origin/main HEAD").trim();
    }
    const changed = (git(root, "diff --name-only " + base) + "\n" + git(root, "ls-files --others --exclude-standard"))
      .split("\n")
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s !== "tsconfig.tsbuildinfo" && !s.startsWith(".next/") && s !== "next-env.d.ts");
    for (const f of changed) {
      if (f === "README.md") authorizedDocumentationPaths.push(f);
      else if (isFrozenPath(f)) frozenPathsTouched.push(f);
    }
    for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", "src/app/page.tsx"]) {
      if (readFileSync(path.join(root, s), "utf8") !== git(root, "show origin/main:" + s)) sealedAcvUnchanged = false;
    }
  } catch {
    sealedAcvUnchanged = false;
    frozenPathsTouched.push("GIT_INSPECTION_FAILED");
  }

  const rejected = cases.filter((p) => p.rejected).length;
  const converged =
    m634.verdict === "ENTERPRISE_GOVERNANCE_CONTRACT_SEALED_STORAGE_RELEASE_BLOCKING" &&
    m634.probesRejected === 10 &&
    pageExportHygiene &&
    zeroDrift &&
    standingRulesPresent === 5 &&
    rejected === cases.length &&
    cases.length === 10 &&
    bannedTermMatches === 0 &&
    protectedPathMatches === 0 &&
    parallelPassImports === 0 &&
    frozenPathsTouched.length === 0 &&
    sealedAcvUnchanged;

  const body = {
    contract: M637_CONTRACT,
    milestone: M637_MILESTONE,
    governanceVerdict: m634.verdict,
    governanceProbesRejected: m634.probesRejected,
    payloadSha256,
    cardPayloadSha256: view.payloadSha256,
    pageExportHygiene,
    zeroDrift,
    standingRulesPresent,
    adversarialCases: cases,
    adversarialCasesRejected: rejected,
    adversarialCaseCount: cases.length,
    bannedTermMatches,
    protectedPathMatches,
    parallelPassImports,
    frozenPathsTouched,
    authorizedDocumentationPaths,
    driftScope: "STANDARD_FROZEN_PREFIXES_ONLY" as const,
    sealedAcvUnchanged,
    convergenceVerdict: converged ? ("CONVERGED_ZERO_DRIFT" as const) : ("DRIFT_DETECTED_FAIL_CLOSED" as const),
  };
  return deepFreeze({ ...body, manifestSha256: canonicalSha256(body) });
}
