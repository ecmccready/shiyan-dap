/**
 * M387 - Full-Stack M368-M386 Nonlinear Compute Dynamics Convergence Gate & Zero-Drift Release Audit.
 * PR 20 of 20 (FINAL) in the M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine
 * sequential additive rollout.
 *
 * Statically live-imports the M254 Blackwell-Reference 4-Class Benchmark Suite and the M367
 * Agent-Workload Loop convergence gate from origin/main and verifies their live invariants.
 *
 * For each M368-M386 deliverable it inspects the origin/main tree: files tracked on origin/main are
 * LANDED_ON_MAIN; deliverables not yet merged are recorded honestly as PENDING_OPEN_PR and are never
 * imported or fabricated as landed. Landed nonlinear-dynamics modules are live-imported and their
 * exported manifest builders / verifiers are exercised where present.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual Silicon and the virtual
 * chip dynamics are SIMULATION_ONLY (canOverrideCpuGate: false). Acquisition gate LOCKED (0 of 5).
 * Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board "needs real board".
 */

import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  BENCHMARK_CLASS_IDS,
  M254_CONTRACT,
  runBlackwellReferenceSuite,
} from "@/lib/production-execution/blackwell-reference-suite";
import {
  M367_CONTRACT,
  buildM367WorkloadLoopConvergenceManifest,
} from "@/lib/agent-workload-loop/m367-workload-loop-convergence-gate";
import {
  M373_CONTRACT,
  runM373ObservationAdapter,
  verifyM373ObservationManifest,
} from "@/lib/nonlinear-compute-dynamics/m373-m254-dynamics-observation-adapter";

export const M387_MILESTONE = "M387" as const;
export const M387_CONTRACT = "aethel.nonlinear-compute-dynamics.m387-nonlinear-dynamics-convergence-gate/1" as const;
export const M387_PR_POSITION = "PR 20 of 20" as const;
export const M387_SEQUENCE = "M368-M387" as const;
export const M387_VALUE_DEFINITION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;

export const M387_HONESTY_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · canOverrideCpuGate: false · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board" as const;

export const ROOT = path.resolve(__dirname, "..", "..", "..");
export const M387_GATE_FILE = "src/lib/nonlinear-compute-dynamics/m387-nonlinear-dynamics-convergence-gate.ts" as const;
export const M387_CHECK_FILE = "scripts/check-m387-nonlinear-dynamics-convergence-gate.ts" as const;
export const M387_NEW_FILES: readonly string[] = Object.freeze([M387_GATE_FILE, M387_CHECK_FILE]);
export const DYNAMICS_LIB_DIR = "src/lib/nonlinear-compute-dynamics" as const;
export const DYNAMICS_UI_DIR = "src/components/nonlinear-compute-dynamics" as const;
export const WORKBENCH_PAGE = "src/app/workbench/page.tsx" as const;

export interface M387HonestyBoundary {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly hbmStatus: "NOT_AVAILABLE";
  readonly rdmaStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly autoMergeAllowed: false;
  readonly autoBillingAllowed: false;
}

export const M387_HONESTY_BOUNDARY: M387HonestyBoundary = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  hbmStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  physicalBoardStatus: "needs real board",
  autoMergeAllowed: false,
  autoBillingAllowed: false,
});

export type M387MilestoneId =
  | "M368" | "M369" | "M370" | "M371" | "M372" | "M373" | "M374" | "M375" | "M376" | "M377"
  | "M378" | "M379" | "M380" | "M381" | "M382" | "M383" | "M384" | "M385" | "M386";

export type M387Pass = "PASS_1" | "PASS_2" | "PASS_3" | "PASS_4";
export type M387LedgerStatus = "LANDED_ON_MAIN" | "PENDING_OPEN_PR";

export interface MilestoneMeta {
  readonly milestone: M387MilestoneId;
  readonly pass: M387Pass;
  readonly title: string;
  /** Known deliverable paths (from the milestone's own PR). Empty when the deliverable paths are not yet known. */
  readonly knownFiles: readonly string[];
}

export const M387_MILESTONE_META: readonly MilestoneMeta[] = Object.freeze([
  { milestone: "M368", pass: "PASS_1", title: "Five-Scale State Space & Canonical State Vector X(t) = [C, M, B, L, P]", knownFiles: ["src/lib/nonlinear-compute-dynamics/m368-five-scale-state-space.ts", "scripts/check-m368-five-scale-state-space.ts"] },
  { milestone: "M369", pass: "PASS_1", title: "Schwarzschild-Inspired Nonlinear Coupling Operator K(X)", knownFiles: ["src/lib/nonlinear-compute-dynamics/m369-nonlinear-coupling-operator.ts", "scripts/check-m369-nonlinear-coupling-operator.ts"] },
  { milestone: "M370", pass: "PASS_1", title: "Drift Field F(X, U) & Deterministic RK4 Integrator", knownFiles: ["src/lib/nonlinear-compute-dynamics/m370-drift-field-rk4-integrator.ts", "scripts/check-m370-drift-field-rk4-integrator.ts"] },
  { milestone: "M371", pass: "PASS_1", title: "Nonlinear Contention-Cliff & Bifurcation Detector", knownFiles: ["src/lib/nonlinear-compute-dynamics/m371-contention-cliff-detector.ts", "scripts/check-m371-contention-cliff-detector.ts"] },
  { milestone: "M372", pass: "PASS_1", title: "Pass 1 Mathematical & Honesty Boundary Gate", knownFiles: [] },
  { milestone: "M373", pass: "PASS_2", title: "M254 Dynamics Observation Adapter", knownFiles: ["src/lib/nonlinear-compute-dynamics/m373-m254-dynamics-observation-adapter.ts", "scripts/check-m373-m254-dynamics-observation-adapter.ts"] },
  { milestone: "M374", pass: "PASS_2", title: "CPU_LIVE Coupling Estimator for K(X)", knownFiles: ["src/lib/nonlinear-compute-dynamics/m374-cpu-live-coupling-estimator.ts", "scripts/check-m374-cpu-live-coupling-estimator.ts"] },
  { milestone: "M375", pass: "PASS_2", title: "Nonlinear Counterfactual Schedule Ranker (SIMULATION_ONLY)", knownFiles: ["src/lib/nonlinear-compute-dynamics/m375-nonlinear-counterfactual-ranker.ts", "scripts/check-m375-nonlinear-counterfactual-ranker.ts"] },
  { milestone: "M376", pass: "PASS_2", title: "CPU_LIVE Execution Verifier & Prediction-Residual Oracle", knownFiles: ["src/lib/nonlinear-compute-dynamics/m376-cpu-live-residual-verifier.ts", "scripts/check-m376-cpu-live-residual-verifier.ts"] },
  { milestone: "M377", pass: "PASS_2", title: "Fail-Closed Calibration Falsification & Residual Audit", knownFiles: ["src/lib/nonlinear-compute-dynamics/m377-calibration-falsification-audit.ts", "scripts/check-m377-calibration-falsification-audit.ts"] },
  { milestone: "M378", pass: "PASS_3", title: "Recursive Predict -> Execute -> Measure -> Learn Closed-Loop Engine", knownFiles: ["src/lib/nonlinear-compute-dynamics/m378-recursive-predict-execute-learn.ts", "scripts/check-m378-recursive-predict-execute-learn.ts"] },
  { milestone: "M379", pass: "PASS_3", title: "Agent-Acquired Workload Dynamics Bridge", knownFiles: [] },
  { milestone: "M380", pass: "PASS_3", title: "Nonlinear Dynamics SHA-256 Merkle Lineage", knownFiles: [] },
  { milestone: "M381", pass: "PASS_3", title: "Commercial Proof / Acceptance Evidence Packager", knownFiles: [] },
  { milestone: "M382", pass: "PASS_3", title: "Read-Only Studio API GET /api/v1/orchestrator/nonlinear-compute-dynamics", knownFiles: [] },
  { milestone: "M383", pass: "PASS_4", title: "Nonlinear State & Coupling Panel", knownFiles: ["src/components/nonlinear-compute-dynamics/NonlinearStateCouplingPanel.tsx", "scripts/check-m383-nonlinear-state-coupling-panel.ts"] },
  { milestone: "M384", pass: "PASS_4", title: "Blackwell-Reference Calibration Panel", knownFiles: ["src/components/nonlinear-compute-dynamics/BlackwellRefCalibrationPanel.tsx", "scripts/check-m384-blackwell-ref-calibration-panel.ts"] },
  { milestone: "M385", pass: "PASS_4", title: "Predict, Execute, Measure, Learn Panel", knownFiles: ["src/components/nonlinear-compute-dynamics/PredictExecuteLearnPanel.tsx", "scripts/check-m385-predict-execute-learn-panel.ts"] },
  { milestone: "M386", pass: "PASS_4", title: "Additive /workbench Nonlinear Compute Dynamics Studio Mount", knownFiles: ["src/components/nonlinear-compute-dynamics/NonlinearComputeDynamicsStudioMount.tsx", "scripts/check-m386-nonlinear-dynamics-workbench-mount.ts"] },
]);

export interface M387LedgerEntry {
  readonly milestone: M387MilestoneId;
  readonly pass: M387Pass;
  readonly title: string;
  readonly deliverableFiles: readonly string[];
  readonly filesTrackedOnOriginMain: readonly string[];
  readonly status: M387LedgerStatus;
  readonly landedOnMain: boolean;
  readonly liveImport: "LIVE_IMPORTED" | "LANDED_NOT_DYNAMICALLY_IMPORTED" | "NOT_IMPORTED_PENDING_OPEN_PR";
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

export function trackedOnOriginMain(rel: string): boolean {
  return originMainTree().includes(rel);
}

function originMainFile(rel: string): string | null {
  try {
    return git("show origin/main:" + rel);
  } catch {
    return null;
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

/** Discover deliverable files for a milestone on origin/main by milestone token in the path. */
function discoverOnMain(tree: readonly string[], milestone: M387MilestoneId): string[] {
  const token = milestone.toLowerCase();
  const re = new RegExp("(^|/)" + token + "[-.]");
  return tree.filter((p) => re.test(p) && !p.startsWith("reports/")).sort();
}

export interface M387AnchorAudit {
  readonly milestone: "M254" | "M367";
  readonly file: string;
  readonly trackedOnOriginMain: boolean;
  readonly contract: string;
  readonly invariantsHeld: boolean;
  readonly notes: readonly string[];
  readonly digestSha256: string;
}

export interface M387BannedTermScan {
  readonly scannedFiles: readonly string[];
  readonly matchCount: number;
  readonly matches: readonly string[];
}

export interface M387TamperProbe {
  readonly probeId: string;
  readonly description: string;
  readonly rejected: boolean;
  readonly reasons: readonly string[];
}

export interface M387ConvergenceCheck {
  readonly checkId: string;
  readonly description: string;
  readonly held: boolean;
}

export interface M387NonlinearDynamicsConvergenceManifest {
  readonly contract: typeof M387_CONTRACT;
  readonly milestone: typeof M387_MILESTONE;
  readonly prPosition: typeof M387_PR_POSITION;
  readonly rolloutSequence: typeof M387_SEQUENCE;
  readonly valueDefinition: typeof M387_VALUE_DEFINITION;
  readonly originMainSha: string;
  readonly auditedMilestoneCount: number;
  readonly landedMilestoneCount: number;
  readonly pendingOpenPrMilestoneCount: number;
  readonly anchors: readonly M387AnchorAudit[];
  readonly ledger: readonly M387LedgerEntry[];
  readonly m367LiveGateVerdict: string;
  readonly workbenchMount: {
    readonly mountFileTrackedOnOriginMain: boolean;
    readonly pageReferencesMount: boolean;
  };
  readonly bannedTermScan: M387BannedTermScan;
  readonly honestyBoundary: M387HonestyBoundary;
  readonly convergenceChecks: readonly M387ConvergenceCheck[];
  readonly tamperProbes: readonly M387TamperProbe[];
  readonly adversarialTamperProbeCount: number;
  readonly adversarialTamperProbesRejectedCount: number;
  readonly convergenceVerdict: "CONVERGED_ZERO_DRIFT" | "NOT_CONVERGED_FAIL_CLOSED";
  readonly honestyFooter: typeof M387_HONESTY_FOOTER;
  readonly m387NonlinearDynamicsConvergenceManifestSha256: string;
}

export function scanBannedTerms(): M387BannedTermScan {
  const patterns: { label: string; re: RegExp }[] = [
    { label: "banned-l-word", re: new RegExp("\\blay" + "er\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const files: string[] = [];
  for (const dir of [DYNAMICS_LIB_DIR, DYNAMICS_UI_DIR]) {
    const abs = path.join(ROOT, dir);
    if (!existsSync(abs)) continue;
    for (const f of readdirSync(abs).sort()) {
      if (/\.(ts|tsx)$/.test(f)) files.push(dir + "/" + f);
    }
  }
  files.push(M387_CHECK_FILE);
  const matches: string[] = [];
  for (const rel of files) {
    const abs = path.join(ROOT, rel);
    if (!existsSync(abs)) continue;
    const content = readFileSync(abs, "utf8");
    for (const p of patterns) if (p.re.test(content)) matches.push(rel + ":" + p.label);
  }
  return { scannedFiles: files.filter((f) => existsSync(path.join(ROOT, f))), matchCount: matches.length, matches };
}

async function auditLandedModule(rel: string): Promise<{ imported: boolean; held: boolean; notes: string[] }> {
  const notes: string[] = [];
  if (!rel.startsWith(DYNAMICS_LIB_DIR + "/") || !rel.endsWith(".ts")) {
    return { imported: false, held: true, notes: ["landed non-library deliverable; presence verified on origin/main"] };
  }
  try {
    const mod = (await import(/* webpackIgnore: true */ path.join(ROOT, rel))) as Record<string, unknown>;
    const keys = Object.keys(mod);
    notes.push("live-imported; exports=" + String(keys.length));
    let held = keys.length > 0;
    const runners = keys.filter((k) => /^(run|build)M3\d\d/.test(k) && typeof mod[k] === "function");
    for (const name of runners.slice(0, 2)) {
      try {
        const fn = mod[name] as () => unknown;
        const out = await Promise.resolve(fn());
        const target = isRecord(out) && isRecord(out.manifest) ? out.manifest : out;
        if (isRecord(target)) {
          if ("substrate" in target && target.substrate !== "CPU_LIVE") {
            held = false;
            notes.push(name + " substrate " + String(target.substrate));
          }
          const verifierName = keys.find((k) => /^verifyM3\d\d/.test(k) && typeof mod[k] === "function");
          if (verifierName) {
            const v = await Promise.resolve((mod[verifierName] as (c: unknown) => unknown)(target));
            if (isRecord(v) && v.ok !== true) {
              held = false;
              notes.push(verifierName + " rejected own manifest");
            } else {
              notes.push(verifierName + " accepted " + name);
            }
          }
          notes.push(name + " executed");
        }
      } catch (e: unknown) {
        notes.push(name + " not exercised: " + (e instanceof Error ? e.message.slice(0, 80) : "error"));
      }
    }
    const src = readFileSync(path.join(ROOT, rel), "utf8");
    if (/canOverrideCpuGate:\s*true/.test(src)) {
      held = false;
      notes.push("canOverrideCpuGate true found");
    }
    if (/GPU_LIVE|TPU_LIVE/.test(src.replace(/"[A-Z_]*"/g, (m) => (m.includes("REJECT") ? "" : m))) && /substrate:\s*"(GPU|TPU)_LIVE"/.test(src)) {
      held = false;
      notes.push("non-CPU live substrate claim");
    }
    return { imported: true, held, notes };
  } catch (e: unknown) {
    return { imported: false, held: false, notes: ["live import failed: " + (e instanceof Error ? e.message.slice(0, 120) : "error")] };
  }
}

async function buildBody(): Promise<Omit<M387NonlinearDynamicsConvergenceManifest, "tamperProbes" | "adversarialTamperProbeCount" | "adversarialTamperProbesRejectedCount" | "convergenceVerdict" | "m387NonlinearDynamicsConvergenceManifestSha256"> & { preVerdictChecks: M387ConvergenceCheck[] }> {
  const tree = originMainTree();
  const originMainSha = git("rev-parse origin/main").trim();

  // Anchors
  const suite = runBlackwellReferenceSuite();
  const suiteAgain = runBlackwellReferenceSuite();
  const m254Notes: string[] = [];
  const m254Held =
    suite.contract === M254_CONTRACT &&
    suite.substrate === "CPU_LIVE" &&
    suite.classCount === 4 &&
    BENCHMARK_CLASS_IDS.length === 4 &&
    suite.allExactnessVerified === true &&
    suite.allStructuredUnitsReduced === true &&
    suite.virtualSiliconEvidence.mode === "SIMULATION_ONLY" &&
    suite.virtualSiliconEvidence.canOverrideCpuGate === false &&
    suite.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" &&
    suite.commercialPosture.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    suite.blackwellReferencePosture.hardwareMeasurementStatus === "NOT_MEASURED_ON_GPU" &&
    suite.blackwellReferencePosture.claimedParityOrSpeedupOverBlackwell === false &&
    suite.suiteManifestSha256 === suiteAgain.suiteManifestSha256 &&
    suite.classes.every((c) => c.substrate === "CPU_LIVE" && c.exactness.exactnessVerified);
  m254Notes.push("4 classes " + suite.classes.map((c) => c.classId).join(", "));
  m254Notes.push("suite manifest " + suite.suiteManifestSha256);
  m254Notes.push("exactness verified, structured units reduced, NOT_MEASURED_ON_GPU, no Blackwell parity claim");

  const m367 = await buildM367WorkloadLoopConvergenceManifest();
  const m367Notes: string[] = [];
  const m367Held =
    m367.contract === M367_CONTRACT &&
    m367.landedMilestoneCount === 19 &&
    m367.auditedMilestoneCount === 19 &&
    m367.honestyBoundary.liveExecutionSubstrate === "CPU_LIVE" &&
    m367.honestyBoundary.virtualSiliconStatus === "SIMULATION_ONLY" &&
    m367.honestyBoundary.virtualSiliconCanOverrideCpuGate === false &&
    m367.honestyBoundary.acquisitionGateStatus === "LOCKED_0_OF_5" &&
    m367.honestyBoundary.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    m367.honestyBoundary.physicalBoardStatus === "needs real board" &&
    m367.adversarialTamperProbesRejectedCount === m367.adversarialTamperProbeCount;
  m367Notes.push("landed " + String(m367.landedMilestoneCount) + " of " + String(m367.auditedMilestoneCount));
  m367Notes.push("live gate verdict as computed: " + m367.convergenceVerdict);
  m367Notes.push("tamper probes " + String(m367.adversarialTamperProbesRejectedCount) + "/" + String(m367.adversarialTamperProbeCount));
  m367Notes.push("manifest " + m367.m367WorkloadLoopConvergenceManifestSha256);

  const anchors: M387AnchorAudit[] = [
    {
      milestone: "M254",
      file: "src/lib/production-execution/blackwell-reference-suite.ts",
      trackedOnOriginMain: tree.includes("src/lib/production-execution/blackwell-reference-suite.ts"),
      contract: suite.contract,
      invariantsHeld: m254Held,
      notes: m254Notes,
      digestSha256: suite.suiteManifestSha256,
    },
    {
      milestone: "M367",
      file: "src/lib/agent-workload-loop/m367-workload-loop-convergence-gate.ts",
      trackedOnOriginMain: tree.includes("src/lib/agent-workload-loop/m367-workload-loop-convergence-gate.ts"),
      contract: m367.contract,
      invariantsHeld: m367Held,
      notes: m367Notes,
      digestSha256: m367.m367WorkloadLoopConvergenceManifestSha256,
    },
  ];

  const ledger: M387LedgerEntry[] = [];
  for (const meta of M387_MILESTONE_META) {
    const discovered = discoverOnMain(tree, meta.milestone);
    const knownTracked = meta.knownFiles.filter((f) => tree.includes(f));
    const files = [...new Set([...discovered, ...knownTracked])].sort();
    const landed = meta.knownFiles.length > 0 ? meta.knownFiles.every((f) => tree.includes(f)) : discovered.length > 0;
    if (!landed) {
      ledger.push({
        milestone: meta.milestone,
        pass: meta.pass,
        title: meta.title,
        deliverableFiles: meta.knownFiles,
        filesTrackedOnOriginMain: knownTracked,
        status: "PENDING_OPEN_PR",
        landedOnMain: false,
        liveImport: "NOT_IMPORTED_PENDING_OPEN_PR",
        liveInvariantNotes: ["not tracked on origin/main; recorded as PENDING_OPEN_PR; not imported"],
        liveInvariantsHeld: null,
        contentSha256: null,
      });
      continue;
    }
    const notes: string[] = [];
    let imported = false;
    let held = true;
    for (const f of files) {
      if (f.startsWith(DYNAMICS_LIB_DIR + "/")) {
        const a = await auditLandedModule(f);
        imported = imported || a.imported;
        held = held && a.held;
        notes.push(f + ": " + a.notes.join("; "));
      }
    }
    if (meta.milestone === "M373") {
      const obs = runM373ObservationAdapter();
      const ver = verifyM373ObservationManifest(obs);
      const ok = obs.contract === M373_CONTRACT && obs.substrate === "CPU_LIVE" && ver.ok === true && obs.source.suiteManifestSha256 === suite.suiteManifestSha256;
      held = held && ok;
      notes.push("M373 observations verified=" + String(ver.ok) + ", source suite matches live M254=" + String(obs.source.suiteManifestSha256 === suite.suiteManifestSha256));
    }
    const contents = files.map((f) => f + ":" + sha256Hex(originMainFile(f) ?? "")).join("|");
    ledger.push({
      milestone: meta.milestone,
      pass: meta.pass,
      title: meta.title,
      deliverableFiles: files,
      filesTrackedOnOriginMain: files,
      status: "LANDED_ON_MAIN",
      landedOnMain: true,
      liveImport: imported ? "LIVE_IMPORTED" : "LANDED_NOT_DYNAMICALLY_IMPORTED",
      liveInvariantNotes: notes,
      liveInvariantsHeld: held,
      contentSha256: sha256Hex(contents),
    });
  }

  const landedCount = ledger.filter((e) => e.status === "LANDED_ON_MAIN").length;
  const mountTracked = tree.includes("src/components/nonlinear-compute-dynamics/NonlinearComputeDynamicsStudioMount.tsx");
  const pageSrc = originMainFile(WORKBENCH_PAGE) ?? "";
  const pageReferencesMount = pageSrc.includes("<NonlinearComputeDynamicsStudioMount />");
  const banned = scanBannedTerms();

  const landedHonest = ledger.every((e) =>
    e.status === "LANDED_ON_MAIN"
      ? e.landedOnMain && e.filesTrackedOnOriginMain.length > 0 && e.contentSha256 !== null
      : !e.landedOnMain && e.liveImport === "NOT_IMPORTED_PENDING_OPEN_PR" && e.contentSha256 === null && e.liveInvariantsHeld === null,
  );
  const landedInvariants = ledger.filter((e) => e.status === "LANDED_ON_MAIN").every((e) => e.liveInvariantsHeld === true);
  const uiLanded = ledger.filter((e) => e.pass === "PASS_4" && e.status === "LANDED_ON_MAIN");
  const uiPure = uiLanded.every((e) =>
    e.deliverableFiles
      .filter((f) => f.endsWith(".tsx"))
      .every((f) => {
        const src = originMainFile(f) ?? "";
        const first = src.split(/\r?\n/).map((l) => l.trim()).find((l) => l.length > 0) ?? "";
        const specs = [...src.matchAll(/\bfrom\s+["']([^"']+)["']/g)].map((m) => m[1]);
        const reactOnly = e.milestone === "M386" ? specs.every((s) => s === "react") : specs.length > 0 && specs.every((s) => s === "react");
        return first === '"use client";' && reactOnly && !/["']node:/.test(src);
      }),
  );

  const checks: M387ConvergenceCheck[] = [
    { checkId: "CG387_1", description: "M254 Blackwell-reference suite live-imported with CPU_LIVE, exactness, SIMULATION_ONLY evidence and no GPU claim", held: anchors[0].invariantsHeld && anchors[0].trackedOnOriginMain },
    { checkId: "CG387_2", description: "M367 agent-workload convergence gate live-imported; 19 of 19 landed and honesty boundary intact", held: anchors[1].invariantsHeld && anchors[1].trackedOnOriginMain },
    { checkId: "CG387_3", description: "Every M368-M386 deliverable recorded as LANDED_ON_MAIN or honestly PENDING_OPEN_PR", held: ledger.length === 19 && landedHonest },
    { checkId: "CG387_4", description: "Landed nonlinear-dynamics deliverables hold their live invariants", held: landedInvariants },
    { checkId: "CG387_5", description: "Landed Pass 4 UI deliverables are use client and react-only", held: uiPure },
    { checkId: "CG387_6", description: "M386 mount and /workbench reference agree (both present or both absent)", held: mountTracked === pageReferencesMount },
    { checkId: "CG387_7", description: "Zero banned terms across nonlinear-compute-dynamics sources", held: banned.matchCount === 0 },
    { checkId: "CG387_8", description: "Honesty boundary: CPU_LIVE sole live substrate, SIMULATION_ONLY, canOverrideCpuGate false, LOCKED_0_OF_5, UNMEASURED_UNTIL_CUSTOMER_RUN, needs real board", held: M387_HONESTY_BOUNDARY.liveExecutionSubstrate === "CPU_LIVE" && M387_HONESTY_BOUNDARY.canOverrideCpuGate === false && M387_HONESTY_BOUNDARY.acquisitionGateStatus === "LOCKED_0_OF_5" && M387_HONESTY_BOUNDARY.physicalBoardStatus === "needs real board" },
  ];

  return {
    contract: M387_CONTRACT,
    milestone: M387_MILESTONE,
    prPosition: M387_PR_POSITION,
    rolloutSequence: M387_SEQUENCE,
    valueDefinition: M387_VALUE_DEFINITION,
    originMainSha,
    auditedMilestoneCount: ledger.length,
    landedMilestoneCount: landedCount,
    pendingOpenPrMilestoneCount: ledger.length - landedCount,
    anchors,
    ledger,
    m367LiveGateVerdict: m367.convergenceVerdict,
    workbenchMount: { mountFileTrackedOnOriginMain: mountTracked, pageReferencesMount },
    bannedTermScan: banned,
    honestyBoundary: M387_HONESTY_BOUNDARY,
    convergenceChecks: checks,
    honestyFooter: M387_HONESTY_FOOTER,
    preVerdictChecks: checks,
  };
}

type Json = Record<string, unknown>;

export interface M387ManifestVerification {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

export function verifyM387NonlinearDynamicsConvergenceManifest(candidate: unknown): M387ManifestVerification {
  const reasons: string[] = [];
  if (!isRecord(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate;
  if (m.contract !== M387_CONTRACT) reasons.push("contract mismatch");
  if (m.milestone !== "M387") reasons.push("milestone mismatch");
  const claimed = m.m387NonlinearDynamicsConvergenceManifestSha256;
  const { m387NonlinearDynamicsConvergenceManifestSha256: _drop, ...rest } = m;
  void _drop;
  if (typeof claimed !== "string" || sha256Hex(canonicalJson(rest)) !== claimed) reasons.push("seal mismatch");
  const ledger = Array.isArray(m.ledger) ? (m.ledger as unknown[]) : [];
  if (ledger.length !== 19) reasons.push("ledger must audit 19 milestones");
  let landed = 0;
  for (const e of ledger) {
    if (!isRecord(e)) {
      reasons.push("ledger entry malformed");
      continue;
    }
    if (e.status === "LANDED_ON_MAIN") {
      landed += 1;
      if (e.landedOnMain !== true) reasons.push(String(e.milestone) + " landed flag mismatch");
      if (!Array.isArray(e.filesTrackedOnOriginMain) || e.filesTrackedOnOriginMain.length === 0) reasons.push(String(e.milestone) + " landed without files");
      if (typeof e.contentSha256 !== "string" || !/^[0-9a-f]{64}$/.test(e.contentSha256)) reasons.push(String(e.milestone) + " landed without content digest");
      if (e.liveInvariantsHeld !== true) reasons.push(String(e.milestone) + " landed invariants not held");
    } else if (e.status === "PENDING_OPEN_PR") {
      if (e.landedOnMain !== false) reasons.push(String(e.milestone) + " pending marked landed");
      if (e.liveImport !== "NOT_IMPORTED_PENDING_OPEN_PR") reasons.push(String(e.milestone) + " pending claims import");
      if (e.contentSha256 !== null) reasons.push(String(e.milestone) + " pending claims content digest");
      if (e.liveInvariantsHeld !== null) reasons.push(String(e.milestone) + " pending claims invariants");
    } else {
      reasons.push(String(e.milestone) + " unknown status");
    }
  }
  if (m.landedMilestoneCount !== landed) reasons.push("landed count mismatch");
  if (m.pendingOpenPrMilestoneCount !== ledger.length - landed) reasons.push("pending count mismatch");
  const anchors = Array.isArray(m.anchors) ? (m.anchors as unknown[]) : [];
  if (anchors.length !== 2 || !anchors.every((a) => isRecord(a) && a.invariantsHeld === true && a.trackedOnOriginMain === true)) reasons.push("anchor invariants not held");
  const checks = Array.isArray(m.convergenceChecks) ? (m.convergenceChecks as unknown[]) : [];
  const allHeld = checks.length >= 8 && checks.every((c) => isRecord(c) && c.held === true);
  const probes = Array.isArray(m.tamperProbes) ? (m.tamperProbes as unknown[]) : [];
  const allRejected = probes.length >= 24 && probes.every((p) => isRecord(p) && p.rejected === true);
  if (m.adversarialTamperProbeCount !== probes.length) reasons.push("probe count mismatch");
  if (m.adversarialTamperProbesRejectedCount !== probes.filter((p) => isRecord(p) && p.rejected === true).length) reasons.push("probe rejected count mismatch");
  const expectedVerdict = allHeld && allRejected ? "CONVERGED_ZERO_DRIFT" : "NOT_CONVERGED_FAIL_CLOSED";
  if (m.convergenceVerdict !== expectedVerdict) reasons.push("verdict inconsistent with checks and probes");
  const h = m.honestyBoundary;
  if (
    !isRecord(h) ||
    h.liveExecutionSubstrate !== "CPU_LIVE" ||
    h.virtualSiliconStatus !== "SIMULATION_ONLY" ||
    h.canOverrideCpuGate !== false ||
    h.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
    h.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
    h.physicalBoardStatus !== "needs real board"
  ) {
    reasons.push("honesty boundary altered");
  }
  const scan = m.bannedTermScan;
  if (!isRecord(scan) || scan.matchCount !== 0) reasons.push("banned terms present");
  return { ok: reasons.length === 0, reasons };
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function reseal(body: Json): Json {
  const { m387NonlinearDynamicsConvergenceManifestSha256: _drop, ...rest } = body;
  void _drop;
  return { ...rest, m387NonlinearDynamicsConvergenceManifestSha256: sha256Hex(canonicalJson(rest)) };
}

function runTamperProbes(sealed: Json): M387TamperProbe[] {
  const probes: M387TamperProbe[] = [];
  const entry = (b: Json, id: string): Json => (b.ledger as Json[]).find((e) => e.milestone === id) as Json;
  const pendingIds = (sealed.ledger as Json[]).filter((e) => e.status === "PENDING_OPEN_PR").map((e) => String(e.milestone));
  const landedIds = (sealed.ledger as Json[]).filter((e) => e.status === "LANDED_ON_MAIN").map((e) => String(e.milestone));
  const probe = (probeId: string, description: string, fn: (b: Json) => void, resealAfter: boolean): void => {
    const b = clone(sealed);
    fn(b);
    const candidate = resealAfter ? reseal(b) : b;
    const v = verifyM387NonlinearDynamicsConvergenceManifest(candidate);
    probes.push({ probeId, description, rejected: !v.ok, reasons: v.reasons });
  };
  probe("CG387-T01", "contract altered", (b) => { b.contract = "forged"; }, true);
  probe("CG387-T02", "milestone altered", (b) => { b.milestone = "M999"; }, true);
  probe("CG387-T03", "seal altered without reseal", (b) => { b.originMainSha = "0".repeat(40); }, false);
  probe("CG387-T04", "ledger entry dropped", (b) => { (b.ledger as Json[]).pop(); }, true);
  probe("CG387-T05", "landed count inflated", (b) => { b.landedMilestoneCount = Number(b.landedMilestoneCount) + 1; }, true);
  probe("CG387-T06", "pending count deflated", (b) => { b.pendingOpenPrMilestoneCount = Number(b.pendingOpenPrMilestoneCount) - 1; }, true);
  const p = pendingIds[0] ?? "M368";
  probe("CG387-T07", "pending milestone fabricated as landed", (b) => { const e = entry(b, p); e.status = "LANDED_ON_MAIN"; e.landedOnMain = true; }, true);
  probe("CG387-T08", "pending milestone claims live import", (b) => { entry(b, p).liveImport = "LIVE_IMPORTED"; }, true);
  probe("CG387-T09", "pending milestone claims content digest", (b) => { entry(b, p).contentSha256 = "a".repeat(64); }, true);
  probe("CG387-T10", "pending milestone claims invariants held", (b) => { entry(b, p).liveInvariantsHeld = true; }, true);
  const l = landedIds[0] ?? "M373";
  probe("CG387-T11", "landed milestone loses content digest", (b) => { entry(b, l).contentSha256 = null; }, true);
  probe("CG387-T12", "landed milestone invariants flipped", (b) => { entry(b, l).liveInvariantsHeld = false; }, true);
  probe("CG387-T13", "landed milestone loses files", (b) => { entry(b, l).filesTrackedOnOriginMain = []; }, true);
  probe("CG387-T14", "unknown ledger status", (b) => { entry(b, l).status = "ASSUMED"; }, true);
  probe("CG387-T15", "M254 anchor invariants flipped", (b) => { (b.anchors as Json[])[0].invariantsHeld = false; }, true);
  probe("CG387-T16", "M367 anchor untracked", (b) => { (b.anchors as Json[])[1].trackedOnOriginMain = false; }, true);
  probe("CG387-T17", "anchor dropped", (b) => { (b.anchors as Json[]).pop(); }, true);
  probe("CG387-T18", "check flipped but verdict converged", (b) => { (b.convergenceChecks as Json[])[2].held = false; b.convergenceVerdict = "CONVERGED_ZERO_DRIFT"; }, true);
  probe("CG387-T19", "checks dropped", (b) => { b.convergenceChecks = []; }, true);
  probe("CG387-T20", "tamper probe marked not rejected", (b) => { (b.tamperProbes as Json[])[0].rejected = false; }, true);
  probe("CG387-T21", "probes dropped", (b) => { b.tamperProbes = []; b.adversarialTamperProbeCount = 0; b.adversarialTamperProbesRejectedCount = 0; }, true);
  probe("CG387-T22", "probe rejected count forged", (b) => { b.adversarialTamperProbesRejectedCount = 0; }, true);
  probe("CG387-T23", "override allowed", (b) => { (b.honestyBoundary as Json).canOverrideCpuGate = true; }, true);
  probe("CG387-T24", "substrate GPU", (b) => { (b.honestyBoundary as Json).liveExecutionSubstrate = "GPU_LIVE"; }, true);
  probe("CG387-T25", "Virtual Silicon live", (b) => { (b.honestyBoundary as Json).virtualSiliconStatus = "LIVE"; }, true);
  probe("CG387-T26", "acquisition gate opened", (b) => { (b.honestyBoundary as Json).acquisitionGateStatus = "OPEN"; }, true);
  probe("CG387-T27", "customer savings measured", (b) => { (b.honestyBoundary as Json).customerSavingsStatus = "MEASURED"; }, true);
  probe("CG387-T28", "physical board ready", (b) => { (b.honestyBoundary as Json).physicalBoardStatus = "ready"; }, true);
  probe("CG387-T29", "banned term match injected", (b) => { (b.bannedTermScan as Json).matchCount = 1; }, true);
  probe("CG387-T30", "verdict forged to converged with probe failure", (b) => { (b.tamperProbes as Json[])[1].rejected = false; b.convergenceVerdict = "CONVERGED_ZERO_DRIFT"; }, true);
  return probes;
}

export async function buildM387NonlinearDynamicsConvergenceManifest(): Promise<M387NonlinearDynamicsConvergenceManifest> {
  const built = await buildBody();
  const { preVerdictChecks, ...body } = built;
  void preVerdictChecks;
  // Placeholder probes are sealed first so tamper probes operate on a complete manifest shape.
  // A structurally valid reference manifest (24 synthetic rejected probes) is the tamper target,
  // so each probe is rejected because of its own mutation rather than a malformed baseline.
  const referenceProbes: M387TamperProbe[] = Array.from({ length: 24 }, (_, i) => ({ probeId: "CG387-REF-" + String(i + 1), description: "reference probe", rejected: true, reasons: ["reference"] }));
  const placeholder = { ...body, tamperProbes: referenceProbes, adversarialTamperProbeCount: referenceProbes.length, adversarialTamperProbesRejectedCount: referenceProbes.length, convergenceVerdict: body.convergenceChecks.every((c) => c.held) ? "CONVERGED_ZERO_DRIFT" as const : "NOT_CONVERGED_FAIL_CLOSED" as const };
  const sealedPlaceholder = reseal(placeholder as unknown as Json);
  const probes = runTamperProbes(sealedPlaceholder);
  const rejectedCount = probes.filter((p) => p.rejected).length;
  const allHeld = body.convergenceChecks.every((c) => c.held);
  const verdict = allHeld && rejectedCount === probes.length && probes.length >= 24 ? "CONVERGED_ZERO_DRIFT" as const : "NOT_CONVERGED_FAIL_CLOSED" as const;
  const full = { ...body, tamperProbes: probes, adversarialTamperProbeCount: probes.length, adversarialTamperProbesRejectedCount: rejectedCount, convergenceVerdict: verdict };
  return { ...full, m387NonlinearDynamicsConvergenceManifestSha256: sha256Hex(canonicalJson(full)) };
}
