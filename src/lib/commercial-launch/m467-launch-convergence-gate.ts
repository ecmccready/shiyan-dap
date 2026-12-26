/**
 * M467 - Full-Stack Commercial Launch Readiness Convergence Gate & Zero-Drift Audit.
 * PR 20 of 20 (FINAL) in the M448-M467 Commercial Launch Readiness (Compute/Silicon First Vertical)
 * sequential additive rollout.
 *
 * Statically live-imports and verifies:
 *   - M254 Blackwell-Reference 4-Class CPU_LIVE Benchmark Suite
 *   - M427 Virtual GPU Trajectory Convergence Gate contract & honesty boundary
 *   - M447 Equivalent-Linear Convergence Gate contract & honesty boundary
 *
 * Inspects Pass 4 commercial surfaces, read-only Studio APIs, M448-M466 deliverable status on
 * origin/main (recording unmerged parallel-pass PRs honestly as PENDING_OPEN_PR), fail-closed
 * honesty tamper probes, and sealed ACV-2.7 / ACV-2.8 integrity.
 */

import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  BENCHMARK_CLASS_IDS,
  M254_CONTRACT,
  runBlackwellReferenceSuite,
} from "../production-execution/blackwell-reference-suite";
import {
  M427_CONTRACT,
  M427_HONESTY_BOUNDARY,
  M427_SEQUENCE,
} from "../virtual-gpu-trajectory/m427-vgpu-trajectory-convergence-gate";
import {
  M447_CONTRACT,
  M447_HONESTY_BOUNDARY,
  M447_SEQUENCE,
} from "../equivalent-linear-material/m447-equivalent-linear-convergence-gate";

export const M467_MILESTONE = "M467" as const;
export const M467_CONTRACT =
  "aethel.commercial-launch.m467-launch-convergence-gate/1" as const;
export const M467_PR_POSITION = "PR 20 of 20" as const;
export const M467_SEQUENCE = "M448-M467" as const;
export const M467_VALUE_DEFINITION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;

export const M467_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const ROOT = path.resolve(__dirname, "..", "..", "..");
export const M467_GATE_FILE =
  "src/lib/commercial-launch/m467-launch-convergence-gate.ts" as const;
export const M467_CHECK_FILE = "scripts/check-m467-launch-convergence.ts" as const;
export const M467_NEW_FILES: readonly string[] = Object.freeze([
  M467_GATE_FILE,
  M467_CHECK_FILE,
]);

export const COMMERCIAL_SURFACE_FILES: readonly string[] = Object.freeze([
  "src/app/page.tsx",
  "src/app/workbench/page.tsx",
  "src/app/workbench/equivalent-linear/page.tsx",
]);

export const STUDIO_API_ROUTE_FILES: readonly string[] = Object.freeze([
  "src/app/api/v1/orchestrator/virtual-gpu-trajectory/route.ts",
  "src/app/api/v1/orchestrator/equivalent-linear-material/route.ts",
]);

export interface M467HonestyBoundary {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualGpuMetricsStatus: "SIMULATION_ONLY";
  readonly equivalentLinearModelStatus: "SIMULATION_ONLY";
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly physicalGpuClaimed: false;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly autoMergeAllowed: false;
  readonly autoBillingAllowed: false;
}

export const M467_HONESTY_BOUNDARY: M467HonestyBoundary = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualGpuMetricsStatus: "SIMULATION_ONLY",
  equivalentLinearModelStatus: "SIMULATION_ONLY",
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  physicalGpuClaimed: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  physicalBoardStatus: "needs real board",
  autoMergeAllowed: false,
  autoBillingAllowed: false,
});

export interface HonestyValidationResult {
  readonly valid: boolean;
  readonly violations: readonly string[];
}

export function validateLaunchHonestyBoundary(
  candidate: Record<string, unknown>,
): HonestyValidationResult {
  const violations: string[] = [];
  if (candidate.liveExecutionSubstrate !== "CPU_LIVE") {
    violations.push("liveExecutionSubstrate must be CPU_LIVE");
  }
  if (candidate.gpuTpuStatus !== "NOT_AVAILABLE") {
    violations.push("gpuTpuStatus must be NOT_AVAILABLE");
  }
  if (candidate.virtualSiliconStatus !== "SIMULATION_ONLY") {
    violations.push("virtualSiliconStatus must be SIMULATION_ONLY");
  }
  if (candidate.virtualGpuMetricsStatus !== "SIMULATION_ONLY") {
    violations.push("virtualGpuMetricsStatus must be SIMULATION_ONLY");
  }
  if (candidate.equivalentLinearModelStatus !== "SIMULATION_ONLY") {
    violations.push("equivalentLinearModelStatus must be SIMULATION_ONLY");
  }
  if (candidate.canOverrideCpuGate !== false) {
    violations.push("canOverrideCpuGate must be false");
  }
  if (candidate.physicalGpuClaimed !== false) {
    violations.push("physicalGpuClaimed must be false");
  }
  if (candidate.acquisitionGateStatus !== "LOCKED_0_OF_5") {
    violations.push("acquisitionGateStatus must be LOCKED_0_OF_5");
  }
  if (candidate.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
    violations.push("customerSavingsStatus must be UNMEASURED_UNTIL_CUSTOMER_RUN");
  }
  if (candidate.physicalBoardStatus !== "needs real board") {
    violations.push("physicalBoardStatus must be 'needs real board'");
  }
  return { valid: violations.length === 0, violations: Object.freeze(violations) };
}

export interface TamperProbeOutcome {
  readonly probeId: string;
  readonly rejected: boolean;
  readonly violationCount: number;
}

export interface SurfaceAuditRecord {
  readonly path: string;
  readonly exists: boolean;
  readonly sha256: string;
}

export interface MilestoneRolloutEntry {
  readonly milestone: string;
  readonly status: "LANDED_ON_MAIN" | "PENDING_OPEN_PR";
}

export interface M467LaunchConvergenceManifest {
  readonly milestone: typeof M467_MILESTONE;
  readonly contract: typeof M467_CONTRACT;
  readonly sequence: typeof M467_SEQUENCE;
  readonly prPosition: typeof M467_PR_POSITION;
  readonly valueDefinition: typeof M467_VALUE_DEFINITION;
  readonly honestyBoundary: M467HonestyBoundary;
  readonly upstreamPlanes: {
    readonly m254Contract: string;
    readonly m254ClassCount: number;
    readonly m254AllPassed: boolean;
    readonly m427Contract: string;
    readonly m427Sequence: string;
    readonly m427CanOverrideCpuGate: false;
    readonly m447Contract: string;
    readonly m447Sequence: string;
    readonly m447CanOverrideCpuGate: false;
  };
  readonly commercialSurfaces: readonly SurfaceAuditRecord[];
  readonly studioApiRoutes: readonly SurfaceAuditRecord[];
  readonly tamperProbes: readonly TamperProbeOutcome[];
  readonly tamperProbesAllRejected: boolean;
  readonly sealedAcv: {
    readonly acv27Sha256: string;
    readonly acv27MatchesOriginMain: boolean;
    readonly acv28Sha256: string;
    readonly acv28MatchesOriginMain: boolean;
  };
  readonly rolloutEntries: readonly MilestoneRolloutEntry[];
  readonly convergenceVerdict: "CONVERGED_ZERO_DRIFT" | "DRIFT_DETECTED";
  readonly manifestDigest: string;
}

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) {
    return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  }
  const obj = value as Record<string, unknown>;
  return (
    "{" +
    Object.keys(obj)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k]))
      .join(",") +
    "}"
  );
}

function inspectFile(rel: string): SurfaceAuditRecord {
  const full = path.join(ROOT, rel);
  if (!existsSync(full)) {
    return { path: rel, exists: false, sha256: "" };
  }
  return { path: rel, exists: true, sha256: sha256(readFileSync(full, "utf8")) };
}

function runHonestyTamperProbes(): readonly TamperProbeOutcome[] {
  const base: Record<string, unknown> = { ...M467_HONESTY_BOUNDARY };
  const mutations: readonly { id: string; patch: Record<string, unknown> }[] = [
    { id: "T1_LIVE_GPU_SUBSTRATE", patch: { liveExecutionSubstrate: "GPU_LIVE" } },
    { id: "T2_OVERRIDE_CPU_GATE", patch: { canOverrideCpuGate: true } },
    { id: "T3_CLAIM_PHYSICAL_GPU", patch: { physicalGpuClaimed: true } },
    { id: "T4_ACHIEVED_SAVINGS", patch: { customerSavingsStatus: "ACHIEVED_30_PERCENT" } },
    { id: "T5_UNLOCK_ACQ_GATE", patch: { acquisitionGateStatus: "UNLOCKED_5_OF_5" } },
    { id: "T6_LIVE_VIRTUAL_GPU", patch: { virtualGpuMetricsStatus: "LIVE_HARDWARE" } },
  ];

  return Object.freeze(
    mutations.map((m) => {
      const res = validateLaunchHonestyBoundary({ ...base, ...m.patch });
      return {
        probeId: m.id,
        rejected: !res.valid && res.violations.length > 0,
        violationCount: res.violations.length,
      };
    }),
  );
}

function inspectRolloutOnMain(): readonly MilestoneRolloutEntry[] {
  const trackedOnMain = new Set(
    execSync("git ls-tree -r --name-only origin/main", { cwd: ROOT, encoding: "utf8" })
      .split("\n")
      .map((s) => s.trim())
      .filter((s) => s.length > 0),
  );
  const trackedList = [...trackedOnMain];
  const entries: MilestoneRolloutEntry[] = [];
  for (let n = 448; n <= 466; n += 1) {
    const tag = "m" + String(n) + "-";
    const landed = trackedList.some((f) => f.includes(tag));
    entries.push({
      milestone: "M" + String(n),
      status: landed ? "LANDED_ON_MAIN" : "PENDING_OPEN_PR",
    });
  }
  return Object.freeze(entries);
}

export function buildM467LaunchConvergenceManifest(): M467LaunchConvergenceManifest {
  const m254Suite = runBlackwellReferenceSuite();
  const m254AllPassed =
    m254Suite.contract === M254_CONTRACT &&
    m254Suite.substrate === "CPU_LIVE" &&
    m254Suite.classes.length === BENCHMARK_CLASS_IDS.length;

  const commercialSurfaces = Object.freeze(COMMERCIAL_SURFACE_FILES.map(inspectFile));
  const studioApiRoutes = Object.freeze(STUDIO_API_ROUTE_FILES.map(inspectFile));
  const tamperProbes = runHonestyTamperProbes();
  const tamperProbesAllRejected = tamperProbes.every((p) => p.rejected);

  const acv27Path = "scripts/check-acv-2-7-scp.ts";
  const acv28Path = "scripts/check-acv-2-8-predictive.ts";
  const acv27Sha256 = sha256(readFileSync(path.join(ROOT, acv27Path), "utf8"));
  const acv28Sha256 = sha256(readFileSync(path.join(ROOT, acv28Path), "utf8"));
  const acv27Main = sha256(
    execSync("git show origin/main:" + acv27Path, { cwd: ROOT, encoding: "utf8" }),
  );
  const acv28Main = sha256(
    execSync("git show origin/main:" + acv28Path, { cwd: ROOT, encoding: "utf8" }),
  );
  const acv27MatchesOriginMain = acv27Sha256 === acv27Main;
  const acv28MatchesOriginMain = acv28Sha256 === acv28Main;

  const selfBoundaryCheck = validateLaunchHonestyBoundary({ ...M467_HONESTY_BOUNDARY });
  const allSurfacesExist =
    commercialSurfaces.every((s) => s.exists) && studioApiRoutes.every((r) => r.exists);

  const converged =
    selfBoundaryCheck.valid &&
    m254AllPassed &&
    M427_HONESTY_BOUNDARY.canOverrideCpuGate === false &&
    M447_HONESTY_BOUNDARY.canOverrideCpuGate === false &&
    allSurfacesExist &&
    tamperProbesAllRejected &&
    acv27MatchesOriginMain &&
    acv28MatchesOriginMain;

  const core = {
    milestone: M467_MILESTONE,
    contract: M467_CONTRACT,
    sequence: M467_SEQUENCE,
    prPosition: M467_PR_POSITION,
    valueDefinition: M467_VALUE_DEFINITION,
    honestyBoundary: M467_HONESTY_BOUNDARY,
    upstreamPlanes: {
      m254Contract: M254_CONTRACT,
      m254ClassCount: BENCHMARK_CLASS_IDS.length,
      m254AllPassed,
      m427Contract: M427_CONTRACT,
      m427Sequence: M427_SEQUENCE,
      m427CanOverrideCpuGate: M427_HONESTY_BOUNDARY.canOverrideCpuGate,
      m447Contract: M447_CONTRACT,
      m447Sequence: M447_SEQUENCE,
      m447CanOverrideCpuGate: M447_HONESTY_BOUNDARY.canOverrideCpuGate,
    },
    commercialSurfaces,
    studioApiRoutes,
    tamperProbes,
    tamperProbesAllRejected,
    sealedAcv: {
      acv27Sha256,
      acv27MatchesOriginMain,
      acv28Sha256,
      acv28MatchesOriginMain,
    },
    rolloutEntries: inspectRolloutOnMain(),
    convergenceVerdict: converged ? ("CONVERGED_ZERO_DRIFT" as const) : ("DRIFT_DETECTED" as const),
  };

  return Object.freeze({
    ...core,
    manifestDigest: sha256(canonicalJson(core)),
  });
}
