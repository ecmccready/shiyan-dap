import { readFileSync } from "node:fs";
import path from "node:path";
// Bundled at build time so deployed servers render the committed receipt without reading repository files.
import committedM488Receipt from "../m488-best-baseline-rerun/receipts/m488-best-baseline-rerun-receipt.json";
import committedM670Receipt from "./receipts/m670-fair-tuning-receipt.json";
import committedM691V2Receipt from "../optimization-intelligence-plane/receipts/m691-v2-heldout-receipt.json";
import v03Fixture from "../../../fixtures/capability/adaptive-compute-v03.json";
import { buildMeasuredAdvantageView } from "@/lib/autonomous-heterogeneous-compute/m658-measured-advantage-payload";
import { buildLlmInferenceAdvantageView } from "@/lib/autonomous-heterogeneous-compute/m663-llm-inference-payload";
import { buildMeasuredKernelSearchView } from "@/lib/autonomous-heterogeneous-compute/m669-kernel-search-payload";
import { importGpuReceipt, loadCommittedGpuReceipt } from "@/lib/autonomous-heterogeneous-compute/m657-nvidia-gpu-receipt";

/**
 * M679 - Results Protocol (Single Source of Truth).
 *
 * Every publicly shown Shiyan Compute/Silicon result gets exactly one evidence class.
 * Numeric figures are derived directly from committed receipts and fixtures rather than retyped.
 */

export const M679_MILESTONE = "M679" as const;

export type ResultEvidenceClass =
  | "measured_win"
  | "measured_no_win"
  | "modeled"
  | "simulated"
  | "not_measured_yet";

export type BaselineStrength = "strong" | "naive" | "defaults" | "none";

export const RESULTS_PROTOCOL_CLASS_ORDER: readonly ResultEvidenceClass[] = [
  "measured_win",
  "measured_no_win",
  "modeled",
  "simulated",
  "not_measured_yet",
] as const;

export const RESULTS_PROTOCOL_CLASS_LABELS: Readonly<Record<ResultEvidenceClass, string>> = {
  measured_win: "Measured win",
  measured_no_win: "Measured, no win",
  modeled: "Modeled",
  simulated: "Simulated",
  not_measured_yet: "Not measured yet",
};

export interface ResultsProtocolEntry {
  readonly id: string;
  readonly milestone: string;
  readonly title: string;
  readonly evidenceClass: ResultEvidenceClass;
  readonly plainLanguageSummary: string;
  readonly comparedWith: string;
  readonly baselineStrength: BaselineStrength;
  readonly host: string;
  readonly sampleBasis: string;
  readonly fullCostIncluded: boolean;
  readonly fullCostNote: string;
  readonly receiptOrSourcePath: string;
  readonly customerConclusion: string;
  readonly auditReason: string;
  readonly keyMetrics: Readonly<Record<string, string | number | boolean | null>>;
}

export interface ResultsProtocolSnapshot {
  readonly milestone: typeof M679_MILESTONE;
  readonly substrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly counts: Readonly<Record<ResultEvidenceClass, number>>;
  readonly entries: readonly ResultsProtocolEntry[];
}

interface M488RerunReceiptShape {
  readonly receiptSha256: string;
  readonly host: {
    readonly cpuModel: string;
    readonly cpuCount: number;
    readonly openblas: string;
    readonly flint: string;
    readonly ntl: string;
    readonly dateIso: string;
  };
  readonly policy: {
    readonly measuredTrials: number;
    readonly confirmationTrials: number;
  };
  readonly survivingWinCount: number;
  readonly nonWinsRetained: readonly string[];
  readonly learningCostCpuMs: number;
}

function loadM488RerunReceipt(rootDir: string): M488RerunReceiptShape {
  if (path.resolve(rootDir) === path.resolve(process.cwd())) {
    return JSON.parse(JSON.stringify(committedM488Receipt)) as M488RerunReceiptShape;
  }
  const fullPath = path.join(
    rootDir,
    "src/lib/m488-best-baseline-rerun/receipts/m488-best-baseline-rerun-receipt.json"
  );
  return JSON.parse(readFileSync(fullPath, "utf8")) as M488RerunReceiptShape;
}

interface M670ReceiptShape {
  readonly receiptSha256: string;
  readonly host: { readonly cpuModel: string; readonly cpuCount: number };
  readonly thresholds: {
    readonly overallVerdict: string;
    readonly heldOutCasesTotal: number;
    readonly heldOutInconclusiveCases: number;
    readonly shiyanQualityFailures: number;
  };
  readonly heldOutCases: readonly {
    readonly caseId: string;
    readonly inconclusive: boolean;
    readonly shiyanBeatDefaults: boolean;
    readonly shiyanBeatBestFree: boolean;
    readonly arms: Readonly<Record<string, { readonly qualityPass?: boolean }>>;
  }[];
}

function loadM670Receipt(rootDir: string): M670ReceiptShape {
  if (path.resolve(rootDir) === path.resolve(process.cwd())) {
    return JSON.parse(JSON.stringify(committedM670Receipt)) as M670ReceiptShape;
  }
  const fullPath = path.join(
    rootDir,
    "src/lib/autonomous-heterogeneous-compute/receipts/m670-fair-tuning-receipt.json"
  );
  return JSON.parse(readFileSync(fullPath, "utf8")) as M670ReceiptShape;
}

interface M691V2ReceiptShape {
  readonly receiptSha256: string;
  readonly runnerReceiptSha256: string;
  readonly codeCommit: string;
  readonly decisionGrade: boolean;
  readonly heldOutSeed: number;
  readonly pilotSeedExcluded: number;
  readonly host: { readonly cpuModel: string; readonly cpuCount: number };
  readonly primary: { readonly shiyanArm: string; readonly jobCount: number };
  readonly experienceBuildCostCoreMs: number;
  readonly customerSavingsStatus: string;
  readonly shiyanAnswerFailures: number;
  readonly inconclusiveCases: number;
  readonly winRate: number;
  readonly overallLabel: string;
  readonly governingAnswers: { readonly betterThanBestFree: boolean };
  readonly workloads: readonly {
    readonly family: string;
    readonly label: string;
    readonly aaOk: boolean;
    readonly primary: { readonly shiyanTotal: number; readonly bestFreeTotal: number };
  }[];
}

function loadM691V2Receipt(rootDir: string): M691V2ReceiptShape {
  if (path.resolve(rootDir) === path.resolve(process.cwd())) {
    return JSON.parse(JSON.stringify(committedM691V2Receipt)) as M691V2ReceiptShape;
  }
  const fullPath = path.join(
    rootDir,
    "src/lib/optimization-intelligence-plane/receipts/m691-v2-heldout-receipt.json"
  );
  return JSON.parse(readFileSync(fullPath, "utf8")) as M691V2ReceiptShape;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function buildResultsProtocolSnapshot(
  rootDir: string = process.cwd()
): ResultsProtocolSnapshot {
  const llm = buildLlmInferenceAdvantageView();
  const m655 = buildMeasuredAdvantageView();
  const m668 = buildMeasuredKernelSearchView(rootDir);
  const m657 = importGpuReceipt(loadCommittedGpuReceipt());
  const m488Rerun = loadM488RerunReceipt(rootDir);
  const m670 = loadM670Receipt(rootDir);
  const m670Clean = m670.heldOutCases.filter((c) => !c.inconclusive);
  const m670Inconclusive = m670.heldOutCases.filter((c) => c.inconclusive).length;
  const m670CleanWinsDefaults = m670Clean.filter((c) => c.shiyanBeatDefaults).length;
  const m670CleanWinsBestFree = m670Clean.filter((c) => c.shiyanBeatBestFree).length;
  const m670CleanQualityFailures = m670Clean.filter(
    (c) => c.arms.SHIYAN_EARLY_STOP?.qualityPass === false
  ).length;

  const defaultsArm = llm.test1.find((row) => row.arm === "DEFAULTS_REPORT_ONLY");
  const expertArm = llm.test1.find((row) => row.arm === "EXPERT_TUNED");
  const optunaArm = llm.test1.find((row) => row.arm === "OPTUNA");
  const shiyanOffArm = llm.test1.find((row) => row.arm === "SHIYAN_CHIP_OFF");

  if (!defaultsArm || !expertArm || !optunaArm || !shiyanOffArm) {
    throw new Error("M660 receipt is missing expected test1 arms");
  }

  const defaultsRssKb = defaultsArm.peakRssKb ?? 0;
  const shiyanRssKb = shiyanOffArm.peakRssKb ?? 0;
  const expertRssKb = expertArm.peakRssKb ?? 0;
  const defaultsWallMs = defaultsArm.wallMs ?? 0;
  const shiyanWallMs = shiyanOffArm.wallMs ?? 0;
  const rssReductionPct = defaultsRssKb > 0 ? round1(((defaultsRssKb - shiyanRssKb) / defaultsRssKb) * 100) : 0;
  const expertRssReductionPct = defaultsRssKb > 0 ? round1(((defaultsRssKb - expertRssKb) / defaultsRssKb) * 100) : 0;

  const m655PromotedCount = m655.heldOut.filter(
    (w) => w.coldVerdict === "PROMOTED" || w.memoryVerdict === "PROMOTED"
  ).length;
  const m655MemoryHigherCount = m655.heldOut.filter(
    (w) => w.memoryVsColdTotalN1 === "MEMORY_HIGHER_TOTAL_N1"
  ).length;

  const m668LibxsmmFasterCount = m668.workloads.filter((w) => w.evolutionaryDeltaPct < -3).length;
  const m668WithinNoiseCount = m668.workloads.filter((w) => Math.abs(w.evolutionaryDeltaPct) <= 3).length;

  const m488TotalWorkloads = m488Rerun.nonWinsRetained.length;
  const m488LearningCostMs = m488Rerun.learningCostCpuMs;

  const m691 = loadM691V2Receipt(rootDir);
  const m691Matrix = m691.workloads.filter((w) => w.family === "small_matrix_kernel");
  const m691Llm = m691.workloads.filter((w) => w.family === "cpu_llm_inference");
  const m691Wins = m691.workloads.filter((w) => w.label === "MEASURED_WIN").length;
  const m691Ties = m691.workloads.filter((w) => w.label === "TIE").length;
  const m691NoWins = m691.workloads.filter((w) => w.label === "MEASURED_NO_WIN").length;
  const m691LlmNoiseFailures = m691Llm.filter((w) => !w.aaOk).length;
  const m691MatrixHigherCost = m691Matrix.filter(
    (w) => w.primary.shiyanTotal > w.primary.bestFreeTotal
  ).length;

  const v03Percent = round2(v03Fixture.suite.improvement_percent_6);
  const v03BitExact = v03Fixture.cells.filter((cell) => cell.selected_bit_exact).length;
  const v03Tasks = v03Fixture.cells.length;

  const entries: readonly ResultsProtocolEntry[] = [
    {
      id: "m660-llm-memory-vs-defaults",
      milestone: "M660-M664",
      title: "Small-model CPU inference memory reduction (versus default settings)",
      evidenceClass: "measured_win",
      plainLanguageSummary:
        `On one 4-CPU Xeon host running SmolLM2-135M (Q4), Shiyan reduced peak memory from ${defaultsRssKb.toLocaleString("en-US")} KiB to ${shiyanRssKb.toLocaleString("en-US")} KiB (about ${rssReductionPct}% lower) versus default llama.cpp settings. Run time did not improve (${round1(defaultsWallMs)} ms defaults vs ${round1(shiyanWallMs)} ms Shiyan), this was not a win over Optuna (that earlier claim is withdrawn), and a free hand-tuned setup using quantized KV cache also cut peak memory to ${expertRssKb.toLocaleString("en-US")} KiB (about ${expertRssReductionPct}% lower).`,
      comparedWith:
        "Default llama.cpp settings (baseline), plus hand-tuned expert flags and Optuna search (neither beaten)",
      baselineStrength: "defaults",
      host: `${llm.hostCpuModel} (4 CPUs, Linux x86_64, ${llm.hostDateIso})`,
      sampleBasis: "Held-out prompt confirmation on SmolLM2-135M Q4; single host, single small model",
      fullCostIncluded: true,
      fullCostNote:
        `Search cost (${Math.round(shiyanOffArm.searchWallMs).toLocaleString("en-US")} ms) is recorded in the receipt; total N=1 cost did not beat defaults, expert-tuned, or Optuna.`,
      receiptOrSourcePath:
        "src/lib/autonomous-heterogeneous-compute/receipts/m660-llm-inference-receipt.json",
      customerConclusion:
        "Shiyan can find lower-memory settings than out-of-the-box defaults on a small CPU model, though free manual flag tuning already captures most of the memory drop and run time was unchanged.",
      auditReason:
        "Live CPU hardware measurement sealed in m660-llm-inference-receipt.json; M663 correction withdraws the Optuna win and restricts the real improvement strictly to peak RSS vs default settings.",
      keyMetrics: {
        defaultsPeakRssKb: defaultsRssKb,
        shiyanPeakRssKb: shiyanRssKb,
        rssReductionPct,
        expertPeakRssKb: expertRssKb,
        expertRssReductionPct,
        defaultsWallMs: round2(defaultsWallMs),
        shiyanWallMs: round2(shiyanWallMs),
        shiyanBeatExpert: llm.shiyanBeatExpert,
        optunaWinWithdrawn: llm.optunaWinWithdrawn,
        receiptSha256: llm.receiptSha256,
      },
    },
    {
      id: "m488-original-scalar-wins",
      milestone: "M488 (original)",
      title: "Earlier CPU kernel selections against naive scalar baselines",
      evidenceClass: "measured_no_win",
      plainLanguageSummary:
        "Earlier live CPU runs on integer sorting, matrix multiply, Gram matrix, and modular polynomial arithmetic beat a naive scalar baseline (insertion sort, i-j-k loops, and schoolbook multiplication) when learning cost was excluded. When re-tested against strong native libraries with learning cost included, 0 of 12 wins survived.",
      comparedWith:
        "Naive scalar baselines (insertion sort, i-j-k matrix loops, schoolbook polynomial multiply)",
      baselineStrength: "naive",
      host: "Linux x86_64 Xeon CPU host (live execution)",
      sampleBasis: "Six deterministic CPU workloads evaluated on the same seeds used during accumulation",
      fullCostIncluded: false,
      fullCostNote:
        "Learning/accumulation cost and discarded slower attempts were excluded from Arm B total cost.",
      receiptOrSourcePath: "docs/m488-best-baseline-rerun.md",
      customerConclusion:
        "Do not treat these earlier scalar-baseline percentages as proof of advantage over production libraries; they only show Shiyan can replace naive scalar code with faster catalog kernels.",
      auditReason:
        "Audited in docs/m488-best-baseline-rerun.md: live CPU execution occurred, but Arm A used naive scalar kernels and excluded learning cost.",
      keyMetrics: {
        baselineType: "naive_scalar",
        survivingWinsAgainstStrongNative: m488Rerun.survivingWinCount,
        strictRerunWorkloads: m488TotalWorkloads,
      },
    },
    {
      id: "m488-best-baseline-rerun",
      milestone: "M488 (strict rerun)",
      title: "Strict held-out rerun of M488 workloads against strong native libraries",
      evidenceClass: "measured_no_win",
      plainLanguageSummary:
        `When the M488 workloads were rerun on held-out seeds against strong native libraries (native radix sort, OpenBLAS, and FLINT) with full learning cost (${round1(m488LearningCostMs).toLocaleString("en-US")} CPU ms) counted, ${m488Rerun.survivingWinCount} of ${m488TotalWorkloads} wins survived; Shiyan tied the native libraries by selecting them.`,
      comparedWith: `Strong native libraries (${m488Rerun.host.openblas.split(" ")[0]}, ${m488Rerun.host.flint}, ${m488Rerun.host.ntl}, native radix sort)`,
      baselineStrength: "strong",
      host: `${m488Rerun.host.cpuModel} (${m488Rerun.host.cpuCount} CPUs, Linux x86_64, ${m488Rerun.host.dateIso})`,
      sampleBasis: `${m488TotalWorkloads} held-out workloads, ${m488Rerun.policy.measuredTrials} primary + ${m488Rerun.policy.confirmationTrials} confirmation trials each`,
      fullCostIncluded: true,
      fullCostNote: `Full learning cost (${round1(m488LearningCostMs)} CPU ms) and exploration cost included.`,
      receiptOrSourcePath:
        "src/lib/m488-best-baseline-rerun/receipts/m488-best-baseline-rerun-receipt.json",
      customerConclusion:
        "Against mature native math and sorting libraries, Shiyan matched them rather than beating them.",
      auditReason:
        "Live CPU hardware receipt m488-best-baseline-rerun-receipt.json shows survivingWinCount = 0 across all 12 held-out cases.",
      keyMetrics: {
        survivingWinCount: m488Rerun.survivingWinCount,
        totalWorkloads: m488TotalWorkloads,
        learningCostCpuMs: round2(m488LearningCostMs),
        receiptSha256: m488Rerun.receiptSha256,
      },
    },
    {
      id: "m655-m659-cpu-measured-and-memory",
      milestone: "M655-M659",
      title: "Measured CPU optimization and memory-reuse ablation",
      evidenceClass: "measured_no_win",
      plainLanguageSummary:
        `Across ${m655.heldOut.length} held-out CPU workloads tested against strong baselines including OpenBLAS, Shiyan achieved ${m655PromotedCount} of ${m655.heldOut.length} promoted wins, and reusing prior memory did not pay for itself (higher total first-run cost on ${m655MemoryHigherCount} of ${m655.heldOut.length} workloads).`,
      comparedWith: "Strong CPU baselines (OpenBLAS DGEMM, single-process sum, sequential/blocked scans)",
      baselineStrength: "strong",
      host: `${m655.hostCpuModel} (Linux x86_64, ${m655.hostDateIso})`,
      sampleBasis: `${m655.heldOut.length} held-out CPU workloads with primary and confirmation trials`,
      fullCostIncluded: true,
      fullCostNote:
        "Includes five physical cost terms (CPU time, peak RSS, loopback IPC, coordination wait, overhead) plus construction cost.",
      receiptOrSourcePath:
        "src/lib/autonomous-heterogeneous-compute/receipts/m655-cpu-measured-receipt.json",
      customerConclusion:
        "No speed advantage over strong CPU baselines was demonstrated here, and saved memory did not reduce total cost.",
      auditReason:
        "Live CPU receipt m655-cpu-measured-receipt.json records 0/4 promoted and memoryConclusion = DID_NOT_HELP.",
      keyMetrics: {
        workloadsEvaluated: m655.heldOut.length,
        promotedCount: m655PromotedCount,
        memoryHigherTotalN1Count: m655MemoryHigherCount,
        memoryConclusion: m655.memoryConclusion,
        receiptSha256: m655.cpuReceiptSha256,
      },
    },
    {
      id: "m660-llm-speed-and-memory-reuse",
      milestone: "M660-M664 (speed & memory reuse)",
      title: "Small-model CPU inference speed, Optuna comparison, and memory reuse",
      evidenceClass: "measured_no_win",
      plainLanguageSummary:
        `In the same small-model CPU inference test, Shiyan did not improve speed (${round1(shiyanWallMs)} ms vs ${round1(defaultsWallMs)} ms defaults), did not beat hand-tuned expert settings or Optuna, virtual-chip guidance did not save real runs (recommended DO_NOT_KEEP), and memory reuse showed no compounding (no-memory averaged ${round2(llm.test2MeanRunsToTarget.noMemory ?? 0)} runs to target vs ${round2(llm.test2MeanRunsToTarget.materialZ ?? 0)} with memory).`,
      comparedWith: "Hand-tuned expert flags, Optuna, random search, and no-memory cold start",
      baselineStrength: "strong",
      host: `${llm.hostCpuModel} (4 CPUs, Linux x86_64, ${llm.hostDateIso})`,
      sampleBasis: "Held-out prompt confirmation plus Test 2 cross-model memory transfer runs",
      fullCostIncluded: true,
      fullCostNote: "Includes full search wall time and N=1 total cost; missed targets charged at budget K+1.",
      receiptOrSourcePath:
        "src/lib/autonomous-heterogeneous-compute/receipts/m660-llm-inference-receipt.json",
      customerConclusion:
        "Do not expect faster CPU inference, lower total N=1 cost, or proven memory compounding from this test.",
      auditReason:
        "Sealed receipt m660-llm-inference-receipt.json and M663 correction confirm no speed win, Optuna win withdrawn, virtualChipReducedRealRuns = false, and compounding = NO_COMPOUNDING.",
      keyMetrics: {
        defaultsWallMs: round2(defaultsWallMs),
        shiyanWallMs: round2(shiyanWallMs),
        virtualChipReducedRealRuns: llm.virtualChipReducedRealRuns,
        virtualChipRecommendation: llm.virtualChipRecommendation,
        compounding: llm.compounding,
        meanRunsNoMemory: round2(llm.test2MeanRunsToTarget.noMemory ?? 0),
        meanRunsMaterialZ: round2(llm.test2MeanRunsToTarget.materialZ ?? 0),
        receiptSha256: llm.receiptSha256,
      },
    },
    {
      id: "m668-heldout-kernel-search",
      milestone: "M668",
      title: "Evolutionary C kernel search on held-out small-matrix workloads",
      evidenceClass: "measured_no_win",
      plainLanguageSummary:
        `Across ${m668.workloadsEvaluated} unseen small-matrix CPU workloads, evolutionary C kernel search achieved ${m668.evolutionaryPromotedCount} of ${m668.workloadsEvaluated} promoted wins against the strongest native baseline; LIBXSMM JIT was faster in ${m668LibxsmmFasterCount} of ${m668.workloadsEvaluated} workloads and within the 3% noise floor in ${m668WithinNoiseCount}.`,
      comparedWith: `Strong native baselines (${m668.libxsmmVersion}, ${m668.openblasVersion}, ${m668.gccVersion} -O3 -march=native)`,
      baselineStrength: "strong",
      host: `${m668.hostCpuModel} (core ${m668.pinnedCore ?? 0}, Linux x86_64)`,
      sampleBasis: `${m668.workloadsEvaluated} held-out shapes (seed ${m668.heldOutSeed}), 15 primary + 15 confirmation trials each`,
      fullCostIncluded: true,
      fullCostNote: "Includes generation, compilation, and verification search cost; break-even runs = NEVER on all 4.",
      receiptOrSourcePath:
        "src/lib/autonomous-heterogeneous-compute/receipts/m668-heldout-kernel-receipt.json",
      customerConclusion:
        "Generated C kernels did not beat LIBXSMM on small CPU matrix workloads; specialized assembly/JIT libraries remain faster.",
      auditReason:
        "Live CPU receipt m668-heldout-kernel-receipt.json records evolutionaryPromotedCount = 0 / 4 and overallOutcome = NO_PROMOTED_ADVANTAGE_OVER_STRONGEST_BASELINE.",
      keyMetrics: {
        workloadsEvaluated: m668.workloadsEvaluated,
        evolutionaryPromotedCount: m668.evolutionaryPromotedCount,
        libxsmmFasterCount: m668LibxsmmFasterCount,
        withinNoiseCount: m668WithinNoiseCount,
        evolutionaryBeatRandomCount: m668.evolutionaryBeatRandomCount,
        aaFalsePositivesCount: m668.aaFalsePositivesCount,
        receiptSha256: m668.receiptSha256,
      },
    },
    {
      id: "m595-cross-domain-memory-transfer",
      milestone: "M595",
      title: "Cross-domain memory transfer (+866% headline)",
      evidenceClass: "modeled",
      plainLanguageSummary:
        "The earlier +866% cross-domain transfer figure was computed from synthetic cost units inside a deterministic TypeScript model, not measured hardware wall time or memory.",
      comparedWith: "Cold-start search in the same synthetic cost-unit model",
      baselineStrength: "none",
      host: "Not hardware-measured (deterministic synthetic cost model)",
      sampleBasis: "Deterministic internal model suite",
      fullCostIncluded: false,
      fullCostNote: "Uses synthetic FiveTermCost units and SYNTHESIS_COST_PER_CANDIDATE + strategyId.length, not physical clocks.",
      receiptOrSourcePath: "src/lib/material-z-e3/m595-cross-domain-memory-transfer.ts",
      customerConclusion:
        "Treat this as an internal algorithm design check only, not as measured hardware or customer savings.",
      auditReason:
        "Source audit: m595-cross-domain-memory-transfer.ts has no hardware timer or process measurement; cost is computed from synthetic constants.",
      keyMetrics: {
        hardwareTimed: false,
        syntheticCostFormula: "SYNTHESIS_COST_PER_CANDIDATE + strategyId.length",
      },
    },
    {
      id: "m596-autonomous-strategy-discovery",
      milestone: "M596",
      title: "Autonomous strategy discovery",
      evidenceClass: "modeled",
      plainLanguageSummary:
        "Strategy discovery scores were computed from synthetic cost units in an internal model rather than measured hardware runtime.",
      comparedWith: "Seed catalog in the same synthetic cost-unit model",
      baselineStrength: "none",
      host: "Not hardware-measured (deterministic synthetic cost model)",
      sampleBasis: "Deterministic internal model suite",
      fullCostIncluded: false,
      fullCostNote: "Uses DISCOVERY_SYNTHESIS_COST = 12 synthetic units with no hardware timer.",
      receiptOrSourcePath: "src/lib/material-z-e3/m596-autonomous-strategy-discovery.ts",
      customerConclusion:
        "Shows the synthesizer code path works deterministically, not that discovered strategies beat production libraries on hardware.",
      auditReason:
        "Source audit: m596-autonomous-strategy-discovery.ts contains no hardware timing calls; relies on synthetic FiveTermCost units.",
      keyMetrics: {
        hardwareTimed: false,
        synthesisCostConstant: 12,
      },
    },
    {
      id: "m610-l3-l2-meta-learning",
      milestone: "M610",
      title: "Recursive meta-learning construction-cost model",
      evidenceClass: "modeled",
      plainLanguageSummary:
        "Meta-learning net-gain curves were computed from analytical cost constants rather than measured hardware runs.",
      comparedWith: "Baseline learner cost formula in the same analytical model",
      baselineStrength: "none",
      host: "Not hardware-measured (analytical cost model)",
      sampleBasis: "Horizon 1..64 analytical evaluation",
      fullCostIncluded: false,
      fullCostNote: "Uses fixed constants L2_CONSTRUCT_BASE_COST = 128 and L2_CONSTRUCT_ORDER_COST_PER_ENTRY = 4.",
      receiptOrSourcePath: "src/lib/material-z-frontiers/m610-l3-improves-l2-construction-process.ts",
      customerConclusion:
        "Research-stage math model only; not a measured hardware speedup.",
      auditReason:
        "Source audit: m610-l3-improves-l2-construction-process.ts computes netGainPct purely from fixed analytical cost constants.",
      keyMetrics: {
        hardwareTimed: false,
        baseCostConstant: 128,
        orderCostConstant: 4,
      },
    },
    {
      id: "m627-durable-experience-amortization",
      milestone: "M627",
      title: "Durable experience cost amortization",
      evidenceClass: "modeled",
      plainLanguageSummary:
        "Amortization figures were computed by counting operations in a synthetic SHA-256 search loop rather than timing real customer workloads.",
      comparedWith: "Re-running the same synthetic 6,000-candidate SHA-256 loop from scratch",
      baselineStrength: "none",
      host: "Not hardware-measured (synthetic operation counter)",
      sampleBasis: "Deterministic synthetic loop (6,000 candidates, 64 execution steps)",
      fullCostIncluded: false,
      fullCostNote: "Counts synthetic Meter.ops integers rather than wall clock, memory, or I/O.",
      receiptOrSourcePath: "src/lib/enterprise-runtime/m627-durable-experience-cost-amortization.ts",
      customerConclusion:
        "Demonstrates storage and lookup plumbing, not real-world cost amortization.",
      auditReason:
        "Source audit: m627-durable-experience-cost-amortization.ts uses interface Meter { ops: number } on a toy SHA-256 loop.",
      keyMetrics: {
        hardwareTimed: false,
        candidateSpace: 6000,
        execSteps: 64,
      },
    },
    {
      id: "m629-autonomous-agent-runtime-loop",
      milestone: "M629",
      title: "Autonomous agent runtime loop",
      evidenceClass: "modeled",
      plainLanguageSummary:
        "Runtime budget enforcement and oracle checks were exercised on synthetic workload units rather than timed production workloads.",
      comparedWith: "Unoptimized synthetic baseline in the same test harness",
      baselineStrength: "none",
      host: "Not hardware-measured (synthetic runtime harness)",
      sampleBasis: "Deterministic internal test suite",
      fullCostIncluded: false,
      fullCostNote: "Uses synthetic budget units; no wall-clock or RSS hardware measurement.",
      receiptOrSourcePath: "src/lib/enterprise-runtime/m629-autonomous-agent-runtime-loop.ts",
      customerConclusion:
        "Verifies fail-closed budget guardrails in software, not hardware performance.",
      auditReason:
        "Source audit: m629-autonomous-agent-runtime-loop.ts has no hardware timing or process instrumentation.",
      keyMetrics: {
        hardwareTimed: false,
      },
    },
    {
      id: "m631-independent-benchmark-suite",
      milestone: "M631",
      title: "Internal benchmark runner suite",
      evidenceClass: "modeled",
      plainLanguageSummary:
        "Benchmark scores were computed by counting loop operations against an intentionally quadratic baseline rather than timing hardware execution.",
      comparedWith: "Synthetic O(n^2) baseline loop in the same TypeScript file",
      baselineStrength: "naive",
      host: "Not hardware-measured (synthetic operation counter)",
      sampleBasis: "3 deterministic seeds across internal synthetic tasks",
      fullCostIncluded: false,
      fullCostNote: "Counts integer ops increments; no wall-clock or memory measurement.",
      receiptOrSourcePath: "src/lib/enterprise-runtime/m631-independent-benchmark-runner-suite.ts",
      customerConclusion:
        "Internal test harness only; not an independent hardware benchmark.",
      auditReason:
        "Source audit: m631-independent-benchmark-runner-suite.ts increments an ops counter against an explicit nested loop.",
      keyMetrics: {
        hardwareTimed: false,
      },
    },
    {
      id: "m641-full-system-economics",
      milestone: "M641",
      title: "Full-system economics challenge",
      evidenceClass: "modeled",
      plainLanguageSummary:
        "Full-system five-term economic comparisons are analytical model outputs, not live hardware or billing measurements.",
      comparedWith: "Modeled hardware-only baseline in the same analytical sheet",
      baselineStrength: "none",
      host: "Not hardware-measured (analytical economics model)",
      sampleBasis: "Deterministic scenario table",
      fullCostIncluded: false,
      fullCostNote: "Analytical five-term accounting model; real customer savings remain unmeasured.",
      receiptOrSourcePath: "src/lib/frontier-redefinition/m641-full-system-economics-challenge.ts",
      customerConclusion:
        "Useful for framing what costs matter, not as proof of achieved savings.",
      auditReason:
        "Marked modeled and unproven in source; no live hardware receipt.",
      keyMetrics: {
        hardwareTimed: false,
      },
    },
    {
      id: "m645-m646-m650-m651-core-models",
      milestone: "M645-M646, M650-M651",
      title: "Five-term instrumentation, residual prediction, and core loop models",
      evidenceClass: "modeled",
      plainLanguageSummary:
        "The M645-M646 and M650-M651 optimization and generalization suites are modeled software checks that predate the live CPU hardware receipts in M655.",
      comparedWith: "Internal synthetic baselines",
      baselineStrength: "none",
      host: "Not hardware-measured (modeled software checks)",
      sampleBasis: "Deterministic internal test fixtures",
      fullCostIncluded: false,
      fullCostNote: "Modeled cost accounting; live hardware measurement began in M655.",
      receiptOrSourcePath: "src/lib/autonomous-heterogeneous-compute/m650-core-optimization-loop.ts",
      customerConclusion:
        "Engineering building blocks for the optimization loop, not live performance claims.",
      auditReason:
        "Deterministic software models without committed live hardware receipts.",
      keyMetrics: {
        hardwareTimed: false,
      },
    },
    {
      id: "scp4d-v03-adaptive-selector",
      milestone: "4D-SCP v0.3",
      title: "Adaptive selector in Icarus Verilog simulation",
      evidenceClass: "simulated",
      plainLanguageSummary:
        `In Icarus Verilog 12.0 simulation, the retained 4D-SCP v0.3 adaptive selector ran ${v03Percent}% (${v03Fixture.suite.improvement_us_6} microseconds) faster than the fixed always-hybrid baseline on unseen seeds ${v03Fixture.held_out.seeds.join(" and ")}, with ${v03BitExact}/${v03Tasks} bit-exact outputs. This is simulation and place-and-route evidence only; no physical board has been run.`,
      comparedWith: `Fixed ${v03Fixture.suite.best_fixed.label} baseline inside Icarus Verilog 12.0 simulation`,
      baselineStrength: "strong",
      host: `Simulator only (${v03Fixture.provenance.iverilog})`,
      sampleBasis: `${v03Tasks} held-out activity cells on unseen seeds ${v03Fixture.held_out.seeds.join(" and ")}`,
      fullCostIncluded: false,
      fullCostNote:
        "Simulated cycle counts divided by place-and-route Fmax; physical power and board overhead remain unmeasured (needs real board).",
      receiptOrSourcePath: "fixtures/capability/adaptive-compute-v03.json",
      customerConclusion:
        "Promising hardware-simulation evidence for future research, not a live customer execution result or physical chip proof.",
      auditReason:
        "Fixture fixtures/capability/adaptive-compute-v03.json explicitly sets evidence_label = simulation / place-and-route evidence only and physical_validation = not yet physically validated.",
      keyMetrics: {
        improvementPercent: v03Percent,
        improvementUs: v03Fixture.suite.improvement_us_6,
        bitExactCount: v03BitExact,
        taskCount: v03Tasks,
        simulator: v03Fixture.provenance.iverilog,
        physicalValidation: v03Fixture.physical_validation,
      },
    },
    {
      id: "m670-fair-llm-tuning",
      milestone: "M670",
      title: "Fair held-out small-model LLM tuning test",
      evidenceClass: "measured_no_win",
      plainLanguageSummary:
        `Overall the result is inconclusive: ${m670Inconclusive} of ${m670.heldOutCases.length} held-out cases had unusable timings because other software on the test machine loaded the CPU. On the ${m670Clean.length} cases with clean timings, Shiyan won ${m670CleanWinsDefaults} against default settings and ${m670CleanWinsBestFree} against the best free alternative, and the setup Shiyan chose failed ${m670CleanQualityFailures} quality case. Figures are read from the sealed M670 receipt (docs/M670_FAIR_CPU_LLM_TUNING.md).`,
      comparedWith: "Default settings, a free hand-tuned script, random search, Optuna, and blind AI advice",
      baselineStrength: "strong",
      host: `${m670.host.cpuModel} (${m670.host.cpuCount} CPUs, Linux x86_64); timings disturbed by background load`,
      sampleBasis: `3 small models, ${m670.heldOutCases.length} held-out cases: ${m670Clean.length} clean, ${m670Inconclusive} inconclusive because of noisy host timing`,
      fullCostIncluded: true,
      fullCostNote: "Search cost was counted; noisy timing blocks were invalidated before scoring.",
      receiptOrSourcePath:
        "src/lib/autonomous-heterogeneous-compute/receipts/m670-fair-tuning-receipt.json",
      customerConclusion:
        "Do not treat this test as evidence that Shiyan tunes better than default settings or free tuning tools.",
      auditReason:
        `Sealed receipt m670-fair-tuning-receipt.json records overallVerdict = ${m670.thresholds.overallVerdict}, ${m670.thresholds.heldOutInconclusiveCases} inconclusive held-out cases, and ${m670.thresholds.shiyanQualityFailures} Shiyan quality failure on the clean cases; 0 of 4 frozen thresholds passed.`,
      keyMetrics: {
        status: m670.thresholds.overallVerdict,
        outcome: "NO_WIN",
        heldOutCases: m670.heldOutCases.length,
        cleanCases: m670Clean.length,
        inconclusiveCases: m670Inconclusive,
        cleanWinsVsDefaults: m670CleanWinsDefaults,
        cleanWinsVsBestFreeAlternative: m670CleanWinsBestFree,
        cleanQualityFailures: m670CleanQualityFailures,
        receiptSha256: m670.receiptSha256,
      },
    },
    {
      id: "m675-m676-waste-model-retest",
      milestone: "M675",
      title: "Measurement integrity core and single retest of M676 waste model",
      evidenceClass: "measured_no_win",
      plainLanguageSummary:
        "The M675 measurement core passed every validation test (0% A/A false wins, 100% detection of a 15% slowdown, 100% flagging of injected load, 3.60% median sampler overhead). In the single retest of M676's unchanged waste model on 8 new CPU setups, wall-time error was 12.83% (7.27 points better than plain roofline), but phase error failed because raw /completion prompts triggered 1-token early stops on one model; under the no-second-retest rule, plain roofline becomes the default for M677.",
      comparedWith: "Plain roofline baseline (20.10% wall MAPE) and constant-share baseline (18.20% wall MAPE)",
      baselineStrength: "strong",
      host: "8-core Intel Xeon CPU_LIVE (cores 0-5 pinned for trials, 6-7 for harness)",
      sampleBasis: "Part 1: 10 A/A + 6 slowdown/speedup paired runs + 12 load trials; Part 2: 8 new held-out configs x 3 repeats",
      fullCostIncluded: true,
      fullCostNote: "All validation pairs, reruns, and sampler CPU overhead (3.60% median) are logged and accounted for.",
      receiptOrSourcePath:
        "src/lib/autonomous-heterogeneous-compute/receipts/m675-measurement-integrity-receipt.json",
      customerConclusion:
        "Customer proof runs can rely on M675's validated measurement integrity core, while M677 defaults to the simpler plain roofline model rather than an unvalidated multiscale waste model.",
      auditReason:
        "Sealed receipt m675-measurement-integrity-receipt.json records overallValidationPassed = true for Part 1 and overallRetestVerdict = NOT_VALIDATED_DROP_TO_PLAIN_ROOFLINE for Part 2 (5 of 6 thresholds passed; phase MAPE failed due to /completion 1-token stops).",
      keyMetrics: {
        part1OverallValidationPassed: true,
        aaFalseWinRate: 0,
        slowdownDetectionRate: 1,
        injectedLoadFlagRate: 1,
        medianSamplerOverheadPct: 3.6047,
        part2OverallRetestVerdict: "NOT_VALIDATED_DROP_TO_PLAIN_ROOFLINE",
        m677DefaultModel: "PLAIN_ROOFLINE",
        receiptSha256: "5e2d2f74ba443f16db44e92ad5d8f299ef7cb5cea7c4c68325c1b818a34233e6",
      },
    },
    {
      id: "m691-v2-heldout",
      milestone: "M691 v2",
      title: "Held-out CPU test of optimization with prior experience against free tools",
      evidenceClass: "measured_no_win",
      plainLanguageSummary:
        `Overall the result is inconclusive: Shiyan using prior experience recorded ${m691Wins} of ${m691.workloads.length} wins against the best free option over ${m691.primary.jobCount} jobs. Of ${m691Matrix.length} small matrix workloads, ${m691Ties} were recorded as ties and ${m691NoWins} as no win; ${m691MatrixHigherCost} of the ${m691Matrix.length} cost more than the best free option once search and learning were counted. ${m691LlmNoiseFailures} of ${m691Llm.length} small AI model workloads were inconclusive because the noise check failed. Shiyan answer failures: ${m691.shiyanAnswerFailures}. Details are in docs/M686_OPTIMIZATION_INTELLIGENCE_PLANE.md.`,
      comparedWith:
        "Best free option per workload, including default settings, expert setup, Optuna, LIBXSMM or OpenBLAS, random search, and a portfolio of free tools",
      baselineStrength: "strong",
      host: `${m691.host.cpuModel} (${m691.host.cpuCount} CPUs, Linux, CPU_LIVE)`,
      sampleBasis: `${m691.workloads.length} held-out workloads (${m691Matrix.length} small matrix, ${m691Llm.length} CPU LLM inference), primary comparison at ${m691.primary.jobCount} jobs; seed ${m691.heldOutSeed} drawn after the protocol freeze; single host`,
      fullCostIncluded: true,
      fullCostNote:
        `Total cost = one-time cost + jobs x per-job cost, in core-milliseconds. Shiyan's cost includes building prior experience (${Math.round(m691.experienceBuildCostCoreMs).toLocaleString("en-US")} core-ms), searching, and verification. A recorded tie means Shiyan selected a free setup; it does not mean the total costs were equal.`,
      receiptOrSourcePath:
        "src/lib/optimization-intelligence-plane/receipts/m691-v2-heldout-receipt.json",
      customerConclusion:
        `This test does not show that Shiyan beats free tools. Customer savings remain ${m691.customerSavingsStatus}; test your own workload before changing your setup.`,
      auditReason:
        `Sealed decisive receipt m691-v2-heldout-receipt.json (decisionGrade = ${m691.decisionGrade}) records overallLabel = ${m691.overallLabel}, winRate = ${m691.winRate}, betterThanBestFree = ${m691.governingAnswers.betterThanBestFree}, and ${m691.shiyanAnswerFailures} Shiyan answer failures, using frozen code ${m691.codeCommit}. The earlier pilot seed ${m691.pilotSeedExcluded} is not decision-grade and is excluded. This is one machine; a separate verifier process is not an outside party. CPU_LIVE only; Virtual Silicon remains SIMULATION_ONLY, and the physical board remains \"needs real board\".`,
      keyMetrics: {
        substrate: "CPU_LIVE",
        status: m691.overallLabel,
        decisionGrade: m691.decisionGrade,
        heldOutCases: m691.workloads.length,
        jobCount: m691.primary.jobCount,
        wins: m691Wins,
        winRate: m691.winRate,
        ties: m691Ties,
        noWins: m691NoWins,
        inconclusiveCases: m691.inconclusiveCases,
        shiyanAnswerFailures: m691.shiyanAnswerFailures,
        betterThanBestFree: m691.governingAnswers.betterThanBestFree,
        experienceBuildCostCoreMs: m691.experienceBuildCostCoreMs,
        heldOutSeed: m691.heldOutSeed,
        codeCommit: m691.codeCommit,
        customerSavingsStatus: m691.customerSavingsStatus,
        receiptSha256: m691.receiptSha256,
      },
    },
    {
      id: "m657-gpu-tpu-hardware",
      milestone: "M657",
      title: "GPU and TPU live hardware benchmarks",
      evidenceClass: "not_measured_yet",
      plainLanguageSummary:
        "No GPU or TPU hardware has been measured yet. CPU is currently the only live execution substrate.",
      comparedWith: "None yet (awaiting live GPU access)",
      baselineStrength: "none",
      host: "No GPU/TPU attached (NOT_AVAILABLE)",
      sampleBasis: "0 live GPU runs",
      fullCostIncluded: false,
      fullCostNote: "GPU/TPU measurement has not occurred.",
      receiptOrSourcePath:
        "src/lib/autonomous-heterogeneous-compute/receipts/m657-gpu-not-available-receipt.json",
      customerConclusion:
        "Shiyan has no measured GPU performance claims today; any GPU evaluation requires a future live GPU run.",
      auditReason:
        "Committed receipt m657-gpu-not-available-receipt.json confirms GPU/TPU status is NOT_AVAILABLE.",
      keyMetrics: {
        gpuStatus: m657.status,
        receiptSha256: m657.receiptSha256,
      },
    },
    {
      id: "customer-savings",
      milestone: "Commercial",
      title: "Customer production cost savings",
      evidenceClass: "not_measured_yet",
      plainLanguageSummary:
        "Real customer cost savings are unmeasured until a customer runs their own workload and verifies the proof receipt.",
      comparedWith: "Customer's own production baseline (pending first customer run)",
      baselineStrength: "none",
      host: "Customer hardware (pending)",
      sampleBasis: "0 external customer production runs",
      fullCostIncluded: true,
      fullCostNote: "Pilot terms measure full workload cost before any paid conversion.",
      receiptOrSourcePath: "src/lib/licensing.ts",
      customerConclusion:
        "You do not have to trust projected savings; proof happens on your own workload before you pay.",
      auditReason:
        "Standing boundary: customerSavingsStatus is UNMEASURED_UNTIL_CUSTOMER_RUN.",
      keyMetrics: {
        customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      },
    },
    {
      id: "customer-network-effects",
      milestone: "Commercial / Memory",
      title: "Customer network effects from verified experience reuse",
      evidenceClass: "not_measured_yet",
      plainLanguageSummary:
        "Reusing verified optimization experience across workloads is the intended compounding advantage, but there is no measured customer network effect yet, and internal memory-reuse tests (M656 and M660) did not yet pay for themselves.",
      comparedWith: "Cold-start optimization without prior memory",
      baselineStrength: "strong",
      host: "No external customer network runs yet",
      sampleBasis: "0 external multi-customer runs; internal M656/M660 memory tests did not compound",
      fullCostIncluded: true,
      fullCostNote: "Any future network-effect claim must include memory lookup, validation, and cold-start comparison costs.",
      receiptOrSourcePath:
        "src/lib/autonomous-heterogeneous-compute/receipts/m655-cpu-measured-receipt.json",
      customerConclusion:
        "Treat cross-workload experience reuse as an active roadmap capability rather than a proven network effect today.",
      auditReason:
        "No external customer deployments exist, and M656 (DID_NOT_HELP) and M660 (NO_COMPOUNDING) show memory reuse has not yet paid for itself.",
      keyMetrics: {
        m656MemoryConclusion: m655.memoryConclusion,
        m660Compounding: llm.compounding,
      },
    },
  ];

  const counts: Record<ResultEvidenceClass, number> = {
    measured_win: 0,
    measured_no_win: 0,
    modeled: 0,
    simulated: 0,
    not_measured_yet: 0,
  };
  for (const entry of entries) {
    counts[entry.evidenceClass] += 1;
  }

  return {
    milestone: M679_MILESTONE,
    substrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSiliconStatus: "SIMULATION_ONLY",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    physicalBoardStatus: "needs real board",
    counts,
    entries,
  };
}
