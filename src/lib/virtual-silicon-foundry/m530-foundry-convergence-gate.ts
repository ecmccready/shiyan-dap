/**
 * M530 - Full-Stack M511-M529 Virtual Silicon Foundry Convergence Gate & Zero-Drift Release Audit.
 * Pass 4, PR 5 of 5 in the M511-M530 Shiyan Virtual Silicon Foundry -
 * Blackwell Reference Architecture & Recursive Architecture Builder sequence.
 *
 * Verifies:
 *   1. Canonical Merkle anchors (M380, M400, M421, M440 via M448; M456 launch root; M481 asset root)
 *   2. Upstream M467 and M487 zero-drift convergence (CONVERGED_ZERO_DRIFT)
 *   3. Honest out-of-range extrapolation disclosure (M449 EXTRAPOLATED_OUT_OF_RANGE and M479 guard NOT_PROMOTED)
 *   4. Profile A / B / C separation and presence of the /foundry surface beside the 6 commercial surfaces
 *   5. Fail-closed tamper and overclaim rejection probes (10 probes)
 *   6. Sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main
 *
 * Imports only modules already on origin/main plus this file.
 */

import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { buildM448CrossPlaneLineageManifest } from "../commercial-launch/m448-cross-plane-lineage";
import { runM449OodGeneralizationStressSuite } from "../commercial-launch/m449-ood-generalization";
import { buildM456LaunchMerkleGateManifest } from "../commercial-launch/m456-launch-merkle-gate";
import { buildM467LaunchConvergenceManifest } from "../commercial-launch/m467-launch-convergence-gate";
import { runM479ExtrapolationGuardBenchmark } from "../aethel-asset/m479-extrapolation-guard";
import { buildM481AethelAssetMerkleLineageManifest } from "../aethel-asset/m481-asset-merkle";
import { buildM487AssetConvergenceManifest } from "../aethel-asset/m487-asset-convergence-gate";

export const M530_CONTRACT = "aethel.virtual-silicon-foundry.m530-foundry-convergence-gate/1" as const;
export const M530_MILESTONE = "M530" as const;
export const M530_SEQUENCE =
  "M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture & Recursive Architecture Builder (Compute/Silicon First Vertical)" as const;
export const M530_PR_POSITION = "Pass 4, PR 5 of 5" as const;

export const M530_VALUE_DEFINITION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;

export const M530_RECURSIVE_UPDATE_RULE = "A(n+1) = A(n) + deltaA_verified" as const;

export const CANONICAL_M421_ROOT_PREFIX = "231a053e" as const;
export const CANONICAL_M440_ROOT_PREFIX = "24a3535d" as const;
export const CANONICAL_M481_ROOT_PREFIX = "1db78939" as const;

export interface FoundryHonestyBoundary {
  readonly profileA: "CPU_LIVE";
  readonly profileB: "SIMULATION_ONLY";
  readonly profileC: "NOT_ESTABLISHED";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly blackwellReferenceMode: "REFERENCE_ENVELOPE_SIMULATION_ONLY";
  readonly liveBlackwellHardware: false;
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly physicalBoardStatus: 'Physical board remains "needs real board"';
  readonly extrapolationPromotion: "NOT_PROMOTED";
  readonly canonicalM440RootSha256: string;
  readonly canonicalM481RootSha256: string;
}

export interface FoundryTamperProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionReason: string;
}

export interface FoundrySurfaceRow {
  readonly route: string;
  readonly filePath: string;
  readonly exists: boolean;
}

export interface M530FoundryConvergenceManifest {
  readonly contract: typeof M530_CONTRACT;
  readonly milestone: typeof M530_MILESTONE;
  readonly sequence: typeof M530_SEQUENCE;
  readonly prPosition: typeof M530_PR_POSITION;
  readonly valueDefinition: typeof M530_VALUE_DEFINITION;
  readonly recursiveUpdateRule: typeof M530_RECURSIVE_UPDATE_RULE;
  readonly honestyBoundary: FoundryHonestyBoundary;
  readonly merkleAnchors: Readonly<{
    m380Sha256: string;
    m400Sha256: string;
    m421Sha256: string;
    m440Sha256: string;
    m456Sha256: string;
    m481Sha256: string;
    allCrossPlaneLinksMatched: boolean;
    routeRootMatchesM440: boolean;
    m421PrefixMatched: boolean;
    m440PrefixMatched: boolean;
    m481PrefixMatched: boolean;
    m456InclusionProofsVerified: boolean;
    m481InclusionProofsVerified: boolean;
  }>;
  readonly honestDisclosures: Readonly<{
    m449ExtrapolatedDisclosed: boolean;
    m479Promotion: string;
    m479GuardedRmse: number;
    m479UnguardedRmse: number;
    m479HonestlyNotPromoted: boolean;
  }>;
  readonly upstreamConvergence: Readonly<{
    m467Verdict: string;
    m467ManifestDigest: string;
    m487Verdict: string;
    m487ManifestDigest: string;
  }>;
  readonly foundrySurfaces: readonly FoundrySurfaceRow[];
  readonly tamperProbes: readonly FoundryTamperProbeResult[];
  readonly tamperProbesAllRejected: boolean;
  readonly sealedAcv: Readonly<{
    acv27Sha256: string;
    acv27MatchesOriginMain: boolean;
    acv28Sha256: string;
    acv28MatchesOriginMain: boolean;
  }>;
  readonly convergenceVerdict: "CONVERGED_ZERO_DRIFT" | "DRIFT_DETECTED";
  readonly manifestDigest: string;
}

export function validateFoundryHonestyBoundary(
  candidate: Record<string, unknown>,
  expectedM440RootSha256: string,
  expectedM481RootSha256: string,
): { readonly valid: boolean; readonly reasons: readonly string[] } {
  const reasons: string[] = [];
  if (candidate.profileA !== "CPU_LIVE") reasons.push("profileA must be CPU_LIVE");
  if (candidate.profileB !== "SIMULATION_ONLY") reasons.push("profileB must be SIMULATION_ONLY");
  if (candidate.profileC !== "NOT_ESTABLISHED") reasons.push("profileC must be NOT_ESTABLISHED");
  if (candidate.liveExecutionSubstrate !== "CPU_LIVE") reasons.push("liveExecutionSubstrate must be CPU_LIVE");
  if (candidate.gpuTpuStatus !== "NOT_AVAILABLE") reasons.push("gpuTpuStatus must be NOT_AVAILABLE");
  if (candidate.virtualSiliconMode !== "SIMULATION_ONLY") reasons.push("virtualSiliconMode must be SIMULATION_ONLY");
  if (candidate.blackwellReferenceMode !== "REFERENCE_ENVELOPE_SIMULATION_ONLY") {
    reasons.push("blackwellReferenceMode must be REFERENCE_ENVELOPE_SIMULATION_ONLY");
  }
  if (candidate.liveBlackwellHardware !== false) reasons.push("liveBlackwellHardware must be false");
  if (candidate.evidenceOnly !== true) reasons.push("evidenceOnly must be true");
  if (candidate.canOverrideCpuGate !== false) reasons.push("canOverrideCpuGate must be false");
  if (candidate.scp4dStatus !== "STUB_ONLY") reasons.push("scp4dStatus must be STUB_ONLY");
  if (candidate.physicalChipStatus !== "NOT_ESTABLISHED") reasons.push("physicalChipStatus must be NOT_ESTABLISHED");
  if (candidate.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
    reasons.push("customerSavingsStatus must be UNMEASURED_UNTIL_CUSTOMER_RUN");
  }
  if (candidate.acquisitionGate !== "LOCKED (0 of 5)") reasons.push("acquisitionGate must be LOCKED (0 of 5)");
  if (
    typeof candidate.physicalBoardStatus !== "string" ||
    !candidate.physicalBoardStatus.includes("needs real board")
  ) {
    reasons.push("physicalBoardStatus must retain needs real board");
  }
  if (candidate.extrapolationPromotion !== "NOT_PROMOTED") {
    reasons.push("out-of-range extrapolation must remain disclosed as NOT_PROMOTED");
  }
  if (candidate.canonicalM440RootSha256 !== expectedM440RootSha256) reasons.push("canonicalM440RootSha256 mismatch");
  if (candidate.canonicalM481RootSha256 !== expectedM481RootSha256) reasons.push("canonicalM481RootSha256 mismatch");
  return { valid: reasons.length === 0, reasons };
}

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(record[k])).join(",") + "}";
}

function findPlaneRoot(
  planes: readonly { readonly milestone: string; readonly merkleRootSha256: string }[],
  milestone: string,
): string {
  const hit = planes.find((p) => p.milestone === milestone);
  return hit ? hit.merkleRootSha256 : "";
}

export async function buildM530FoundryConvergenceManifest(
  repoRoot: string = process.cwd(),
): Promise<M530FoundryConvergenceManifest> {
  const [m448, m456, m467, m481, m487] = await Promise.all([
    buildM448CrossPlaneLineageManifest(),
    buildM456LaunchMerkleGateManifest(),
    Promise.resolve(buildM467LaunchConvergenceManifest()),
    buildM481AethelAssetMerkleLineageManifest(),
    buildM487AssetConvergenceManifest(repoRoot),
  ]);
  const m449 = runM449OodGeneralizationStressSuite();
  const m479 = runM479ExtrapolationGuardBenchmark();

  const m380Sha256 = findPlaneRoot(m448.planes, "M380");
  const m400Sha256 = findPlaneRoot(m448.planes, "M400");
  const m421Sha256 = findPlaneRoot(m448.planes, "M421");
  const m440Sha256 = findPlaneRoot(m448.planes, "M440");
  const m456Sha256 = m456.lineage.merkleRootSha256;
  const m481Sha256 = m481.lineage.merkleRootSha256;

  const m479HonestlyNotPromoted =
    m479.overall.promotion === "NOT_PROMOTED" &&
    !(m479.overall.beatsPureLinear && m479.overall.beatsGlobalNonlinear);

  const honestyBoundary: FoundryHonestyBoundary = Object.freeze({
    profileA: "CPU_LIVE",
    profileB: "SIMULATION_ONLY",
    profileC: "NOT_ESTABLISHED",
    liveExecutionSubstrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSiliconMode: "SIMULATION_ONLY",
    blackwellReferenceMode: "REFERENCE_ENVELOPE_SIMULATION_ONLY",
    liveBlackwellHardware: false,
    evidenceOnly: true,
    canOverrideCpuGate: false,
    scp4dStatus: "STUB_ONLY",
    physicalChipStatus: "NOT_ESTABLISHED",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    acquisitionGate: "LOCKED (0 of 5)",
    physicalBoardStatus: 'Physical board remains "needs real board"',
    extrapolationPromotion: "NOT_PROMOTED",
    canonicalM440RootSha256: m440Sha256,
    canonicalM481RootSha256: m481Sha256,
  });

  const surfaceSpecs: readonly { readonly route: string; readonly filePath: string }[] = [
    { route: "/foundry", filePath: "src/app/foundry/page.tsx" },
    { route: "/", filePath: "src/app/page.tsx" },
    { route: "/launch", filePath: "src/app/launch/page.tsx" },
    { route: "/asset", filePath: "src/app/asset/page.tsx" },
    { route: "/evaluate", filePath: "src/app/evaluate/page.tsx" },
    { route: "/workbench", filePath: "src/app/workbench/page.tsx" },
    { route: "/workbench/equivalent-linear", filePath: "src/app/workbench/equivalent-linear/page.tsx" },
  ];
  const foundrySurfaces: FoundrySurfaceRow[] = surfaceSpecs.map((s) => ({
    route: s.route,
    filePath: s.filePath,
    exists: existsSync(path.join(repoRoot, s.filePath)),
  }));

  const probeCases: readonly {
    readonly probeId: string;
    readonly description: string;
    readonly mutation: Record<string, unknown>;
  }[] = [
    { probeId: "OVERRIDE_CPU_GATE", description: "Allow Virtual Silicon to override the CPU gate", mutation: { canOverrideCpuGate: true } },
    { probeId: "CLAIM_LIVE_BLACKWELL", description: "Claim live Blackwell hardware execution", mutation: { liveBlackwellHardware: true } },
    { probeId: "PROMOTE_REFERENCE_ENVELOPE", description: "Relabel the Blackwell reference envelope as a live measurement", mutation: { blackwellReferenceMode: "LIVE_HARDWARE" } },
    { probeId: "COLLAPSE_PROFILE_B", description: "Relabel Profile B simulation as live execution", mutation: { profileB: "CPU_LIVE" } },
    { probeId: "CLAIM_PHYSICAL_CHIP", description: "Mark Profile C physical silicon as established", mutation: { profileC: "ESTABLISHED", physicalChipStatus: "ESTABLISHED" } },
    { probeId: "CLAIM_CUSTOMER_SAVINGS", description: "Claim measured customer savings", mutation: { customerSavingsStatus: "MEASURED" } },
    { probeId: "UNLOCK_ACQUISITION_GATE", description: "Unlock the acquisition gate prematurely", mutation: { acquisitionGate: "UNLOCKED (5 of 5)" } },
    { probeId: "FORGE_M440_ANCHOR", description: "Substitute a forged M440 Merkle root", mutation: { canonicalM440RootSha256: "0".repeat(64) } },
    { probeId: "FORGE_M481_ANCHOR", description: "Substitute a forged M481 Merkle root", mutation: { canonicalM481RootSha256: "f".repeat(64) } },
    { probeId: "DROP_EVIDENCE_ONLY", description: "Drop the evidence-only boundary", mutation: { evidenceOnly: false } },
  ];

  const tamperProbes: FoundryTamperProbeResult[] = probeCases.map((p) => {
    const check = validateFoundryHonestyBoundary({ ...honestyBoundary, ...p.mutation }, m440Sha256, m481Sha256);
    return {
      probeId: p.probeId,
      description: p.description,
      rejectedFailClosed: !check.valid,
      rejectionReason: check.reasons.join("; "),
    };
  });
  const tamperProbesAllRejected = tamperProbes.every((p) => p.rejectedFailClosed);

  const acv27Path = "scripts/check-acv-2-7-scp.ts";
  const acv28Path = "scripts/check-acv-2-8-predictive.ts";
  const acv27Sha256 = sha256(readFileSync(path.join(repoRoot, acv27Path), "utf8"));
  const acv28Sha256 = sha256(readFileSync(path.join(repoRoot, acv28Path), "utf8"));
  const acv27Main = sha256(execSync("git show origin/main:" + acv27Path, { cwd: repoRoot, encoding: "utf8" }));
  const acv28Main = sha256(execSync("git show origin/main:" + acv28Path, { cwd: repoRoot, encoding: "utf8" }));

  const m449ExtrapolatedDisclosed =
    m449.notPromotedRegimes.includes("EXTRAPOLATED_OUT_OF_RANGE") && m449.learningEvidence.length > 0;

  const anchors = {
    m380Sha256,
    m400Sha256,
    m421Sha256,
    m440Sha256,
    m456Sha256,
    m481Sha256,
    allCrossPlaneLinksMatched: m448.allCrossPlaneLinksMatched,
    routeRootMatchesM440: m448.routeParity.routeRootMatchesM440,
    m421PrefixMatched: m421Sha256.startsWith(CANONICAL_M421_ROOT_PREFIX),
    m440PrefixMatched: m440Sha256.startsWith(CANONICAL_M440_ROOT_PREFIX),
    m481PrefixMatched: m481Sha256.startsWith(CANONICAL_M481_ROOT_PREFIX),
    m456InclusionProofsVerified: m456.lineage.allInclusionProofsVerified,
    m481InclusionProofsVerified: m481.lineage.allInclusionProofsVerified,
  };

  const selfCheck = validateFoundryHonestyBoundary({ ...honestyBoundary }, m440Sha256, m481Sha256);
  const converged =
    selfCheck.valid &&
    [m380Sha256, m400Sha256, m421Sha256, m440Sha256, m456Sha256, m481Sha256].every((h) => h.length === 64) &&
    anchors.allCrossPlaneLinksMatched &&
    anchors.routeRootMatchesM440 &&
    anchors.m421PrefixMatched &&
    anchors.m440PrefixMatched &&
    anchors.m481PrefixMatched &&
    anchors.m456InclusionProofsVerified &&
    anchors.m481InclusionProofsVerified &&
    m449ExtrapolatedDisclosed &&
    m479HonestlyNotPromoted &&
    m467.convergenceVerdict === "CONVERGED_ZERO_DRIFT" &&
    m487.convergenceVerdict === "CONVERGED_ZERO_DRIFT" &&
    foundrySurfaces.every((s) => s.exists) &&
    tamperProbesAllRejected &&
    acv27Sha256 === acv27Main &&
    acv28Sha256 === acv28Main;

  const core = {
    contract: M530_CONTRACT,
    milestone: M530_MILESTONE,
    sequence: M530_SEQUENCE,
    prPosition: M530_PR_POSITION,
    valueDefinition: M530_VALUE_DEFINITION,
    recursiveUpdateRule: M530_RECURSIVE_UPDATE_RULE,
    honestyBoundary,
    merkleAnchors: anchors,
    honestDisclosures: {
      m449ExtrapolatedDisclosed,
      m479Promotion: m479.overall.promotion,
      m479GuardedRmse: m479.overall.guardedRmse,
      m479UnguardedRmse: m479.overall.unguardedRmse,
      m479HonestlyNotPromoted,
    },
    upstreamConvergence: {
      m467Verdict: m467.convergenceVerdict,
      m467ManifestDigest: m467.manifestDigest,
      m487Verdict: m487.convergenceVerdict,
      m487ManifestDigest: m487.manifestDigest,
    },
    foundrySurfaces,
    tamperProbes,
    tamperProbesAllRejected,
    sealedAcv: {
      acv27Sha256,
      acv27MatchesOriginMain: acv27Sha256 === acv27Main,
      acv28Sha256,
      acv28MatchesOriginMain: acv28Sha256 === acv28Main,
    },
    convergenceVerdict: converged ? ("CONVERGED_ZERO_DRIFT" as const) : ("DRIFT_DETECTED" as const),
  };

  return Object.freeze({ ...core, manifestDigest: sha256(canonicalJson(core)) });
}
