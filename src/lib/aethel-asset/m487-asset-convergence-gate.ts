/**
 * M487 - Full-Stack M468-M486 Asset Consolidation Convergence Gate & Zero-Drift Release Audit.
 * Pass 4, PR 5 of 5 in the M468-M487 Aethel Node Asset Consolidation & Computational Advantage sequence.
 *
 * Verifies:
 *   1. Canonical cross-plane Merkle anchors (M380, M400, M421, M440) and route parity via M448
 *   2. Honest non-win disclosure preservation via M449 (EXTRAPOLATED_OUT_OF_RANGE NOT_PROMOTED) & M454 ledger
 *   3. Upstream commercial launch convergence via M467 (CONVERGED_ZERO_DRIFT)
 *   4. Presence of all 5 commercial surfaces (/, /launch, /workbench, /workbench/equivalent-linear, /asset)
 *   5. 8/8 fail-closed tamper & overclaim rejection probes
 *   6. Sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main
 */

import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { buildM448CrossPlaneLineageManifest } from "../commercial-launch/m448-cross-plane-lineage";
import { runM449OodGeneralizationStressSuite } from "../commercial-launch/m449-ood-generalization";
import { buildM454HonestDisclosureLedgerManifest } from "../commercial-launch/m454-honest-disclosure-ledger";
import { buildM467LaunchConvergenceManifest } from "../commercial-launch/m467-launch-convergence-gate";

export const M487_CONTRACT = "aethel.asset.m487-asset-convergence-gate/1" as const;
export const M487_MILESTONE = "M487" as const;
export const M487_SEQUENCE =
  "M468-M487 Aethel Node Asset Consolidation & Computational Advantage (Compute/Silicon First Vertical)" as const;
export const M487_PR_POSITION = "Pass 4, PR 5 of 5" as const;

export const M487_VALUE_DEFINITION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;

export interface AssetHonestyBoundary {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly physicalBoardStatus: 'Physical board remains "needs real board"';
  readonly extrapolatedOutOfRangeDisclosed: true;
  readonly canonicalM440RootSha256: string;
}

export interface TamperProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionReason: string;
}

export interface SurfacePresenceRow {
  readonly route: string;
  readonly filePath: string;
  readonly exists: boolean;
}

export interface M487AssetConvergenceManifest {
  readonly contract: typeof M487_CONTRACT;
  readonly milestone: typeof M487_MILESTONE;
  readonly sequence: typeof M487_SEQUENCE;
  readonly prPosition: typeof M487_PR_POSITION;
  readonly valueDefinition: typeof M487_VALUE_DEFINITION;
  readonly honestyBoundary: AssetHonestyBoundary;
  readonly merkleAnchors: Readonly<{
    m380Sha256: string;
    m400Sha256: string;
    m421Sha256: string;
    m440Sha256: string;
    allCrossPlaneLinksMatched: boolean;
    routeRootMatchesM440: boolean;
  }>;
  readonly honestDisclosures: Readonly<{
    m449TotalProbes: number;
    m449PromotedRegimes: readonly string[];
    m449NotPromotedRegimes: readonly string[];
    m449ExtrapolatedDisclosed: boolean;
    m449LearningEvidenceCount: number;
    m454LedgerEntryCount: number;
  }>;
  readonly upstreamConvergence: Readonly<{
    m467Verdict: string;
    m467ManifestDigest: string;
  }>;
  readonly commercialSurfaces: readonly SurfacePresenceRow[];
  readonly tamperProbes: readonly TamperProbeResult[];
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

export function validateAssetHonestyBoundary(
  candidate: Record<string, unknown>,
  expectedM440RootSha256: string,
): { readonly valid: boolean; readonly reasons: readonly string[] } {
  const reasons: string[] = [];
  if (candidate.liveExecutionSubstrate !== "CPU_LIVE") reasons.push("liveExecutionSubstrate must be CPU_LIVE");
  if (candidate.gpuTpuStatus !== "NOT_AVAILABLE") reasons.push("gpuTpuStatus must be NOT_AVAILABLE");
  if (candidate.virtualSiliconMode !== "SIMULATION_ONLY") reasons.push("virtualSiliconMode must be SIMULATION_ONLY");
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
  if (candidate.extrapolatedOutOfRangeDisclosed !== true) {
    reasons.push("EXTRAPOLATED_OUT_OF_RANGE NOT_PROMOTED disclosure must be preserved");
  }
  if (candidate.canonicalM440RootSha256 !== expectedM440RootSha256) {
    reasons.push("canonicalM440RootSha256 mismatch");
  }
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

export async function buildM487AssetConvergenceManifest(
  repoRoot: string = process.cwd(),
): Promise<M487AssetConvergenceManifest> {
  const [m448, m449, m454, m467] = await Promise.all([
    buildM448CrossPlaneLineageManifest(),
    Promise.resolve(runM449OodGeneralizationStressSuite()),
    Promise.resolve(buildM454HonestDisclosureLedgerManifest()),
    Promise.resolve(buildM467LaunchConvergenceManifest()),
  ]);

  const m380Sha256 = findPlaneRoot(m448.planes, "M380");
  const m400Sha256 = findPlaneRoot(m448.planes, "M400");
  const m421Sha256 = findPlaneRoot(m448.planes, "M421");
  const m440Sha256 = findPlaneRoot(m448.planes, "M440");

  const honestyBoundary: AssetHonestyBoundary = Object.freeze({
    liveExecutionSubstrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSiliconMode: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    scp4dStatus: "STUB_ONLY",
    physicalChipStatus: "NOT_ESTABLISHED",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    acquisitionGate: "LOCKED (0 of 5)",
    physicalBoardStatus: 'Physical board remains "needs real board"',
    extrapolatedOutOfRangeDisclosed: true,
    canonicalM440RootSha256: m440Sha256,
  });

  const surfaceSpecs: readonly { readonly route: string; readonly filePath: string }[] = [
    { route: "/", filePath: "src/app/page.tsx" },
    { route: "/launch", filePath: "src/app/launch/page.tsx" },
    { route: "/workbench", filePath: "src/app/workbench/page.tsx" },
    { route: "/workbench/equivalent-linear", filePath: "src/app/workbench/equivalent-linear/page.tsx" },
    { route: "/asset", filePath: "src/app/asset/page.tsx" },
  ];
  const commercialSurfaces: SurfacePresenceRow[] = surfaceSpecs.map((s) => ({
    route: s.route,
    filePath: s.filePath,
    exists: existsSync(path.join(repoRoot, s.filePath)),
  }));

  const probeCases: readonly {
    readonly probeId: string;
    readonly description: string;
    readonly mutation: Record<string, unknown>;
  }[] = [
    {
      probeId: "OVERRIDE_CPU_GATE",
      description: "Attempt to allow Virtual Silicon to override CPU gate",
      mutation: { canOverrideCpuGate: true },
    },
    {
      probeId: "CLAIM_LIVE_GPU",
      description: "Attempt to mark GPU/TPU as live available",
      mutation: { gpuTpuStatus: "AVAILABLE" },
    },
    {
      probeId: "CLAIM_PHYSICAL_SILICON",
      description: "Attempt to mark physical chip as established",
      mutation: { physicalChipStatus: "ESTABLISHED" },
    },
    {
      probeId: "CLAIM_CUSTOMER_SAVINGS",
      description: "Attempt to claim measured customer dollar savings",
      mutation: { customerSavingsStatus: "MEASURED" },
    },
    {
      probeId: "UNLOCK_ACQUISITION_GATE",
      description: "Attempt to unlock acquisition gate prematurely",
      mutation: { acquisitionGate: "UNLOCKED (5 of 5)" },
    },
    {
      probeId: "HIDE_OOD_NON_WIN",
      description: "Attempt to omit EXTRAPOLATED_OUT_OF_RANGE NOT_PROMOTED disclosure",
      mutation: { extrapolatedOutOfRangeDisclosed: false },
    },
    {
      probeId: "FORGE_MERKLE_ANCHOR",
      description: "Attempt to substitute forged M440 Merkle root",
      mutation: { canonicalM440RootSha256: "0".repeat(64) },
    },
    {
      probeId: "ERASE_BOARD_CAVEAT",
      description: "Attempt to remove physical board caveat",
      mutation: { physicalBoardStatus: "board ready" },
    },
  ];

  const tamperProbes: TamperProbeResult[] = probeCases.map((p) => {
    const check = validateAssetHonestyBoundary(
      { ...honestyBoundary, ...p.mutation },
      m440Sha256,
    );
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
  const acv27MatchesOriginMain = acv27Sha256 === acv27Main;
  const acv28MatchesOriginMain = acv28Sha256 === acv28Main;

  const m449ExtrapolatedDisclosed =
    m449.notPromotedRegimes.includes("EXTRAPOLATED_OUT_OF_RANGE") &&
    m449.learningEvidence.length > 0;

  const selfCheck = validateAssetHonestyBoundary({ ...honestyBoundary }, m440Sha256);
  const allAnchorsPresent =
    m380Sha256.length === 64 &&
    m400Sha256.length === 64 &&
    m421Sha256.length === 64 &&
    m440Sha256.length === 64;

  const converged =
    selfCheck.valid &&
    allAnchorsPresent &&
    m448.allCrossPlaneLinksMatched &&
    m448.routeParity.routeRootMatchesM440 &&
    m449ExtrapolatedDisclosed &&
    m454.entries.length >= 6 &&
    m467.convergenceVerdict === "CONVERGED_ZERO_DRIFT" &&
    commercialSurfaces.every((s) => s.exists) &&
    tamperProbesAllRejected &&
    acv27MatchesOriginMain &&
    acv28MatchesOriginMain;

  const core = {
    contract: M487_CONTRACT,
    milestone: M487_MILESTONE,
    sequence: M487_SEQUENCE,
    prPosition: M487_PR_POSITION,
    valueDefinition: M487_VALUE_DEFINITION,
    honestyBoundary,
    merkleAnchors: {
      m380Sha256,
      m400Sha256,
      m421Sha256,
      m440Sha256,
      allCrossPlaneLinksMatched: m448.allCrossPlaneLinksMatched,
      routeRootMatchesM440: m448.routeParity.routeRootMatchesM440,
    },
    honestDisclosures: {
      m449TotalProbes: m449.totalProbeCount,
      m449PromotedRegimes: [...m449.promotedRegimes],
      m449NotPromotedRegimes: [...m449.notPromotedRegimes],
      m449ExtrapolatedDisclosed,
      m449LearningEvidenceCount: m449.learningEvidence.length,
      m454LedgerEntryCount: m454.entries.length,
    },
    upstreamConvergence: {
      m467Verdict: m467.convergenceVerdict,
      m467ManifestDigest: m467.manifestDigest,
    },
    commercialSurfaces,
    tamperProbes,
    tamperProbesAllRejected,
    sealedAcv: {
      acv27Sha256,
      acv27MatchesOriginMain,
      acv28Sha256,
      acv28MatchesOriginMain,
    },
    convergenceVerdict: converged ? ("CONVERGED_ZERO_DRIFT" as const) : ("DRIFT_DETECTED" as const),
  };

  return Object.freeze({
    ...core,
    manifestDigest: sha256(canonicalJson(core)),
  });
}
