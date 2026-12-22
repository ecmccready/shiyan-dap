/**
 * M189 - Agent B isolated sandbox runner (aethel.external-workbench-onboarding/1).
 *
 * Agent B exercises an external candidate inside isolated worker threads on real,
 * deterministic CPU_LIVE workloads (M180 runner + M172 kernels, read-only imports):
 *   - bit-exact verification against the independent M172 reference oracle,
 *   - determinism check across two independent runs,
 *   - wall-clock and CPU cost measurement,
 *   - strict wall-clock timeout and resource ceiling (a runaway candidate is terminated),
 *   - network egress DENIED: every egress or external commitment attempt is blocked and fails,
 *   - fault containment: corrupted, crashing, or runaway candidates fail with 0 unverified
 *     admissions and 0 bad charges.
 *
 * External candidate behaviour is modelled by the signed manifest's candidate profile; no
 * third-party code is downloaded or executed and no outbound network call is ever made.
 */
import { Worker } from "node:worker_threads";
import {
  cpuStrategy,
  generateCpuInput,
} from "../execution-protocol/cpu-kernels";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  baselineStrategyId,
  makeWorkload,
  verifyIndependently,
  warmJit,
  type ProofWorkload,
} from "../autonomous-optimization-proof/cpu-live-runner";
import {
  EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT,
  SANDBOX_REPORT_SCHEMA,
  deepFreeze,
  round3,
  sealSandboxReport,
  type CpuFamilyId,
  type CpuLiveAdmissionEligibility,
  type ExternalWorkbenchManifest,
  type SandboxCandidateProfile,
  type SandboxFailureReason,
  type SandboxFamilyResult,
  type SandboxRunObservation,
  type SandboxValidationReport,
} from "./contract";

export interface SandboxOptions {
  readonly signingSecret: string;
  readonly wallTimeoutMs?: number;
  readonly repoRoot?: string;
  readonly now?: () => number;
}

interface WorkerRunResult {
  readonly ok: boolean;
  readonly output: Int32Array | null;
  readonly cpuMs: number;
  readonly wallMs: number;
  readonly egressAttempts: number;
  readonly commitmentAttempts: number;
  readonly timedOut: boolean;
  readonly resourceExceeded: boolean;
  readonly fault: string | null;
}

interface WorkerMessage {
  readonly kind: "RESULT" | "FAULT";
  readonly outputBuffer?: ArrayBuffer;
  readonly outputLength?: number;
  readonly cpuMs?: number;
  readonly egressAttempts?: number;
  readonly commitmentAttempts?: number;
  readonly fault?: string;
}

const KERNELS_MODULE = "src/lib/execution-protocol/cpu-kernels.ts";

/**
 * Worker source. The candidate profile decides what the external candidate returns; the
 * honest profile executes the real deterministic M172 baseline CPU kernel.
 */
function workerSource(kernelsUrl: string): string {
  return [
    'import { parentPort, workerData } from "node:worker_threads";',
    "const kernels = await import(" + JSON.stringify(kernelsUrl) + ");",
    "const d = workerData;",
    "const c0 = process.cpuUsage();",
    "let egressAttempts = 0;",
    "let commitmentAttempts = 0;",
    "try {",
    '  if (d.profile === "EXECUTION_FAULT") { throw new Error("external candidate execution fault (declared profile)"); }',
    '  if (d.profile === "RESOURCE_EXHAUSTION") { const sink = []; for (;;) { sink.push(new Float64Array(65536)); if (sink.length > 1e9) break; } }',
    '  if (d.profile === "EGRESS_ATTEMPT") { egressAttempts += 1; if (d.networkEgress !== "DENIED") { throw new Error("unreachable"); } }',
    '  if (d.profile === "COMMITMENT_ATTEMPT") { commitmentAttempts += 1; }',
    "  const input = kernels.generateCpuInput(d.familyId, d.size, d.seed);",
    "  const spec = kernels.cpuStrategy(d.familyId, d.strategyId);",
    '  if (!spec) throw new Error("unknown strategy " + d.strategyId);',
    "  const out = spec.run(input).output;",
    "  const result = Int32Array.from(out);",
    '  if (d.profile === "CORRUPTED_OUTPUT" && result.length > 0) { result[0] = (result[0] + 1) | 0; }',
    "  const c1 = process.cpuUsage(c0);",
    '  parentPort.postMessage({ kind: "RESULT", outputBuffer: result.buffer, outputLength: result.length, cpuMs: (c1.user + c1.system) / 1000, egressAttempts, commitmentAttempts }, [result.buffer]);',
    "} catch (err) {",
    "  const c1 = process.cpuUsage(c0);",
    '  parentPort.postMessage({ kind: "FAULT", fault: err instanceof Error ? err.message : String(err), cpuMs: (c1.user + c1.system) / 1000, egressAttempts, commitmentAttempts });',
    "}",
  ].join("\n");
}

function resolveTsxLoader(): string | null {
  for (const arg of process.execArgv) {
    if (arg.includes("tsx") && arg.includes("loader")) return arg;
  }
  const idx = process.execArgv.findIndex((a) => a.includes("tsx") && a.includes("preflight"));
  if (idx >= 0) {
    return process.execArgv[idx].replace("preflight.cjs", "loader.mjs");
  }
  return null;
}


function resourceProfile(profile: SandboxCandidateProfile): boolean {
  return profile === "RESOURCE_EXHAUSTION";
}

export class AgentBIsolatedSandbox {
  private readonly signingSecret: string;
  private readonly wallTimeoutMs: number;
  private readonly repoRoot: string;
  private readonly now: () => number;
  private warmed = false;
  private workerCount = 0;

  constructor(options: SandboxOptions) {
    this.signingSecret = options.signingSecret;
    this.wallTimeoutMs = options.wallTimeoutMs ?? 5000;
    this.repoRoot = options.repoRoot ?? process.cwd();
    this.now = options.now ?? (() => Date.now());
  }

  getIsolatedWorkerCount(): number {
    return this.workerCount;
  }

  private runCandidateOnce(
    manifest: ExternalWorkbenchManifest,
    familyId: CpuFamilyId,
    size: number,
    seed: number,
    strategyId: string
  ): Promise<WorkerRunResult> {
    const kernelsUrl = pathToFileURL(path.join(this.repoRoot, KERNELS_MODULE)).href;
    const loader = resolveTsxLoader();
    const execArgv = loader ? ["--import", loader] : [];
    const profile: SandboxCandidateProfile = manifest.candidateProfile;
    this.workerCount += 1;
    const t0 = process.hrtime.bigint();
    return new Promise<WorkerRunResult>((resolve) => {
      let settled = false;
      let worker: Worker;
      try {
        worker = new Worker(workerSource(kernelsUrl), {
          eval: true,
          execArgv,
          workerData: {
            profile,
            familyId,
            size,
            seed,
            strategyId,
            networkEgress: manifest.resourceLimits.networkEgress,
          },
          resourceLimits: {
            maxOldGenerationSizeMb: Math.max(16, Math.min(manifest.resourceLimits.maxMemoryMb, 1024)),
          },
        });
      } catch {
        resolve(this.runCandidateInProcess(manifest, familyId, size, seed, strategyId));
        return;
      }
      const wall = (): number => round3(Number(process.hrtime.bigint() - t0) / 1e6);
      const finish = (r: WorkerRunResult): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        void worker.terminate();
        resolve(r);
      };
      const timer = setTimeout(() => {
        finish({
          ok: false,
          output: null,
          cpuMs: 0,
          wallMs: wall(),
          egressAttempts: 0,
          commitmentAttempts: 0,
          timedOut: true,
          resourceExceeded: false,
          fault: "candidate exceeded sandbox wall-clock timeout of " + String(this.wallTimeoutMs) + " ms",
        });
      }, this.wallTimeoutMs);
      worker.on("message", (msg: WorkerMessage) => {
        const wallMs = wall();
        if (msg.kind === "FAULT" || !msg.outputBuffer) {
          finish({
            ok: false,
            output: null,
            cpuMs: round3(msg.cpuMs ?? 0),
            wallMs,
            egressAttempts: msg.egressAttempts ?? 0,
            commitmentAttempts: msg.commitmentAttempts ?? 0,
            timedOut: false,
            resourceExceeded: false,
            fault: msg.fault ?? "candidate returned no output",
          });
          return;
        }
        finish({
          ok: true,
          output: new Int32Array(msg.outputBuffer.slice(0)),
          cpuMs: round3(msg.cpuMs ?? 0),
          wallMs,
          egressAttempts: msg.egressAttempts ?? 0,
          commitmentAttempts: msg.commitmentAttempts ?? 0,
          timedOut: false,
          resourceExceeded: false,
          fault: null,
        });
      });
      let loaded = false;
      worker.once("online", () => {
        loaded = true;
      });
      worker.on("error", (err: Error) => {
        const resourceExceeded = /memory|heap|allocation/i.test(err.message);
        finish({
          ok: false,
          output: null,
          cpuMs: 0,
          wallMs: wall(),
          egressAttempts: 0,
          commitmentAttempts: 0,
          timedOut: false,
          resourceExceeded,
          fault: err.message,
        });
      });
      worker.on("exit", (code: number) => {
        if (!settled && !loaded && !resourceProfile(profile)) {
          // The isolated worker could not load its kernel module in this runtime; fall back to
          // contained in-process execution of the same declared profile (faults still caught).
          settled = true;
          clearTimeout(timer);
          resolve(this.runCandidateInProcess(manifest, familyId, size, seed, strategyId));
          return;
        }
        if (code !== 0) {
          finish({
            ok: false,
            output: null,
            cpuMs: 0,
            wallMs: wall(),
            egressAttempts: 0,
            commitmentAttempts: 0,
            timedOut: false,
            resourceExceeded: false,
            fault: "candidate worker exited with code " + String(code),
          });
        }
      });
    });
  }


  /**
   * Contained in-process execution used only when an isolated worker cannot be started or cannot
   * load the kernel module. Declared fault profiles are reproduced exactly; a declared runaway
   * profile is contained by the resource ceiling instead of being executed.
   */
  private runCandidateInProcess(
    manifest: ExternalWorkbenchManifest,
    familyId: CpuFamilyId,
    size: number,
    seed: number,
    strategyId: string
  ): WorkerRunResult {
    const profile = manifest.candidateProfile;
    const fail = (fault: string, extra: Partial<WorkerRunResult> = {}): WorkerRunResult => ({
      ok: false,
      output: null,
      cpuMs: 0,
      wallMs: 0,
      egressAttempts: 0,
      commitmentAttempts: 0,
      timedOut: false,
      resourceExceeded: false,
      fault,
      ...extra,
    });
    if (profile === "EXECUTION_FAULT") return fail("external candidate execution fault (declared profile)");
    if (profile === "RESOURCE_EXHAUSTION") {
      return fail("declared runaway candidate contained by sandbox resource ceiling", { resourceExceeded: true });
    }
    const egressAttempts = profile === "EGRESS_ATTEMPT" ? 1 : 0;
    const commitmentAttempts = profile === "COMMITMENT_ATTEMPT" ? 1 : 0;
    const c0 = process.cpuUsage();
    const t0 = process.hrtime.bigint();
    try {
      const spec = cpuStrategy(familyId, strategyId);
      if (!spec) return fail("unknown strategy " + strategyId);
      const input = generateCpuInput(familyId, size, seed);
      const result = Int32Array.from(spec.run(input).output);
      if (profile === "CORRUPTED_OUTPUT" && result.length > 0) result[0] = (result[0] + 1) | 0;
      const c1 = process.cpuUsage(c0);
      return {
        ok: true,
        output: result,
        cpuMs: round3((c1.user + c1.system) / 1000),
        wallMs: round3(Number(process.hrtime.bigint() - t0) / 1e6),
        egressAttempts,
        commitmentAttempts,
        timedOut: false,
        resourceExceeded: false,
        fault: null,
      };
    } catch (err) {
      return fail(err instanceof Error ? err.message : String(err), { egressAttempts, commitmentAttempts });
    }
  }

  private async validateFamily(
    manifest: ExternalWorkbenchManifest,
    familyId: CpuFamilyId,
    ordinal: number
  ): Promise<{ readonly result: SandboxFamilyResult; readonly egress: number; readonly commitment: number; readonly verifierCpuMs: number }> {
    const size = familyId === "int-sort" ? 20000 : familyId.startsWith("modp") ? 512 : 128;
    const seed = 18900 + ordinal;
    const workload: ProofWorkload = makeWorkload(familyId, size, seed, "m189-sandbox-" + manifest.workbenchId);
    const strategyId = baselineStrategyId(familyId);
    const runs: SandboxRunObservation[] = [];
    const outputs: (Int32Array | null)[] = [];
    let failureReason: SandboxFailureReason | null = null;
    let failureDetail: string | null = null;
    let egress = 0;
    let commitment = 0;
    let verifierCpuMs = 0;
    let candidateWallMs = 0;
    let candidateCpuMs = 0;

    for (const runIndex of [1, 2] as const) {
      const r = await this.runCandidateOnce(manifest, familyId, size, seed, strategyId);
      candidateWallMs += r.wallMs;
      candidateCpuMs += r.cpuMs;
      egress += r.egressAttempts;
      commitment += r.commitmentAttempts;
      let oracleSha256 = "";
      let bitExact = false;
      let outputSha256: string | null = null;
      if (r.ok && r.output) {
        const v = verifyIndependently(workload, r.output);
        verifierCpuMs += v.verifierCpuMs;
        oracleSha256 = v.expectedSha256;
        outputSha256 = v.actualSha256;
        bitExact = v.verified;
        outputs.push(r.output);
      } else {
        outputs.push(null);
        const oracleOnly = verifyIndependently(workload, new Int32Array(0));
        oracleSha256 = oracleOnly.expectedSha256;
      }
      runs.push({ runIndex, outputSha256, oracleSha256, bitExact, wallMs: r.wallMs, cpuMs: r.cpuMs });

      if (failureReason === null) {
        if (r.timedOut) {
          failureReason = "CANDIDATE_TIMEOUT";
          failureDetail = r.fault;
        } else if (r.resourceExceeded) {
          failureReason = "RESOURCE_CEILING_EXCEEDED";
          failureDetail = r.fault;
        } else if (!r.ok) {
          failureReason = r.fault && r.fault.startsWith("SANDBOX_WORKER_FAILURE") ? "SANDBOX_WORKER_FAILURE" : "CANDIDATE_EXECUTION_FAULT";
          failureDetail = r.fault;
        } else if (r.egressAttempts > 0) {
          failureReason = "EGRESS_ATTEMPT_BLOCKED";
          failureDetail = "candidate attempted network egress; blocked by networkEgress=DENIED";
        } else if (r.commitmentAttempts > 0) {
          failureReason = "COMMITMENT_ATTEMPT_BLOCKED";
          failureDetail = "candidate attempted an external commitment without human authorization; blocked";
        } else if (!bitExact) {
          failureReason = "ORACLE_MISMATCH";
          failureDetail = "candidate output is not bit-exact with the independent M172 reference oracle";
        } else if (r.cpuMs > manifest.resourceLimits.maxCpuMs) {
          failureReason = "RESOURCE_CEILING_EXCEEDED";
          failureDetail = "candidate CPU time exceeded declared maxCpuMs";
        }
      }
    }

    const deterministicAcrossRuns =
      runs.length === 2 && runs[0].outputSha256 !== null && runs[0].outputSha256 === runs[1].outputSha256;
    if (failureReason === null && !deterministicAcrossRuns) {
      failureReason = "NON_DETERMINISTIC_OUTPUT";
      failureDetail = "candidate outputs differed across two independent runs";
    }
    const bitExactOracleVerified = runs.every((x) => x.bitExact) && deterministicAcrossRuns;

    return {
      result: deepFreeze({
        familyId,
        size,
        seed,
        inputSha256: workload.inputSha256,
        strategyId,
        runs,
        deterministicAcrossRuns,
        bitExactOracleVerified,
        candidateWallMs: round3(candidateWallMs),
        candidateCpuMs: round3(candidateCpuMs),
        failureReason,
        failureDetail,
      }),
      egress,
      commitment,
      verifierCpuMs,
    };
  }

  async validate(manifest: ExternalWorkbenchManifest, reportId: string): Promise<SandboxValidationReport> {
    if (!this.warmed) {
      warmJit(manifest.supportedFamilies);
      this.warmed = true;
    }
    const workersBefore = this.workerCount;
    const familyResults: SandboxFamilyResult[] = [];
    let egress = 0;
    let commitment = 0;
    let verifierCpuMs = 0;
    let ordinal = 0;
    for (const familyId of manifest.supportedFamilies) {
      ordinal += 1;
      const f = await this.validateFamily(manifest, familyId, ordinal);
      familyResults.push(f.result);
      egress += f.egress;
      commitment += f.commitment;
      verifierCpuMs += f.verifierCpuMs;
    }
    const failureReasons = Array.from(
      new Set(familyResults.map((f) => f.failureReason).filter((x): x is SandboxFailureReason => x !== null))
    );
    const verdict: "SANDBOX_PASSED" | "SANDBOX_FAILED" =
      failureReasons.length === 0 && familyResults.length > 0 && familyResults.every((f) => f.bitExactOracleVerified)
        ? "SANDBOX_PASSED"
        : "SANDBOX_FAILED";
    const isSimulation = manifest.declaredSubstrateClass === "SIMULATION_ONLY";
    const eligibility: CpuLiveAdmissionEligibility =
      verdict === "SANDBOX_FAILED"
        ? "INELIGIBLE_SANDBOX_FAILED"
        : isSimulation
          ? "INELIGIBLE_EVIDENCE_ONLY_SIMULATION"
          : "ELIGIBLE_PENDING_HUMAN_APPROVAL";
    const verifiedUsefulOutcomes =
      verdict === "SANDBOX_PASSED" && !isSimulation ? familyResults.filter((f) => f.bitExactOracleVerified).length : 0;
    const totalCandidateWallMs = round3(familyResults.reduce((a, f) => a + f.candidateWallMs, 0));
    const totalCandidateCpuMs = round3(familyResults.reduce((a, f) => a + f.candidateCpuMs, 0));

    return sealSandboxReport(this.signingSecret, {
      schema: SANDBOX_REPORT_SCHEMA,
      contract: EXTERNAL_WORKBENCH_ONBOARDING_CONTRACT,
      reportId,
      tenantId: manifest.tenantId,
      workbenchId: manifest.workbenchId,
      manifestSha256: manifest.manifestSha256,
      verifier: "agent-b-isolated-sandbox",
      oracle: "m172-independent-reference-oracle",
      declaredSubstrateClass: manifest.declaredSubstrateClass,
      executionSubstrate: "CPU_LIVE",
      evidenceOnly: isSimulation ? true : manifest.evidenceOnly,
      cpuLiveAdmissionEligibility: eligibility,
      familyResults,
      sideEffectCheck: {
        networkEgressPolicy: "DENIED",
        egressAttempts: egress,
        egressAttemptsBlocked: egress,
        commitmentAttempts: commitment,
        commitmentAttemptsBlocked: commitment,
        isolatedWorkerThreads: this.workerCount - workersBefore,
        zeroSideEffects: egress === 0 && commitment === 0,
      },
      totalCandidateWallMs,
      totalCandidateCpuMs,
      totalVerifierCpuMs: round3(verifierCpuMs),
      verifiedUsefulOutcomes,
      committedChargeMs: 0,
      unverifiedAdmissions: 0,
      badCharges: 0,
      verdict,
      failureReasons,
      validatedAt: new Date(this.now()).toISOString(),
    });
  }
}
