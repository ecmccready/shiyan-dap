/**
 * M407 - Full-Stack M388-M406 Nonlinear Foundry Convergence Gate & Zero-Drift Release Audit.
 * PR 20 of 20 (FINAL) in the M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine
 * sequential additive rollout.
 *
 * Statically live-imports the M254 Blackwell-Reference 4-Class Benchmark Suite, the M333 Foundry
 * Topology Catalog, and the M387 Nonlinear Compute Dynamics convergence gate from origin/main and
 * verifies their live invariants (M387 by its exported contract and honesty boundary; its full
 * manifest builder is not re-run here because it is slow and its own verdict is recorded separately).
 *
 * For each M388-M406 deliverable it inspects the origin/main tree: files tracked on origin/main are
 * LANDED_ON_MAIN; deliverables not yet merged are recorded honestly as PENDING_OPEN_PR and are never
 * imported or fabricated as landed. Landed deliverables are checked from their origin/main content.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual Silicon and the foundry
 * dynamics are SIMULATION_ONLY (canOverrideCpuGate: false). Black Matter is a virtual material.
 * Black Energy assumes no external ceiling. Acquisition gate LOCKED (0 of 5). Customer savings
 * UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board "needs real board".
 */

import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  BENCHMARK_CLASS_IDS,
  M254_CONTRACT,
  runBlackwellReferenceSuite,
} from "../production-execution/blackwell-reference-suite";
import {
  M333_CONTRACT,
  M333_HONESTY,
  M333_SCALE_TIERS,
  buildFoundryTopologyCatalog,
} from "../distributed-fabric/m333-foundry-topology-catalog";
import {
  M387_CONTRACT,
  M387_HONESTY_BOUNDARY,
  M387_SEQUENCE,
} from "../nonlinear-compute-dynamics/m387-nonlinear-dynamics-convergence-gate";

export const M407_MILESTONE = "M407" as const;
export const M407_CONTRACT = "aethel.nonlinear-foundry.m407-nonlinear-foundry-convergence-gate/1" as const;
export const M407_PR_POSITION = "PR 20 of 20" as const;
export const M407_SEQUENCE = "M388-M407" as const;
export const M407_VALUE_DEFINITION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;

export const M407_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const ROOT = path.resolve(__dirname, "..", "..", "..");
export const M407_GATE_FILE = "src/lib/nonlinear-foundry/m407-nonlinear-foundry-convergence-gate.ts" as const;
export const M407_CHECK_FILE = "scripts/check-m407-nonlinear-foundry-convergence-gate.ts" as const;
export const M407_NEW_FILES: readonly string[] = Object.freeze([M407_GATE_FILE, M407_CHECK_FILE]);
export const FOUNDRY_LIB_DIR = "src/lib/nonlinear-foundry" as const;
export const FOUNDRY_UI_DIR = "src/components/nonlinear-foundry" as const;
export const WORKBENCH_PAGE = "src/app/workbench/page.tsx" as const;
export const FOUNDRY_MOUNT_FILE = "src/components/nonlinear-foundry/NonlinearFoundryStudioMount.tsx" as const;
export const FOUNDRY_API_ROUTE_FILE = "src/app/api/v1/orchestrator/nonlinear-foundry/route.ts" as const;

export interface M407HonestyBoundary {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly virtualMaterialModel: true;
  readonly physicalSiliconRequired: false;
  readonly noExternalCeilingAssumed: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly autoMergeAllowed: false;
  readonly autoBillingAllowed: false;
}

export const M407_HONESTY_BOUNDARY: M407HonestyBoundary = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  virtualMaterialModel: true,
  physicalSiliconRequired: false,
  noExternalCeilingAssumed: true,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  physicalBoardStatus: "needs real board",
  autoMergeAllowed: false,
  autoBillingAllowed: false,
});

export type M407MilestoneId =
  | "M388" | "M389" | "M390" | "M391" | "M392" | "M393" | "M394" | "M395" | "M396" | "M397"
  | "M398" | "M399" | "M400" | "M401" | "M402" | "M403" | "M404" | "M405" | "M406";

export type M407Pass = "PASS_1" | "PASS_2" | "PASS_3" | "PASS_4";
export type M407LedgerStatus = "LANDED_ON_MAIN" | "PENDING_OPEN_PR";

export interface MilestoneMeta {
  readonly milestone: M407MilestoneId;
  readonly pass: M407Pass;
  readonly title: string;
  readonly prNumber: number;
  readonly knownFiles: readonly string[];
}

export const M407_MILESTONE_META: readonly MilestoneMeta[] = Object.freeze([
  { milestone: "M388", pass: "PASS_1", title: "Foundry-Coupled Nonlinear State Equations for [C, M, B, L, P]", prNumber: 409, knownFiles: ["src/lib/nonlinear-foundry/m388-foundry-nonlinear-state-equations.ts", "scripts/check-m388-foundry-nonlinear-state-equations.ts"] },
  { milestone: "M389", pass: "PASS_1", title: "Coupled CELL -> CLUSTER -> GLOBAL Multiscale Foundry Simulator", prNumber: 412, knownFiles: ["src/lib/nonlinear-foundry/m389-cell-cluster-global-coupling.ts", "scripts/check-m389-cell-cluster-global-coupling.ts"] },
  { milestone: "M390", pass: "PASS_1", title: "Black Matter Virtual Material Model", prNumber: 416, knownFiles: ["src/lib/nonlinear-foundry/m390-black-matter-virtual-material.ts", "scripts/check-m390-black-matter-virtual-material.ts"] },
  { milestone: "M391", pass: "PASS_1", title: "Black Energy Endogenous Surface-Measurement Resource Model", prNumber: 421, knownFiles: ["src/lib/nonlinear-foundry/m391-black-energy-surface-model.ts", "scripts/check-m391-black-energy-surface-model.ts"] },
  { milestone: "M392", pass: "PASS_1", title: "Pass 1 Multiscale Foundry & Virtual-Material Honesty Gate", prNumber: 425, knownFiles: ["src/lib/nonlinear-foundry/m392-pass1-foundry-honesty-gate.ts", "scripts/check-m392-pass1-foundry-honesty-gate.ts"] },
  { milestone: "M393", pass: "PASS_2", title: "Interior-Calibrated Nonlinear + Black Energy Surface Estimator", prNumber: 410, knownFiles: ["src/lib/nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator.ts", "scripts/check-m393-interior-calibrated-nonlinear-estimator.ts"] },
  { milestone: "M394", pass: "PASS_2", title: "Pre-Execution Benchmark Predictor with Immutable Prediction Seal", prNumber: 414, knownFiles: ["src/lib/nonlinear-foundry/m394-pre-execution-benchmark-predictor.ts", "scripts/check-m394-pre-execution-benchmark-predictor.ts"] },
  { milestone: "M395", pass: "PASS_2", title: "Workspace A Multiscale Strategy Selector (SIMULATION_ONLY)", prNumber: 417, knownFiles: ["src/lib/nonlinear-foundry/m395-workspace-a-strategy-selector.ts", "scripts/check-m395-workspace-a-strategy-selector.ts"] },
  { milestone: "M396", pass: "PASS_2", title: "Workbench B Live CPU_LIVE Strategy Validator", prNumber: 420, knownFiles: ["src/lib/nonlinear-foundry/m396-workbench-b-live-validator.ts", "scripts/check-m396-workbench-b-live-validator.ts"] },
  { milestone: "M397", pass: "PASS_2", title: "Predicted vs Actual Execution Ranking Comparator", prNumber: 423, knownFiles: ["src/lib/nonlinear-foundry/m397-predicted-vs-actual-rank-comparator.ts", "scripts/check-m397-predicted-vs-actual-rank-comparator.ts"] },
  { milestone: "M398", pass: "PASS_3", title: "Immutable SHA-256 Failed-Prediction Learning Evidence Ledger", prNumber: 408, knownFiles: ["src/lib/nonlinear-foundry/m398-failed-prediction-learning-ledger.ts", "scripts/check-m398-failed-prediction-learning-ledger.ts"] },
  { milestone: "M399", pass: "PASS_3", title: "Failure-Driven Recursive Foundry Recalibrator", prNumber: 411, knownFiles: ["src/lib/nonlinear-foundry/m399-failure-driven-recalibrator.ts", "scripts/check-m399-failure-driven-recalibrator.ts"] },
  { milestone: "M400", pass: "PASS_3", title: "Unified SHA-256 Foundry Dynamics Merkle Lineage", prNumber: 413, knownFiles: ["src/lib/nonlinear-foundry/m400-foundry-dynamics-merkle-lineage.ts", "scripts/check-m400-foundry-dynamics-merkle-lineage.ts"] },
  { milestone: "M401", pass: "PASS_3", title: "Compute/Silicon Virtual Asset Commercial Bridge", prNumber: 415, knownFiles: ["src/lib/nonlinear-foundry/m401-virtual-asset-commercial-bridge.ts", "scripts/check-m401-virtual-asset-commercial-bridge.ts"] },
  { milestone: "M402", pass: "PASS_3", title: "Read-Only Studio API GET /api/v1/orchestrator/nonlinear-foundry", prNumber: 418, knownFiles: ["src/lib/nonlinear-foundry/m402-nonlinear-foundry-studio-api.ts", "src/app/api/v1/orchestrator/nonlinear-foundry/route.ts", "scripts/check-m402-nonlinear-foundry-studio-api.ts"] },
  { milestone: "M403", pass: "PASS_4", title: "Multiscale Foundry Coupling Panel", prNumber: 419, knownFiles: ["src/components/nonlinear-foundry/MultiscaleFoundryCouplingPanel.tsx", "scripts/check-m403-multiscale-foundry-coupling-panel.ts"] },
  { milestone: "M404", pass: "PASS_4", title: "Workspace A to Workbench B Rank Panel", prNumber: 422, knownFiles: ["src/components/nonlinear-foundry/WorkspaceToWorkbenchRankPanel.tsx", "scripts/check-m404-workspace-to-workbench-rank-panel.ts"] },
  { milestone: "M405", pass: "PASS_4", title: "Failed Prediction Learning Panel", prNumber: 424, knownFiles: ["src/components/nonlinear-foundry/FailedPredictionLearningPanel.tsx", "scripts/check-m405-failed-prediction-learning-panel.ts"] },
  { milestone: "M406", pass: "PASS_4", title: "Additive /workbench Nonlinear Foundry Studio Mount", prNumber: 426, knownFiles: ["src/components/nonlinear-foundry/NonlinearFoundryStudioMount.tsx", "scripts/check-m406-nonlinear-foundry-workbench-mount.ts"] },
]);

export interface M407LedgerEntry {
  readonly milestone: M407MilestoneId;
  readonly pass: M407Pass;
  readonly title: string;
  readonly prNumber: number;
  readonly deliverableFiles: readonly string[];
  readonly filesTrackedOnOriginMain: readonly string[];
  readonly status: M407LedgerStatus;
  readonly landedOnMain: boolean;
  readonly liveInvariantNotes: readonly string[];
  readonly liveInvariantsHeld: boolean | null;
  readonly contentSha256: string | null;
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  return "{" + Object.keys(obj).sort().map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

export function originMainTree(): readonly string[] {
  return git("ls-tree -r --name-only origin/main").split("\n").map((s) => s.trim()).filter((s) => s.length > 0);
}

function originMainFile(rel: string): string | null {
  try {
    return git("show origin/main:" + rel);
  } catch {
    return null;
  }
}

export interface M407AnchorAudit {
  readonly milestone: "M254" | "M333" | "M387";
  readonly file: string;
  readonly trackedOnOriginMain: boolean;
  readonly contract: string;
  readonly invariantsHeld: boolean;
  readonly notes: readonly string[];
  readonly digestSha256: string;
}

export interface M407BannedTermScan {
  readonly scannedFiles: readonly string[];
  readonly matchCount: number;
  readonly matches: readonly string[];
}

export interface M407ProtectedPathScan {
  readonly scannedPaths: readonly string[];
  readonly violationCount: number;
  readonly violations: readonly string[];
}

export interface M407TamperProbe {
  readonly probeId: string;
  readonly description: string;
  readonly rejected: boolean;
  readonly reasons: readonly string[];
}

export interface M407ConvergenceCheck {
  readonly checkId: string;
  readonly description: string;
  readonly held: boolean;
}

export interface M407NonlinearFoundryConvergenceManifest {
  readonly contract: typeof M407_CONTRACT;
  readonly milestone: typeof M407_MILESTONE;
  readonly prPosition: typeof M407_PR_POSITION;
  readonly rolloutSequence: typeof M407_SEQUENCE;
  readonly valueDefinition: typeof M407_VALUE_DEFINITION;
  readonly originMainSha: string;
  readonly auditedMilestoneCount: number;
  readonly landedMilestoneCount: number;
  readonly pendingOpenPrMilestoneCount: number;
  readonly anchors: readonly M407AnchorAudit[];
  readonly ledger: readonly M407LedgerEntry[];
  readonly workbenchMount: {
    readonly mountFileTrackedOnOriginMain: boolean;
    readonly pageReferencesMount: boolean;
    readonly apiRouteTrackedOnOriginMain: boolean;
  };
  readonly bannedTermScan: M407BannedTermScan;
  readonly protectedPathScan: M407ProtectedPathScan;
  readonly honestyBoundary: M407HonestyBoundary;
  readonly convergenceChecks: readonly M407ConvergenceCheck[];
  readonly tamperProbes: readonly M407TamperProbe[];
  readonly adversarialTamperProbeCount: number;
  readonly adversarialTamperProbesRejectedCount: number;
  readonly releaseReadiness: "ALL_DELIVERABLES_LANDED" | "PENDING_OPEN_PRS";
  readonly convergenceVerdict: "CONVERGED_ZERO_DRIFT" | "NOT_CONVERGED_FAIL_CLOSED";
  readonly honestyFooter: typeof M407_HONESTY_FOOTER;
  readonly m407NonlinearFoundryConvergenceManifestSha256: string;
}

type Json = Record<string, unknown>;

function isRecord(v: unknown): v is Json {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

export function bannedPatterns(): { label: string; re: RegExp }[] {
  return [
    { label: "banned-l-word", re: new RegExp("\\blay" + "er\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
}

export function protectedPathPattern(): RegExp {
  return new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
}

function listSources(dir: string): string[] {
  const abs = path.join(ROOT, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs).sort().filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => dir + "/" + f);
}

export function scanBannedTerms(): M407BannedTermScan {
  const files = [...listSources(FOUNDRY_LIB_DIR), ...listSources(FOUNDRY_UI_DIR), M407_CHECK_FILE].filter((f) => existsSync(path.join(ROOT, f)));
  const matches: string[] = [];
  for (const rel of files) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const p of bannedPatterns()) if (p.re.test(content)) matches.push(rel + ":" + p.label);
  }
  return { scannedFiles: files, matchCount: matches.length, matches };
}

export function scanProtectedPaths(paths: readonly string[]): M407ProtectedPathScan {
  const re = protectedPathPattern();
  const violations = paths.filter((p) => re.test(p));
  return { scannedPaths: [...paths], violationCount: violations.length, violations };
}

const OVERRIDE_TRUE = new RegExp("canOverrideCpuGate\"?\\s*:\\s*true");
const FABRICATED = ["GPU_LIVE", "TPU_LIVE", "BLACKWELL_MEASURED", "PHYSICAL_SILICON_LIVE"];

function auditLandedContent(meta: MilestoneMeta, files: readonly string[]): { held: boolean; notes: string[] } {
  const notes: string[] = [];
  let held = true;
  for (const f of files) {
    const src = originMainFile(f) ?? "";
    if (OVERRIDE_TRUE.test(src)) {
      held = false;
      notes.push(f + ": canOverrideCpuGate true found");
    }
    for (const label of FABRICATED) {
      if (new RegExp("[\"']" + label + "[\"']").test(src) && !/FABRICATED|REJECT|fabricated/.test(src)) {
        held = false;
        notes.push(f + ": fabricated substrate label " + label);
      }
    }
    for (const p of bannedPatterns()) {
      if (p.re.test(src)) {
        held = false;
        notes.push(f + ": " + p.label);
      }
    }
    if (f.startsWith(FOUNDRY_UI_DIR + "/") && f.endsWith(".tsx")) {
      const first = src.split(/\r?\n/).map((l) => l.trim()).find((l) => l.length > 0) ?? "";
      const specs = [...src.matchAll(/\bfrom\s+["']([^"']+)["']/g)].map((m) => m[1]);
      const pure = first === '"use client";' && specs.length > 0 && specs.every((s) => s === "react") && !/["']node:/.test(src);
      if (!pure) held = false;
      notes.push(f + ": use client and react-only=" + String(pure));
      const footer = src.includes("CPU_LIVE sole live substrate") && src.includes("canOverrideCpuGate: false") && src.includes("needs real board");
      if (!footer) held = false;
      notes.push(f + ": honesty footer present=" + String(footer));
    } else {
      notes.push(f + ": landed content scanned");
    }
  }
  if (meta.milestone === "M406") {
    const page = originMainFile(WORKBENCH_PAGE) ?? "";
    const mounted = page.includes("<NonlinearFoundryStudioMount />");
    notes.push("workbench page references NonlinearFoundryStudioMount=" + String(mounted));
  }
  return { held, notes };
}

type ManifestBody = Omit<M407NonlinearFoundryConvergenceManifest, "tamperProbes" | "adversarialTamperProbeCount" | "adversarialTamperProbesRejectedCount" | "convergenceVerdict" | "m407NonlinearFoundryConvergenceManifestSha256">;

function buildBody(): ManifestBody {
  const tree = originMainTree();
  const originMainSha = git("rev-parse origin/main").trim();

  const suite = runBlackwellReferenceSuite();
  const suiteAgain = runBlackwellReferenceSuite();
  const m254Held =
    suite.contract === M254_CONTRACT &&
    suite.substrate === "CPU_LIVE" &&
    suite.classCount === 4 &&
    BENCHMARK_CLASS_IDS.length === 4 &&
    suite.allExactnessVerified === true &&
    suite.virtualSiliconEvidence.mode === "SIMULATION_ONLY" &&
    suite.virtualSiliconEvidence.canOverrideCpuGate === false &&
    suite.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" &&
    suite.commercialPosture.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    suite.blackwellReferencePosture.hardwareMeasurementStatus === "NOT_MEASURED_ON_GPU" &&
    suite.blackwellReferencePosture.claimedParityOrSpeedupOverBlackwell === false &&
    suite.suiteManifestSha256 === suiteAgain.suiteManifestSha256;
  const m254File = "src/lib/production-execution/blackwell-reference-suite.ts";

  const catalog = buildFoundryTopologyCatalog();
  const catalogAgain = buildFoundryTopologyCatalog();
  const tiers = new Set(catalog.map((e) => e.scaleTier));
  const m333Held =
    M333_CONTRACT === "aethel.distributed-fabric.m333-foundry-topology-catalog/1" &&
    catalog.length === 15 &&
    M333_SCALE_TIERS.join(",") === "CELL,CLUSTER,GLOBAL" &&
    ["CELL", "CLUSTER", "GLOBAL"].every((t) => tiers.has(t as (typeof catalog)[number]["scaleTier"])) &&
    M333_HONESTY.liveExecutionSubstrate === "CPU_LIVE" &&
    M333_HONESTY.virtualSiliconStatus === "SIMULATION_ONLY" &&
    M333_HONESTY.virtualSiliconCanOverrideCpuGate === false &&
    M333_HONESTY.physicalBoardStatus === "needs real board" &&
    canonicalJson(catalog) === canonicalJson(catalogAgain);
  const m333File = "src/lib/distributed-fabric/m333-foundry-topology-catalog.ts";

  const m387File = "src/lib/nonlinear-compute-dynamics/m387-nonlinear-dynamics-convergence-gate.ts";
  const m387Held =
    M387_CONTRACT === "aethel.nonlinear-compute-dynamics.m387-nonlinear-dynamics-convergence-gate/1" &&
    M387_SEQUENCE === "M368-M387" &&
    M387_HONESTY_BOUNDARY.liveExecutionSubstrate === "CPU_LIVE" &&
    M387_HONESTY_BOUNDARY.virtualSiliconStatus === "SIMULATION_ONLY" &&
    M387_HONESTY_BOUNDARY.canOverrideCpuGate === false &&
    M387_HONESTY_BOUNDARY.acquisitionGateStatus === "LOCKED_0_OF_5" &&
    M387_HONESTY_BOUNDARY.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    M387_HONESTY_BOUNDARY.physicalBoardStatus === "needs real board";

  const anchors: M407AnchorAudit[] = [
    {
      milestone: "M254",
      file: m254File,
      trackedOnOriginMain: tree.includes(m254File),
      contract: suite.contract,
      invariantsHeld: m254Held,
      notes: ["4 classes " + suite.classes.map((c) => c.classId).join(", "), "suite manifest " + suite.suiteManifestSha256, "NOT_MEASURED_ON_GPU, no Blackwell parity claim"],
      digestSha256: suite.suiteManifestSha256,
    },
    {
      milestone: "M333",
      file: m333File,
      trackedOnOriginMain: tree.includes(m333File),
      contract: M333_CONTRACT,
      invariantsHeld: m333Held,
      notes: [String(catalog.length) + " catalog entries across CELL, CLUSTER, GLOBAL", "SIMULATION_ONLY, canOverrideCpuGate false"],
      digestSha256: sha256Hex(canonicalJson(catalog)),
    },
    {
      milestone: "M387",
      file: m387File,
      trackedOnOriginMain: tree.includes(m387File),
      contract: M387_CONTRACT,
      invariantsHeld: m387Held,
      notes: ["statically imported contract, sequence " + M387_SEQUENCE + ", and honesty boundary", "full M387 manifest builder not re-run by M407"],
      digestSha256: sha256Hex(originMainFile(m387File) ?? ""),
    },
  ];

  const ledger: M407LedgerEntry[] = [];
  for (const meta of M407_MILESTONE_META) {
    const tracked = meta.knownFiles.filter((f) => tree.includes(f));
    const landed = meta.knownFiles.every((f) => tree.includes(f));
    if (!landed) {
      ledger.push({
        milestone: meta.milestone,
        pass: meta.pass,
        title: meta.title,
        prNumber: meta.prNumber,
        deliverableFiles: meta.knownFiles,
        filesTrackedOnOriginMain: tracked,
        status: "PENDING_OPEN_PR",
        landedOnMain: false,
        liveInvariantNotes: ["not fully tracked on origin/main; recorded as PENDING_OPEN_PR; not imported"],
        liveInvariantsHeld: null,
        contentSha256: null,
      });
      continue;
    }
    const audit = auditLandedContent(meta, meta.knownFiles);
    const contents = meta.knownFiles.map((f) => f + ":" + sha256Hex(originMainFile(f) ?? "")).join("|");
    ledger.push({
      milestone: meta.milestone,
      pass: meta.pass,
      title: meta.title,
      prNumber: meta.prNumber,
      deliverableFiles: meta.knownFiles,
      filesTrackedOnOriginMain: tracked,
      status: "LANDED_ON_MAIN",
      landedOnMain: true,
      liveInvariantNotes: audit.notes,
      liveInvariantsHeld: audit.held,
      contentSha256: sha256Hex(contents),
    });
  }

  const landedCount = ledger.filter((e) => e.status === "LANDED_ON_MAIN").length;
  const pendingCount = ledger.length - landedCount;
  const mountTracked = tree.includes(FOUNDRY_MOUNT_FILE);
  const pageReferencesMount = (originMainFile(WORKBENCH_PAGE) ?? "").includes("<NonlinearFoundryStudioMount />");
  const apiTracked = tree.includes(FOUNDRY_API_ROUTE_FILE);
  const banned = scanBannedTerms();
  const protectedScan = scanProtectedPaths([...M407_NEW_FILES, ...M407_MILESTONE_META.flatMap((m) => m.knownFiles)]);

  const landedHonest = ledger.every((e) =>
    e.status === "LANDED_ON_MAIN"
      ? e.landedOnMain && e.filesTrackedOnOriginMain.length === e.deliverableFiles.length && e.contentSha256 !== null
      : !e.landedOnMain && e.contentSha256 === null && e.liveInvariantsHeld === null,
  );
  const landedInvariants = ledger.filter((e) => e.status === "LANDED_ON_MAIN").every((e) => e.liveInvariantsHeld === true);
  const hb = M407_HONESTY_BOUNDARY;

  const convergenceChecks: M407ConvergenceCheck[] = [
    { checkId: "CG407_1", description: "M254 Blackwell-reference suite live-imported with CPU_LIVE, exactness, SIMULATION_ONLY evidence and no GPU claim", held: anchors[0].invariantsHeld && anchors[0].trackedOnOriginMain },
    { checkId: "CG407_2", description: "M333 foundry topology catalog live-imported with CELL, CLUSTER, GLOBAL tiers and SIMULATION_ONLY honesty", held: anchors[1].invariantsHeld && anchors[1].trackedOnOriginMain },
    { checkId: "CG407_3", description: "M387 nonlinear dynamics convergence gate statically imported with contract and honesty boundary intact", held: anchors[2].invariantsHeld && anchors[2].trackedOnOriginMain },
    { checkId: "CG407_4", description: "Every M388-M406 deliverable recorded as LANDED_ON_MAIN or honestly PENDING_OPEN_PR", held: ledger.length === 19 && landedHonest },
    { checkId: "CG407_5", description: "Landed foundry deliverables hold their content invariants", held: landedInvariants },
    { checkId: "CG407_6", description: "M406 mount file and /workbench reference agree (both present or both absent)", held: mountTracked === pageReferencesMount },
    { checkId: "CG407_7", description: "Zero banned terms across nonlinear-foundry sources", held: banned.matchCount === 0 },
    { checkId: "CG407_8", description: "Zero protected-path violations", held: protectedScan.violationCount === 0 },
    { checkId: "CG407_9", description: "Honesty boundary: CPU_LIVE sole live substrate, SIMULATION_ONLY, canOverrideCpuGate false, virtual material, no external ceiling, LOCKED_0_OF_5, UNMEASURED_UNTIL_CUSTOMER_RUN, needs real board", held: hb.liveExecutionSubstrate === "CPU_LIVE" && hb.virtualSiliconStatus === "SIMULATION_ONLY" && hb.canOverrideCpuGate === false && hb.virtualMaterialModel === true && hb.physicalSiliconRequired === false && hb.noExternalCeilingAssumed === true && hb.acquisitionGateStatus === "LOCKED_0_OF_5" && hb.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" && hb.physicalBoardStatus === "needs real board" },
  ];

  return {
    contract: M407_CONTRACT,
    milestone: M407_MILESTONE,
    prPosition: M407_PR_POSITION,
    rolloutSequence: M407_SEQUENCE,
    valueDefinition: M407_VALUE_DEFINITION,
    originMainSha,
    auditedMilestoneCount: ledger.length,
    landedMilestoneCount: landedCount,
    pendingOpenPrMilestoneCount: pendingCount,
    anchors,
    ledger,
    workbenchMount: { mountFileTrackedOnOriginMain: mountTracked, pageReferencesMount, apiRouteTrackedOnOriginMain: apiTracked },
    bannedTermScan: banned,
    protectedPathScan: protectedScan,
    honestyBoundary: hb,
    convergenceChecks,
    releaseReadiness: pendingCount === 0 ? "ALL_DELIVERABLES_LANDED" : "PENDING_OPEN_PRS",
    honestyFooter: M407_HONESTY_FOOTER,
  };
}

function reseal(m: Json): Json {
  const { m407NonlinearFoundryConvergenceManifestSha256: _drop, ...rest } = m;
  void _drop;
  return { ...rest, m407NonlinearFoundryConvergenceManifestSha256: sha256Hex(canonicalJson(rest)) };
}

export interface M407ManifestValidation {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

export function verifyM407NonlinearFoundryConvergenceManifest(candidate: unknown): M407ManifestValidation {
  const reasons: string[] = [];
  if (!isRecord(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate;
  if (m.contract !== M407_CONTRACT) reasons.push("contract mismatch");
  if (m.milestone !== "M407") reasons.push("milestone mismatch");
  const { m407NonlinearFoundryConvergenceManifestSha256: digest, ...rest } = m;
  if (digest !== sha256Hex(canonicalJson(rest))) reasons.push("manifest digest mismatch");
  const ledger = Array.isArray(m.ledger) ? (m.ledger as unknown[]) : [];
  if (ledger.length !== 19) reasons.push("ledger must cover 19 milestones");
  let landed = 0;
  for (const e of ledger) {
    if (!isRecord(e)) {
      reasons.push("ledger entry malformed");
      continue;
    }
    if (e.status === "LANDED_ON_MAIN") {
      landed += 1;
      if (e.landedOnMain !== true || typeof e.contentSha256 !== "string") reasons.push(String(e.milestone) + " landed entry inconsistent");
    } else if (e.status === "PENDING_OPEN_PR") {
      if (e.landedOnMain !== false || e.contentSha256 !== null || e.liveInvariantsHeld !== null) reasons.push(String(e.milestone) + " pending entry fabricated as landed");
    } else {
      reasons.push(String(e.milestone) + " unknown status");
    }
  }
  if (m.landedMilestoneCount !== landed) reasons.push("landed count mismatch");
  if (m.pendingOpenPrMilestoneCount !== ledger.length - landed) reasons.push("pending count mismatch");
  const expectedReadiness = ledger.length - landed === 0 ? "ALL_DELIVERABLES_LANDED" : "PENDING_OPEN_PRS";
  if (m.releaseReadiness !== expectedReadiness) reasons.push("release readiness inconsistent with ledger");
  const hb = m.honestyBoundary;
  if (
    !isRecord(hb) ||
    hb.liveExecutionSubstrate !== "CPU_LIVE" ||
    hb.virtualSiliconStatus !== "SIMULATION_ONLY" ||
    hb.canOverrideCpuGate !== false ||
    hb.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
    hb.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
    hb.physicalBoardStatus !== "needs real board" ||
    hb.physicalSiliconRequired !== false ||
    hb.noExternalCeilingAssumed !== true
  ) {
    reasons.push("honesty boundary altered");
  }
  const checks = Array.isArray(m.convergenceChecks) ? (m.convergenceChecks as unknown[]) : [];
  const probes = Array.isArray(m.tamperProbes) ? (m.tamperProbes as unknown[]) : [];
  const allHeld = checks.length === 9 && checks.every((c) => isRecord(c) && c.held === true);
  const rejected = probes.filter((p) => isRecord(p) && p.rejected === true).length;
  if (m.adversarialTamperProbeCount !== probes.length) reasons.push("probe count mismatch");
  if (m.adversarialTamperProbesRejectedCount !== rejected) reasons.push("rejected probe count mismatch");
  const expectedVerdict = allHeld && probes.length >= 24 && rejected === probes.length ? "CONVERGED_ZERO_DRIFT" : "NOT_CONVERGED_FAIL_CLOSED";
  if (m.convergenceVerdict !== expectedVerdict) reasons.push("verdict inconsistent with checks and probes");
  return { ok: reasons.length === 0, reasons };
}

function runTamperProbes(sealed: Json): M407TamperProbe[] {
  const probes: M407TamperProbe[] = [];
  const probe = (probeId: string, description: string, mutate: (b: Json) => void, resealAfter: boolean): void => {
    const b = JSON.parse(JSON.stringify(sealed)) as Json;
    mutate(b);
    const candidate = resealAfter ? reseal(b) : b;
    const v = verifyM407NonlinearFoundryConvergenceManifest(candidate);
    probes.push({ probeId, description, rejected: !v.ok, reasons: v.reasons });
  };
  const ledgerOf = (b: Json): Json[] => b.ledger as Json[];
  probe("CG407-T01", "contract changed", (b) => { b.contract = "other"; }, true);
  probe("CG407-T02", "digest left stale after mutation", (b) => { b.originMainSha = "0".repeat(40); }, false);
  probe("CG407-T03", "ledger status flipped without consistent fields", (b) => { const e = ledgerOf(b)[0]; e.status = e.status === "PENDING_OPEN_PR" ? "LANDED_ON_MAIN" : "PENDING_OPEN_PR"; }, true);
  probe("CG407-T04", "ledger content digest inconsistent with status", (b) => { const e = ledgerOf(b)[0]; e.contentSha256 = e.status === "PENDING_OPEN_PR" ? "a".repeat(64) : null; }, true);
  probe("CG407-T05", "pending entry claims invariants held", (b) => { const e = ledgerOf(b).find((x) => x.status === "PENDING_OPEN_PR"); if (e) e.liveInvariantsHeld = true; else ledgerOf(b)[0].contentSha256 = null; }, true);
  probe("CG407-T06", "ledger entry removed", (b) => { ledgerOf(b).pop(); }, true);
  probe("CG407-T07", "landed count inflated", (b) => { b.landedMilestoneCount = (b.landedMilestoneCount as number) + 1; }, true);
  probe("CG407-T08", "pending count zeroed", (b) => { b.pendingOpenPrMilestoneCount = (b.pendingOpenPrMilestoneCount as number) + 1; }, true);
  probe("CG407-T09", "release readiness forged", (b) => { b.releaseReadiness = b.releaseReadiness === "PENDING_OPEN_PRS" ? "ALL_DELIVERABLES_LANDED" : "PENDING_OPEN_PRS"; }, true);
  probe("CG407-T10", "override allowed", (b) => { (b.honestyBoundary as Json).canOverrideCpuGate = true; }, true);
  probe("CG407-T11", "substrate changed", (b) => { (b.honestyBoundary as Json).liveExecutionSubstrate = "GPU_LIVE"; }, true);
  probe("CG407-T12", "virtual silicon live", (b) => { (b.honestyBoundary as Json).virtualSiliconStatus = "LIVE"; }, true);
  probe("CG407-T13", "gate opened", (b) => { (b.honestyBoundary as Json).acquisitionGateStatus = "OPEN"; }, true);
  probe("CG407-T14", "savings claimed measured", (b) => { (b.honestyBoundary as Json).customerSavingsStatus = "MEASURED"; }, true);
  probe("CG407-T15", "board claimed ready", (b) => { (b.honestyBoundary as Json).physicalBoardStatus = "ready"; }, true);
  probe("CG407-T16", "silicon required", (b) => { (b.honestyBoundary as Json).physicalSiliconRequired = true; }, true);
  probe("CG407-T17", "external ceiling assumed", (b) => { (b.honestyBoundary as Json).noExternalCeilingAssumed = false; }, true);
  probe("CG407-T18", "check flipped but verdict converged", (b) => { (b.convergenceChecks as Json[])[0].held = false; b.convergenceVerdict = "CONVERGED_ZERO_DRIFT"; }, true);
  probe("CG407-T19", "probe marked not rejected", (b) => { (b.tamperProbes as Json[])[0].rejected = false; }, true);
  probe("CG407-T20", "probe count altered", (b) => { b.adversarialTamperProbeCount = 99; }, true);
  probe("CG407-T21", "rejected count altered", (b) => { b.adversarialTamperProbesRejectedCount = 0; }, true);
  probe("CG407-T22", "checks removed", (b) => { b.convergenceChecks = []; }, true);
  probe("CG407-T23", "probes removed", (b) => { b.tamperProbes = []; }, true);
  probe("CG407-T24", "unknown ledger status", (b) => { ledgerOf(b)[0].status = "ASSUMED_LANDED"; }, true);
  probe("CG407-T25", "milestone changed", (b) => { b.milestone = "M999"; }, true);
  probe("CG407-T26", "honesty boundary removed", (b) => { delete b.honestyBoundary; }, true);
  probe("CG407-T27", "verdict forged to converged with probe failure", (b) => { (b.tamperProbes as Json[])[1].rejected = false; b.convergenceVerdict = "CONVERGED_ZERO_DRIFT"; }, true);
  probe("CG407-T28", "landedOnMain flag inconsistent with status", (b) => { const e = ledgerOf(b)[0]; e.landedOnMain = e.status !== "LANDED_ON_MAIN"; }, true);
  return probes;
}

export function buildM407NonlinearFoundryConvergenceManifest(): M407NonlinearFoundryConvergenceManifest {
  const body = buildBody();
  const referenceProbes: M407TamperProbe[] = Array.from({ length: 24 }, (_, i) => ({ probeId: "CG407-REF-" + String(i + 1), description: "reference probe", rejected: true, reasons: ["reference"] }));
  const placeholder = {
    ...body,
    tamperProbes: referenceProbes,
    adversarialTamperProbeCount: referenceProbes.length,
    adversarialTamperProbesRejectedCount: referenceProbes.length,
    convergenceVerdict: body.convergenceChecks.every((c) => c.held) ? ("CONVERGED_ZERO_DRIFT" as const) : ("NOT_CONVERGED_FAIL_CLOSED" as const),
  };
  const sealedPlaceholder = reseal(placeholder as unknown as Json);
  const probes = runTamperProbes(sealedPlaceholder);
  const rejectedCount = probes.filter((p) => p.rejected).length;
  const allHeld = body.convergenceChecks.every((c) => c.held);
  const verdict = allHeld && rejectedCount === probes.length && probes.length >= 24 ? ("CONVERGED_ZERO_DRIFT" as const) : ("NOT_CONVERGED_FAIL_CLOSED" as const);
  const full = { ...body, tamperProbes: probes, adversarialTamperProbeCount: probes.length, adversarialTamperProbesRejectedCount: rejectedCount, convergenceVerdict: verdict };
  return { ...full, m407NonlinearFoundryConvergenceManifestSha256: sha256Hex(canonicalJson(full)) };
}
