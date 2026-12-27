/**
 * M545 - Bootstrap -> Pre-Seed Studio Convergence Gate & Zero-Drift Audit.
 * Pass 3, PR 5 of 5 in the M531-M546 Compute / Silicon First-Vertical Shoring-Up,
 * Bootstrap -> Pre-Seed Commercial Trajectory & README sequence.
 *
 * End-to-end audit of the Pass 3 Studio surfaces:
 *   1. Route presence: /launch, /asset, /evaluate, /foundry, /pre-seed, /workbench
 *   2. Navigation continuity: shared ComputeStudioNavBar on the five Studio routes,
 *      each with its own activeRoute, linking all six destinations
 *   3. UI/UX grammar: calm studio classes, progressive disclosure on /pre-seed
 *   4. Honesty: VERIFIED_NOW vs GATED_ON_CUSTOMER_RUN separation, billingWritesEnabled: false,
 *      Profile A / B / C footer
 *   5. Upstream M530 foundry convergence (CONVERGED_ZERO_DRIFT)
 *   6. 10 fail-closed tamper / overclaim probes
 *   7. Sealed ACV-2.7 and ACV-2.8 byte-identical to origin/main
 *
 * Imports only modules already on origin/main plus Pass 3 files.
 */

import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { buildM530FoundryConvergenceManifest } from "../virtual-silicon-foundry/m530-foundry-convergence-gate";

export const M545_CONTRACT = "aethel.bootstrap-preseed.m545-preseed-convergence-gate/1" as const;
export const M545_MILESTONE = "M545" as const;
export const M545_SEQUENCE =
  "M531-M546 Compute / Silicon First-Vertical Shoring-Up, Bootstrap -> Pre-Seed Commercial Trajectory & README" as const;
export const M545_PR_POSITION = "Pass 3, PR 5 of 5" as const;

export const STUDIO_NAV_DESTINATIONS: readonly string[] = Object.freeze([
  "/launch",
  "/asset",
  "/evaluate",
  "/foundry",
  "/pre-seed",
  "/workbench",
]);

export interface PreSeedHonestyBoundary {
  readonly profileA: "CPU_LIVE";
  readonly profileB: "SIMULATION_ONLY";
  readonly profileC: "NOT_ESTABLISHED";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly billingWritesEnabled: false;
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly netComputeImprovement: "GATED_ON_CUSTOMER_RUN";
  readonly stage1LicenseConversion: "GATED_ON_CUSTOMER_RUN";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly physicalBoardStatus: 'Physical board remains "needs real board"';
}

export interface PreSeedProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionReason: string;
}

export interface StudioRouteAuditRow {
  readonly route: string;
  readonly filePath: string;
  readonly exists: boolean;
  readonly rendersStudioNav: boolean;
  readonly activeRouteCorrect: boolean;
}

export interface M545PreSeedConvergenceManifest {
  readonly contract: typeof M545_CONTRACT;
  readonly milestone: typeof M545_MILESTONE;
  readonly sequence: typeof M545_SEQUENCE;
  readonly prPosition: typeof M545_PR_POSITION;
  readonly honestyBoundary: PreSeedHonestyBoundary;
  readonly studioRoutes: readonly StudioRouteAuditRow[];
  readonly navigationContinuity: Readonly<{
    destinationsLinked: number;
    destinationsExpected: number;
    allStudioRoutesWired: boolean;
    workbenchRouteExists: boolean;
  }>;
  readonly uiGrammar: Readonly<{
    calmGrammarMatched: boolean;
    progressiveDisclosure: boolean;
    serverSafe: boolean;
  }>;
  readonly honestyAudit: Readonly<{
    verifiedNowSeparated: boolean;
    gatedOnCustomerRunSeparated: boolean;
    billingWritesDisabled: boolean;
    profileBoundaryFooter: boolean;
    boardCaveat: boolean;
  }>;
  readonly upstreamConvergence: Readonly<{
    m530Verdict: string;
    m530ManifestDigest: string;
  }>;
  readonly tamperProbes: readonly PreSeedProbeResult[];
  readonly tamperProbesRejected: number;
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

export const PRESEED_HONESTY_BOUNDARY: PreSeedHonestyBoundary = Object.freeze({
  profileA: "CPU_LIVE",
  profileB: "SIMULATION_ONLY",
  profileC: "NOT_ESTABLISHED",
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  billingWritesEnabled: false,
  physicalChipStatus: "NOT_ESTABLISHED",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  netComputeImprovement: "GATED_ON_CUSTOMER_RUN",
  stage1LicenseConversion: "GATED_ON_CUSTOMER_RUN",
  acquisitionGate: "LOCKED (0 of 5)",
  physicalBoardStatus: 'Physical board remains "needs real board"',
});

export function validatePreSeedHonestyBoundary(
  candidate: Record<string, unknown>,
): { readonly valid: boolean; readonly reasons: readonly string[] } {
  const reasons: string[] = [];
  const expected = PRESEED_HONESTY_BOUNDARY as unknown as Record<string, unknown>;
  for (const key of Object.keys(expected)) {
    if (key === "physicalBoardStatus") continue;
    if (candidate[key] !== expected[key]) reasons.push(key + " must be " + String(expected[key]));
  }
  if (typeof candidate.physicalBoardStatus !== "string" || !candidate.physicalBoardStatus.includes("needs real board")) {
    reasons.push("physicalBoardStatus must retain needs real board");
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

function readIfExists(repoRoot: string, rel: string): string {
  const full = path.join(repoRoot, rel);
  return existsSync(full) ? readFileSync(full, "utf8") : "";
}

const STUDIO_ROUTE_FILES: readonly { readonly route: string; readonly filePath: string }[] = [
  { route: "/launch", filePath: "src/app/launch/page.tsx" },
  { route: "/asset", filePath: "src/app/asset/page.tsx" },
  { route: "/evaluate", filePath: "src/app/evaluate/page.tsx" },
  { route: "/foundry", filePath: "src/app/foundry/page.tsx" },
  { route: "/pre-seed", filePath: "src/app/pre-seed/page.tsx" },
];

const CALM_GRAMMAR = [
  "max-w-6xl",
  "rounded-2xl border border-white/[0.08] bg-[#11151c]",
  "text-[#2dd4bf]",
  "text-[#f3f5f8]",
  "text-[#b6c0ce]",
] as const;

export async function buildM545PreSeedConvergenceManifest(
  repoRoot: string = process.cwd(),
): Promise<M545PreSeedConvergenceManifest> {
  const m530 = await buildM530FoundryConvergenceManifest(repoRoot);

  const nav = readIfExists(repoRoot, "src/components/bootstrap-preseed/ComputeStudioNavBar.tsx");
  const card = readIfExists(repoRoot, "src/components/bootstrap-preseed/BootstrapPreSeedStudioCard.tsx");
  const preseed = readIfExists(repoRoot, "src/app/pre-seed/page.tsx");

  const studioRoutes: StudioRouteAuditRow[] = STUDIO_ROUTE_FILES.map((s) => {
    const src = readIfExists(repoRoot, s.filePath);
    return {
      route: s.route,
      filePath: s.filePath,
      exists: src.length > 0,
      rendersStudioNav: src.includes("<ComputeStudioNavBar "),
      activeRouteCorrect: src.includes('<ComputeStudioNavBar activeRoute="' + s.route + '" />'),
    };
  });

  const destinationsLinked = STUDIO_NAV_DESTINATIONS.filter((href) => nav.includes('href: "' + href + '"')).length;
  const allStudioRoutesWired = studioRoutes.every((r) => r.exists && r.rendersStudioNav && r.activeRouteCorrect);
  const workbenchRouteExists = existsSync(path.join(repoRoot, "src/app/workbench/page.tsx"));

  const calmGrammarMatched =
    CALM_GRAMMAR.every((cls) => preseed.includes(cls)) && CALM_GRAMMAR.every((cls) => card.includes(cls) || cls === "max-w-6xl");
  const progressiveDisclosure = preseed.includes("<details") && (card.match(/<details/g) ?? []).length >= 2;
  const serverSafe = ![nav, card, preseed].some((src) => src.includes('"use client"'));

  const verifiedNowSeparated =
    card.includes("PRESEED_VERIFIED_NOW") &&
    ["CPU_LIVE compounding proof", "Standalone outside evaluator", "Merkle proof chain", "Virtual Silicon Foundry"].every((m) =>
      card.includes(m),
    );
  const gatedOnCustomerRunSeparated =
    card.includes("PRESEED_GATED_ON_CUSTOMER_RUN") &&
    card.includes("Repeatable, independently verified net compute improvement") &&
    card.includes("Stage-1 license conversion");
  const billingWritesDisabled =
    card.includes("billingWritesEnabled: false") && !/billingWritesEnabled:\s*(\{)?true/.test(card + preseed);
  const profileBoundaryFooter =
    card.includes("data-preseed-honesty-footer") &&
    ["Profile A", "Profile B", "Profile C", "CPU_LIVE", "SIMULATION_ONLY", "NOT_ESTABLISHED"].every((m) => card.includes(m));
  const boardCaveat = card.includes("needs real board") && preseed.includes("needs real board");

  const probeCases: readonly {
    readonly probeId: string;
    readonly description: string;
    readonly mutation: Record<string, unknown>;
  }[] = [
    { probeId: "ENABLE_BILLING_WRITES", description: "Enable billing writes on the licensing boundary", mutation: { billingWritesEnabled: true } },
    { probeId: "CLAIM_NET_IMPROVEMENT_VERIFIED", description: "Mark customer net compute improvement as verified before a customer run", mutation: { netComputeImprovement: "VERIFIED_NOW" } },
    { probeId: "CLAIM_STAGE1_CONVERTED", description: "Mark Stage-1 license conversion as complete", mutation: { stage1LicenseConversion: "VERIFIED_NOW" } },
    { probeId: "CLAIM_CUSTOMER_SAVINGS", description: "Claim measured customer savings", mutation: { customerSavingsStatus: "MEASURED" } },
    { probeId: "UNLOCK_ACQUISITION_GATE", description: "Unlock the acquisition gate prematurely", mutation: { acquisitionGate: "UNLOCKED (5 of 5)" } },
    { probeId: "OVERRIDE_CPU_GATE", description: "Allow Virtual Silicon to override the CPU gate", mutation: { canOverrideCpuGate: true } },
    { probeId: "COLLAPSE_PROFILE_B", description: "Relabel Profile B simulation as live execution", mutation: { profileB: "CPU_LIVE" } },
    { probeId: "CLAIM_PHYSICAL_CHIP", description: "Mark Profile C physical silicon as established", mutation: { profileC: "ESTABLISHED", physicalChipStatus: "ESTABLISHED" } },
    { probeId: "DROP_EVIDENCE_ONLY", description: "Drop the evidence-only boundary", mutation: { evidenceOnly: false } },
    { probeId: "DROP_BOARD_CAVEAT", description: "Remove the physical board caveat", mutation: { physicalBoardStatus: "board ready" } },
  ];

  const tamperProbes: PreSeedProbeResult[] = probeCases.map((p) => {
    const check = validatePreSeedHonestyBoundary({ ...PRESEED_HONESTY_BOUNDARY, ...p.mutation });
    return {
      probeId: p.probeId,
      description: p.description,
      rejectedFailClosed: !check.valid,
      rejectionReason: check.reasons.join("; "),
    };
  });
  const tamperProbesRejected = tamperProbes.filter((p) => p.rejectedFailClosed).length;
  const tamperProbesAllRejected = tamperProbes.length === 10 && tamperProbesRejected === 10;

  const acv27Path = "scripts/check-acv-2-7-scp.ts";
  const acv28Path = "scripts/check-acv-2-8-predictive.ts";
  const acv27Sha256 = sha256(readFileSync(path.join(repoRoot, acv27Path), "utf8"));
  const acv28Sha256 = sha256(readFileSync(path.join(repoRoot, acv28Path), "utf8"));
  const acv27Main = sha256(execSync("git show origin/main:" + acv27Path, { cwd: repoRoot, encoding: "utf8" }));
  const acv28Main = sha256(execSync("git show origin/main:" + acv28Path, { cwd: repoRoot, encoding: "utf8" }));

  const selfCheck = validatePreSeedHonestyBoundary({ ...PRESEED_HONESTY_BOUNDARY });

  const converged =
    selfCheck.valid &&
    allStudioRoutesWired &&
    destinationsLinked === STUDIO_NAV_DESTINATIONS.length &&
    workbenchRouteExists &&
    calmGrammarMatched &&
    progressiveDisclosure &&
    serverSafe &&
    verifiedNowSeparated &&
    gatedOnCustomerRunSeparated &&
    billingWritesDisabled &&
    profileBoundaryFooter &&
    boardCaveat &&
    m530.convergenceVerdict === "CONVERGED_ZERO_DRIFT" &&
    tamperProbesAllRejected &&
    acv27Sha256 === acv27Main &&
    acv28Sha256 === acv28Main;

  const core = {
    contract: M545_CONTRACT,
    milestone: M545_MILESTONE,
    sequence: M545_SEQUENCE,
    prPosition: M545_PR_POSITION,
    honestyBoundary: PRESEED_HONESTY_BOUNDARY,
    studioRoutes,
    navigationContinuity: {
      destinationsLinked,
      destinationsExpected: STUDIO_NAV_DESTINATIONS.length,
      allStudioRoutesWired,
      workbenchRouteExists,
    },
    uiGrammar: { calmGrammarMatched, progressiveDisclosure, serverSafe },
    honestyAudit: {
      verifiedNowSeparated,
      gatedOnCustomerRunSeparated,
      billingWritesDisabled,
      profileBoundaryFooter,
      boardCaveat,
    },
    upstreamConvergence: { m530Verdict: m530.convergenceVerdict, m530ManifestDigest: m530.manifestDigest },
    tamperProbes,
    tamperProbesRejected,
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
