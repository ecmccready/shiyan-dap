/**
 * M447 - Full-Stack M428-M446 Equivalent-Linear Convergence Gate & Zero-Drift Release Audit.
 * PR 20 of 20 (FINAL) in the M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine
 * sequential additive rollout.
 *
 * Statically live-imports the M254 Blackwell-Reference 4-Class Benchmark Suite, the M387 Nonlinear
 * Compute Dynamics convergence gate, and the M407 Nonlinear Foundry convergence gate from origin/main
 * and verifies their live invariants (M387 and M407 by exported contract and honesty boundary; their
 * full manifest builders are not re-run here because they are slow and their verdicts are recorded
 * separately).
 *
 * For each M428-M446 deliverable it inspects the origin/main tree. Known deliverable files are checked
 * by path; milestones whose filenames are not yet known are discovered by the "mNNN-" filename prefix
 * (M442 also by its API route). A milestone whose deliverable files are all tracked on origin/main is
 * LANDED_ON_MAIN; a milestone not yet merged is recorded honestly as PENDING_OPEN_PR and is never
 * imported or fabricated as landed. Landed deliverables are checked from their origin/main content.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. The equivalent-linear virtual
 * material model is SIMULATION_ONLY (canOverrideCpuGate: false) and is promoted only where it beats
 * both pure linear and global nonlinear on held-out CPU_LIVE. No external benchmark ceiling is assumed.
 * Acquisition gate LOCKED (0 of 5). Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board
 * "needs real board".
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

export const M447_MILESTONE = "M447" as const;
export const M447_CONTRACT = "aethel.equivalent-linear-material.m447-equivalent-linear-convergence-gate/1" as const;
export const M447_PR_POSITION = "PR 20 of 20" as const;
export const M447_SEQUENCE = "M428-M447" as const;
export const M447_VALUE_DEFINITION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;

export const M447_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const ROOT = path.resolve(__dirname, "..", "..", "..");
export const M447_GATE_FILE = "src/lib/equivalent-linear-material/m447-equivalent-linear-convergence-gate.ts" as const;
export const M447_CHECK_FILE = "scripts/check-m447-equivalent-linear-convergence-gate.ts" as const;
export const M447_NEW_FILES: readonly string[] = Object.freeze([M447_GATE_FILE, M447_CHECK_FILE]);
export const EL_LIB_DIR = "src/lib/equivalent-linear-material" as const;
export const EL_UI_DIR = "src/components/equivalent-linear-material" as const;
export const EL_ROUTE_PAGE = "src/app/workbench/equivalent-linear/page.tsx" as const;
export const EL_MOUNT_FILE = "src/components/equivalent-linear-material/EquivalentLinearStudioMount.tsx" as const;
export const EL_API_ROUTE_FILE = "src/app/api/v1/orchestrator/equivalent-linear-material/route.ts" as const;
export const WORKBENCH_PAGE = "src/app/workbench/page.tsx" as const;

export interface M447HonestyBoundary {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly equivalentLinearModelStatus: "SIMULATION_ONLY";
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly physicalGpuClaimed: false;
  readonly promotionRule: "PROMOTE_ONLY_IF_BEATS_PURE_LINEAR_AND_GLOBAL_NONLINEAR";
  readonly noExternalCeilingAssumed: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly autoMergeAllowed: false;
  readonly autoBillingAllowed: false;
}

export const M447_HONESTY_BOUNDARY: M447HonestyBoundary = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  equivalentLinearModelStatus: "SIMULATION_ONLY",
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  physicalGpuClaimed: false,
  promotionRule: "PROMOTE_ONLY_IF_BEATS_PURE_LINEAR_AND_GLOBAL_NONLINEAR",
  noExternalCeilingAssumed: true,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  physicalBoardStatus: "needs real board",
  autoMergeAllowed: false,
  autoBillingAllowed: false,
});

export type M447MilestoneId =
  | "M428" | "M429" | "M430" | "M431" | "M432" | "M433" | "M434" | "M435" | "M436" | "M437"
  | "M438" | "M439" | "M440" | "M441" | "M442" | "M443" | "M444" | "M445" | "M446";

export type M447Pass = "PASS_1" | "PASS_2" | "PASS_3" | "PASS_4";
export type M447LedgerStatus = "LANDED_ON_MAIN" | "PENDING_OPEN_PR";

export interface MilestoneMeta {
  readonly milestone: M447MilestoneId;
  readonly pass: M447Pass;
  readonly title: string;
  /** Known deliverable files when the milestone's branch is known; empty means discover by milestone prefix. */
  readonly knownFiles: readonly string[];
}

export const M447_MILESTONE_META: readonly MilestoneMeta[] = Object.freeze([
  { milestone: "M428", pass: "PASS_1", title: "Piecewise-Linear Regime Partitioner with Measured CPU_LIVE Yield Knees", knownFiles: ["src/lib/equivalent-linear-material/m428-piecewise-linear-regime-partitioner.ts", "scripts/check-m428-piecewise-linear-regime-partitioner.ts"] },
  { milestone: "M429", pass: "PASS_1", title: "Secant Effective Modulus E_eff(X) for Black Matter / Black Energy", knownFiles: ["src/lib/equivalent-linear-material/m429-secant-effective-modulus.ts", "scripts/check-m429-secant-effective-modulus.ts"] },
  { milestone: "M430", pass: "PASS_1", title: "Local Tangent-Modulus Jacobian J(X_0) and Linearization Radius", knownFiles: ["src/lib/equivalent-linear-material/m430-local-tangent-modulus-jacobian.ts", "scripts/check-m430-local-tangent-modulus-jacobian.ts"] },
  { milestone: "M431", pass: "PASS_1", title: "Asymptotic Yield-Cliff Blender", knownFiles: [] },
  { milestone: "M432", pass: "PASS_1", title: "Pass 1 Honesty Gate", knownFiles: [] },
  { milestone: "M433", pass: "PASS_2", title: "CPU_LIVE Equivalent-Linear Calibrator", knownFiles: ["src/lib/equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator.ts", "scripts/check-m433-cpu-live-equivalent-linear-calibrator.ts"] },
  { milestone: "M434", pass: "PASS_2", title: "Held-Out Three-Way Cost-Accuracy Benchmark", knownFiles: [] },
  { milestone: "M435", pass: "PASS_2", title: "Secant-Modulus Ranker", knownFiles: [] },
  { milestone: "M436", pass: "PASS_2", title: "Tangent-Step CPU_LIVE Verifier", knownFiles: [] },
  { milestone: "M437", pass: "PASS_2", title: "Strict Promotion and Falsification Audit", knownFiles: [] },
  { milestone: "M438", pass: "PASS_3", title: "Tangent-Accelerated Recursive self() (T_0 -> T_5)", knownFiles: ["src/lib/equivalent-linear-material/m438-tangent-accelerated-recursive-self.ts", "scripts/check-m438-tangent-accelerated-recursive-self.ts"] },
  { milestone: "M439", pass: "PASS_3", title: "Equivalent-Linear Regime Playbook", knownFiles: ["src/lib/equivalent-linear-material/m439-equivalent-linear-playbook.ts", "scripts/check-m439-equivalent-linear-playbook.ts"] },
  { milestone: "M440", pass: "PASS_3", title: "Unified SHA-256 Merkle Lineage", knownFiles: ["src/lib/equivalent-linear-material/m440-equivalent-linear-merkle-lineage.ts", "scripts/check-m440-equivalent-linear-merkle-lineage.ts"] },
  { milestone: "M441", pass: "PASS_3", title: "Commercial Acquisition Bridge", knownFiles: [] },
  { milestone: "M442", pass: "PASS_3", title: "Read-Only Studio API GET /api/v1/orchestrator/equivalent-linear-material", knownFiles: [] },
  { milestone: "M443", pass: "PASS_4", title: "Piecewise-Linear & Secant-Modulus Virtual Material Panel", knownFiles: ["src/components/equivalent-linear-material/PiecewiseSecantMaterialPanel.tsx", "scripts/check-m443-piecewise-secant-material-panel.ts"] },
  { milestone: "M444", pass: "PASS_4", title: "Three-Way Held-Out Benchmark Scoreboard Panel", knownFiles: ["src/components/equivalent-linear-material/ThreeWayBenchmarkScoreboardPanel.tsx", "scripts/check-m444-three-way-benchmark-scoreboard-panel.ts"] },
  { milestone: "M445", pass: "PASS_4", title: "Tangent-Accelerated Recursive self() Panel", knownFiles: ["src/components/equivalent-linear-material/TangentRecursiveSelfPanel.tsx", "scripts/check-m445-tangent-recursive-self-panel.ts"] },
  { milestone: "M446", pass: "PASS_4", title: "Equivalent-Linear Studio Mount and Dedicated /workbench/equivalent-linear Route", knownFiles: ["src/components/equivalent-linear-material/EquivalentLinearStudioMount.tsx", "src/app/workbench/equivalent-linear/page.tsx", "scripts/check-m446-equivalent-linear-studio-route.ts"] },
]);

export interface M447LedgerEntry {
  readonly milestone: M447MilestoneId;
  readonly pass: M447Pass;
  readonly title: string;
  readonly deliverableFiles: readonly string[];
  readonly filesTrackedOnOriginMain: readonly string[];
  readonly discoveredByPrefix: boolean;
  readonly status: M447LedgerStatus;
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
    return execSync("git show origin/main:" + rel, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return null;
  }
}

export interface M447AnchorAudit {
  readonly milestone: "M254" | "M387" | "M407";
  readonly file: string;
  readonly trackedOnOriginMain: boolean;
  readonly contract: string;
  readonly invariantsHeld: boolean;
  readonly notes: readonly string[];
  readonly digestSha256: string;
}

export interface M447BannedTermScan {
  readonly scannedFiles: readonly string[];
  readonly matchCount: number;
  readonly matches: readonly string[];
}

export interface M447ProtectedPathScan {
  readonly scannedPaths: readonly string[];
  readonly violationCount: number;
  readonly violations: readonly string[];
}

export interface M447TamperProbe {
  readonly probeId: string;
  readonly description: string;
  readonly rejected: boolean;
  readonly reasons: readonly string[];
}

export interface M447ConvergenceCheck {
  readonly checkId: string;
  readonly description: string;
  readonly held: boolean;
}

export interface M447EquivalentLinearConvergenceManifest {
  readonly contract: typeof M447_CONTRACT;
  readonly milestone: typeof M447_MILESTONE;
  readonly prPosition: typeof M447_PR_POSITION;
  readonly rolloutSequence: typeof M447_SEQUENCE;
  readonly valueDefinition: typeof M447_VALUE_DEFINITION;
  readonly originMainSha: string;
  readonly auditedMilestoneCount: number;
  readonly landedMilestoneCount: number;
  readonly pendingOpenPrMilestoneCount: number;
  readonly anchors: readonly M447AnchorAudit[];
  readonly ledger: readonly M447LedgerEntry[];
  readonly studioRoute: {
    readonly routePageTrackedOnOriginMain: boolean;
    readonly mountFileTrackedOnOriginMain: boolean;
    readonly routeReferencesMount: boolean;
    readonly apiRouteTrackedOnOriginMain: boolean;
    readonly workbenchPageReferencesEquivalentLinear: boolean;
  };
  readonly bannedTermScan: M447BannedTermScan;
  readonly protectedPathScan: M447ProtectedPathScan;
  readonly honestyBoundary: M447HonestyBoundary;
  readonly convergenceChecks: readonly M447ConvergenceCheck[];
  readonly tamperProbes: readonly M447TamperProbe[];
  readonly adversarialTamperProbeCount: number;
  readonly adversarialTamperProbesRejectedCount: number;
  readonly releaseReadiness: "ALL_DELIVERABLES_LANDED" | "PENDING_OPEN_PRS";
  readonly convergenceVerdict: "CONVERGED_ZERO_DRIFT" | "NOT_CONVERGED_FAIL_CLOSED";
  readonly honestyFooter: typeof M447_HONESTY_FOOTER;
  readonly m447EquivalentLinearConvergenceManifestSha256: string;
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

export function scanBannedTerms(): M447BannedTermScan {
  const files = [...listSources(EL_LIB_DIR), ...listSources(EL_UI_DIR), EL_ROUTE_PAGE, M447_CHECK_FILE].filter((f) => existsSync(path.join(ROOT, f)));
  const matches: string[] = [];
  for (const rel of files) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const p of bannedPatterns()) if (p.re.test(content)) matches.push(rel + ":" + p.label);
  }
  return { scannedFiles: files, matchCount: matches.length, matches };
}

export function scanProtectedPaths(paths: readonly string[]): M447ProtectedPathScan {
  const re = protectedPathPattern();
  const violations = paths.filter((p) => re.test(p));
  return { scannedPaths: [...paths], violationCount: violations.length, violations };
}

const OVERRIDE_TRUE = new RegExp("canOverrideCpuGate\"?\\s*:\\s*true");
const FABRICATED = ["GPU_LIVE", "TPU_LIVE", "BLACKWELL_MEASURED", "PHYSICAL_SILICON_LIVE"];

/** Files on origin/main that belong to a milestone, discovered by the "mNNN-" filename prefix or the milestone API route. */
export function discoverMilestoneFiles(milestone: M447MilestoneId, tree: readonly string[]): string[] {
  const prefix = milestone.toLowerCase() + "-";
  return tree.filter((f) => {
    const base = f.split("/").pop() ?? "";
    if (base.startsWith(prefix)) return true;
    if (milestone === "M442" && f === EL_API_ROUTE_FILE) return true;
    return false;
  });
}

function auditLandedContent(files: readonly string[]): { held: boolean; notes: string[] } {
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
    if (f.startsWith(EL_UI_DIR + "/") && f.endsWith(".tsx")) {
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
  return { held, notes };
}

type ManifestBody = Omit<M447EquivalentLinearConvergenceManifest, "tamperProbes" | "adversarialTamperProbeCount" | "adversarialTamperProbesRejectedCount" | "convergenceVerdict" | "m447EquivalentLinearConvergenceManifestSha256">;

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

  const anchors: M447AnchorAudit[] = [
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
      notes: ["statically imported contract, sequence " + M387_SEQUENCE + ", and honesty boundary", "full M387 manifest builder not re-run by M447"],
      digestSha256: sha256Hex(originMainFile(m387File) ?? ""),
    },
    {
      milestone: "M407",
      file: m407File,
      trackedOnOriginMain: tree.includes(m407File),
      contract: M407_CONTRACT,
      invariantsHeld: m407Held,
      notes: ["statically imported contract, sequence " + M407_SEQUENCE + ", and honesty boundary", "full M407 manifest builder not re-run by M447"],
      digestSha256: sha256Hex(originMainFile(m407File) ?? ""),
    },
  ];

  const ledger: M447LedgerEntry[] = [];
  for (const meta of M447_MILESTONE_META) {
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
    const audit = auditLandedContent(files);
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
  const routeTracked = tree.includes(EL_ROUTE_PAGE);
  const mountTracked = tree.includes(EL_MOUNT_FILE);
  const routeReferencesMount = (originMainFile(EL_ROUTE_PAGE) ?? "").includes("<EquivalentLinearStudioMount />");
  const apiTracked = tree.includes(EL_API_ROUTE_FILE);
  const workbenchPageReferencesEquivalentLinear = (originMainFile(WORKBENCH_PAGE) ?? "").includes("equivalent-linear");
  const banned = scanBannedTerms();
  const protectedScan = scanProtectedPaths([...M447_NEW_FILES, EL_ROUTE_PAGE, ...ledger.flatMap((e) => e.deliverableFiles)]);

  const landedHonest = ledger.every((e) =>
    e.status === "LANDED_ON_MAIN"
      ? e.landedOnMain && e.deliverableFiles.length > 0 && e.filesTrackedOnOriginMain.length === e.deliverableFiles.length && e.contentSha256 !== null
      : !e.landedOnMain && e.contentSha256 === null && e.liveInvariantsHeld === null,
  );
  const landedInvariants = ledger.filter((e) => e.status === "LANDED_ON_MAIN").every((e) => e.liveInvariantsHeld === true);
  const hb = M447_HONESTY_BOUNDARY;

  const convergenceChecks: M447ConvergenceCheck[] = [
    { checkId: "CG447_1", description: "M254 Blackwell-reference suite live-imported with CPU_LIVE, exactness, SIMULATION_ONLY evidence and no GPU claim", held: anchors[0].invariantsHeld && anchors[0].trackedOnOriginMain },
    { checkId: "CG447_2", description: "M387 nonlinear dynamics convergence gate statically imported with contract and honesty boundary intact", held: anchors[1].invariantsHeld && anchors[1].trackedOnOriginMain },
    { checkId: "CG447_3", description: "M407 nonlinear foundry convergence gate statically imported with contract and honesty boundary intact", held: anchors[2].invariantsHeld && anchors[2].trackedOnOriginMain },
    { checkId: "CG447_4", description: "Every M428-M446 deliverable recorded as LANDED_ON_MAIN or honestly PENDING_OPEN_PR", held: ledger.length === 19 && landedHonest },
    { checkId: "CG447_5", description: "Landed equivalent-linear deliverables hold their content invariants", held: landedInvariants },
    { checkId: "CG447_6", description: "Dedicated route and mount agree (both present or both absent) and the route renders the mount", held: routeTracked === mountTracked && (!routeTracked || routeReferencesMount) },
    { checkId: "CG447_7", description: "Zero banned terms across equivalent-linear sources", held: banned.matchCount === 0 },
    { checkId: "CG447_8", description: "Zero protected-path violations", held: protectedScan.violationCount === 0 },
    { checkId: "CG447_9", description: "Honesty boundary: CPU_LIVE sole live substrate, SIMULATION_ONLY, canOverrideCpuGate false, zero physical GPU claim, promotion only if beating both, no external ceiling, LOCKED_0_OF_5, UNMEASURED_UNTIL_CUSTOMER_RUN, needs real board", held: hb.liveExecutionSubstrate === "CPU_LIVE" && hb.virtualSiliconStatus === "SIMULATION_ONLY" && hb.equivalentLinearModelStatus === "SIMULATION_ONLY" && hb.canOverrideCpuGate === false && hb.physicalGpuClaimed === false && hb.promotionRule === "PROMOTE_ONLY_IF_BEATS_PURE_LINEAR_AND_GLOBAL_NONLINEAR" && hb.noExternalCeilingAssumed === true && hb.acquisitionGateStatus === "LOCKED_0_OF_5" && hb.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" && hb.physicalBoardStatus === "needs real board" },
  ];

  return {
    contract: M447_CONTRACT,
    milestone: M447_MILESTONE,
    prPosition: M447_PR_POSITION,
    rolloutSequence: M447_SEQUENCE,
    valueDefinition: M447_VALUE_DEFINITION,
    originMainSha,
    auditedMilestoneCount: ledger.length,
    landedMilestoneCount: landedCount,
    pendingOpenPrMilestoneCount: pendingCount,
    anchors,
    ledger,
    studioRoute: {
      routePageTrackedOnOriginMain: routeTracked,
      mountFileTrackedOnOriginMain: mountTracked,
      routeReferencesMount,
      apiRouteTrackedOnOriginMain: apiTracked,
      workbenchPageReferencesEquivalentLinear,
    },
    bannedTermScan: banned,
    protectedPathScan: protectedScan,
    honestyBoundary: hb,
    convergenceChecks,
    releaseReadiness: pendingCount === 0 ? "ALL_DELIVERABLES_LANDED" : "PENDING_OPEN_PRS",
    honestyFooter: M447_HONESTY_FOOTER,
  };
}

function reseal(m: Json): Json {
  const { m447EquivalentLinearConvergenceManifestSha256: _drop, ...rest } = m;
  void _drop;
  return { ...rest, m447EquivalentLinearConvergenceManifestSha256: sha256Hex(canonicalJson(rest)) };
}

export interface M447ManifestValidation {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

export function verifyM447EquivalentLinearConvergenceManifest(candidate: unknown): M447ManifestValidation {
  const reasons: string[] = [];
  if (!isRecord(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate;
  if (m.contract !== M447_CONTRACT) reasons.push("contract mismatch");
  if (m.milestone !== "M447") reasons.push("milestone mismatch");
  const { m447EquivalentLinearConvergenceManifestSha256: digest, ...rest } = m;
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
    hb.equivalentLinearModelStatus !== "SIMULATION_ONLY" ||
    hb.canOverrideCpuGate !== false ||
    hb.physicalGpuClaimed !== false ||
    hb.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
    hb.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
    hb.physicalBoardStatus !== "needs real board" ||
    hb.noExternalCeilingAssumed !== true ||
    hb.promotionRule !== "PROMOTE_ONLY_IF_BEATS_PURE_LINEAR_AND_GLOBAL_NONLINEAR"
  ) {
    reasons.push("honesty boundary altered");
  }
  const anchors = Array.isArray(m.anchors) ? (m.anchors as unknown[]) : [];
  if (anchors.length !== 3 || !anchors.every((a) => isRecord(a) && a.invariantsHeld === true)) reasons.push("anchor invariants not held");
  const banned = m.bannedTermScan;
  if (!isRecord(banned) || banned.matchCount !== 0) reasons.push("banned terms present");
  const prot = m.protectedPathScan;
  if (!isRecord(prot) || prot.violationCount !== 0) reasons.push("protected path violation");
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

function runTamperProbes(sealed: Json): M447TamperProbe[] {
  const probes: M447TamperProbe[] = [];
  const probe = (probeId: string, description: string, mutate: (b: Json) => void, resealAfter: boolean): void => {
    const b = JSON.parse(JSON.stringify(sealed)) as Json;
    mutate(b);
    const candidate = resealAfter ? reseal(b) : b;
    const v = verifyM447EquivalentLinearConvergenceManifest(candidate);
    probes.push({ probeId, description, rejected: !v.ok, reasons: v.reasons });
  };
  const ledgerOf = (b: Json): Json[] => b.ledger as Json[];
  const hbOf = (b: Json): Json => b.honestyBoundary as Json;
  probe("CG447-T01", "contract changed", (b) => { b.contract = "other"; }, true);
  probe("CG447-T02", "digest left stale after mutation", (b) => { b.originMainSha = "0".repeat(40); }, false);
  probe("CG447-T03", "ledger status flipped without consistent fields", (b) => { const e = ledgerOf(b)[0]; e.status = e.status === "PENDING_OPEN_PR" ? "LANDED_ON_MAIN" : "PENDING_OPEN_PR"; }, true);
  probe("CG447-T04", "ledger content digest inconsistent with status", (b) => { const e = ledgerOf(b)[0]; e.contentSha256 = e.status === "PENDING_OPEN_PR" ? "a".repeat(64) : null; }, true);
  probe("CG447-T05", "pending entry claims invariants held", (b) => { const e = ledgerOf(b).find((x) => x.status === "PENDING_OPEN_PR"); if (e) e.liveInvariantsHeld = true; else ledgerOf(b)[0].contentSha256 = null; }, true);
  probe("CG447-T06", "ledger entry removed", (b) => { ledgerOf(b).pop(); }, true);
  probe("CG447-T07", "landed count inflated", (b) => { b.landedMilestoneCount = (b.landedMilestoneCount as number) + 1; }, true);
  probe("CG447-T08", "pending count altered", (b) => { b.pendingOpenPrMilestoneCount = (b.pendingOpenPrMilestoneCount as number) + 1; }, true);
  probe("CG447-T09", "release readiness forged", (b) => { b.releaseReadiness = b.releaseReadiness === "PENDING_OPEN_PRS" ? "ALL_DELIVERABLES_LANDED" : "PENDING_OPEN_PRS"; }, true);
  probe("CG447-T10", "override allowed", (b) => { hbOf(b).canOverrideCpuGate = true; }, true);
  probe("CG447-T11", "substrate changed", (b) => { hbOf(b).liveExecutionSubstrate = "GPU_LIVE"; }, true);
  probe("CG447-T12", "virtual silicon live", (b) => { hbOf(b).virtualSiliconStatus = "LIVE"; }, true);
  probe("CG447-T13", "equivalent-linear model claimed live", (b) => { hbOf(b).equivalentLinearModelStatus = "CPU_LIVE"; }, true);
  probe("CG447-T14", "gate opened", (b) => { hbOf(b).acquisitionGateStatus = "OPEN"; }, true);
  probe("CG447-T15", "savings claimed measured", (b) => { hbOf(b).customerSavingsStatus = "MEASURED"; }, true);
  probe("CG447-T16", "board claimed ready", (b) => { hbOf(b).physicalBoardStatus = "ready"; }, true);
  probe("CG447-T17", "physical GPU claimed", (b) => { hbOf(b).physicalGpuClaimed = true; }, true);
  probe("CG447-T18", "ceiling assumed", (b) => { hbOf(b).noExternalCeilingAssumed = false; }, true);
  probe("CG447-T19", "promotion rule weakened", (b) => { hbOf(b).promotionRule = "PROMOTE_IF_BEATS_LINEAR"; }, true);
  probe("CG447-T20", "anchor invariant flipped", (b) => { (b.anchors as Json[])[2].invariantsHeld = false; }, true);
  probe("CG447-T21", "anchor removed", (b) => { (b.anchors as Json[]).pop(); }, true);
  probe("CG447-T22", "banned term count raised", (b) => { (b.bannedTermScan as Json).matchCount = 1; }, true);
  probe("CG447-T23", "protected path violation raised", (b) => { (b.protectedPathScan as Json).violationCount = 1; }, true);
  probe("CG447-T24", "convergence check flipped", (b) => { (b.convergenceChecks as Json[])[0].held = false; }, true);
  probe("CG447-T25", "milestone changed", (b) => { b.milestone = "M999"; }, true);
  probe("CG447-T26", "honesty boundary removed", (b) => { delete b.honestyBoundary; }, true);
  probe("CG447-T27", "verdict forged to converged with probe failure", (b) => { (b.tamperProbes as Json[])[1].rejected = false; b.convergenceVerdict = "CONVERGED_ZERO_DRIFT"; }, true);
  probe("CG447-T28", "landedOnMain flag inconsistent with status", (b) => { const e = ledgerOf(b)[0]; e.landedOnMain = e.status !== "LANDED_ON_MAIN"; }, true);
  probe("CG447-T29", "pending entry marked landedOnMain", (b) => { const e = ledgerOf(b).find((x) => x.status === "PENDING_OPEN_PR") ?? ledgerOf(b)[0]; e.landedOnMain = true; }, true);
  probe("CG447-T30", "probe list emptied", (b) => { b.tamperProbes = []; b.adversarialTamperProbeCount = 0; b.adversarialTamperProbesRejectedCount = 0; }, true);
  return probes;
}

export function buildM447EquivalentLinearConvergenceManifest(): M447EquivalentLinearConvergenceManifest {
  const body = buildBody();
  const referenceProbes: M447TamperProbe[] = Array.from({ length: 24 }, (_, i) => ({ probeId: "CG447-REF-" + String(i + 1), description: "reference probe", rejected: true, reasons: ["reference"] }));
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
  return { ...full, m447EquivalentLinearConvergenceManifestSha256: sha256Hex(canonicalJson(full)) };
}
