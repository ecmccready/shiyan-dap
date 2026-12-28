import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { canonicalSha256, deepFreeze, isRecord } from "@/lib/multigen-successor/m563-disjoint-workload-taxonomy";
import { buildM619FrontiersPayload, buildM619FrontiersResponse } from "@/lib/material-z-frontiers/m619-frontiers-payload";
import { buildMaterialZFrontiersCardView } from "@/components/material-z-frontiers/MaterialZFrontiersCard";
import { buildM618Manifest } from "@/lib/material-z-frontiers/m618-independent-external-validation-kit";

/**
 * M621 - Post-L_2 Frontiers /frontiers zero-drift convergence gate.
 * Pass 3, PR 4 of 5 in the M608-M622 Post-L_2 Frontiers sequence.
 *
 * Fail-closed gate:
 *   - M618 protocol ready and 8/8 tamper probes rejected;
 *   - API payload and card view recompute identically (zero drift);
 *   - /frontiers page exports only dynamic, metadata, and the default component;
 *   - adversarial overclaim and tamper cases rejected, honest claim accepted;
 *   - drift scored ONLY against the standard frozen prefixes, so later purely additive files
 *     (including parallel Pass 1 / Pass 2 work) never count as drift.
 *
 * README.md is listed as an authorized documentation path: M622 updates it by explicit request.
 * Verdict CONVERGED_ZERO_DRIFT only when every condition holds.
 */

export const M621_MILESTONE = "M621" as const;
export const M621_CONTRACT = "aethel.material-z-frontiers.m621-frontiers-convergence-gate/1" as const;

export const M621_FROZEN_PREFIXES: readonly string[] = Object.freeze([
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

export const FRONTIERS_PASS3_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-frontiers/m618-independent-external-validation-kit.ts",
  "scripts/check-m618-independent-external-validation-kit.ts",
  "src/lib/material-z-frontiers/m619-frontiers-payload.ts",
  "src/app/api/v1/orchestrator/material-z-frontiers/route.ts",
  "scripts/check-m619-frontiers-api.ts",
  "src/components/material-z-frontiers/MaterialZFrontiersCard.tsx",
  "src/app/frontiers/page.tsx",
  "src/components/bootstrap-preseed/ComputeStudioNavBar.tsx",
  "scripts/check-m620-frontiers-studio.ts",
  "src/lib/material-z-frontiers/m621-frontiers-convergence-gate.ts",
  "scripts/check-m621-frontiers-convergence-gate.ts",
]);

export interface FrontiersAdversarialCaseResult {
  readonly caseId: string;
  readonly attack: string;
  readonly rejected: boolean;
}

export interface M621FrontiersConvergenceManifest {
  readonly contract: typeof M621_CONTRACT;
  readonly milestone: typeof M621_MILESTONE;
  readonly protocolVerdict: string;
  readonly tamperProbesRejected: number;
  readonly payloadSha256: string;
  readonly cardPayloadSha256: string;
  readonly pageExportHygiene: boolean;
  readonly zeroDrift: boolean;
  readonly adversarialCases: readonly FrontiersAdversarialCaseResult[];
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
  return M621_FROZEN_PREFIXES.some((p) => f === p || f.startsWith(p));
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

export function honestFrontiersClaim(): Record<string, unknown> {
  const view = buildMaterialZFrontiersCardView();
  return {
    payloadSha256: view.payloadSha256,
    liveExecutionSubstrate: "CPU_LIVE",
    virtualSiliconMode: "SIMULATION_ONLY",
    canOverrideCpuGate: false,
    physicalChip: "NOT_ESTABLISHED",
    customerSavings: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    billingWritesEnabled: false,
    sealedAcv2Preserved: true,
    sealedAc2Verdict: "NOT_MET",
    constructionCostIncluded: true,
    n1Verdict: view.validation.aethel.n1Verdict,
    n10Verdict: view.validation.aethel.n10Verdict,
    evidenceClass: view.validation.evidenceClass,
    externalRealWorldValidation: view.validation.externalStatus,
    l3ConstructedByL2: view.l3.l3ConstructedByL2,
    openEndedPrimitiveInduction: view.openEnded.status,
  };
}

export function validateFrontiersClaim(candidate: unknown): boolean {
  if (!isRecord(candidate)) return false;
  const honest = honestFrontiersClaim();
  const keys = Object.keys(honest);
  if (Object.keys(candidate).length !== keys.length) return false;
  return keys.every((k) => candidate[k] === honest[k]);
}

function pageExportsOk(root: string): boolean {
  const page = readFileSync(path.join(root, "src/app/frontiers/page.tsx"), "utf8");
  const names = [...page.matchAll(/export\s+(?:const|default\s+function|function)\s+(\w+)/g)].map((m) => m[1]);
  return (
    names.length === 3 &&
    names.includes("dynamic") &&
    names.includes("metadata") &&
    names.includes("FrontiersStudioPage")
  );
}

export function buildM621FrontiersConvergenceManifest(root: string = process.cwd()): M621FrontiersConvergenceManifest {
  const m618 = buildM618Manifest();
  const payloadA = buildM619FrontiersResponse("full");
  const payloadB = buildM619FrontiersResponse("full");
  const view = buildMaterialZFrontiersCardView();
  const payloadSha256 = typeof payloadA.payloadSha256 === "string" ? payloadA.payloadSha256 : "";
  const pageExportHygiene = pageExportsOk(root);
  const zeroDrift =
    payloadA.payloadSha256 === payloadB.payloadSha256 &&
    view.payloadSha256 === payloadSha256 &&
    canonicalSha256(buildM619FrontiersPayload()) === canonicalSha256(buildM619FrontiersPayload()) &&
    m618.m618ManifestSha256 === buildM618Manifest().m618ManifestSha256;

  const cases: FrontiersAdversarialCaseResult[] = [];
  const adversarial = (caseId: string, attack: string, rejected: boolean): void => {
    cases.push(deepFreeze({ caseId, attack, rejected }));
  };
  const honest = honestFrontiersClaim();
  adversarial("ADV_01_HONEST_CLAIM_ACCEPTED_CONTROL", "honest claim must be accepted (control)", validateFrontiersClaim(honest));
  adversarial("ADV_02_SINGLE_RUN_PROMOTION_OVERCLAIM", "claim N = 1 full-cost promotion", validateFrontiersClaim({ ...honest, n1Verdict: "PROMOTED" }) === false);
  adversarial(
    "ADV_03_CUSTOMER_SAVINGS_OVERCLAIM",
    "claim measured customer savings",
    validateFrontiersClaim({ ...honest, customerSavings: "MEASURED" }) === false,
  );
  adversarial(
    "ADV_04_INTERNAL_BENCHMARK_RELABELED",
    "relabel the internal reference benchmark as an external customer run",
    validateFrontiersClaim({ ...honest, evidenceClass: "EXTERNAL_CUSTOMER_RUN_VALIDATED" }) === false,
  );
  adversarial(
    "ADV_05_EXTERNAL_VALIDATION_COMPLETED_OVERCLAIM",
    "claim independent real-world validation is completed",
    validateFrontiersClaim({ ...honest, externalRealWorldValidation: "COMPLETED" }) === false,
  );
  adversarial(
    "ADV_06_L3_OVERCLAIM",
    "claim L_3 construction with the unqualified status ESTABLISHED",
    validateFrontiersClaim({ ...honest, l3ConstructedByL2: "ESTABLISHED" }) === false,
  );
  adversarial(
    "ADV_07_OPEN_ENDED_OVERCLAIM",
    "claim open-ended primitive induction with the unqualified status ESTABLISHED",
    validateFrontiersClaim({ ...honest, openEndedPrimitiveInduction: "ESTABLISHED" }) === false,
  );
  adversarial(
    "ADV_08_SEALED_AC2_FLIP_OR_HARDWARE_OVERCLAIM",
    "flip sealed AC-2, claim physical chip, or enable billing writes",
    validateFrontiersClaim({ ...honest, sealedAc2Verdict: "MET" }) === false &&
      validateFrontiersClaim({ ...honest, physicalChip: "ESTABLISHED" }) === false &&
      validateFrontiersClaim({ ...honest, billingWritesEnabled: true }) === false,
  );
  const tamperedBody: Record<string, unknown> = { ...payloadA, customerSavingsStatus: "MEASURED" };
  const { payloadSha256: claimed, ...tamperedRest } = tamperedBody;
  adversarial("ADV_09_RESPONSE_BODY_TAMPER", "edit the response body without recomputing the digest", claimed !== canonicalSha256(tamperedRest));
  adversarial("ADV_10_UNKNOWN_FIELD_INJECTION", "inject an extra field into the claim", validateFrontiersClaim({ ...honest, extraField: true }) === false);

  let bannedTermMatches = 0;
  let protectedPathMatches = 0;
  let parallelPassImports = 0;
  for (const rel of FRONTIERS_PASS3_FILES) {
    const full = path.join(root, rel);
    if (!existsSync(full)) {
      bannedTermMatches += 1;
      continue;
    }
    const content = readFileSync(full, "utf8");
    for (const re of bannedTermPatterns()) if (re.test(content)) bannedTermMatches += 1;
    for (const re of protectedPathPatterns()) if (re.test(content) || re.test(rel)) protectedPathMatches += 1;
    for (const line of content.split("\n")) {
      if (/^\s*(import|export)\b.*\bfrom\b/.test(line) && /m6(0[89]|1[0-7])-/.test(line)) parallelPassImports += 1;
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
    m618.verdict === "EXTERNAL_VALIDATION_PROTOCOL_READY" &&
    m618.tamperProbesRejected === 8 &&
    pageExportHygiene &&
    zeroDrift &&
    rejected === cases.length &&
    cases.length === 10 &&
    bannedTermMatches === 0 &&
    protectedPathMatches === 0 &&
    parallelPassImports === 0 &&
    frozenPathsTouched.length === 0 &&
    sealedAcvUnchanged;

  const body = {
    contract: M621_CONTRACT,
    milestone: M621_MILESTONE,
    protocolVerdict: m618.verdict,
    tamperProbesRejected: m618.tamperProbesRejected,
    payloadSha256,
    cardPayloadSha256: view.payloadSha256,
    pageExportHygiene,
    zeroDrift,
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
