import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { canonicalSha256, deepFreeze, isRecord } from "@/lib/multigen-successor/m563-disjoint-workload-taxonomy";
import { buildM619FrontiersPayload, buildM619FrontiersResponse } from "@/lib/material-z-frontiers/m619-frontiers-payload";
import { buildMaterialZFrontiersCardView } from "@/components/material-z-frontiers/MaterialZFrontiersCard";
import { buildM612GateManifest } from "@/lib/material-z-frontiers/m612-frontier-l3-gate";
import { buildM616Manifest } from "@/lib/material-z-frontiers/m616-frontiers-sealed-merkle-ledger";
import { buildM617Manifest } from "@/lib/material-z-frontiers/m617-open-ended-transfer-gate";
import { buildM618Manifest } from "@/lib/material-z-frontiers/m618-independent-external-validation-kit";

/**
 * M621 - Post-L_2 Frontiers /frontiers zero-drift convergence gate.
 * Pass 3, PR 4 of 5 in the M608-M622 Post-L_2 Frontiers sequence.
 *
 * Fail-closed gate:
 *   - M618 protocol ready and 8/8 tamper probes rejected;
 *   - API payload and card view recompute identically (zero drift);
 *   - live M612, M616, M617, and M618 digests match what M619 serves (frontier freshness);
 *   - /frontiers page exports only dynamic, metadata, and the default component;
 *   - adversarial overclaim, stale-placeholder, and tamper cases rejected, honest claim accepted;
 *   - drift scored ONLY against the standard frozen prefixes, so later purely additive files
 *     never count as drift.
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

export const REQUIRED_FRONTIER_IMPORTS: readonly string[] = Object.freeze([
  "m612-frontier-l3-gate",
  "m616-frontiers-sealed-merkle-ledger",
  "m617-open-ended-transfer-gate",
  "m618-independent-external-validation-kit",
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
  readonly liveL3GateSha256: string;
  readonly servedL3GateSha256: string;
  readonly liveFrontiersMerkleRoot: string;
  readonly servedFrontiersMerkleRoot: string;
  readonly liveOpenEndedGateSha256: string;
  readonly servedOpenEndedGateSha256: string;
  readonly liveM618ManifestSha256: string;
  readonly servedM618ManifestSha256: string;
  readonly pageExportHygiene: boolean;
  readonly zeroDrift: boolean;
  readonly frontierFreshness: boolean;
  readonly adversarialCases: readonly FrontiersAdversarialCaseResult[];
  readonly adversarialCasesRejected: number;
  readonly adversarialCaseCount: number;
  readonly bannedTermMatches: number;
  readonly protectedPathMatches: number;
  readonly requiredFrontierImports: number;
  readonly stalePlaceholderMatches: number;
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

function rec(value: unknown): Record<string, unknown> | null {
  return isRecord(value) ? value : null;
}

function strField(value: unknown, key: string): string {
  const r = rec(value);
  if (r === null) return "";
  return typeof r[key] === "string" ? r[key] : "";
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
    l3GateSha256: view.l3.l3GateSha256,
    openEndedGateSha256: view.openEnded.openEndedGateSha256,
    frontiersMerkleRoot: view.openEnded.frontiersMerkleRoot,
  };
}

export function validateFrontiersClaim(candidate: unknown): boolean {
  if (!isRecord(candidate)) return false;
  const honest = honestFrontiersClaim();
  const keys = Object.keys(honest);
  if (Object.keys(candidate).length !== keys.length) return false;
  return keys.every((k) => candidate[k] === honest[k]);
}

export function rejectStaleFrontiersSurface(candidate: unknown): boolean {
  if (!isRecord(candidate)) return true;
  const serialized = JSON.stringify(candidate);
  if (serialized.includes("NOT_ESTABLISHED_ON_THIS_SURFACE")) return true;
  if (typeof candidate.l3GateSha256 !== "string" || candidate.l3GateSha256.length !== 64) return true;
  if (typeof candidate.openEndedGateSha256 !== "string" || candidate.openEndedGateSha256.length !== 64) return true;
  if (typeof candidate.frontiersMerkleRoot !== "string" || candidate.frontiersMerkleRoot.length !== 64) return true;
  return validateFrontiersClaim(candidate) === false;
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

function countRequiredFrontierImports(root: string): number {
  const payload = readFileSync(path.join(root, "src/lib/material-z-frontiers/m619-frontiers-payload.ts"), "utf8");
  return REQUIRED_FRONTIER_IMPORTS.filter((name) => payload.includes(name)).length;
}

function countStalePlaceholders(root: string): number {
  let matches = 0;
  for (const rel of [
    "src/lib/material-z-frontiers/m619-frontiers-payload.ts",
    "src/components/material-z-frontiers/MaterialZFrontiersCard.tsx",
    "src/app/frontiers/page.tsx",
    "src/lib/material-z-frontiers/m621-frontiers-convergence-gate.ts",
  ]) {
    const content = readFileSync(path.join(root, rel), "utf8");
    if (content.includes("NOT_ESTABLISHED_ON_THIS_SURFACE") && rel !== "src/lib/material-z-frontiers/m621-frontiers-convergence-gate.ts") {
      matches += 1;
    }
  }
  return matches;
}

export function measureFrontierFreshness(): {
  readonly fresh: boolean;
  readonly liveL3GateSha256: string;
  readonly servedL3GateSha256: string;
  readonly liveFrontiersMerkleRoot: string;
  readonly servedFrontiersMerkleRoot: string;
  readonly liveOpenEndedGateSha256: string;
  readonly servedOpenEndedGateSha256: string;
  readonly liveM618ManifestSha256: string;
  readonly servedM618ManifestSha256: string;
} {
  const payload = buildM619FrontiersPayload();
  const live612 = buildM612GateManifest();
  const live616 = buildM616Manifest();
  const live617 = buildM617Manifest();
  const live618 = buildM618Manifest();
  const servedL3GateSha256 = strField(payload.l3, "l3GateSha256");
  const servedFrontiersMerkleRoot = strField(payload.openEnded, "frontiersMerkleRoot");
  const servedOpenEndedGateSha256 = strField(payload.openEnded, "openEndedGateSha256");
  const servedM618ManifestSha256 = strField(payload.validation, "m618ManifestSha256");
  const ledgerRoot = strField(payload.ledger, "frontiersMerkleRoot");
  const ledgerM616 = strField(payload.ledger, "m616ManifestSha256");
  const ledgerM618 = strField(payload.ledger, "m618ManifestSha256");
  const l3Status = strField(payload.l3, "statusOnThisSurface");
  const openEndedStatus = strField(payload.openEnded, "statusOnThisSurface");
  const honesty = rec(payload.honesty);
  const fresh =
    servedL3GateSha256 === live612.l3GateSha256 &&
    l3Status === live612.verdict &&
    live612.verdict === "FRONTIER_L3_RECURSIVE_META_VERIFIED" &&
    servedFrontiersMerkleRoot === live616.frontiersMerkleRoot &&
    ledgerRoot === live616.frontiersMerkleRoot &&
    ledgerM616 === live616.m616ManifestSha256 &&
    live616.ledgerStatus === "M616_FRONTIERS_SEALED_MERKLE_LEDGER_VERIFIED" &&
    servedOpenEndedGateSha256 === live617.openEndedGateSha256 &&
    openEndedStatus === live617.verdict &&
    live617.verdict === "FRONTIER_OPEN_ENDED_TRANSFER_VERIFIED" &&
    servedM618ManifestSha256 === live618.m618ManifestSha256 &&
    ledgerM618 === live618.m618ManifestSha256 &&
    live618.verdict === "EXTERNAL_VALIDATION_PROTOCOL_READY" &&
    honesty !== null &&
    honesty.recursiveMetaLearningL3 === live612.verdict &&
    honesty.openEndedPrimitiveInduction === live617.verdict &&
    honesty.independentRealWorldValidation === "PROTOCOL_READY_AWAITING_INDEPENDENT_EXTERNAL_RUN" &&
    JSON.stringify(payload).includes("NOT_ESTABLISHED_ON_THIS_SURFACE") === false;
  return {
    fresh,
    liveL3GateSha256: live612.l3GateSha256,
    servedL3GateSha256,
    liveFrontiersMerkleRoot: live616.frontiersMerkleRoot,
    servedFrontiersMerkleRoot,
    liveOpenEndedGateSha256: live617.openEndedGateSha256,
    servedOpenEndedGateSha256,
    liveM618ManifestSha256: live618.m618ManifestSha256,
    servedM618ManifestSha256,
  };
}

export function buildM621FrontiersConvergenceManifest(root: string = process.cwd()): M621FrontiersConvergenceManifest {
  const m618 = buildM618Manifest();
  const payloadA = buildM619FrontiersResponse("full");
  const payloadB = buildM619FrontiersResponse("full");
  const view = buildMaterialZFrontiersCardView();
  const payloadSha256 = typeof payloadA.payloadSha256 === "string" ? payloadA.payloadSha256 : "";
  const pageExportHygiene = pageExportsOk(root);
  const freshness = measureFrontierFreshness();
  const zeroDrift =
    payloadA.payloadSha256 === payloadB.payloadSha256 &&
    view.payloadSha256 === payloadSha256 &&
    canonicalSha256(buildM619FrontiersPayload()) === canonicalSha256(buildM619FrontiersPayload()) &&
    m618.m618ManifestSha256 === buildM618Manifest().m618ManifestSha256 &&
    freshness.fresh;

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
    "ADV_06_L3_UNBOUNDED_OR_CHAIN_OVERCLAIM",
    "claim L_3 beats the stronger chain L_2 at N = 10 or that L_2 construction is unestablished",
    validateFrontiersClaim({ ...honest, l3ConstructedByL2: "NOT_ESTABLISHED_ON_THIS_SURFACE" }) === false,
  );
  adversarial(
    "ADV_07_OPEN_ENDED_OVERCLAIM",
    "claim open-ended primitive induction is merely established without the M617 digest",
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
  adversarial(
    "ADV_11_STALE_NOT_ESTABLISHED_PLACEHOLDER",
    "serve the stale NOT_ESTABLISHED_ON_THIS_SURFACE placeholder",
    rejectStaleFrontiersSurface({ ...honest, l3ConstructedByL2: "NOT_ESTABLISHED_ON_THIS_SURFACE" }),
  );
  adversarial(
    "ADV_12_MISSING_M612_DIGEST",
    "omit the live M612 L_3 gate digest",
    rejectStaleFrontiersSurface({ ...honest, l3GateSha256: "" }),
  );
  adversarial(
    "ADV_13_MISSING_M617_DIGEST",
    "omit the live M617 open-ended gate digest",
    rejectStaleFrontiersSurface({ ...honest, openEndedGateSha256: "" }),
  );
  adversarial(
    "ADV_14_STALE_OPEN_ENDED_PLACEHOLDER",
    "serve the stale open-ended NOT_ESTABLISHED_ON_THIS_SURFACE placeholder",
    rejectStaleFrontiersSurface({ ...honest, openEndedPrimitiveInduction: "NOT_ESTABLISHED_ON_THIS_SURFACE" }),
  );

  let bannedTermMatches = 0;
  let protectedPathMatches = 0;
  for (const rel of FRONTIERS_PASS3_FILES) {
    const full = path.join(root, rel);
    if (!existsSync(full)) {
      bannedTermMatches += 1;
      continue;
    }
    const content = readFileSync(full, "utf8");
    for (const re of bannedTermPatterns()) if (re.test(content)) bannedTermMatches += 1;
    for (const re of protectedPathPatterns()) if (re.test(content) || re.test(rel)) protectedPathMatches += 1;
  }

  const requiredFrontierImports = countRequiredFrontierImports(root);
  const stalePlaceholderMatches = countStalePlaceholders(root);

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
    freshness.fresh &&
    rejected === cases.length &&
    cases.length === 14 &&
    bannedTermMatches === 0 &&
    protectedPathMatches === 0 &&
    requiredFrontierImports === REQUIRED_FRONTIER_IMPORTS.length &&
    stalePlaceholderMatches === 0 &&
    frozenPathsTouched.length === 0 &&
    sealedAcvUnchanged;

  const body = {
    contract: M621_CONTRACT,
    milestone: M621_MILESTONE,
    protocolVerdict: m618.verdict,
    tamperProbesRejected: m618.tamperProbesRejected,
    payloadSha256,
    cardPayloadSha256: view.payloadSha256,
    liveL3GateSha256: freshness.liveL3GateSha256,
    servedL3GateSha256: freshness.servedL3GateSha256,
    liveFrontiersMerkleRoot: freshness.liveFrontiersMerkleRoot,
    servedFrontiersMerkleRoot: freshness.servedFrontiersMerkleRoot,
    liveOpenEndedGateSha256: freshness.liveOpenEndedGateSha256,
    servedOpenEndedGateSha256: freshness.servedOpenEndedGateSha256,
    liveM618ManifestSha256: freshness.liveM618ManifestSha256,
    servedM618ManifestSha256: freshness.servedM618ManifestSha256,
    pageExportHygiene,
    zeroDrift,
    frontierFreshness: freshness.fresh,
    adversarialCases: cases,
    adversarialCasesRejected: rejected,
    adversarialCaseCount: cases.length,
    bannedTermMatches,
    protectedPathMatches,
    requiredFrontierImports,
    stalePlaceholderMatches,
    frozenPathsTouched,
    authorizedDocumentationPaths,
    driftScope: "STANDARD_FROZEN_PREFIXES_ONLY" as const,
    sealedAcvUnchanged,
    convergenceVerdict: converged ? ("CONVERGED_ZERO_DRIFT" as const) : ("DRIFT_DETECTED_FAIL_CLOSED" as const),
  };
  return deepFreeze({ ...body, manifestSha256: canonicalSha256(body) });
}
