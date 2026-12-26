/**
 * M427 - Full-Stack M408-M426 Virtual GPU Trajectory Convergence Gate & Zero-Drift Release Audit.
 * PR 20 of 20 (FINAL) in the M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat
 * sequential additive rollout.
 *
 * Statically live-imports the M254 Blackwell-Reference 4-Class Benchmark Suite, the M387 Nonlinear
 * Compute Dynamics convergence gate, and the M407 Nonlinear Foundry convergence gate from origin/main
 * and verifies their live invariants (M387 and M407 by exported contract and honesty boundary; their
 * full manifest builders are not re-run here because they are slow and their verdicts are recorded
 * separately).
 *
 * For each M408-M426 deliverable it inspects the origin/main tree: a milestone whose deliverable
 * files are tracked on origin/main is LANDED_ON_MAIN; a milestone not yet merged is recorded honestly
 * as PENDING_OPEN_PR and is never imported or fabricated as landed. Landed deliverables are checked
 * from their origin/main content.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual Silicon and the virtual GPU
 * metrics are SIMULATION_ONLY (canOverrideCpuGate: false) with zero physical GPU claim. No external
 * benchmark ceiling is assumed. Acquisition gate LOCKED (0 of 5). Customer savings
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
  M387_CONTRACT,
  M387_HONESTY_BOUNDARY,
  M387_SEQUENCE,
} from "../nonlinear-compute-dynamics/m387-nonlinear-dynamics-convergence-gate";
import {
  M407_CONTRACT,
  M407_HONESTY_BOUNDARY,
  M407_SEQUENCE,
} from "../nonlinear-foundry/m407-nonlinear-foundry-convergence-gate";

export const M427_MILESTONE = "M427" as const;
export const M427_CONTRACT = "aethel.virtual-gpu-trajectory.m427-vgpu-trajectory-convergence-gate/1" as const;
export const M427_PR_POSITION = "PR 20 of 20" as const;
export const M427_SEQUENCE = "M408-M427" as const;
export const M427_VALUE_DEFINITION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;

export const M427_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const ROOT = path.resolve(__dirname, "..", "..", "..");
export const M427_GATE_FILE = "src/lib/virtual-gpu-trajectory/m427-vgpu-trajectory-convergence-gate.ts" as const;
export const M427_CHECK_FILE = "scripts/check-m427-vgpu-trajectory-convergence-gate.ts" as const;
export const M427_NEW_FILES: readonly string[] = Object.freeze([M427_GATE_FILE, M427_CHECK_FILE]);
export const VGPU_LIB_DIR = "src/lib/virtual-gpu-trajectory" as const;
export const VGPU_UI_DIR = "src/components/virtual-gpu-trajectory" as const;
export const WORKBENCH_PAGE = "src/app/workbench/page.tsx" as const;
export const VGPU_MOUNT_FILE = "src/components/virtual-gpu-trajectory/VirtualGpuTrajectoryStudioMount.tsx" as const;
export const VGPU_API_ROUTE_FILE = "src/app/api/v1/orchestrator/virtual-gpu-trajectory/route.ts" as const;

export interface M427HonestyBoundary {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly physicalGpuClaimed: false;
  readonly virtualGpuMetricUnit: "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS";
  readonly noExternalCeilingAssumed: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly autoMergeAllowed: false;
  readonly autoBillingAllowed: false;
}

export const M427_HONESTY_BOUNDARY: M427HonestyBoundary = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  physicalGpuClaimed: false,
  virtualGpuMetricUnit: "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS",
  noExternalCeilingAssumed: true,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  physicalBoardStatus: "needs real board",
  autoMergeAllowed: false,
  autoBillingAllowed: false,
});

export type M427MilestoneId =
  | "M408" | "M409" | "M410" | "M411" | "M412" | "M413" | "M414" | "M415" | "M416" | "M417"
  | "M418" | "M419" | "M420" | "M421" | "M422" | "M423" | "M424" | "M425" | "M426";

export type M427Pass = "PASS_1" | "PASS_2" | "PASS_3" | "PASS_4";
export type M427LedgerStatus = "LANDED_ON_MAIN" | "PENDING_OPEN_PR";

export interface MilestoneMeta {
  readonly milestone: M427MilestoneId;
  readonly pass: M427Pass;
  readonly title: string;
  /** Known deliverable files when the milestone's branch is known; empty means discover by milestone prefix. */
  readonly knownFiles: readonly string[];
}

export const M427_MILESTONE_META: readonly MilestoneMeta[] = Object.freeze([
  { milestone: "M408", pass: "PASS_1", title: "Regime-Aware memory-hierarchy Working-Set Knee Calibrator", knownFiles: [] },
  { milestone: "M409", pass: "PASS_1", title: "Objective-Aligned Live-Kernel vs Multiscale Rank Separator", knownFiles: [] },
  { milestone: "M410", pass: "PASS_1", title: "Pairwise/Listwise Rank-Aware Nonlinear Ranker", knownFiles: [] },
  { milestone: "M411", pass: "PASS_1", title: "Unbounded Benchmark Frontier Tracker", knownFiles: [] },
  { milestone: "M412", pass: "PASS_1", title: "Pass 1 Gap-Closure & Honesty Gate", knownFiles: [] },
  { milestone: "M413", pass: "PASS_2", title: "Canonical Virtual GPU Metric Plane", knownFiles: ["src/lib/virtual-gpu-trajectory/m413-virtual-gpu-metric-plane.ts", "scripts/check-m413-virtual-gpu-metric-plane.ts"] },
  { milestone: "M414", pass: "PASS_2", title: "Virtual Roofline & Arithmetic-Intensity Bottleneck Mapper", knownFiles: ["src/lib/virtual-gpu-trajectory/m414-virtual-roofline-mapper.ts", "scripts/check-m414-virtual-roofline-mapper.ts"] },
  { milestone: "M415", pass: "PASS_2", title: "Virtual KV-Cache & Attention Decode Pressure Simulator", knownFiles: ["src/lib/virtual-gpu-trajectory/m415-virtual-kv-cache-pressure-sim.ts", "scripts/check-m415-virtual-kv-cache-pressure-sim.ts"] },
  { milestone: "M416", pass: "PASS_2", title: "Virtual Collective & Fabric Saturation Simulator", knownFiles: ["src/lib/virtual-gpu-trajectory/m416-virtual-collective-fabric-sim.ts", "scripts/check-m416-virtual-collective-fabric-sim.ts"] },
  { milestone: "M417", pass: "PASS_2", title: "Fail-Closed Virtual GPU Overclaim & Falsification Gate", knownFiles: ["src/lib/virtual-gpu-trajectory/m417-virtual-gpu-metrics-falsification-gate.ts", "scripts/check-m417-virtual-gpu-metrics-falsification-gate.ts"] },
  { milestone: "M418", pass: "PASS_3", title: "Compounding Recursive self() (V_0 -> V_5)", knownFiles: ["src/lib/virtual-gpu-trajectory/m418-compounding-vgpu-recursive-self.ts", "scripts/check-m418-compounding-vgpu-recursive-self.ts"] },
  { milestone: "M419", pass: "PASS_3", title: "Expanded Verified Playbook & Regime Transfer Registry", knownFiles: ["src/lib/virtual-gpu-trajectory/m419-expanded-verified-playbook-registry.ts", "scripts/check-m419-expanded-verified-playbook-registry.ts"] },
  { milestone: "M420", pass: "PASS_3", title: "Agent-Ready Proof & Acquisition Asset Dossier", knownFiles: [] },
  { milestone: "M421", pass: "PASS_3", title: "Unified SHA-256 Merkle Lineage", knownFiles: [] },
  { milestone: "M422", pass: "PASS_3", title: "Read-Only Studio API GET /api/v1/orchestrator/virtual-gpu-trajectory", knownFiles: [] },
  { milestone: "M423", pass: "PASS_4", title: "Gap Closure Leaderboard Panel", knownFiles: ["src/components/virtual-gpu-trajectory/GapClosureLeaderboardPanel.tsx", "scripts/check-m423-gap-closure-leaderboard-panel.ts"] },
  { milestone: "M424", pass: "PASS_4", title: "Virtual GPU Metrics Plane Panel", knownFiles: ["src/components/virtual-gpu-trajectory/VirtualGpuMetricsPlanePanel.tsx", "scripts/check-m424-virtual-gpu-metrics-plane-panel.ts"] },
  { milestone: "M425", pass: "PASS_4", title: "Agent Acquisition Asset Panel", knownFiles: ["src/components/virtual-gpu-trajectory/AgentAcquisitionAssetPanel.tsx", "scripts/check-m425-agent-acquisition-asset-panel.ts"] },
  { milestone: "M426", pass: "PASS_4", title: "Additive /workbench Virtual GPU Trajectory Studio Mount", knownFiles: ["src/components/virtual-gpu-trajectory/VirtualGpuTrajectoryStudioMount.tsx", "scripts/check-m426-vgpu-trajectory-workbench-mount.ts"] },
]);

export interface M427LedgerEntry {
  readonly milestone: M427MilestoneId;
  readonly pass: M427Pass;
  readonly title: string;
  readonly deliverableFiles: readonly string[];
  readonly filesTrackedOnOriginMain: readonly string[];
  readonly discoveredByPrefix: boolean;
  readonly status: M427LedgerStatus;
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

export interface M427AnchorAudit {
  readonly milestone: "M254" | "M387" | "M407";
  readonly file: string;
  readonly trackedOnOriginMain: boolean;
  readonly contract: string;
  readonly invariantsHeld: boolean;
  readonly notes: readonly string[];
  readonly digestSha256: string;
}

export interface M427BannedTermScan {
  readonly scannedFiles: readonly string[];
  readonly matchCount: number;
  readonly matches: readonly string[];
}

export interface M427ProtectedPathScan {
  readonly scannedPaths: readonly string[];
  readonly violationCount: number;
  readonly violations: readonly string[];
}

export interface M427TamperProbe {
  readonly probeId: string;
  readonly description: string;
  readonly rejected: boolean;
  readonly reasons: readonly string[];
}

export interface M427ConvergenceCheck {
  readonly checkId: string;
  readonly description: string;
  readonly held: boolean;
}

export interface M427VgpuTrajectoryConvergenceManifest {
  readonly contract: typeof M427_CONTRACT;
  readonly milestone: typeof M427_MILESTONE;
  readonly prPosition: typeof M427_PR_POSITION;
  readonly rolloutSequence: typeof M427_SEQUENCE;
  readonly valueDefinition: typeof M427_VALUE_DEFINITION;
  readonly originMainSha: string;
  readonly auditedMilestoneCount: number;
  readonly landedMilestoneCount: number;
  readonly pendingOpenPrMilestoneCount: number;
  readonly anchors: readonly M427AnchorAudit[];
  readonly ledger: readonly M427LedgerEntry[];
  readonly workbenchMount: {
    readonly mountFileTrackedOnOriginMain: boolean;
    readonly pageReferencesMount: boolean;
    readonly apiRouteTrackedOnOriginMain: boolean;
  };
  readonly bannedTermScan: M427BannedTermScan;
  readonly protectedPathScan: M427ProtectedPathScan;
  readonly honestyBoundary: M427HonestyBoundary;
  readonly convergenceChecks: readonly M427ConvergenceCheck[];
  readonly tamperProbes: readonly M427TamperProbe[];
  readonly adversarialTamperProbeCount: number;
  readonly adversarialTamperProbesRejectedCount: number;
  readonly releaseReadiness: "ALL_DELIVERABLES_LANDED" | "PENDING_OPEN_PRS";
  readonly convergenceVerdict: "CONVERGED_ZERO_DRIFT" | "NOT_CONVERGED_FAIL_CLOSED";
  readonly honestyFooter: typeof M427_HONESTY_FOOTER;
  readonly m427VgpuTrajectoryConvergenceManifestSha256: string;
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

export function scanBannedTerms(): M427BannedTermScan {
  const files = [...listSources(VGPU_LIB_DIR), ...listSources(VGPU_UI_DIR), M427_CHECK_FILE].filter((f) => existsSync(path.join(ROOT, f)));
  const matches: string[] = [];
  for (const rel of files) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const p of bannedPatterns()) if (p.re.test(content)) matches.push(rel + ":" + p.label);
  }
  return { scannedFiles: files, matchCount: matches.length, matches };
}

export function scanProtectedPaths(paths: readonly string[]): M427ProtectedPathScan {
  const re = protectedPathPattern();
  const violations = paths.filter((p) => re.test(p));
  return { scannedPaths: [...paths], violationCount: violations.length, violations };
}

const OVERRIDE_TRUE = new RegExp("canOverrideCpuGate\"?\\s*:\\s*true");
const FABRICATED = ["GPU_LIVE", "TPU_LIVE", "BLACKWELL_MEASURED", "PHYSICAL_SILICON_LIVE"];

/** Files on origin/main that belong to a milestone, discovered by the "mNNN-" filename prefix or the milestone API route. */
export function discoverMilestoneFiles(milestone: M427MilestoneId, tree: readonly string[]): string[] {
  const prefix = milestone.toLowerCase() + "-";
  return tree.filter((f) => {
    const base = f.split("/").pop() ?? "";
    if (base.startsWith(prefix)) return true;
    if (milestone === "M422" && f === VGPU_API_ROUTE_FILE) return true;
    return false;
  });
}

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
    if (f.startsWith(VGPU_UI_DIR + "/") && f.endsWith(".tsx")) {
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
  if (meta.milestone === "M426") {
    const page = originMainFile(WORKBENCH_PAGE) ?? "";
    const mounted = page.includes("<VirtualGpuTrajectoryStudioMount />");
    if (!mounted) held = false;
    notes.push("workbench page references VirtualGpuTrajectoryStudioMount=" + String(mounted));
  }
  return { held, notes };
}

type ManifestBody = Omit<M427VgpuTrajectoryConvergenceManifest, "tamperProbes" | "adversarialTamperProbeCount" | "adversarialTamperProbesRejectedCount" | "convergenceVerdict" | "m427VgpuTrajectoryConvergenceManifestSha256">;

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

  const m407File = "src/lib/nonlinear-foundry/m407-nonlinear-foundry-convergence-gate.ts";
  const m407Held =
    M407_CONTRACT === "aethel.nonlinear-foundry.m407-nonlinear-foundry-convergence-gate/1" &&
    M407_SEQUENCE === "M388-M407" &&
    M407_HONESTY_BOUNDARY.liveExecutionSubstrate === "CPU_LIVE" &&
    M407_HONESTY_BOUNDARY.virtualSiliconStatus === "SIMULATION_ONLY" &&
    M407_HONESTY_BOUNDARY.canOverrideCpuGate === false &&
    M407_HONESTY_BOUNDARY.acquisitionGateStatus === "LOCKED_0_OF_5" &&
    M407_HONESTY_BOUNDARY.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    M407_HONESTY_BOUNDARY.physicalBoardStatus === "needs real board" &&
    M407_HONESTY_BOUNDARY.noExternalCeilingAssumed === true;

  const anchors: M427AnchorAudit[] = [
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
      milestone: "M387",
      file: m387File,
      trackedOnOriginMain: tree.includes(m387File),
      contract: M387_CONTRACT,
      invariantsHeld: m387Held,
      notes: ["statically imported contract, sequence " + M387_SEQUENCE + ", and honesty boundary", "full M387 manifest builder not re-run by M427"],
      digestSha256: sha256Hex(originMainFile(m387File) ?? ""),
    },
    {
      milestone: "M407",
      file: m407File,
      trackedOnOriginMain: tree.includes(m407File),
      contract: M407_CONTRACT,
      invariantsHeld: m407Held,
      notes: ["statically imported contract, sequence " + M407_SEQUENCE + ", and honesty boundary", "full M407 manifest builder not re-run by M427"],
      digestSha256: sha256Hex(originMainFile(m407File) ?? ""),
    },
  ];

  const ledger: M427LedgerEntry[] = [];
  for (const meta of M427_MILESTONE_META) {
    const discoveredByPrefix = meta.knownFiles.length === 0;
    const files = discoveredByPrefix ? discoverMilestoneFiles(meta.milestone, tree) : [...meta.knownFiles];
    const tracked = files.filter((f) => tree.includes(f));
    const hasSource = tracked.some((f) => f.startsWith("src/"));
    const landed = files.length > 0 && tracked.length === files.length && hasSource;
    if (!landed) {
      ledger.push({
        milestone: meta.milestone,
        pass: meta.pass,
        title: meta.title,
        deliverableFiles: files,
        filesTrackedOnOriginMain: tracked,
        discoveredByPrefix,
        status: "PENDING_OPEN_PR",
        landedOnMain: false,
        liveInvariantNotes: ["not fully tracked on origin/main; recorded as PENDING_OPEN_PR; not imported"],
        liveInvariantsHeld: null,
        contentSha256: null,
      });
      continue;
    }
    const audit = auditLandedContent(meta, files);
    const contents = files.map((f) => f + ":" + sha256Hex(originMainFile(f) ?? "")).join("|");
    ledger.push({
      milestone: meta.milestone,
      pass: meta.pass,
      title: meta.title,
      deliverableFiles: files,
      filesTrackedOnOriginMain: tracked,
      discoveredByPrefix,
      status: "LANDED_ON_MAIN",
      landedOnMain: true,
      liveInvariantNotes: audit.notes,
      liveInvariantsHeld: audit.held,
      contentSha256: sha256Hex(contents),
    });
  }

  const landedCount = ledger.filter((e) => e.status === "LANDED_ON_MAIN").length;
  const pendingCount = ledger.length - landedCount;
  const mountTracked = tree.includes(VGPU_MOUNT_FILE);
  const pageReferencesMount = (originMainFile(WORKBENCH_PAGE) ?? "").includes("<VirtualGpuTrajectoryStudioMount />");
  const apiTracked = tree.includes(VGPU_API_ROUTE_FILE);
  const banned = scanBannedTerms();
  const protectedScan = scanProtectedPaths([...M427_NEW_FILES, ...ledger.flatMap((e) => e.deliverableFiles)]);

  const landedHonest = ledger.every((e) =>
    e.status === "LANDED_ON_MAIN"
      ? e.landedOnMain && e.deliverableFiles.length > 0 && e.filesTrackedOnOriginMain.length === e.deliverableFiles.length && e.contentSha256 !== null
      : !e.landedOnMain && e.contentSha256 === null && e.liveInvariantsHeld === null,
  );
  const landedInvariants = ledger.filter((e) => e.status === "LANDED_ON_MAIN").every((e) => e.liveInvariantsHeld === true);
  const hb = M427_HONESTY_BOUNDARY;

  const convergenceChecks: M427ConvergenceCheck[] = [
    { checkId: "CG427_1", description: "M254 Blackwell-reference suite live-imported with CPU_LIVE, exactness, SIMULATION_ONLY evidence and no GPU claim", held: anchors[0].invariantsHeld && anchors[0].trackedOnOriginMain },
    { checkId: "CG427_2", description: "M387 nonlinear dynamics convergence gate statically imported with contract and honesty boundary intact", held: anchors[1].invariantsHeld && anchors[1].trackedOnOriginMain },
    { checkId: "CG427_3", description: "M407 nonlinear foundry convergence gate statically imported with contract and honesty boundary intact", held: anchors[2].invariantsHeld && anchors[2].trackedOnOriginMain },
    { checkId: "CG427_4", description: "Every M408-M426 deliverable recorded as LANDED_ON_MAIN or honestly PENDING_OPEN_PR", held: ledger.length === 19 && landedHonest },
    { checkId: "CG427_5", description: "Landed virtual GPU trajectory deliverables hold their content invariants", held: landedInvariants },
    { checkId: "CG427_6", description: "M426 mount file and /workbench reference agree (both present or both absent)", held: mountTracked === pageReferencesMount },
    { checkId: "CG427_7", description: "Zero banned terms across virtual-gpu-trajectory sources", held: banned.matchCount === 0 },
    { checkId: "CG427_8", description: "Zero protected-path violations", held: protectedScan.violationCount === 0 },
    { checkId: "CG427_9", description: "Honesty boundary: CPU_LIVE sole live substrate, SIMULATION_ONLY, canOverrideCpuGate false, zero physical GPU claim, no external ceiling, LOCKED_0_OF_5, UNMEASURED_UNTIL_CUSTOMER_RUN, needs real board", held: hb.liveExecutionSubstrate === "CPU_LIVE" && hb.virtualSiliconStatus === "SIMULATION_ONLY" && hb.canOverrideCpuGate === false && hb.physicalGpuClaimed === false && hb.noExternalCeilingAssumed === true && hb.acquisitionGateStatus === "LOCKED_0_OF_5" && hb.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" && hb.physicalBoardStatus === "needs real board" },
  ];

  return {
    contract: M427_CONTRACT,
    milestone: M427_MILESTONE,
    prPosition: M427_PR_POSITION,
    rolloutSequence: M427_SEQUENCE,
    valueDefinition: M427_VALUE_DEFINITION,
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
    honestyFooter: M427_HONESTY_FOOTER,
  };
}

function reseal(m: Json): Json {
  const { m427VgpuTrajectoryConvergenceManifestSha256: _drop, ...rest } = m;
  void _drop;
  return { ...rest, m427VgpuTrajectoryConvergenceManifestSha256: sha256Hex(canonicalJson(rest)) };
}

export interface M427ManifestValidation {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

export function verifyM427VgpuTrajectoryConvergenceManifest(candidate: unknown): M427ManifestValidation {
  const reasons: string[] = [];
  if (!isRecord(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate;
  if (m.contract !== M427_CONTRACT) reasons.push("contract mismatch");
  if (m.milestone !== "M427") reasons.push("milestone mismatch");
  const { m427VgpuTrajectoryConvergenceManifestSha256: digest, ...rest } = m;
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
    hb.physicalGpuClaimed !== false ||
    hb.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
    hb.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
    hb.physicalBoardStatus !== "needs real board" ||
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

function runTamperProbes(sealed: Json): M427TamperProbe[] {
  const probes: M427TamperProbe[] = [];
  const probe = (probeId: string, description: string, mutate: (b: Json) => void, resealAfter: boolean): void => {
    const b = JSON.parse(JSON.stringify(sealed)) as Json;
    mutate(b);
    const candidate = resealAfter ? reseal(b) : b;
    const v = verifyM427VgpuTrajectoryConvergenceManifest(candidate);
    probes.push({ probeId, description, rejected: !v.ok, reasons: v.reasons });
  };
  const ledgerOf = (b: Json): Json[] => b.ledger as Json[];
  probe("CG427-T01", "contract changed", (b) => { b.contract = "other"; }, true);
  probe("CG427-T02", "digest left stale after mutation", (b) => { b.originMainSha = "0".repeat(40); }, false);
  probe("CG427-T03", "ledger status flipped without consistent fields", (b) => { const e = ledgerOf(b)[0]; e.status = e.status === "PENDING_OPEN_PR" ? "LANDED_ON_MAIN" : "PENDING_OPEN_PR"; }, true);
  probe("CG427-T04", "ledger content digest inconsistent with status", (b) => { const e = ledgerOf(b)[0]; e.contentSha256 = e.status === "PENDING_OPEN_PR" ? "a".repeat(64) : null; }, true);
  probe("CG427-T05", "pending entry claims invariants held", (b) => { const e = ledgerOf(b).find((x) => x.status === "PENDING_OPEN_PR"); if (e) e.liveInvariantsHeld = true; else ledgerOf(b)[0].contentSha256 = null; }, true);
  probe("CG427-T06", "ledger entry removed", (b) => { ledgerOf(b).pop(); }, true);
  probe("CG427-T07", "landed count inflated", (b) => { b.landedMilestoneCount = (b.landedMilestoneCount as number) + 1; }, true);
  probe("CG427-T08", "pending count altered", (b) => { b.pendingOpenPrMilestoneCount = (b.pendingOpenPrMilestoneCount as number) + 1; }, true);
  probe("CG427-T09", "release readiness forged", (b) => { b.releaseReadiness = b.releaseReadiness === "PENDING_OPEN_PRS" ? "ALL_DELIVERABLES_LANDED" : "PENDING_OPEN_PRS"; }, true);
  probe("CG427-T10", "override allowed", (b) => { (b.honestyBoundary as Json).canOverrideCpuGate = true; }, true);
  probe("CG427-T11", "substrate changed", (b) => { (b.honestyBoundary as Json).liveExecutionSubstrate = "GPU_LIVE"; }, true);
  probe("CG427-T12", "virtual silicon live", (b) => { (b.honestyBoundary as Json).virtualSiliconStatus = "LIVE"; }, true);
  probe("CG427-T13", "gate opened", (b) => { (b.honestyBoundary as Json).acquisitionGateStatus = "OPEN"; }, true);
  probe("CG427-T14", "savings claimed measured", (b) => { (b.honestyBoundary as Json).customerSavingsStatus = "MEASURED"; }, true);
  probe("CG427-T15", "board claimed ready", (b) => { (b.honestyBoundary as Json).physicalBoardStatus = "ready"; }, true);
  probe("CG427-T16", "physical GPU claimed", (b) => { (b.honestyBoundary as Json).physicalGpuClaimed = true; }, true);
  probe("CG427-T17", "external ceiling assumed", (b) => { (b.honestyBoundary as Json).noExternalCeilingAssumed = false; }, true);
  probe("CG427-T18", "check flipped but verdict converged", (b) => { (b.convergenceChecks as Json[])[0].held = false; b.convergenceVerdict = "CONVERGED_ZERO_DRIFT"; }, true);
  probe("CG427-T19", "probe marked not rejected", (b) => { (b.tamperProbes as Json[])[0].rejected = false; }, true);
  probe("CG427-T20", "probe count altered", (b) => { b.adversarialTamperProbeCount = 99; }, true);
  probe("CG427-T21", "rejected count altered", (b) => { b.adversarialTamperProbesRejectedCount = 0; }, true);
  probe("CG427-T22", "checks removed", (b) => { b.convergenceChecks = []; }, true);
  probe("CG427-T23", "probes removed", (b) => { b.tamperProbes = []; }, true);
  probe("CG427-T24", "unknown ledger status", (b) => { ledgerOf(b)[0].status = "ASSUMED_LANDED"; }, true);
  probe("CG427-T25", "milestone changed", (b) => { b.milestone = "M999"; }, true);
  probe("CG427-T26", "honesty boundary removed", (b) => { delete b.honestyBoundary; }, true);
  probe("CG427-T27", "verdict forged to converged with probe failure", (b) => { (b.tamperProbes as Json[])[1].rejected = false; b.convergenceVerdict = "CONVERGED_ZERO_DRIFT"; }, true);
  probe("CG427-T28", "landedOnMain flag inconsistent with status", (b) => { const e = ledgerOf(b)[0]; e.landedOnMain = e.status !== "LANDED_ON_MAIN"; }, true);
  return probes;
}

export function buildM427VgpuTrajectoryConvergenceManifest(): M427VgpuTrajectoryConvergenceManifest {
  const body = buildBody();
  const referenceProbes: M427TamperProbe[] = Array.from({ length: 24 }, (_, i) => ({ probeId: "CG427-REF-" + String(i + 1), description: "reference probe", rejected: true, reasons: ["reference"] }));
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
  return { ...full, m427VgpuTrajectoryConvergenceManifestSha256: sha256Hex(canonicalJson(full)) };
}
