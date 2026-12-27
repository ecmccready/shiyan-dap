/**
 * M538: Read-Only IP Boundary, Proprietary Asset Inventory & Stage-1 Licensing Foundation.
 *
 * M531-M546 Compute/Silicon First-Vertical Shoring-Up, Bootstrap -> Pre-Seed Commercial
 * Trajectory & Diligence Engine, Pass 2, PR 3 of 5.
 *
 * Defines the Bootstrap -> Pre-Seed intellectual-property boundary for the Compute/Silicon
 * first vertical and inventories the proprietary assets by binding each to the SHA-256 of
 * its in-repository source:
 *   - core protocol
 *   - five-term Value engine
 *   - equivalent-linear calibrator
 *   - Merkle verifier
 *   - recursive foundry loop
 *
 * Publishes a Stage-1 pilot-to-license commercial terms manifest. It is descriptive only:
 * billingWritesEnabled is false, human commercial approval is required before any pilot or
 * license, and tenant/workload isolation is strict. No license grant, price, revenue, or
 * customer commitment is asserted.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { isRecord, sha256Json } from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { LICENSE_TITLE, PACKAGE_LICENSE } from "../licensing";
import {
  BP_HONESTY,
  BP_HONESTY_FOOTER,
  BP_PASS,
  BP_SEQUENCE,
  buildM536TrajectoryManifest,
  deepFreeze,
  verifyM536TrajectoryManifest,
  type BootstrapPreseedHonesty,
  type BpVerification,
} from "./m536-bootstrap-to-preseed-trajectory";

export const M538_CONTRACT = "aethel.bootstrap-preseed.m538-ip-and-licensing-foundation/1" as const;
export const M538_MILESTONE = "M538" as const;
export const M538_PR_POSITION = "Pass 2, PR 3 of 5" as const;
export const M538_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/bootstrap-preseed/m538-ip-and-licensing-foundation.ts",
  "scripts/check-m538-ip-and-licensing-foundation.ts",
]);

export type ProprietaryAssetId =
  | "CORE_PROTOCOL"
  | "FIVE_TERM_VALUE_ENGINE"
  | "EQUIVALENT_LINEAR_CALIBRATOR"
  | "MERKLE_VERIFIER"
  | "RECURSIVE_FOUNDRY_LOOP";

export interface ProprietaryAssetSpec {
  readonly assetId: ProprietaryAssetId;
  readonly title: string;
  readonly sourcePath: string;
  readonly milestone: string;
  readonly profile: "PROFILE_A_CPU_LIVE" | "PROFILE_B_SIMULATION_ONLY";
}

export const PROPRIETARY_ASSET_SPECS: readonly ProprietaryAssetSpec[] = Object.freeze([
  Object.freeze({
    assetId: "CORE_PROTOCOL" as const,
    title: "Aethel Node core protocol and standalone outside-evaluator",
    sourcePath: "packages/aethel-experience-evaluator/src/evaluator.mjs",
    milestone: "M490",
    profile: "PROFILE_A_CPU_LIVE" as const,
  }),
  Object.freeze({
    assetId: "FIVE_TERM_VALUE_ENGINE" as const,
    title: "Five-term Value engine",
    sourcePath: "src/lib/aethel-asset/m469-five-term-value.ts",
    milestone: "M469",
    profile: "PROFILE_A_CPU_LIVE" as const,
  }),
  Object.freeze({
    assetId: "EQUIVALENT_LINEAR_CALIBRATOR" as const,
    title: "CPU_LIVE equivalent-linear calibrator",
    sourcePath: "src/lib/equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator.ts",
    milestone: "M433",
    profile: "PROFILE_A_CPU_LIVE" as const,
  }),
  Object.freeze({
    assetId: "MERKLE_VERIFIER" as const,
    title: "Virtual Silicon Foundry Merkle lineage and inclusion-proof verifier",
    sourcePath: "src/lib/virtual-silicon-foundry/m523-foundry-merkle.ts",
    milestone: "M523",
    profile: "PROFILE_A_CPU_LIVE" as const,
  }),
  Object.freeze({
    assetId: "RECURSIVE_FOUNDRY_LOOP" as const,
    title: "Recursive foundry loop A_0 -> A_5",
    sourcePath: "src/lib/virtual-silicon-foundry/m519-recursive-foundry-loop.ts",
    milestone: "M519",
    profile: "PROFILE_B_SIMULATION_ONLY" as const,
  }),
]);

export interface ProprietaryAssetRecord extends ProprietaryAssetSpec {
  readonly present: boolean;
  readonly byteLength: number;
  readonly sourceSha256: string;
  readonly ownership: "PROPRIETARY_AETHEL_NODE";
  readonly licenseBasis: string;
}

export interface IpBoundaryClause {
  readonly clauseId: string;
  readonly clause: string;
}

export const IP_BOUNDARY_CLAUSES: readonly IpBoundaryClause[] = Object.freeze([
  Object.freeze({ clauseId: "IP-1", clause: "Repository source is source-available for inspection and non-commercial evaluation only." }),
  Object.freeze({ clauseId: "IP-2", clause: "Production deployment, commercial integration, and IP licensing require a paid pilot agreement or commercial license." }),
  Object.freeze({ clauseId: "IP-3", clause: "Virtual Silicon Foundry reference modeling is SIMULATION_ONLY evidence and is not a hardware design deliverable." }),
  Object.freeze({ clauseId: "IP-4", clause: "No patent grant, filing, or registration is asserted by this manifest." }),
  Object.freeze({ clauseId: "IP-5", clause: "This manifest is read-only and performs no billing, entitlement, or contract writes." }),
]);

export interface Stage1TermsManifest {
  readonly stage: "STAGE_1_PILOT_TO_LICENSE";
  readonly sequence: readonly string[];
  readonly entryCondition: "INDEPENDENTLY_VERIFIED_NET_COMPUTE_IMPROVEMENT_ON_CUSTOMER_WORKLOAD";
  readonly entryConditionState: "GATED_ON_CUSTOMER_RUN";
  readonly humanCommercialApprovalRequired: true;
  readonly billingWritesEnabled: false;
  readonly paymentFollowsVerifiedImprovement: true;
  readonly tenantIsolation: "STRICT_PER_TENANT";
  readonly workloadIsolation: "STRICT_PER_WORKLOAD";
  readonly crossTenantEvidenceReuse: false;
  readonly pricingPublished: false;
  readonly licenseGranted: false;
  readonly terms: readonly string[];
}

export const STAGE1_TERMS: Stage1TermsManifest = Object.freeze({
  stage: "STAGE_1_PILOT_TO_LICENSE" as const,
  sequence: Object.freeze([
    "OUTSIDE_EVALUATION",
    "CUSTOMER_WORKLOAD_PILOT",
    "INDEPENDENT_ACCEPTANCE",
    "STAGE_1_LICENSE_AFTER_HUMAN_APPROVAL",
  ]),
  entryCondition: "INDEPENDENTLY_VERIFIED_NET_COMPUTE_IMPROVEMENT_ON_CUSTOMER_WORKLOAD" as const,
  entryConditionState: "GATED_ON_CUSTOMER_RUN" as const,
  humanCommercialApprovalRequired: true as const,
  billingWritesEnabled: false as const,
  paymentFollowsVerifiedImprovement: true as const,
  tenantIsolation: "STRICT_PER_TENANT" as const,
  workloadIsolation: "STRICT_PER_WORKLOAD" as const,
  crossTenantEvidenceReuse: false as const,
  pricingPublished: false as const,
  licenseGranted: false as const,
  terms: Object.freeze([
    "A pilot is scoped to one tenant and one declared workload set.",
    "Acceptance requires independently verified, bit-exact-parity evidence on the customer workload.",
    "Non-wins retain the customer baseline and are reported as measured.",
    "A Stage-1 license is issued only after acceptance and explicit human commercial approval.",
    "No charge, invoice, or entitlement is written by this system.",
  ]),
});

export interface M538IpLicensingManifest {
  readonly contract: typeof M538_CONTRACT;
  readonly milestone: typeof M538_MILESTONE;
  readonly prPosition: typeof M538_PR_POSITION;
  readonly sequence: typeof BP_SEQUENCE;
  readonly pass: typeof BP_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly readOnly: true;
  readonly m536TrajectoryManifestSha256: string;
  readonly licenseTitle: string;
  readonly packageLicense: string;
  readonly ipBoundary: readonly IpBoundaryClause[];
  readonly assets: readonly ProprietaryAssetRecord[];
  readonly assetCount: number;
  readonly allAssetsPresent: boolean;
  readonly assetInventorySha256: string;
  readonly stage1Terms: Stage1TermsManifest;
  readonly honesty: BootstrapPreseedHonesty;
  readonly honestyFooter: typeof BP_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m538IpLicensingManifestSha256: string;
}

export function buildM538IpLicensingManifest(repoRoot: string = process.cwd()): M538IpLicensingManifest {
  const m536 = buildM536TrajectoryManifest();
  if (!verifyM536TrajectoryManifest(m536).accepted) throw new Error("M538: M536 trajectory failed verification");
  const assets: ProprietaryAssetRecord[] = PROPRIETARY_ASSET_SPECS.map((spec) => {
    const abs = path.join(repoRoot, spec.sourcePath);
    const present = existsSync(abs);
    const buf = present ? readFileSync(abs) : Buffer.alloc(0);
    return {
      ...spec,
      present,
      byteLength: buf.byteLength,
      sourceSha256: present ? createHash("sha256").update(buf).digest("hex") : "",
      ownership: "PROPRIETARY_AETHEL_NODE" as const,
      licenseBasis: PACKAGE_LICENSE,
    };
  });
  const body = {
    contract: M538_CONTRACT,
    milestone: M538_MILESTONE,
    prPosition: M538_PR_POSITION,
    sequence: BP_SEQUENCE,
    pass: BP_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    readOnly: true as const,
    m536TrajectoryManifestSha256: m536.m536TrajectoryManifestSha256,
    licenseTitle: LICENSE_TITLE,
    packageLicense: PACKAGE_LICENSE,
    ipBoundary: IP_BOUNDARY_CLAUSES,
    assets,
    assetCount: assets.length,
    allAssetsPresent: assets.every((a) => a.present && a.byteLength > 0),
    assetInventorySha256: sha256Json(assets.map((a) => ({ assetId: a.assetId, sourcePath: a.sourcePath, sourceSha256: a.sourceSha256 }))),
    stage1Terms: STAGE1_TERMS,
    honesty: BP_HONESTY,
    honestyFooter: BP_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return deepFreeze({ ...body, m538IpLicensingManifestSha256: sha256Json(body) });
}

export function verifyM538IpLicensingManifest(candidate: unknown, repoRoot: string = process.cwd()): BpVerification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m538IpLicensingManifestSha256, ...rest } = candidate;
  if (sha256Json(rest) !== m538IpLicensingManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  if (sha256Json(candidate) !== sha256Json(buildM538IpLicensingManifest(repoRoot))) codes.push("MANIFEST_CONTENT_MISMATCH");
  if (candidate.readOnly !== true) codes.push("NOT_READ_ONLY");
  if (candidate.allAssetsPresent !== true) codes.push("ASSET_MISSING");
  const terms = candidate.stage1Terms;
  if (!isRecord(terms)) codes.push("STAGE1_TERMS_MISSING");
  else {
    if (terms.billingWritesEnabled !== false) codes.push("BILLING_WRITES_ENABLED");
    if (terms.humanCommercialApprovalRequired !== true) codes.push("HUMAN_APPROVAL_REMOVED");
    if (terms.licenseGranted !== false) codes.push("LICENSE_GRANT_OVERCLAIM");
    if (terms.entryConditionState !== "GATED_ON_CUSTOMER_RUN") codes.push("STAGE1_ENTRY_PROMOTED");
    if (terms.crossTenantEvidenceReuse !== false) codes.push("TENANT_ISOLATION_BROKEN");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
