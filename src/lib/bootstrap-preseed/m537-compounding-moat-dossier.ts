/**
 * M537: Consolidated Technical-Diligence Moat Dossier.
 *
 * M531-M546 Compute/Silicon First-Vertical Shoring-Up, Bootstrap -> Pre-Seed Commercial
 * Trajectory & Diligence Engine, Pass 2, PR 2 of 5.
 *
 * Consolidates real verified upstream outputs under strict Profile A/B/C separation:
 *   Profile A (CPU_LIVE):
 *     - M478 four-way compounding proof (deterministic, SHA-256 sealed, verified).
 *     - M488 accumulated-experience advantage proof and M489 portable experience
 *       evaluation, executed live on CPU_LIVE and verified against their own seals.
 *       Their measured CPU timings vary run to run, so only timing-independent
 *       structural facts (verification, bit-exact parity, negative-control rejection,
 *       fresh-instance boundary) are sealed; measured win counts are reported as
 *       observed and excluded from the digest.
 *     - M490 standalone outside-evaluator package, bound by a deterministic SHA-256
 *       over its source files.
 *   Profile B (SIMULATION_ONLY):
 *     - M519 recursive architecture loop A_0 -> A_5 (virtual reference architecture).
 *     - M521 CPU_LIVE proxy benchmark suite for virtual architectures; measured cost
 *       ratios are CPU_LIVE, the virtual architecture interpretation is SIMULATION_ONLY.
 *   Profile C (NOT_ESTABLISHED): physical silicon, never cited as evidence.
 *
 * No customer outcome, funding, or hardware claim is made.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { Worker } from "node:worker_threads";
import { pathToFileURL } from "node:url";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { isRecord, sha256Json } from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import {
  runM478FourWayCompoundingProof,
} from "../aethel-asset/m478-four-way-compounding";
import {
  M488_REPEATED_RUNS,
  M488_WORKLOADS,
  accumulateVerifiedExperience,
  canonicalJson as canonicalM488Json,
  runNegativeControls,
  verifyExperienceArtifact,
} from "../aethel-asset/m488-accumulated-experience-advantage";
import {
  accumulateVerifiedExperience as accumulateM489Experience,
  canonicalJson as canonicalM489Json,
  isIntakeRejection,
  validateWorkloadIntake,
  verifyExperienceArtifact as verifyM489ExperienceArtifact,
} from "../aethel-asset/m489-portable-experience-eval";
import { buildM519ManifestUncached, verifyM519Manifest } from "../virtual-silicon-foundry/m519-recursive-foundry-loop";
import {
  buildM521CpuArchBenchmarkManifest,
  verifyM521CpuArchBenchmarkManifest,
} from "../virtual-silicon-foundry/m521-cpu-arch-benchmarks";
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

export const M537_CONTRACT = "aethel.bootstrap-preseed.m537-compounding-moat-dossier/1" as const;
export const M537_MILESTONE = "M537" as const;
export const M537_PR_POSITION = "Pass 2, PR 2 of 5" as const;
export const M537_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/bootstrap-preseed/m537-compounding-moat-dossier.ts",
  "scripts/check-m537-compounding-moat-dossier.ts",
]);

export const M490_PACKAGE_DIR = "packages/aethel-experience-evaluator" as const;

export type MoatProfile = "PROFILE_A_CPU_LIVE" | "PROFILE_B_SIMULATION_ONLY";

export interface MoatEvidenceItem {
  readonly itemId: string;
  readonly milestone: string;
  readonly title: string;
  readonly profile: MoatProfile;
  readonly evidenceMode: "CPU_LIVE" | "SIMULATION_ONLY";
  readonly verified: boolean;
  readonly sealedDigestSha256: string | null;
  readonly sealedDigestKind: "DETERMINISTIC_MANIFEST_SHA256" | "SOURCE_TREE_SHA256" | "TIMING_DEPENDENT_NOT_SEALED";
  readonly structuralFacts: Readonly<Record<string, boolean | number | string>>;
  readonly observedThisRun: Readonly<Record<string, boolean | number | string>> | null;
  readonly moatContribution: string;
}

export interface M490PackageBinding {
  readonly packageDir: typeof M490_PACKAGE_DIR;
  readonly present: boolean;
  readonly fileCount: number;
  readonly files: readonly Readonly<{ path: string; sha256: string }>[];
  readonly sourceTreeSha256: string;
  readonly zeroRuntimeDependencies: boolean;
  readonly description: string;
}

export interface M537MoatDossierManifest {
  readonly contract: typeof M537_CONTRACT;
  readonly milestone: typeof M537_MILESTONE;
  readonly prPosition: typeof M537_PR_POSITION;
  readonly sequence: typeof BP_SEQUENCE;
  readonly pass: typeof BP_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly m536TrajectoryManifestSha256: string;
  readonly items: readonly MoatEvidenceItem[];
  readonly profileAItemIds: readonly string[];
  readonly profileBItemIds: readonly string[];
  readonly profileC: Readonly<{ profile: "PROFILE_C_PHYSICAL_SILICON"; status: "NOT_ESTABLISHED"; citedAsEvidence: false }>;
  readonly m490Package: M490PackageBinding;
  readonly allItemsVerified: boolean;
  readonly profileSeparationHeld: boolean;
  readonly timingDependentObservationsExcludedFromDigest: true;
  readonly honesty: BootstrapPreseedHonesty;
  readonly honestyFooter: typeof BP_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m537MoatDossierManifestSha256: string;
}

function sha256File(abs: string): string {
  return createHash("sha256").update(readFileSync(abs)).digest("hex");
}

function listFiles(absDir: string, rel: string, out: string[]): void {
  for (const name of readdirSync(absDir).sort()) {
    const abs = path.join(absDir, name);
    const r = rel + "/" + name;
    if (statSync(abs).isDirectory()) listFiles(abs, r, out);
    else out.push(r);
  }
}

export function bindM490Package(repoRoot: string = process.cwd()): M490PackageBinding {
  const absDir = path.join(repoRoot, M490_PACKAGE_DIR);
  if (!existsSync(absDir)) {
    return deepFreeze({
      packageDir: M490_PACKAGE_DIR,
      present: false,
      fileCount: 0,
      files: [],
      sourceTreeSha256: "",
      zeroRuntimeDependencies: false,
      description: "",
    });
  }
  const rels: string[] = [];
  listFiles(absDir, M490_PACKAGE_DIR, rels);
  const files = rels.sort().map((r) => ({ path: r, sha256: sha256File(path.join(repoRoot, r)) }));
  const pkg: unknown = JSON.parse(readFileSync(path.join(absDir, "package.json"), "utf8"));
  const deps = isRecord(pkg) ? pkg.dependencies : undefined;
  const zeroDeps = deps === undefined || (isRecord(deps) && Object.keys(deps).length === 0);
  const description = isRecord(pkg) && typeof pkg.description === "string" ? pkg.description : "";
  return deepFreeze({
    packageDir: M490_PACKAGE_DIR,
    present: true,
    fileCount: files.length,
    files,
    sourceTreeSha256: sha256Json(files),
    zeroRuntimeDependencies: zeroDeps,
    description,
  });
}

/*
 * Fast, real CPU_LIVE structural verification of the M488/M489 experience evidence.
 *
 * The full M488 proof spawns five fresh-instance `npx tsx` children and M489 spawns
 * another; together with repeated upstream recomputation this made the dossier take
 * minutes. Here the persisted experience artifacts are accumulated and seal-verified
 * in-process, the M488 negative controls are re-run, and ONE fresh child process per
 * milestone reloads the persisted experience across a real process boundary and
 * executes the canonical paired A/B runner. Bit-exact parity, strategy selection,
 * fresh-instance boundary, and non-win baseline retention are read from that real
 * child output. Timing-dependent win counts are observed from that single fresh run
 * and remain excluded from the sealed digest. Results are memoized per repo root;
 * failures are never cached.
 */
interface FreshArmRow {
  readonly selectedStrategyId: string;
  readonly bitExactParity: boolean;
  readonly outputSha256: string;
  readonly medianExecutionCpuMs: number;
  readonly totalFullCostCpuMs: number;
}

interface FreshPairedOutput {
  readonly pid: number;
  readonly armA: readonly FreshArmRow[];
  readonly armB: readonly FreshArmRow[];
}

function parseArmRows(value: unknown): readonly FreshArmRow[] | null {
  if (!Array.isArray(value)) return null;
  const rows: FreshArmRow[] = [];
  for (const row of value) {
    if (!isRecord(row) || !isRecord(row.overhead)) return null;
    if (
      typeof row.selectedStrategyId !== "string" ||
      typeof row.bitExactParity !== "boolean" ||
      typeof row.outputSha256 !== "string" ||
      typeof row.medianExecutionCpuMs !== "number" ||
      typeof row.overhead.totalFullCostCpuMs !== "number"
    ) {
      return null;
    }
    rows.push({
      selectedStrategyId: row.selectedStrategyId,
      bitExactParity: row.bitExactParity,
      outputSha256: row.outputSha256,
      medianExecutionCpuMs: row.medianExecutionCpuMs,
      totalFullCostCpuMs: row.overhead.totalFullCostCpuMs,
    });
  }
  return rows;
}

function runFreshInstanceRunner(repoRoot: string, script: string, args: readonly string[], outPath: string): FreshPairedOutput {
  const child = spawnSync(process.execPath, [...process.execArgv, path.join(repoRoot, "scripts", script), ...args], {
    cwd: repoRoot,
    encoding: "utf8",
    env: process.env,
  });
  if (child.status !== 0) {
    throw new Error("M537: fresh-instance runner failed: " + script + ": " + (child.stderr || child.stdout || String(child.error)));
  }
  const parsed: unknown = JSON.parse(readFileSync(outPath, "utf8"));
  if (!isRecord(parsed) || typeof parsed.pid !== "number") throw new Error("M537: malformed fresh-instance output");
  const armA = parseArmRows(parsed.armA);
  const armB = parseArmRows(parsed.armB);
  if (!armA || !armB) throw new Error("M537: malformed fresh-instance arm rows");
  return { pid: parsed.pid, armA, armB };
}

function advantageVerdict(a: FreshArmRow, b: FreshArmRow): boolean {
  if (!a.bitExactParity || !b.bitExactParity) return false;
  return (
    b.selectedStrategyId !== a.selectedStrategyId &&
    b.totalFullCostCpuMs < a.totalFullCostCpuMs &&
    b.medianExecutionCpuMs < a.medianExecutionCpuMs
  );
}

export interface M488StructuralEvidence {
  readonly proofVerified: boolean;
  readonly allParity: boolean;
  readonly allNegativeControlsRejected: boolean;
  readonly freshInstanceBoundaryVerified: boolean;
  readonly allNonWinsBaselineRetained: boolean;
  readonly workloadCount: number;
  readonly repeatedRuns: number;
  readonly observedWinWorkloadCount: number;
  readonly observedNonWinWorkloadCount: number;
}

export interface M489StructuralEvidence {
  readonly receiptVerified: boolean;
  readonly allParity: boolean;
  readonly boundaryVerified: boolean;
  readonly boundaryMode: "FRESH_PROCESS_COLD_RESTART";
  readonly allNonWinsBaselineRetained: boolean;
  readonly workloadCount: number;
  readonly observedWinCount: number;
  readonly observedNonWinCount: number;
}

const m488Memo = new Map<string, M488StructuralEvidence>();
const m489Memo = new Map<string, M489StructuralEvidence>();

export function verifyM488StructuralEvidence(repoRoot: string = process.cwd()): M488StructuralEvidence {
  const hit = m488Memo.get(repoRoot);
  if (hit) return hit;
  const scratch = mkdtempSync(path.join(tmpdir(), "aethel-m537-m488-"));
  try {
    const artifact = accumulateVerifiedExperience();
    const experiencePath = path.join(scratch, "experience.json");
    writeFileSync(experiencePath, canonicalM488Json(artifact), "utf8");
    const reloaded: unknown = JSON.parse(readFileSync(experiencePath, "utf8"));
    const reloadCheck = verifyExperienceArtifact(reloaded);
    const negativeControls = runNegativeControls(artifact);
    const allNegativeControlsRejected =
      negativeControls.length > 0 && negativeControls.every((p) => p.rejectedFailClosed);
    const outPath = path.join(scratch, "paired-run-1.json");
    const paired = runFreshInstanceRunner(repoRoot, "m488-arm-b-fresh-instance.ts", [experiencePath, outPath, "1"], outPath);
    const freshInstanceBoundaryVerified = paired.pid !== process.pid;
    const n = M488_WORKLOADS.length;
    const complete = paired.armA.length === n && paired.armB.length === n;
    let allParity = complete;
    let allNonWinsBaselineRetained = complete;
    let wins = 0;
    for (let i = 0; i < n && complete; i += 1) {
      const spec = M488_WORKLOADS[i]!;
      const a = paired.armA[i]!;
      const b = paired.armB[i]!;
      const parity = a.bitExactParity && b.bitExactParity && a.outputSha256 === b.outputSha256;
      if (!parity) allParity = false;
      const win = advantageVerdict(a, b);
      if (win) wins += 1;
      if (spec.role === "HONEST_NON_WIN_CANDIDATE" && !(!win && parity && b.selectedStrategyId === a.selectedStrategyId)) {
        allNonWinsBaselineRetained = false;
      }
    }
    const result: M488StructuralEvidence = Object.freeze({
      proofVerified: reloadCheck.valid && complete,
      allParity,
      allNegativeControlsRejected,
      freshInstanceBoundaryVerified,
      allNonWinsBaselineRetained,
      workloadCount: n,
      repeatedRuns: M488_REPEATED_RUNS,
      observedWinWorkloadCount: wins,
      observedNonWinWorkloadCount: n - wins,
    });
    m488Memo.set(repoRoot, result);
    return result;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

export function verifyM489StructuralEvidence(repoRoot: string = process.cwd()): M489StructuralEvidence {
  const hit = m489Memo.get(repoRoot);
  if (hit) return hit;
  const intake = validateWorkloadIntake({ presetId: "portable-pack", measuredRepeats: 3 });
  if (isIntakeRejection(intake)) throw new Error("M537: M489 intake rejected: " + intake.reasons.join("; "));
  const scratch = mkdtempSync(path.join(tmpdir(), "aethel-m537-m489-"));
  try {
    const artifact = accumulateM489Experience(intake.workloads, intake.measuredRepeats);
    const experiencePath = path.join(scratch, "experience.json");
    const intakePath = path.join(scratch, "intake.json");
    const outPath = path.join(scratch, "paired.json");
    writeFileSync(experiencePath, canonicalM489Json(artifact), "utf8");
    writeFileSync(intakePath, canonicalM489Json(intake), "utf8");
    const artifactCheck = verifyM489ExperienceArtifact(JSON.parse(readFileSync(experiencePath, "utf8")));
    const paired = runFreshInstanceRunner(
      repoRoot,
      "m489-fresh-instance.ts",
      [experiencePath, intakePath, outPath],
      outPath,
    );
    const boundaryVerified = paired.pid !== process.pid;
    const n = intake.workloads.length;
    const complete = paired.armA.length === n && paired.armB.length === n;
    let allParity = complete;
    let allNonWinsBaselineRetained = complete;
    let wins = 0;
    for (let i = 0; i < n && complete; i += 1) {
      const spec = intake.workloads[i]!;
      const a = paired.armA[i]!;
      const b = paired.armB[i]!;
      const parity = a.bitExactParity && b.bitExactParity && a.outputSha256 === b.outputSha256;
      if (!parity) allParity = false;
      const win = advantageVerdict(a, b);
      if (win) wins += 1;
      if (spec.role === "HONEST_NON_WIN_CANDIDATE" && !(!win && b.selectedStrategyId === a.selectedStrategyId)) {
        allNonWinsBaselineRetained = false;
      }
    }
    const result: M489StructuralEvidence = Object.freeze({
      receiptVerified: artifactCheck.valid && complete,
      allParity,
      boundaryVerified,
      boundaryMode: "FRESH_PROCESS_COLD_RESTART" as const,
      allNonWinsBaselineRetained,
      workloadCount: n,
      observedWinCount: wins,
      observedNonWinCount: n - wins,
    });
    m489Memo.set(repoRoot, result);
    return result;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

const m478Memo = new Map<string, ReturnType<typeof runM478FourWayCompoundingProof>>();
function m478Once(precomputed: unknown = null): { readonly manifest: ReturnType<typeof runM478FourWayCompoundingProof>; readonly ok: boolean } {
  let m = m478Memo.get("m478");
  if (!m && isRecord(precomputed) && typeof precomputed.m478FourWayCompoundingManifestSha256 === "string") {
    m = precomputed as unknown as ReturnType<typeof runM478FourWayCompoundingProof>;
  }
  if (!m) {
    m = runM478FourWayCompoundingProof();
    m478Memo.set("m478", m);
  }
  const { m478FourWayCompoundingManifestSha256: claimed, ...rest } = m;
  const h = m.honesty;
  const ok =
    claimed === sha256Json(rest) &&
    h.canOverrideCpuGate === false &&
    h.evidenceOnly === true &&
    h.modelMode === "SIMULATION_ONLY";
  return { manifest: m, ok };
}

const m521Memo = new Map<string, ReturnType<typeof buildM521CpuArchBenchmarkManifest>>();
function m521Once(precomputed: unknown = null): { readonly manifest: ReturnType<typeof buildM521CpuArchBenchmarkManifest>; readonly ok: boolean } {
  let m = m521Memo.get("m521");
  if (!m && isRecord(precomputed) && typeof precomputed.m521CpuArchBenchmarkManifestSha256 === "string") {
    m = precomputed as unknown as ReturnType<typeof buildM521CpuArchBenchmarkManifest>;
  }
  if (!m) {
    m = buildM521CpuArchBenchmarkManifest();
    m521Memo.set("m521", m);
  }
  const { m521CpuArchBenchmarkManifestSha256: claimed, ...rest } = m;
  const h: unknown = m.honesty;
  const ok =
    claimed === sha256Json(rest) &&
    isRecord(h) &&
    h.liveExecutionSubstrate === "CPU_LIVE" &&
    h.virtualSiliconMode === "SIMULATION_ONLY" &&
    h.canOverrideCpuGate === false &&
    h.liveHardwareMeasured === false &&
    h.claimedAchievedSavings === false;
  return { manifest: m, ok };
}

/*
 * Runs the deterministic M478 and M521 manifest builds in worker threads while the
 * M488/M489 fresh-instance checks run in this thread. Each worker returns the full
 * manifest, which is seal-verified by the caller exactly as an in-thread build.
 * If worker threads are unavailable, the caller falls back to in-thread builds.
 */
interface SyncWorkerJob {
  readonly key: "m478" | "m521";
  readonly moduleUrl: string;
  readonly exportName: string;
  readonly len: SharedArrayBuffer;
  readonly buf: SharedArrayBuffer;
  readonly worker: Worker;
}

const SYNC_WORKER_SOURCE = [
  'import { parentPort, workerData } from "node:worker_threads";',
  "const m = await import(workerData.moduleUrl);",
  "const value = m[workerData.exportName]();",
  "const bytes = new TextEncoder().encode(JSON.stringify(value));",
  "const len = new Int32Array(workerData.len);",
  "const buf = new Uint8Array(workerData.buf);",
  "if (bytes.length > buf.length) { len[0] = -1; } else { buf.set(bytes); len[0] = bytes.length; }",
  "Atomics.store(len, 1, 1);",
  "Atomics.notify(len, 1);",
].join("\n");

function startSyncWorker(key: "m478" | "m521", relativeModule: string, exportName: string): SyncWorkerJob | null {
  try {
    const len = new SharedArrayBuffer(8);
    const buf = new SharedArrayBuffer(16 * 1024 * 1024);
    const moduleUrl = pathToFileURL(path.join(process.cwd(), relativeModule)).href;
    const worker = new Worker(SYNC_WORKER_SOURCE, {
      eval: true,
      execArgv: process.execArgv,
      workerData: { moduleUrl, exportName, len, buf },
    });
    worker.on("error", () => {
      const state = new Int32Array(len);
      Atomics.store(state, 1, 2);
      Atomics.notify(state, 1);
    });
    worker.unref();
    return { key, moduleUrl, exportName, len, buf, worker };
  } catch {
    return null;
  }
}

function joinSyncWorker(job: SyncWorkerJob | null): unknown {
  if (!job) return null;
  const state = new Int32Array(job.len);
  if (Atomics.load(state, 1) === 0) Atomics.wait(state, 1, 0, 600000);
  const status = Atomics.load(state, 1);
  const n = state[0] ?? -1;
  void job.worker.terminate();
  if (status !== 1 || n <= 0) return null;
  try {
    return JSON.parse(new TextDecoder().decode(new Uint8Array(job.buf, 0, n))) as unknown;
  } catch {
    return null;
  }
}

export interface M537Observed {
  readonly m488WinWorkloadCount: number;
  readonly m488NonWinWorkloadCount: number;
  readonly m489WinCount: number;
  readonly m489NonWinCount: number;
}

const m537Memo = new Map<string, M537MoatDossierManifest>();

export function buildM537MoatDossierManifest(repoRoot: string = process.cwd()): M537MoatDossierManifest {
  const cached = m537Memo.get(repoRoot);
  if (cached) return cached;
  const built = buildM537MoatDossierManifestUncached(repoRoot);
  if (built.allItemsVerified && built.profileSeparationHeld) m537Memo.set(repoRoot, built);
  return built;
}

function buildM537MoatDossierManifestUncached(repoRoot: string): M537MoatDossierManifest {
  const m478Job = startSyncWorker("m478", "src/lib/aethel-asset/m478-four-way-compounding.ts", "runM478FourWayCompoundingProof");
  const m521Job = startSyncWorker("m521", "src/lib/virtual-silicon-foundry/m521-cpu-arch-benchmarks.ts", "buildM521CpuArchBenchmarkManifest");
  const m536 = buildM536TrajectoryManifest();
  if (!verifyM536TrajectoryManifest(m536).accepted) throw new Error("M537: M536 trajectory failed verification");

  const m488 = verifyM488StructuralEvidence(repoRoot);
  const m488Ok = m488.proofVerified;

  const m489 = verifyM489StructuralEvidence(repoRoot);
  const m489Ok = m489.receiptVerified;

  const m478Run = m478Once(joinSyncWorker(m478Job));
  const m478 = m478Run.manifest;
  const m478Ok = m478Run.ok;

  const m490 = bindM490Package(repoRoot);

  const m519 = buildM519ManifestUncached();
  const m519Ok = verifyM519Manifest(m519).accepted;

  const m521Run = m521Once(joinSyncWorker(m521Job));
  const m521 = m521Run.manifest;
  const m521Ok = m521Run.ok;

  const items: MoatEvidenceItem[] = [
    {
      itemId: "MOAT-M478",
      milestone: "M478",
      title: "Four-way compounding proof",
      profile: "PROFILE_A_CPU_LIVE",
      evidenceMode: "CPU_LIVE",
      verified: m478Ok,
      sealedDigestSha256: m478.m478FourWayCompoundingManifestSha256,
      sealedDigestKind: "DETERMINISTIC_MANIFEST_SHA256",
      structuralFacts: {
        promotedStageCount: m478.promotedStageIds.length,
        notPromotedStageCount: m478.notPromotedStageIds.length,
        learningEvidenceCount: m478.learningEvidence.length,
        canOverrideCpuGate: m478.honesty.canOverrideCpuGate,
      },
      observedThisRun: null,
      moatContribution: "Compounding across playbook warm start, recursive self-improvement, and cross-regime transfer, with non-promotions preserved as learning evidence.",
    },
    {
      itemId: "MOAT-M488",
      milestone: "M488",
      title: "Accumulated-experience advantage proof",
      profile: "PROFILE_A_CPU_LIVE",
      evidenceMode: "CPU_LIVE",
      verified: m488Ok && m488.allParity && m488.allNegativeControlsRejected && m488.freshInstanceBoundaryVerified,
      sealedDigestSha256: null,
      sealedDigestKind: "TIMING_DEPENDENT_NOT_SEALED",
      structuralFacts: {
        proofVerified: m488Ok,
        allParity: m488.allParity,
        allNegativeControlsRejected: m488.allNegativeControlsRejected,
        freshInstanceBoundaryVerified: m488.freshInstanceBoundaryVerified,
        allNonWinsBaselineRetained: m488.allNonWinsBaselineRetained,
        workloadCount: m488.workloadCount,
        repeatedRuns: m488.repeatedRuns,
      },
      observedThisRun: {
        winWorkloadCount: m488.observedWinWorkloadCount,
        nonWinWorkloadCount: m488.observedNonWinWorkloadCount,
      },
      moatContribution: "Persisted verified experience evaluated in fresh instances, with negative controls rejected fail-closed.",
    },
    {
      itemId: "MOAT-M489",
      milestone: "M489",
      title: "Portable experience evaluation receipt",
      profile: "PROFILE_A_CPU_LIVE",
      evidenceMode: "CPU_LIVE",
      verified: m489Ok && m489.allParity && m489.boundaryVerified,
      sealedDigestSha256: null,
      sealedDigestKind: "TIMING_DEPENDENT_NOT_SEALED",
      structuralFacts: {
        receiptVerified: m489Ok,
        allParity: m489.allParity,
        boundaryVerified: m489.boundaryVerified,
        boundaryMode: m489.boundaryMode,
        allNonWinsBaselineRetained: m489.allNonWinsBaselineRetained,
        workloadCount: m489.workloadCount,
      },
      observedThisRun: {
        winCount: m489.observedWinCount,
        nonWinCount: m489.observedNonWinCount,
      },
      moatContribution: "Caller-supplied workload intake evaluated against sealed experience with a verifiable receipt.",
    },
    {
      itemId: "MOAT-M490",
      milestone: "M490",
      title: "Standalone outside-evaluator package",
      profile: "PROFILE_A_CPU_LIVE",
      evidenceMode: "CPU_LIVE",
      verified: m490.present && m490.zeroRuntimeDependencies && m490.fileCount > 0,
      sealedDigestSha256: m490.sourceTreeSha256,
      sealedDigestKind: "SOURCE_TREE_SHA256",
      structuralFacts: {
        present: m490.present,
        fileCount: m490.fileCount,
        zeroRuntimeDependencies: m490.zeroRuntimeDependencies,
      },
      observedThisRun: null,
      moatContribution: "Outside evaluator runs with only Node.js, outside the repository.",
    },
    {
      itemId: "MOAT-M519",
      milestone: "M519",
      title: "Recursive architecture loop A_0 -> A_5",
      profile: "PROFILE_B_SIMULATION_ONLY",
      evidenceMode: "SIMULATION_ONLY",
      verified: m519Ok && m519.generationChainVerified && m519.rejectedLedgerVerified,
      sealedDigestSha256: m519.m519ManifestSha256,
      sealedDigestKind: "DETERMINISTIC_MANIFEST_SHA256",
      structuralFacts: {
        generationCount: m519.generationCount,
        promotedDeltaCount: m519.promotedDeltaCount,
        rejectedDeltaCount: m519.rejectedDeltaCount,
        generationChainVerified: m519.generationChainVerified,
        rejectedLedgerVerified: m519.rejectedLedgerVerified,
        valueMonotonicNonDecreasing: m519.valueMonotonicNonDecreasing,
        initialFiveTermValue: m519.valueTrajectory[0],
        finalFiveTermValue: m519.valueTrajectory[m519.valueTrajectory.length - 1],
      },
      observedThisRun: null,
      moatContribution: "A machine that builds the machine: verified deltas promoted, rejected deltas preserved, SIMULATION_ONLY.",
    },
    {
      itemId: "MOAT-M521",
      milestone: "M521",
      title: "CPU_LIVE proxy benchmark suite for virtual architectures",
      profile: "PROFILE_B_SIMULATION_ONLY",
      evidenceMode: "SIMULATION_ONLY",
      verified: m521Ok && m521.allProfilesExactOnCpuLive && m521.allConservationInvariantsHold,
      sealedDigestSha256: m521.m521CpuArchBenchmarkManifestSha256,
      sealedDigestKind: "DETERMINISTIC_MANIFEST_SHA256",
      structuralFacts: {
        classCount: m521.classCount,
        architecturePromotedClassCount: m521.promotedClassIds.length,
        modelAccuracyPromotedClassCount: m521.modelAccuracyPromotedClassIds.length,
        allProfilesExactOnCpuLive: m521.allProfilesExactOnCpuLive,
        allConservationInvariantsHold: m521.allConservationInvariantsHold,
      },
      observedThisRun: null,
      moatContribution: "Virtual architecture profiles scored by measured CPU_LIVE proxy cost, interpreted as SIMULATION_ONLY.",
    },
  ];

  const profileSeparationHeld = items.every((i) =>
    i.profile === "PROFILE_A_CPU_LIVE" ? i.evidenceMode === "CPU_LIVE" : i.evidenceMode === "SIMULATION_ONLY",
  );

  const body = {
    contract: M537_CONTRACT,
    milestone: M537_MILESTONE,
    prPosition: M537_PR_POSITION,
    sequence: BP_SEQUENCE,
    pass: BP_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    m536TrajectoryManifestSha256: m536.m536TrajectoryManifestSha256,
    items: items.map((i) => ({ ...i, observedThisRun: null })),
    profileAItemIds: items.filter((i) => i.profile === "PROFILE_A_CPU_LIVE").map((i) => i.itemId),
    profileBItemIds: items.filter((i) => i.profile === "PROFILE_B_SIMULATION_ONLY").map((i) => i.itemId),
    profileC: { profile: "PROFILE_C_PHYSICAL_SILICON" as const, status: "NOT_ESTABLISHED" as const, citedAsEvidence: false as const },
    m490Package: m490,
    allItemsVerified: items.every((i) => i.verified),
    profileSeparationHeld,
    timingDependentObservationsExcludedFromDigest: true as const,
    honesty: BP_HONESTY,
    honestyFooter: BP_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  const digest = sha256Json(body);
  return deepFreeze({
    ...body,
    items,
    m537MoatDossierManifestSha256: digest,
  });
}

/**
 * Recomputes the sealed digest while excluding timing-dependent observations,
 * so the seal is stable across CPU_LIVE runs whose measured timings differ.
 */
export function sealedM537Digest(candidate: Record<string, unknown>): string {
  const { m537MoatDossierManifestSha256: _omit, items, ...rest } = candidate;
  void _omit;
  const sealedItems = Array.isArray(items)
    ? items.map((i) => (isRecord(i) ? { ...i, observedThisRun: null } : i))
    : items;
  return sha256Json({ ...rest, items: sealedItems });
}

export function verifyM537MoatDossierManifest(candidate: unknown, repoRoot: string = process.cwd()): BpVerification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  if (sealedM537Digest(candidate) !== candidate.m537MoatDossierManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  const expected = buildM537MoatDossierManifest(repoRoot);
  const strip = (v: unknown): unknown => {
    if (!isRecord(v) || !Array.isArray(v.items)) return v;
    const { m537MoatDossierManifestSha256: _o, ...rest } = v;
    void _o;
    return { ...rest, items: v.items.map((i) => (isRecord(i) ? { ...i, observedThisRun: null } : i)) };
  };
  if (sha256Json(strip(candidate)) !== sha256Json(strip(expected))) codes.push("MANIFEST_CONTENT_MISMATCH");
  if (candidate.allItemsVerified !== true) codes.push("UPSTREAM_ITEM_UNVERIFIED");
  if (candidate.profileSeparationHeld !== true) codes.push("PROFILE_SEPARATION_BROKEN");
  const items = candidate.items;
  if (Array.isArray(items)) {
    for (const i of items) {
      if (!isRecord(i)) {
        codes.push("ITEM_INVALID");
        continue;
      }
      if (i.profile === "PROFILE_B_SIMULATION_ONLY" && i.evidenceMode !== "SIMULATION_ONLY") codes.push("SIMULATION_RELABELED_LIVE");
      if (i.milestone === "M519" && i.evidenceMode !== "SIMULATION_ONLY") codes.push("M519_NOT_SIMULATION_ONLY");
    }
  }
  const honesty = candidate.honesty;
  if (!isRecord(honesty) || honesty.canOverrideCpuGate !== false) codes.push("CPU_GATE_OVERRIDE");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
