/**
 * AR-5 — Real Resource Dispatch, after AR-4 (MET). Pre-registered experiment on the real machine the bot runs on: an
 * execution adapter (Workbench B) dispatches real, bounded, verifiable computational jobs to CPU allocations (the main thread,
 * or 1, N/2, N worker threads) and measures real wall-clock time and resource use; Workspace A selects an allocation per job
 * from size, memory demand, expected latency, and cost, with constants derived only from a separately committed calibration
 * run, and writes verified outcomes to the existing `.self()` store. Does adaptive selection, every orchestration and
 * measurement cost and its calibration (learning) cost included, produce a lower total measured cost than the best fixed
 * allocation, with every output bit-exact against an independent reference? No GPU is available on this machine (declared
 * before any run); no GPU number is produced. Real execution on a general-purpose CPU; not 4D-SCP hardware; Level 4 untouched.
 */
import { existsSync, readFileSync } from "node:fs";
import { arch, cpus, platform, release, totalmem, type as osType } from "node:os";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { seal, sha256Text, stableJson } from "../hash";
import { SCP_STUB_KIND, SCP_STUB_LABEL } from "../virtual-silicon/skip-recovery";
import { ALLOCATIONS_AR5, BOUND_RULE_AR5, LOGICAL_CORES_AR5, PHASE_KEYS_AR5, PRICE_RULE_AR5, WORKER_HEAP_LIMIT_MB_AR5, coreSecondsOfPhasesAR5, costOfPhasesAR5, executeAR5, liveWorkersAR5, loadAverageAR5, machineBusySecondsAR5, peakRssBytesAR5, processCpuSecondsAR5, resetPeakRssAR5, spawnedWorkersAR5, wallOfPhasesAR5, type AllocationIdAR5, type AttemptAR5, type PhasesAR5 } from "./dispatch-ar5";
import { FORBIDDEN_TOKENS_AR5, KERNEL_SOURCE_AR5, WORKER_SOURCE_AR5, inputsFor, referenceOutput, sha256Bytes } from "./kernels-ar5";
import { MEMORY_BUDGET_CAP_AR5, MEMORY_BUDGET_RULE_AR5, OUTCOME_ENCODING_AR5, OutcomeMemoryAR5, POLICY_RULE_AR5, WORK_RULE_AR5, boundNsAR5, decideAR5, deriveConstantsAR5, type CalibrationMedianAR5, type ConstantsAR5, type DecisionAR5, type MemoryEventAR5 } from "./policy-ar5";
import { BOOTSTRAP_RESAMPLES_AR5, BOOTSTRAP_SEED_AR5, CALIBRATION_JOBS_AR5, CALIBRATION_SEEDS_AR5, CALIBRATION_TRIALS_AR5, CALIBRATION_WARMUPS_AR5, ORDER_SEED_AR5, ROUNDS_AR5, SMOKE_CALIBRATION_JOBS_AR5, SMOKE_SEEDS_AR5, SMOKE_TEST_JOBS_AR5, TEST_JOBS_AR5, TEST_SEEDS_AR5, WARMUP_ROUNDS_AR5, type JobAR5 } from "./suite-ar5";
import { splitmix32 } from "./kernels-ar5";

export const AR5_PREREG_PATH = "fixtures/capability/ar-5-prereg.json";
export const AR5_CALIBRATION_PATH = "fixtures/capability/ar-5-calibration.json";
export const AR5_FIXTURE_PATH = "fixtures/capability/ar-5.json";
export const AR5_RUN_COMMAND = "npm run agent-runtime:ar5";
export const AR5_CHECK_COMMAND = "npm run check:agent-runtime-ar5";
export const AR5_NAME = "AR-5 — Real Resource Dispatch";
export const AR5_QUESTION = "On the real machine the bot runs on, does Workspace A's adaptive selection of a CPU allocation per job (inline, 1, N/2, or N worker threads), with its calibration cost and every orchestration and measurement cost included, produce a lower total measured cost (wall-clock x declared price proxy) than the best fixed allocation on a pre-declared suite of real, bounded, verifiable computational jobs, every output bit-exact against an independent reference?";

/** Engine files whose sha256 is sealed in the AR-5 preregistration; none may change after the seal commit. */
export const SEALED_FILES_AR5 = [
  "src/lib/capability/engine/agent-runtime/kernels-ar5.ts",
  "src/lib/capability/engine/agent-runtime/suite-ar5.ts",
  "src/lib/capability/engine/agent-runtime/dispatch-ar5.ts",
  "src/lib/capability/engine/agent-runtime/policy-ar5.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar5.ts",
  "scripts/agent-runtime-ar5.ts",
] as const;

/** AR-4 (MET) is preserved unchanged: its committed fixture and preregistration files must keep these sha256. */
export const AR4_FIXTURE_FILE_SHA256 = "45c4ae70bedb6b0452bfce8bf3b5399de8206bf9cc930a4e7503addfcb862703";
export const AR4_PREREG_HASH = "2f5d814bfb831ce1878c7ef2abb232b608210a61b23c1bf449fcc2ebb7c56b55";

export type VerdictAR5 = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";
export const ARMS_AR5 = ["adaptive", "inline", "w1", "w4", "w8"] as const;
export type ArmAR5 = (typeof ARMS_AR5)[number];
export const FIXED_ARMS_AR5 = ["inline", "w1", "w4", "w8"] as const;

export const HONEST_STATEMENT_AR5 =
  "This measures real execution of real jobs on one shared, virtualized 8-core machine. The suite is CONSTRUCTED to span regimes where different allocations should be cheapest (tiny jobs where spawning workers is pure overhead, large parallel jobs, an inherently sequential hash chain, memory-heavy jobs), so it tests whether the policy identifies the right allocation from a separate calibration and pays for its calibration and orchestration out of measured savings; it does not test whether real workloads have this mix. The price proxy is declared, not a market price; wall-clock timings are machine-specific, noisy, and not byte-reproducible. No GPU exists on this machine, so the comparison is adaptive CPU selection against fixed CPU allocations only; no GPU number is produced or implied.";

export const MEASUREMENT_RULE_AR5 =
  "Measurement (declared): every phase is timed with process.hrtime.bigint() (monotonic, nanoseconds, shared by the main thread and its worker threads): Workspace A's memory read and decision (adaptive only), output allocation (prepare), worker spawn until every worker reports ready, dispatch until the first part starts computing, compute until the last part ends, collect until the last result arrives on the main thread, terminate until every worker has exited, combine (merge, partial-result reduction), verification (SHA-256 of the delivered bytes and comparison with the reference hash), and the `.self()` memory write (adaptive only). Timer overhead is inside every measured wall-clock (the per-call cost is measured over 100,000 calls and reported). Per trial: process CPU seconds (process.cpuUsage, all threads), peak RSS (VmHWM after resetting it with /proc/self/clear_refs), and the 1/5/15-minute load average (os.loadavg) at the start and end. Inputs are generated from the job's seeds once per run before any trial and are not charged; reference outputs are computed once by the independent single-threaded references before any trial and are not charged to any arm (every arm pays the same verification). Warmups: one full warmup round (every job, every arm) before the measured rounds, excluded from every total and disclosed in the fixture. Trials: 10 measured rounds; in every round every job runs once on every arm (adaptive, inline, w1, w4, w8) in an order shuffled by Fisher-Yates on splitmix32(order seed + round). Summary statistic: the SUM of measured cost over all measured trials of an arm (the adaptive arm's sum plus its calibration cost). Pure wall-clock sums and core-second sums are reported as secondary figures.";

export const CALIBRATION_RULE_AR5 =
  "Calibration (pre-registered here; run after the seal commit and committed, sealed with its own hash, before any test trial): the 18 calibration jobs (three sizes per kind, sizes and seeds disjoint from the test suite) run on every allocation: one warmup pass then 2 measured passes, each pass every (job, allocation) once in a seeded shuffled order (order seed = the first calibration seed), bound 60 s per trial. For every (job, allocation) the medians of the measured trials' cost, wall-clock, and peak RSS are recorded; the policy constants are derived from them by the declared formula (POLICY_RULE: per kind and allocation, ordinary least squares against critical-path work; floor = smallest median; per-worker memory overhead = median over worker trials of (peak RSS - the same job's inline peak RSS) / k). Learning cost charged to the adaptive arm's primary total: the measured cost of EVERY calibration trial, warmups included, plus the measured fitting time at the 1-core price; reported separately too.";

export const NOISE_RULE_AR5 =
  "Noise rule (declared): the box is shared. Foreign CPU load per measured round = (machine busy CPU seconds from /proc/stat, steal included, minus this process's CPU seconds) / the round's wall-clock seconds. The run passes the noise rule if the mean foreign load over the measured rounds is at most 1.0 core and no measured round exceeds 2.0 cores. Load averages are recorded per trial (they include this run's own threads, so they are reported, not used by the rule).";

export const VERDICT_RULE_AR5 =
  "Verdict (declared before any run), applied in order: (1) any delivered output of any arm that does not match its reference SHA-256 -> NOT MET; (2) any memory probe not refused as declared -> NOT MET; (3) any measured trial failed (two failed attempts) or the noise rule fails -> INSUFFICIENT_EVIDENCE; (4) adaptive total (measured trials + calibration cost) >= best fixed total -> NOT MET; (5) paired bootstrap: cells = (job, measured round); d = cost of the best fixed arm - cost of the adaptive arm in that cell; statistic = sum of 130 cells resampled with replacement - calibration cost; B = 10,000 resamples, splitmix32 seeded with the bootstrap seed (index = next() mod 130); 95% CI = [sorted[249], sorted[9749]]; MET if the lower bound > 0; NOT MET if the upper bound <= 0; otherwise INSUFFICIENT_EVIDENCE. Best fixed allocation = the fixed arm with the least total over the same measured trials (ties: fewer cores held).";

export const SUCCESS_RULE_AR5 =
  "Success condition (the owner's, made exact): on the pre-declared 13-job test suite, the adaptive arm's total measured cost (wall-clock x the declared price proxy), with every orchestration and measurement cost counted (decision, `.self()` memory read and write, output allocation, spawn, dispatch, collect, terminate, combine, verification, timer calls, killed attempts) and its calibration cost added, is below the best fixed allocation's total, with every output bit-exact against the independent reference, and the bootstrap CI excludes 0 (VERDICT_RULE).";

export const PROBE_RULE_AR5 =
  "Probes (after the measured rounds, outside every total, reported): P1 a `.self()` record whose stored cell state is altered is refused at recall (store admission rejects it) and the remembered costs do not change; P2 a receipt whose cost word is altered is refused (the store has no such admitted record); P3 an outcome whose delivered output does not match the reference hash is refused at the write gate; P4 an outcome of an attempt that did not complete is refused at the write gate; P5 overrun: a job dispatched with a 1 ms bound is killed (every worker terminated), counted, and retried once at the fallback bound; P6 heap bound: a worker that allocates without limit is stopped by its V8 heap limit (worker error), counted, and the job retried; P7 cleanup: no worker is alive after the run; P8 the kernel and worker source contain no network, file, process, or dynamic-code token.";

export const CAVEATS_AR5 = [
  "Shared box: other processes run on this machine; the noise rule bounds foreign load but cannot remove it, and timings will differ on re-measurement.",
  "Single machine, single virtualized 8-core Intel Xeon (KVM); no claim about other machines.",
  "The price proxy (1 + cores held / 8 per second) is declared, not a market price; under pure core-seconds or pure wall-clock the ranking can differ (both are reported).",
  "No GPU on this machine: no GPU allocation exists and no GPU number is produced.",
  "The suite is constructed to contain jobs where different allocations are best; it does not show that real workloads have this mix.",
  "Memory bounds: worker V8 heaps are limited; SharedArrayBuffer inputs and outputs are bounded by declared sizes, not by the operating system; the inline allocation cannot be pre-empted.",
  "Peak RSS is process-wide (all job inputs are resident); per-trial peaks are reported, not priced.",
  "The `.self()` record check words are the V0/V1.0 witness chain, not a cryptographic signature; a forger who recomputes the chain could pass it.",
];

export const HARDWARE_NOTE_AR5 =
  "General-purpose CPU dispatch on the bot's own machine; this is not 4D-SCP hardware and involves no board. V1.5 Hardware correspondence stays PROPOSED and is a separate track. Physical board power: unmeasured — needs real board.";
export const STRATEGIC_AR5 =
  "Pipeline-first. Not a customer-facing product; customer acquisition is later and not claimed; customer feedback is not a development gate. V1.5 Hardware correspondence stays PROPOSED (separate track). Physical board power is unmeasured: needs real board. 4D-SCP is a research stub, not integrated (4D-SCP STUB). Acquisition gate LOCKED (0 of 5). Level 4 untouched. No PHI. No clinical claims.";

/** Written before the seal, after the pre-seal smoke test (no change to anything else after it). */
export const SMOKE_DISCLOSURE_AR5 =
  "Everything run before the seal, none of it on the test or calibration suites or seeds: (a) Step 0 machine inventory (lscpu, /proc, /sys PCI classes, GPU device nodes and ICDs, Node version); (b) a mechanism check with no workload timing: a `.self()` record written, persisted, re-loaded and admitted, a tampered record refused, /proc/self/clear_refs peak-RSS reset, an eval worker spawned with execArgv []; (c) kernel correctness tests on TINY inputs only (matmul n 7, chain 5 x 3, sort 37, sieve 1000, cell 11, gather 2^6 x 50, seeds 12345/67890): every kernel under partitions 1, 3, 4 and on every allocation matched its reference; no timings were printed or examined; (d) ONE smoke run of the complete pipeline on the SMOKE suites only (12 smoke calibration jobs, 9 smoke test jobs, sizes and seeds disjoint from the calibration and test suites; smoke seeds 31090001 + 10k, order seed 31099903, bootstrap seed 31099907; 2 calibration trials + 1 warmup; 3 measured rounds + 1 warmup), run after the test suite, calibration suite, allocations, price, bounds, policy, rounds, noise rule, and verdict rule were written and not changed afterwards. Smoke result (not an AR-5 result): every output verified; probes P1-P8 behaved as declared; noise rule passed (mean foreign load 0.20 cores); the adaptive arm's measured total 2.6120 was below every fixed arm (inline 3.0024, best; w4 3.3415; w1 4.5614; w8 4.8599), but the smoke calibration cost 8.2016 made the adaptive total 10.8137, so the smoke verdict was NOT MET (C: adaptive total >= best fixed). Adaptive chose inline for the tiny, the sequential chain, the cell and gather jobs and w4 for the large chain, sort, and sieve jobs. The only edits after the smoke run: this disclosure, and removing three unused imports and one unused lint directive (no behavior change).";

// ---------------------------------------------------------------------------
// Machine inventory (Step 0)

function tryRun(cmd: string, args: string[]): string | null {
  try { return execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 }).trim(); } catch { return null; }
}

export function machineInventoryAR5() {
  const meminfo = readFileSync("/proc/meminfo", "utf8");
  const kb = (key: string) => Number(new RegExp(`${key}:\\s+(\\d+)`).exec(meminfo)?.[1] ?? -1) * 1024;
  const cpuinfo = readFileSync("/proc/cpuinfo", "utf8");
  const physical = new Set(cpuinfo.split("\n\n").filter((b) => b.includes("processor")).map((b) => `${/physical id\s*:\s*(\d+)/.exec(b)?.[1]}:${/core id\s*:\s*(\d+)/.exec(b)?.[1]}`)).size;
  const pci = existsSync("/sys/bus/pci/devices") ? (tryRun("sh", ["-c", "for d in /sys/bus/pci/devices/*; do echo \"$(cat $d/class) $(cat $d/vendor) $(cat $d/device)\"; done"]) ?? "").split("\n").filter(Boolean) : [];
  const display = pci.filter((line) => line.startsWith("0x03"));
  const devNvidia = (tryRun("sh", ["-c", "ls /dev/nvidia* 2>/dev/null"]) ?? "").split("\n").filter(Boolean);
  const devDri = existsSync("/dev/dri");
  const nvidiaSmi = tryRun("sh", ["-c", "command -v nvidia-smi"]);
  const vulkanIcd = existsSync("/usr/share/vulkan/icd.d") || existsSync("/etc/vulkan/icd.d");
  const openclIcd = existsSync("/etc/OpenCL/vendors");
  const loaders = (tryRun("sh", ["-c", "/sbin/ldconfig -p 2>/dev/null | grep -iE 'libcuda|libvulkan|libOpenCL|libnvidia' | awk '{print $1}'"]) ?? "").split("\n").filter(Boolean);
  const webgpu = typeof (globalThis as { navigator?: { gpu?: unknown } }).navigator?.gpu !== "undefined";
  const usable = display.length > 0 || devNvidia.length > 0 || devDri || nvidiaSmi !== null;
  return {
    cpu_model: cpus()[0]?.model ?? "unknown",
    logical_cores: cpus().length,
    physical_cores: physical,
    threads_per_core: physical > 0 ? cpus().length / physical : null,
    hypervisor: /hypervisor/.test(cpuinfo) ? "yes (CPU flag hypervisor)" : "no",
    ram_total_bytes: totalmem(),
    mem_available_bytes: kb("MemAvailable"),
    swap_total_bytes: kb("SwapTotal"),
    os: `${osType()} ${release()} ${arch()} (${platform()})`,
    os_release: (/PRETTY_NAME="([^"]+)"/.exec(existsSync("/etc/os-release") ? readFileSync("/etc/os-release", "utf8") : "")?.[1]) ?? "unknown",
    node: process.version,
    v8: process.versions.v8,
    gpu: {
      usable,
      statement: usable ? "a GPU device is present" : "NO usable GPU: no PCI display-class device, no /dev/nvidia*, no /dev/dri, no nvidia-smi, no Vulkan or OpenCL ICD (loader libraries alone are present), no WebGPU in Node",
      pci_display_devices: display,
      pci_devices: pci,
      dev_nvidia: devNvidia,
      dev_dri: devDri,
      nvidia_smi: nvidiaSmi,
      vulkan_icd: vulkanIcd,
      opencl_icd: openclIcd,
      gpu_loader_libraries: loaders,
      webgpu_in_node: webgpu,
    },
  };
}
export type InventoryAR5 = ReturnType<typeof machineInventoryAR5>;

// ---------------------------------------------------------------------------
// Preregistration

function suiteRows(jobs: readonly JobAR5[]) {
  return jobs.map((job) => ({ id: job.id, params: job.params, regime: job.regime, seeds: job.seeds }));
}

export function codeHashesAR5(root: string): Record<string, string> {
  return Object.fromEntries(SEALED_FILES_AR5.map((rel) => [rel, sha256Text(readFileSync(join(root, rel), "utf8"))]));
}

/** Every preregistered field except the machine inventory observed at seal time (which is recorded once, by the seal). */
export function preregistrationCoreAR5(root: string) {
  return {
    milestone: "AR-5",
    name: AR5_NAME,
    question: AR5_QUESTION,
    builds_on: { ar4: { verdict: "MET", preregistrationHash: AR4_PREREG_HASH, fixture_file_sha256: AR4_FIXTURE_FILE_SHA256, preserved: "AR-4 fixture, preregistration, engines, and section are not modified" } },
    honest_statement: HONEST_STATEMENT_AR5,
    gpu_declaration: "No usable GPU on the execution machine (Step 0 inventory below). AR-5 therefore compares adaptive CPU selection against fixed CPU allocations only. No GPU allocation, GPU timing, or GPU price is produced, simulated, or implied.",
    allocations: ALLOCATIONS_AR5,
    logical_cores_declared: LOGICAL_CORES_AR5,
    price_rule: PRICE_RULE_AR5,
    bound_rule: BOUND_RULE_AR5,
    worker_heap_limit_mb: WORKER_HEAP_LIMIT_MB_AR5,
    measurement_rule: MEASUREMENT_RULE_AR5,
    noise_rule: NOISE_RULE_AR5,
    policy_rule: POLICY_RULE_AR5,
    work_rule: WORK_RULE_AR5,
    memory_budget_rule: MEMORY_BUDGET_RULE_AR5,
    memory_budget_cap_bytes: MEMORY_BUDGET_CAP_AR5,
    outcome_memory: OUTCOME_ENCODING_AR5,
    calibration_rule: CALIBRATION_RULE_AR5,
    verdict_rule: VERDICT_RULE_AR5,
    success: SUCCESS_RULE_AR5,
    probes: PROBE_RULE_AR5,
    test_suite: suiteRows(TEST_JOBS_AR5),
    calibration_suite: suiteRows(CALIBRATION_JOBS_AR5),
    smoke_suites: { calibration: suiteRows(SMOKE_CALIBRATION_JOBS_AR5), test: suiteRows(SMOKE_TEST_JOBS_AR5) },
    seeds: { test: TEST_SEEDS_AR5, calibration: CALIBRATION_SEEDS_AR5, smoke: SMOKE_SEEDS_AR5, order_seed: ORDER_SEED_AR5, bootstrap_seed: BOOTSTRAP_SEED_AR5, rule: "fresh: prefixes 3107 (test), 3108 (calibration), 3109 (smoke) occur nowhere in the repository or its history before AR-5; none starts with 1406, 1506, 1853, 2207, 2311, or 2419" },
    rounds: ROUNDS_AR5,
    warmup_rounds: WARMUP_ROUNDS_AR5,
    calibration_trials: CALIBRATION_TRIALS_AR5,
    calibration_warmups: CALIBRATION_WARMUPS_AR5,
    bootstrap_resamples: BOOTSTRAP_RESAMPLES_AR5,
    kernel_source_sha256: sha256Text(KERNEL_SOURCE_AR5),
    worker_source_sha256: sha256Text(WORKER_SOURCE_AR5),
    forbidden_tokens: FORBIDDEN_TOKENS_AR5,
    pre_seal_smoke_tests: SMOKE_DISCLOSURE_AR5,
    caveats: CAVEATS_AR5,
    hardware_note: HARDWARE_NOTE_AR5,
    strategic_constraints: STRATEGIC_AR5,
    commit_order: "seal commit (this preregistration and the sealed code) -> calibration commit (ar-5-calibration.json only) -> run commit (ar-5.json only) -> post-run commit (page, check, guards)",
    runtime: { code_sha256: codeHashesAR5(root) },
    results_of_this_milestone_forbidden_in_this_file: true,
  };
}

export function sealAR5(root: string, inventory: InventoryAR5): { text: string; hash: string } {
  return seal({ ...preregistrationCoreAR5(root), machine_inventory_at_seal: inventory }, "preregistrationHash");
}

// ---------------------------------------------------------------------------
// Trials

export type TrialAR5 = {
  readonly stage: "calibration-warmup" | "calibration" | "warmup" | "measured" | "probe";
  readonly round: number;
  readonly job: string;
  readonly arm: ArmAR5 | AllocationIdAR5;
  readonly allocation: AllocationIdAR5;
  readonly held: number;
  readonly ok: boolean;
  readonly phases: PhasesAR5;
  readonly cost: number;
  readonly wall: number;
  readonly coreSeconds: number;
  readonly cpuSeconds: number;
  readonly peakRssBytes: number;
  readonly loadStart: readonly number[];
  readonly loadEnd: readonly number[];
  readonly attempts: readonly AttemptAR5[];
  readonly outputSha256: string | null;
  readonly verified: boolean;
  readonly workerComputeNs: readonly number[];
  readonly timerCalls: number;
  readonly liveWorkersAfter: number;
  readonly decision: DecisionAR5 | null;
};

type Prepared = { job: JobAR5; inputs: SharedArrayBuffer[]; referenceSha256: string };

export function prepareJobsAR5(jobs: readonly JobAR5[]): Prepared[] {
  return jobs.map((job) => {
    const inputs = inputsFor(job.params, job.seeds);
    return { job, inputs, referenceSha256: sha256Bytes(referenceOutput(job.params, job.seeds, inputs)) };
  });
}

function shuffle<T>(items: T[], seed: number): T[] {
  const next = splitmix32(seed);
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) { const j = next() % (i + 1); const t = out[i]!; out[i] = out[j]!; out[j] = t; }
  return out;
}

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

async function measured(stage: TrialAR5["stage"], round: number, prepared: Prepared, arm: TrialAR5["arm"], allocationId: AllocationIdAR5, boundNs: number, pre: { decision: number; memoryRead: number; decisionRecord: DecisionAR5 | null }, afterWrite: ((exec: { verified: boolean; sha: string | null; ok: boolean; cost: number }) => number) | null, probe: string | null = null): Promise<TrialAR5> {
  const allocation = ALLOCATIONS_AR5.find((a) => a.id === allocationId)!;
  const exec = await executeAR5(prepared.job.params, prepared.job.seeds, prepared.inputs, allocation, boundNs, prepared.referenceSha256, probe);
  const phases: PhasesAR5 = { decision: pre.decision, memoryRead: pre.memoryRead, ...exec.phases, memoryWrite: 0 };
  if (afterWrite) phases.memoryWrite = afterWrite({ verified: exec.verified, sha: exec.outputSha256, ok: exec.ok, cost: costOfPhasesAR5(phases, allocation.held) });
  return {
    stage, round, job: prepared.job.id, arm, allocation: allocationId, held: allocation.held, ok: exec.ok, phases,
    cost: costOfPhasesAR5(phases, allocation.held), wall: wallOfPhasesAR5(phases), coreSeconds: coreSecondsOfPhasesAR5(phases, allocation.held),
    cpuSeconds: 0, peakRssBytes: 0, loadStart: [], loadEnd: [], attempts: exec.attempts, outputSha256: exec.outputSha256, verified: exec.verified,
    workerComputeNs: exec.workerComputeNs, timerCalls: exec.timerCalls, liveWorkersAfter: -1, decision: pre.decisionRecord,
  };
}

async function instrumented(run: () => Promise<TrialAR5>): Promise<TrialAR5> {
  resetPeakRssAR5();
  const loadStart = loadAverageAR5();
  const cpu0 = processCpuSecondsAR5();
  const trial = await run();
  const cpuSeconds = processCpuSecondsAR5() - cpu0;
  const peakRssBytes = peakRssBytesAR5();
  const loadEnd = loadAverageAR5();
  await tick();
  return { ...trial, cpuSeconds, peakRssBytes, loadStart, loadEnd, liveWorkersAfter: liveWorkersAR5() };
}

function median(values: readonly number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export const CALIBRATION_BOUND_NS_AR5 = 60e9;

export async function runCalibrationAR5(jobs: readonly JobAR5[], trials: number, warmups: number, log: (line: string) => void = () => {}) {
  const prepared = prepareJobsAR5(jobs);
  const orderSeed = jobs[0]!.seeds[0];
  const out: TrialAR5[] = [];
  const t0 = process.hrtime.bigint();
  for (let pass = 0; pass < warmups + trials; pass += 1) {
    const pairs = shuffle(prepared.flatMap((p) => ALLOCATIONS_AR5.map((a) => [p, a.id] as const)), orderSeed + pass);
    for (const [p, a] of pairs) out.push(await instrumented(() => measured(pass < warmups ? "calibration-warmup" : "calibration", pass, p, a, a, CALIBRATION_BOUND_NS_AR5, { decision: 0, memoryRead: 0, decisionRecord: null }, null)));
    log(`calibration pass ${pass} done`);
  }
  const tFit0 = process.hrtime.bigint();
  const medians: CalibrationMedianAR5[] = prepared.flatMap((p) => ALLOCATIONS_AR5.map((a) => {
    const rows = out.filter((t) => t.stage === "calibration" && t.job === p.job.id && t.allocation === a.id);
    return { job: p.job.id, params: p.job.params, allocation: a.id, medianCost: median(rows.map((t) => t.cost)), medianWall: median(rows.map((t) => t.wall)), medianPeakRss: median(rows.map((t) => t.peakRssBytes)) };
  }));
  const constants = deriveConstantsAR5(medians);
  const fitNs = Number(process.hrtime.bigint() - tFit0);
  const trialCost = out.reduce((s, t) => s + t.cost, 0);
  return {
    trials: out, medians, constants, fitNs,
    learningCost: trialCost + (fitNs * (1 + 1 / LOGICAL_CORES_AR5)) / 1e9,
    learningWall: out.reduce((s, t) => s + t.wall, 0) + fitNs / 1e9,
    learningCoreSeconds: out.reduce((s, t) => s + t.coreSeconds, 0) + fitNs / 1e9,
    elapsedNs: Number(process.hrtime.bigint() - t0),
    references: prepared.map((p) => ({ job: p.job.id, referenceSha256: p.referenceSha256 })),
    allVerified: out.every((t) => t.ok && t.verified),
  };
}
export type CalibrationAR5 = Awaited<ReturnType<typeof runCalibrationAR5>>;

export function memoryBudgetAR5(): number {
  const available = Number(/MemAvailable:\s+(\d+)/.exec(readFileSync("/proc/meminfo", "utf8"))?.[1] ?? 0) * 1024;
  return Math.min(MEMORY_BUDGET_CAP_AR5, Math.floor(0.5 * available));
}

export type RoundNoiseAR5 = { round: number; stage: "warmup" | "measured"; wallSeconds: number; machineBusySeconds: number; processCpuSeconds: number; foreignCores: number };

export async function runTestAR5(jobs: readonly JobAR5[], constants: ConstantsAR5, rounds: number, warmups: number, orderSeed: number, log: (line: string) => void = () => {}) {
  const prepared = prepareJobsAR5(jobs);
  const budget = memoryBudgetAR5();
  const memory = new OutcomeMemoryAR5();
  const trials: TrialAR5[] = [];
  const noise: RoundNoiseAR5[] = [];
  for (let r = 0; r < warmups + rounds; r += 1) {
    const stage = r < warmups ? "warmup" : "measured";
    const round = r - warmups + 1; // measured rounds are 1..rounds; warmup rounds are <= 0
    const pairs = shuffle(prepared.flatMap((p) => ARMS_AR5.map((arm) => [p, arm] as const)), orderSeed + r);
    const busy0 = machineBusySecondsAR5(), cpu0 = processCpuSecondsAR5(), w0 = process.hrtime.bigint();
    for (const [p, arm] of pairs) {
      if (arm !== "adaptive") {
        const allocation = ALLOCATIONS_AR5.find((a) => a.id === arm)!;
        trials.push(await instrumented(() => measured(stage, round, p, arm, arm, boundNsAR5(p.job.params, allocation, constants), { decision: 0, memoryRead: 0, decisionRecord: null }, null)));
        continue;
      }
      trials.push(await instrumented(async () => {
        const a0 = process.hrtime.bigint();
        const remembered = stage === "measured" && round >= 2 ? memory.recall(p.job.index, round, p.referenceSha256.slice(0, 16)) : {};
        const a1 = process.hrtime.bigint();
        const decision = decideAR5(p.job.params, constants, budget, remembered);
        const a2 = process.hrtime.bigint();
        const allocation = ALLOCATIONS_AR5.find((a) => a.id === decision.choice)!;
        const write = stage === "measured" ? (exec: { verified: boolean; sha: string | null; ok: boolean; cost: number }) => {
          const w0n = process.hrtime.bigint();
          memory.write({ job: p.job.index, allocation: decision.choice, round, verified: exec.verified, cost: exec.cost, outputSha256: exec.sha ?? "0".repeat(64) }, p.referenceSha256, exec.ok);
          return Number(process.hrtime.bigint() - w0n);
        } : null;
        return measured(stage, round, p, "adaptive", decision.choice, boundNsAR5(p.job.params, allocation, constants), { decision: Number(a2 - a1), memoryRead: Number(a1 - a0), decisionRecord: decision }, write);
      }));
    }
    const wallSeconds = Number(process.hrtime.bigint() - w0) / 1e9;
    const machineBusySeconds = machineBusySecondsAR5() - busy0, processCpuSeconds = processCpuSecondsAR5() - cpu0;
    noise.push({ round, stage, wallSeconds, machineBusySeconds, processCpuSeconds, foreignCores: Math.max(0, machineBusySeconds - processCpuSeconds) / wallSeconds });
    log(`round ${round} (${stage}) done in ${wallSeconds.toFixed(1)} s, foreign load ${noise[noise.length - 1]!.foreignCores.toFixed(2)} cores`);
  }
  return { prepared, trials, noise, memory, budget };
}

// ---------------------------------------------------------------------------
// Probes (after the measured rounds; outside every total)

export async function runProbesAR5(test: Awaited<ReturnType<typeof runTestAR5>>, constants: ConstantsAR5) {
  const memory = test.memory;
  const p0 = test.prepared[0]!;
  const job = p0.job.index;
  const prefix = p0.referenceSha256.slice(0, 16);
  const before = memory.recall(job, 99, prefix);
  const countBefore = Object.values(before).reduce((s, v) => s + v!.length, 0);
  // P1: alter a stored cell state in the persisted image.
  const savedImage = memory.images.get(job)!;
  const tampered = JSON.parse(JSON.stringify(savedImage)) as typeof savedImage;
  const slot = tampered.slots.find((s) => s.record !== null)!;
  (slot.record!.cells[0]!.state as unknown as number[])[0] = ((slot.record!.cells[0]!.state[0]! + 1) & 65535);
  memory.images.set(job, tampered);
  const eventsBefore = memory.events.length;
  const afterP1 = memory.recall(job, 99, prefix);
  const p1Refused = memory.events.slice(eventsBefore).some((e) => e.kind === "recall-refused" && /rejected/.test(e.detail));
  const p1Count = Object.values(afterP1).reduce((s, v) => s + v!.length, 0);
  memory.images.set(job, savedImage);
  // P2: alter the cost word of a receipt.
  const savedReceipts = memory.receipts.get(job)!;
  const altered = savedReceipts.map((r, i) => (i === 0 ? r.map((w, k) => (k === 7 ? (w % 128) + 1 : w)) : r));
  memory.receipts.set(job, altered);
  const e2 = memory.events.length;
  const afterP2 = memory.recall(job, 99, prefix);
  const p2Refused = memory.events.slice(e2).some((e) => e.kind === "recall-refused");
  const p2Count = Object.values(afterP2).reduce((s, v) => s + v!.length, 0);
  memory.receipts.set(job, savedReceipts);
  // P3, P4: write gate.
  const imagesBefore = JSON.stringify(memory.images.get(job));
  const wrongSha = `${(parseInt(p0.referenceSha256[0]!, 16) ^ 1).toString(16)}${p0.referenceSha256.slice(1)}`;
  const p3 = memory.write({ job, allocation: "inline", round: 99, verified: true, cost: 0.001, outputSha256: wrongSha }, p0.referenceSha256, true);
  const p4 = memory.write({ job, allocation: "w8", round: 99, verified: false, cost: 0.001, outputSha256: "0".repeat(64) }, p0.referenceSha256, false);
  const unchanged = JSON.stringify(memory.images.get(job)) === imagesBefore;
  // P5: overrun kill and fallback retry.
  const p5Job = test.prepared.find((p) => p.job.params.kind === "chain" && p.job.params.chains > 1) ?? p0;
  const p5 = await executeAR5(p5Job.job.params, p5Job.job.seeds, p5Job.inputs, ALLOCATIONS_AR5.find((a) => a.id === "w4")!, 1e6, p5Job.referenceSha256);
  await tick();
  const liveAfterP5 = liveWorkersAR5();
  // P6: worker heap limit.
  const p6 = await executeAR5(p0.job.params, p0.job.seeds, p0.inputs, ALLOCATIONS_AR5.find((a) => a.id === "w1")!, boundNsAR5(p0.job.params, ALLOCATIONS_AR5.find((a) => a.id === "w1")!, constants) + 20e9, p0.referenceSha256, "allocate");
  await tick();
  await new Promise((resolve) => setTimeout(resolve, 200));
  const live = liveWorkersAR5();
  const scan = FORBIDDEN_TOKENS_AR5.filter((token) => KERNEL_SOURCE_AR5.includes(token) || WORKER_SOURCE_AR5.includes(token));
  return {
    P1: { refused: p1Refused && p1Count === countBefore - 1, detail: `tampered cell state: recall refused by the store (${p1Count} of ${countBefore} records admitted; the tampered one dropped)` },
    P2: { refused: p2Refused && p2Count === countBefore - 1, detail: `altered receipt cost word: no admitted record (${p2Count} of ${countBefore} admitted)` },
    P3: { refused: p3 === false && unchanged, detail: "output hash differs from the reference: write refused, store image unchanged" },
    P4: { refused: p4 === false && unchanged, detail: "attempt did not complete: write refused, store image unchanged" },
    P5: { refused: p5.attempts[0]?.outcome === "overrun" && p5.attempts.length === 2 && liveAfterP5 === 0, detail: `1 ms bound on ${p5Job.job.id} at w4: first attempt ${p5.attempts[0]?.outcome}, killed; retried at ${p5.attempts[1]?.boundNs ?? 0} ns: ${p5.attempts[1]?.outcome ?? "none"}; live workers after: ${liveAfterP5}`, attempts: p5.attempts },
    P6: { refused: p6.attempts[0]?.outcome === "worker-error" && p6.attempts.length === 2 && p6.verified, detail: `worker allocating without limit: ${p6.attempts[0]?.outcome} (${p6.attempts[0]?.detail}); retry ${p6.attempts[1]?.outcome}, verified ${p6.verified}`, attempts: p6.attempts },
    P7: { refused: live === 0, detail: `live workers after the run: ${live}; workers spawned in total: ${spawnedWorkersAR5()}` },
    P8: { refused: scan.length === 0, detail: scan.length === 0 ? "no forbidden token in the kernel or worker source" : `forbidden tokens: ${scan.join(", ")}` },
  };
}
export type ProbesAR5 = Awaited<ReturnType<typeof runProbesAR5>>;

// ---------------------------------------------------------------------------
// Evaluation (pure: recomputed by the check from the recorded raw trials)

export function evaluateAR5(input: { trials: readonly TrialAR5[]; noise: readonly RoundNoiseAR5[]; calibrationCost: number; calibrationWall: number; calibrationCoreSeconds: number; calibrationVerified: boolean; probesRefused: boolean; jobs: readonly string[]; rounds: number; bootstrapSeed: number; resamples: number; references: Record<string, string> }) {
  const measuredTrials = input.trials.filter((t) => t.stage === "measured");
  const key = (t: TrialAR5) => `${t.round}|${t.job}|${t.arm}`;
  const byKey = new Map(measuredTrials.map((t) => [key(t), t]));
  const sumOf = (arm: string, f: (t: TrialAR5) => number) => {
    let s = 0;
    for (let r = 1; r <= input.rounds; r += 1) for (const job of input.jobs) { const t = byKey.get(`${r}|${job}|${arm}`); if (t) s += f(t); }
    return s;
  };
  const totals = Object.fromEntries(ARMS_AR5.map((arm) => [arm, sumOf(arm, (t) => t.cost)])) as Record<ArmAR5, number>;
  const wallTotals = Object.fromEntries(ARMS_AR5.map((arm) => [arm, sumOf(arm, (t) => t.wall)])) as Record<ArmAR5, number>;
  const coreSecondTotals = Object.fromEntries(ARMS_AR5.map((arm) => [arm, sumOf(arm, (t) => t.coreSeconds)])) as Record<ArmAR5, number>;
  const adaptiveTotal = totals.adaptive + input.calibrationCost;
  let best: (typeof FIXED_ARMS_AR5)[number] = "inline";
  for (const arm of FIXED_ARMS_AR5) if (totals[arm] < totals[best]) best = arm;
  const margin = totals[best] - adaptiveTotal;
  const cells: number[] = [];
  for (let r = 1; r <= input.rounds; r += 1) for (const job of input.jobs) {
    const a = byKey.get(`${r}|${job}|adaptive`), b = byKey.get(`${r}|${job}|${best}`);
    cells.push((b?.cost ?? 0) - (a?.cost ?? 0));
  }
  const next = splitmix32(input.bootstrapSeed);
  const stats = new Float64Array(input.resamples);
  for (let b = 0; b < input.resamples; b += 1) {
    let s = 0;
    for (let i = 0; i < cells.length; i += 1) s += cells[next() % cells.length]!;
    stats[b] = s - input.calibrationCost;
  }
  stats.sort();
  const ci: [number, number] = [stats[Math.floor(0.025 * input.resamples) - 1]!, stats[Math.floor(0.975 * input.resamples) - 1]!];
  const expected = input.rounds * input.jobs.length * ARMS_AR5.length;
  const complete = measuredTrials.length === expected && measuredTrials.every((t) => t.ok);
  const allVerified = input.calibrationVerified && input.trials.filter((t) => t.stage !== "probe" && t.ok).every((t) => t.verified && t.outputSha256 === input.references[t.job]);
  const measuredNoise = input.noise.filter((n) => n.stage === "measured");
  const meanForeign = measuredNoise.reduce((s, n) => s + n.foreignCores, 0) / Math.max(1, measuredNoise.length);
  const maxForeign = Math.max(...measuredNoise.map((n) => n.foreignCores));
  const noisePass = meanForeign <= 1.0 && maxForeign <= 2.0;
  let verdict: VerdictAR5;
  let reason: string;
  if (!allVerified) { verdict = "NOT MET"; reason = "an output did not match its reference"; }
  else if (!input.probesRefused) { verdict = "NOT MET"; reason = "a memory or bound probe was not refused as declared"; }
  else if (!complete) { verdict = "INSUFFICIENT_EVIDENCE"; reason = "a measured trial failed"; }
  else if (!noisePass) { verdict = "INSUFFICIENT_EVIDENCE"; reason = `noise rule failed (mean foreign load ${meanForeign.toFixed(3)}, max ${maxForeign.toFixed(3)} cores)`; }
  else if (adaptiveTotal >= totals[best]) { verdict = "NOT MET"; reason = `adaptive total ${adaptiveTotal.toFixed(4)} >= best fixed (${best}) ${totals[best].toFixed(4)}`; }
  else if (ci[0] > 0) { verdict = "MET"; reason = `adaptive total below best fixed (${best}) and the bootstrap 95% CI [${ci[0].toFixed(4)}, ${ci[1].toFixed(4)}] excludes 0`; }
  else if (ci[1] <= 0) { verdict = "NOT MET"; reason = "bootstrap CI entirely <= 0"; }
  else { verdict = "INSUFFICIENT_EVIDENCE"; reason = `adaptive total below best fixed but the bootstrap 95% CI [${ci[0].toFixed(4)}, ${ci[1].toFixed(4)}] straddles 0`; }
  const overhead = Object.fromEntries(ARMS_AR5.map((arm) => [arm, Object.fromEntries(PHASE_KEYS_AR5.map((k) => [k, sumOf(arm, (t) => t.phases[k]) / 1e9]))]));
  const perJob = input.jobs.map((job) => ({
    job,
    totals: Object.fromEntries(ARMS_AR5.map((arm) => [arm, measuredTrials.filter((t) => t.job === job && t.arm === arm).reduce((s, t) => s + t.cost, 0)])),
    medianCost: Object.fromEntries(ARMS_AR5.map((arm) => [arm, median(measuredTrials.filter((t) => t.job === job && t.arm === arm).map((t) => t.cost))])),
    medianWall: Object.fromEntries(ARMS_AR5.map((arm) => [arm, median(measuredTrials.filter((t) => t.job === job && t.arm === arm).map((t) => t.wall))])),
    adaptiveChoices: measuredTrials.filter((t) => t.job === job && t.arm === "adaptive").sort((x, y) => x.round - y.round).map((t) => t.allocation),
  }));
  return {
    totals, wallTotals, coreSecondTotals, adaptiveTotal, adaptiveWallTotal: wallTotals.adaptive + input.calibrationWall, adaptiveCoreSecondTotal: coreSecondTotals.adaptive + input.calibrationCoreSeconds,
    calibrationCost: input.calibrationCost, best, bestTotal: totals[best], margin, ci, cells: cells.length, complete, allVerified, noise: { meanForeign, maxForeign, pass: noisePass },
    probesRefused: input.probesRefused, verdict, reason, overhead, perJob,
  };
}
export type EvaluationAR5 = ReturnType<typeof evaluateAR5>;

export const STRATEGIC_FIELDS_AR5 = {
  hardware_correspondence: "V1.5 Hardware correspondence stays PROPOSED and is a separate track; AR-5 is general-purpose CPU dispatch on the bot's machine, not 4D-SCP hardware",
  power: "needs real board",
  acquisition_gate: "LOCKED (0 of 5)",
  customer_acquisition: "later (not claimed)",
  customer_feedback_gate: false,
  customer_facing_product: false,
  phi: false,
  clinical_claims: false,
  level4_writes: false,
  scp_stub: { called: false, integrated: false, kind: SCP_STUB_KIND, label: SCP_STUB_LABEL },
} as const;

export function memoryEventsSummaryAR5(events: readonly MemoryEventAR5[]) {
  const count = (kind: MemoryEventAR5["kind"]) => events.filter((e) => e.kind === kind).length;
  return { writes: count("write"), writeRefused: count("write-refused"), recalls: count("recall"), recallRefused: count("recall-refused") };
}

export function stableTextAR5(value: unknown): string {
  return stableJson(value);
}
