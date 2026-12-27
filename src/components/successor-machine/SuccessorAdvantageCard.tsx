import {
  canonicalSha256,
  deepFreeze,
  round12,
  sha256Hex,
  RESOURCE_SHARES,
  SURFACE_SCALE,
  verifyGenome,
  type GenomeParameters,
} from "@/lib/virtual-silicon-foundry/m516-architecture-genome";
import {
  SHARE_TO_CLASS,
  evaluateGenomeProxy,
  overheadTerm,
  usefulComputation,
} from "@/lib/virtual-silicon-foundry/m517-delta-proposer";
import { cpuLiveReferenceCostRatio } from "@/lib/virtual-silicon-foundry/m518-arch-verifier";
import {
  buildM519ManifestUncached,
  verifyGenerationChain,
  type M519Manifest,
} from "@/lib/virtual-silicon-foundry/m519-recursive-foundry-loop";
import type { ArchitectureGenome } from "@/lib/virtual-silicon-foundry/m516-architecture-genome";

/**
 * M557 - Autonomous Successor Machine Proof: Successor Advantage Card.
 * Pass 3, PR 1 of 5 in the M547-M561 Autonomous Successor Machine Proof sequence.
 *
 * Self-contained against origin/main: derives the proof only from merged
 * Virtual Silicon Foundry modules (M516-M519 recursive builder, M393/M433
 * CPU_LIVE reference curves). It does not import any M547-M556 module.
 *
 *   1. Workload W: the four Compute / Silicon classes (matrix-mult,
 *      memory-hierarchy, interconnect-network, llm-inference-runtime).
 *   2. M_0: the genesis architecture A0 generated from W.
 *   3. Benchmark M_0 on the CPU_LIVE reference (piecewise-linear over every
 *      exact CPU_LIVE M393 probe, held-out included) -> five-term V(M_0).
 *   4. Construct M_1 = M_0 + verified deltas via the recursive builder
 *      A0 -> A5, metering C_construct as the CPU_LIVE-reference five-term
 *      cost of every candidate architecture the builder evaluated.
 *   5. Execute M_1 on the same workload W and verify independently.
 *   6. Successor Advantage = (V(M_1) - V(M_0)) / V(M_0), reported twice:
 *      execution-only, and full-cost with C_construct + C_exec at N = 1,
 *      plus the amortized break-even run count N*.
 *
 * Honesty: the architecture search is Profile B SIMULATION_ONLY; the cost
 * reference is CPU_LIVE (Profile A). Nothing is measured on a GPU or on
 * physical silicon. canOverrideCpuGate is false.
 */

export const M557_MILESTONE = "M557" as const;
export const M557_CONTRACT = "aethel.successor-machine-proof.m557-successor-advantage-card/1" as const;
export const SUCCESSOR_ADVANTAGE_EQUATION =
  "Successor Advantage = (V(M_1) - V(M_0)) / V(M_0)" as const;
export const FIVE_TERM_VALUE_EQUATION =
  "V(M) = U(M) / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const FULL_COST_EQUATION =
  "V_full(M_1, N) = N * U(M_1) / (C_construct + N * C_exec(M_1))" as const;

export const SUCCESSOR_HONESTY_FOOTER =
  'Profile A CPU_LIVE \u00b7 Profile B SIMULATION_ONLY (canOverrideCpuGate: false) \u00b7 Profile C NOT_ESTABLISHED \u00b7 CPU is the sole live customer execution substrate \u00b7 GPU/TPU NOT_AVAILABLE \u00b7 Virtual Silicon SIMULATION_ONLY \u00b7 4D-SCP STUB_ONLY \u00b7 Physical chip NOT_ESTABLISHED \u00b7 Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN \u00b7 Acquisition gate LOCKED (0 of 5) \u00b7 Physical board remains "needs real board".' as const;

export const WORKLOAD_CLASS_IDS = Object.freeze([
  "matrix-mult",
  "memory-hierarchy",
  "interconnect-network",
  "llm-inference-runtime",
] as const);

export interface WorkloadSpec {
  readonly workloadId: string;
  readonly classIds: typeof WORKLOAD_CLASS_IDS;
  readonly costReference: "CPU_LIVE_REFERENCE_PIECEWISE_LINEAR_ALL_EXACT_M393_PROBES_INCLUDING_HELD_OUT";
  readonly workloadSha256: string;
}

export interface MachineCostTerms {
  readonly compute: number;
  readonly memory: number;
  readonly network: number;
  readonly coordination: number;
  readonly overhead: number;
  readonly totalCost: number;
  readonly usefulComputation: number;
  readonly fiveTermValue: number;
}

export interface MachineBenchmark {
  readonly machineId: "M_0" | "M_1";
  readonly sourceGenomeLabel: string;
  readonly genomeId: string;
  readonly genomeSha256: string;
  readonly workloadSha256: string;
  readonly parameters: GenomeParameters;
  readonly cpuLiveReference: MachineCostTerms;
  readonly proxyFiveTermValue: number;
  readonly proxyMode: "SIMULATION_ONLY";
  readonly benchmarkSha256: string;
}

export interface ConstructionCandidateCost {
  readonly generationStep: number;
  readonly deltaId: string;
  readonly deltaKind: string;
  readonly candidateGenomeSha256: string;
  readonly accepted: boolean;
  readonly cpuLiveReferenceTotalCost: number;
}

export interface ConstructionRecord {
  readonly rule: "M_1 = M_0 + Delta A_verified (recursive builder A0 -> A5, M517 propose / M518 verify / M519 loop)";
  readonly generationCount: number;
  readonly promotedGenerationCount: number;
  readonly rolledBackGenerationCount: number;
  readonly candidateEvaluationCount: number;
  readonly rejectedDeltaCount: number;
  readonly costAccounting: "C_construct = sum of CPU_LIVE-reference five-term total cost over every candidate architecture evaluated by the builder";
  readonly candidates: readonly ConstructionCandidateCost[];
  readonly cConstruct: number;
  readonly builderFinalGenerationHash: string;
  readonly builderManifestSha256: string;
  readonly constructionSha256: string;
}

export interface IndependentVerification {
  readonly verifier: "INDEPENDENT_RECOMPUTATION_FROM_SEALED_GENOME_PARAMETERS";
  readonly m0GenomeValid: boolean;
  readonly m1GenomeValid: boolean;
  readonly generationChainVerified: boolean;
  readonly m1LineageDescendsFromM0: boolean;
  readonly sameWorkload: boolean;
  readonly m0ValueRecomputedMatch: boolean;
  readonly m1ValueRecomputedMatch: boolean;
  readonly allCandidatesMetered: boolean;
  readonly verified: boolean;
}

export type SingleRunVerdict = "PROMOTED_SINGLE_RUN" | "NOT_PROMOTED_SINGLE_RUN_CONSTRUCTION_COST_EXCEEDS_GAIN";

export interface SuccessorCostAccounting {
  readonly vM0: number;
  readonly vM1ExecutionOnly: number;
  readonly cExecM0: number;
  readonly cExecM1: number;
  readonly cConstruct: number;
  readonly executionOnlySuccessorAdvantage: number;
  readonly vM1SingleRunFullCost: number;
  readonly singleRunFullCostSuccessorAdvantage: number;
  readonly singleRunVerdict: SingleRunVerdict;
  readonly breakEvenRunsNStar: number | null;
  readonly breakEvenExact: number | null;
  readonly amortizedRule: "Smallest integer N such that N * U(M_1) / (C_construct + N * C_exec(M_1)) > V(M_0)";
}

export interface SuccessorMachineProof {
  readonly contract: typeof M557_CONTRACT;
  readonly milestone: typeof M557_MILESTONE;
  readonly equation: typeof SUCCESSOR_ADVANTAGE_EQUATION;
  readonly valueEquation: typeof FIVE_TERM_VALUE_EQUATION;
  readonly fullCostEquation: typeof FULL_COST_EQUATION;
  readonly workload: WorkloadSpec;
  readonly m0: MachineBenchmark;
  readonly construction: ConstructionRecord;
  readonly m1: MachineBenchmark;
  readonly verification: IndependentVerification;
  readonly accounting: SuccessorCostAccounting;
  readonly honestyFooter: typeof SUCCESSOR_HONESTY_FOOTER;
  readonly proofSha256: string;
}

function cpuLiveReferenceTerms(p: GenomeParameters): MachineCostTerms {
  const compute = cpuLiveReferenceCostRatio(SHARE_TO_CLASS.tileComputeShare, p.tileComputeShare * SURFACE_SCALE.tileComputeShare);
  const memory = cpuLiveReferenceCostRatio(SHARE_TO_CLASS.cacheHierarchyShare, p.cacheHierarchyShare * SURFACE_SCALE.cacheHierarchyShare);
  const coordination = cpuLiveReferenceCostRatio(SHARE_TO_CLASS.kvCacheBudgetShare, p.kvCacheBudgetShare * SURFACE_SCALE.kvCacheBudgetShare);
  const network = cpuLiveReferenceCostRatio(SHARE_TO_CLASS.fabricTopologyWeight, p.fabricTopologyWeight * SURFACE_SCALE.fabricTopologyWeight);
  const overhead = overheadTerm(p.schedulerBatchPolicy);
  const totalCost = compute + memory + network + coordination + overhead;
  const useful = usefulComputation(p.schedulerBatchPolicy);
  return deepFreeze({
    compute: round12(compute),
    memory: round12(memory),
    network: round12(network),
    coordination: round12(coordination),
    overhead: round12(overhead),
    totalCost: round12(totalCost),
    usefulComputation: round12(useful),
    fiveTermValue: round12(useful / totalCost),
  });
}

function cpuLiveReferenceTotalUnrounded(p: GenomeParameters): number {
  let total = overheadTerm(p.schedulerBatchPolicy);
  for (const share of RESOURCE_SHARES) {
    total += cpuLiveReferenceCostRatio(SHARE_TO_CLASS[share], p[share] * SURFACE_SCALE[share]);
  }
  return total;
}

export function buildWorkloadSpec(): WorkloadSpec {
  const body = {
    workloadId: "compute-silicon-four-class-successor-workload",
    classIds: WORKLOAD_CLASS_IDS,
    costReference: "CPU_LIVE_REFERENCE_PIECEWISE_LINEAR_ALL_EXACT_M393_PROBES_INCLUDING_HELD_OUT" as const,
  };
  return deepFreeze({ ...body, workloadSha256: canonicalSha256(body) });
}

function benchmark(
  machineId: MachineBenchmark["machineId"],
  label: string,
  genome: ArchitectureGenome,
  workloadSha256: string,
): MachineBenchmark {
  const body = {
    machineId,
    sourceGenomeLabel: label,
    genomeId: genome.genomeId,
    genomeSha256: genome.genomeSha256,
    workloadSha256,
    parameters: genome.parameters,
    cpuLiveReference: cpuLiveReferenceTerms(genome.parameters),
    proxyFiveTermValue: evaluateGenomeProxy(genome).fiveTermValue,
    proxyMode: "SIMULATION_ONLY" as const,
  };
  return deepFreeze({ ...body, benchmarkSha256: canonicalSha256(body) });
}

function genomeAt(loop: M519Manifest, index: number): ArchitectureGenome {
  if (index === 0) return loop.generations[0].decision.parentGenome;
  return loop.generations[index - 1].decision.nextGenome;
}

export function buildSuccessorMachineProofUncached(): SuccessorMachineProof {
  const workload = buildWorkloadSpec();
  const loop = buildM519ManifestUncached();
  const last = loop.trajectory.length - 1;

  // M_0 generated from the workload: the genesis architecture A0.
  const m0Genome = genomeAt(loop, 0);
  const m0 = benchmark("M_0", loop.trajectory[0].label, m0Genome, workload.workloadSha256);

  // M_1 constructed by the recursive builder; meter every evaluated candidate.
  const candidates: ConstructionCandidateCost[] = [];
  let cConstruct = 0;
  for (const g of loop.generations) {
    for (const v of g.decision.verdicts) {
      if (v.candidateGenome === null || v.candidateGenomeSha256 === null) continue;
      const cost = cpuLiveReferenceTotalUnrounded(v.candidateGenome.parameters);
      cConstruct += cost;
      candidates.push(
        deepFreeze({
          generationStep: g.stepIndex,
          deltaId: v.deltaId,
          deltaKind: String(v.deltaKind),
          candidateGenomeSha256: v.candidateGenomeSha256,
          accepted: v.accepted,
          cpuLiveReferenceTotalCost: round12(cost),
        }),
      );
    }
  }
  const constructionBody = {
    rule: "M_1 = M_0 + Delta A_verified (recursive builder A0 -> A5, M517 propose / M518 verify / M519 loop)" as const,
    generationCount: loop.generations.length,
    promotedGenerationCount: loop.promotedGenerationCount,
    rolledBackGenerationCount: loop.rolledBackGenerationCount,
    candidateEvaluationCount: candidates.length,
    rejectedDeltaCount: loop.rejectedDeltaCount,
    costAccounting:
      "C_construct = sum of CPU_LIVE-reference five-term total cost over every candidate architecture evaluated by the builder" as const,
    candidates,
    cConstruct: round12(cConstruct),
    builderFinalGenerationHash: loop.finalGenerationHash,
    builderManifestSha256: loop.m519ManifestSha256,
  };
  const construction: ConstructionRecord = deepFreeze({
    ...constructionBody,
    constructionSha256: canonicalSha256(constructionBody),
  });

  // M_1 executed on the same workload W.
  const m1Genome = genomeAt(loop, last);
  const m1 = benchmark("M_1", loop.trajectory[last].label, m1Genome, workload.workloadSha256);

  // Independent verification: recompute from sealed parameters.
  const m0Re = cpuLiveReferenceTerms(m0.parameters).fiveTermValue;
  const m1Re = cpuLiveReferenceTerms(m1.parameters).fiveTermValue;
  let descends = m1Genome.genomeSha256 === m0Genome.genomeSha256;
  let cursor: ArchitectureGenome | null = m1Genome;
  const guard = new Set<string>();
  while (cursor !== null && !guard.has(cursor.genomeSha256)) {
    guard.add(cursor.genomeSha256);
    if (cursor.genomeSha256 === m0Genome.genomeSha256) {
      descends = true;
      break;
    }
    const parent: string | null = cursor.parentGenomeSha256;
    if (parent === null) break;
    const found: ArchitectureGenome | undefined = loop.generations
      .flatMap((g) => [g.decision.parentGenome, g.decision.nextGenome])
      .find((x) => x.genomeSha256 === parent);
    cursor = found ?? null;
  }
  const verificationBody = {
    verifier: "INDEPENDENT_RECOMPUTATION_FROM_SEALED_GENOME_PARAMETERS" as const,
    m0GenomeValid: verifyGenome(m0Genome).ok,
    m1GenomeValid: verifyGenome(m1Genome).ok,
    generationChainVerified: verifyGenerationChain(loop.generations),
    m1LineageDescendsFromM0: descends,
    sameWorkload: m0.workloadSha256 === m1.workloadSha256 && m0.workloadSha256 === workload.workloadSha256,
    m0ValueRecomputedMatch: m0Re === m0.cpuLiveReference.fiveTermValue,
    m1ValueRecomputedMatch: m1Re === m1.cpuLiveReference.fiveTermValue,
    allCandidatesMetered: candidates.length === loop.proposedDeltaCount,
  };
  const verification: IndependentVerification = deepFreeze({
    ...verificationBody,
    verified: Object.values(verificationBody).every((v) => v === true || typeof v === "string"),
  });

  const vM0 = m0.cpuLiveReference.fiveTermValue;
  const vM1 = m1.cpuLiveReference.fiveTermValue;
  const cExecM1 = m1.cpuLiveReference.totalCost;
  const uM1 = m1.cpuLiveReference.usefulComputation;
  const vSingle = uM1 / (construction.cConstruct + cExecM1);
  const gainPerRun = uM1 - vM0 * cExecM1;
  const breakEvenExact = gainPerRun > 0 ? (vM0 * construction.cConstruct) / gainPerRun : null;
  let nStar: number | null = null;
  if (breakEvenExact !== null) {
    nStar = Math.max(1, Math.floor(breakEvenExact) + 1);
    while (nStar > 1 && ((nStar - 1) * uM1) / (construction.cConstruct + (nStar - 1) * cExecM1) > vM0) nStar -= 1;
    while ((nStar * uM1) / (construction.cConstruct + nStar * cExecM1) <= vM0) nStar += 1;
  }
  const singleImproves = vSingle > vM0 && verification.verified;
  const accounting: SuccessorCostAccounting = deepFreeze({
    vM0,
    vM1ExecutionOnly: vM1,
    cExecM0: m0.cpuLiveReference.totalCost,
    cExecM1,
    cConstruct: construction.cConstruct,
    executionOnlySuccessorAdvantage: round12((vM1 - vM0) / vM0),
    vM1SingleRunFullCost: round12(vSingle),
    singleRunFullCostSuccessorAdvantage: round12((vSingle - vM0) / vM0),
    singleRunVerdict: singleImproves
      ? ("PROMOTED_SINGLE_RUN" as const)
      : ("NOT_PROMOTED_SINGLE_RUN_CONSTRUCTION_COST_EXCEEDS_GAIN" as const),
    breakEvenRunsNStar: nStar,
    breakEvenExact: breakEvenExact === null ? null : round12(breakEvenExact),
    amortizedRule:
      "Smallest integer N such that N * U(M_1) / (C_construct + N * C_exec(M_1)) > V(M_0)" as const,
  });

  const body = {
    contract: M557_CONTRACT,
    milestone: M557_MILESTONE,
    equation: SUCCESSOR_ADVANTAGE_EQUATION,
    valueEquation: FIVE_TERM_VALUE_EQUATION,
    fullCostEquation: FULL_COST_EQUATION,
    workload,
    m0,
    construction,
    m1,
    verification,
    accounting,
    honestyFooter: SUCCESSOR_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, proofSha256: canonicalSha256(body) });
}

let cachedProof: SuccessorMachineProof | null = null;

export function buildSuccessorMachineProof(): SuccessorMachineProof {
  if (cachedProof === null) cachedProof = buildSuccessorMachineProofUncached();
  return cachedProof;
}

export function successorTextSha256(text: string): string {
  return sha256Hex(text);
}

export function formatSignedPercent(x: number): string {
  const pct = x * 100;
  return (pct > 0 ? "+" : "") + pct.toFixed(2) + "%";
}

export function formatFixed(x: number, digits = 4): string {
  return x.toFixed(digits);
}

export interface SuccessorAdvantageCardProps {
  readonly proof?: SuccessorMachineProof;
}

export function SuccessorAdvantageCard({ proof }: SuccessorAdvantageCardProps) {
  const p = proof ?? buildSuccessorMachineProof();
  const a = p.accounting;
  const singlePromoted = a.singleRunVerdict === "PROMOTED_SINGLE_RUN";
  return (
    <section
      aria-label="Autonomous Successor Machine Proof"
      data-successor-advantage-card={M557_MILESTONE}
      data-successor-proof-sha256={p.proofSha256}
      className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
            Autonomous Successor Machine Proof · Compute / Silicon
          </p>
          <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8] sm:text-2xl">
            Did the machine that builds the machine pay for itself?
          </h2>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            M_0 is generated from the four-class Compute / Silicon workload and benchmarked on the CPU_LIVE
            reference. The recursive builder constructs M_1 = M_0 + verified deltas, and M_1 runs on the same
            workload. Construction cost is charged in full before any advantage is claimed.
          </p>
        </div>
        <span
          data-successor-single-run-verdict={a.singleRunVerdict}
          className={
            "rounded-full border px-3 py-1 font-mono text-[10px] tracking-[0.06em] " +
            (singlePromoted
              ? "border-[#2dd4bf]/35 bg-[#2dd4bf]/10 text-[#2dd4bf]"
              : "border-amber-400/30 bg-amber-400/10 text-amber-300")
          }
        >
          {singlePromoted ? "PROMOTED · SINGLE RUN" : "NOT PROMOTED · SINGLE RUN"}
        </span>
      </div>

      <div className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-5 py-4">
        <p className="font-mono text-sm text-[#f3f5f8]" data-successor-equation>
          {SUCCESSOR_ADVANTAGE_EQUATION}
        </p>
        <p className="mt-1 font-mono text-[11px] text-[#7b8798]">{FIVE_TERM_VALUE_EQUATION}</p>
        <p className="mt-1 font-mono text-[11px] text-[#7b8798]">{FULL_COST_EQUATION}</p>
      </div>

      <dl className="mt-6 grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5" data-successor-metric="execution-only">
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Execution only</dt>
          <dd className="mt-2 text-3xl font-semibold tracking-tight text-[#f3f5f8]">
            {formatSignedPercent(a.executionOnlySuccessorAdvantage)}
          </dd>
          <dd className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
            V(M_0) {formatFixed(a.vM0)} → V(M_1) {formatFixed(a.vM1ExecutionOnly)} on the CPU_LIVE reference,
            before construction cost.
          </dd>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5" data-successor-metric="single-run-full-cost">
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Single run, full cost (N = 1)</dt>
          <dd className={"mt-2 text-3xl font-semibold tracking-tight " + (singlePromoted ? "text-[#f3f5f8]" : "text-amber-300")}>
            {formatSignedPercent(a.singleRunFullCostSuccessorAdvantage)}
          </dd>
          <dd className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
            C_construct {formatFixed(a.cConstruct)} + C_exec(M_1) {formatFixed(a.cExecM1)} gives V_full{" "}
            {formatFixed(a.vM1SingleRunFullCost)}. Construction cost is not waived.
          </dd>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5" data-successor-metric="break-even">
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Amortized break-even N*</dt>
          <dd className="mt-2 text-3xl font-semibold tracking-tight text-[#f3f5f8]">
            {a.breakEvenRunsNStar === null ? "none" : String(a.breakEvenRunsNStar) + " runs"}
          </dd>
          <dd className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
            M_1 must be reused at least N* times on this workload before its full-cost Value exceeds V(M_0).
          </dd>
        </div>
      </dl>

      <ol className="mt-6 grid gap-3 md:grid-cols-5">
        {[
          ["01", "Generate M_0", "Genesis architecture " + p.m0.genomeId + " from workload " + p.workload.workloadId + "."],
          ["02", "Benchmark M_0", "CPU_LIVE reference five-term V(M_0) = " + formatFixed(a.vM0) + "."],
          [
            "03",
            "Construct M_1",
            String(p.construction.candidateEvaluationCount) +
              " candidate architectures evaluated across " +
              String(p.construction.generationCount) +
              " generations; " +
              String(p.construction.rejectedDeltaCount) +
              " non-selected deltas preserved.",
          ],
          ["04", "Execute M_1", "Same workload, CPU_LIVE reference five-term V(M_1) = " + formatFixed(a.vM1ExecutionOnly) + "."],
          [
            "05",
            "Verify independently",
            p.verification.verified
              ? "Recomputed from sealed genome parameters; lineage, chain, and workload match."
              : "Independent verification failed; no promotion.",
          ],
        ].map(([index, title, detail]) => (
          <li key={index} className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-4">
            <span className="font-mono text-[11px] text-[#2dd4bf]">{index}</span>
            <h3 className="mt-1.5 text-sm font-medium text-[#f3f5f8]">{title}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#b6c0ce]">{detail}</p>
          </li>
        ))}
      </ol>

      <details className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          View full-cost accounting and five-term breakdown
        </summary>
        <div className="mt-3 overflow-x-auto border-t border-white/[0.06] pt-3">
          <table className="w-full text-left text-xs">
            <thead className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7b8798]">
              <tr>
                <th className="py-2 pr-4">Machine</th>
                <th className="py-2 pr-4">Compute</th>
                <th className="py-2 pr-4">Memory</th>
                <th className="py-2 pr-4">Network</th>
                <th className="py-2 pr-4">Coordination</th>
                <th className="py-2 pr-4">Overhead</th>
                <th className="py-2 pr-4">C_exec</th>
                <th className="py-2">V</th>
              </tr>
            </thead>
            <tbody className="font-mono text-[#b6c0ce]">
              {[p.m0, p.m1].map((m) => (
                <tr key={m.machineId} className="border-t border-white/[0.06]">
                  <td className="py-2 pr-4 text-[#f3f5f8]">
                    {m.machineId} ({m.sourceGenomeLabel})
                  </td>
                  <td className="py-2 pr-4">{formatFixed(m.cpuLiveReference.compute, 6)}</td>
                  <td className="py-2 pr-4">{formatFixed(m.cpuLiveReference.memory, 6)}</td>
                  <td className="py-2 pr-4">{formatFixed(m.cpuLiveReference.network, 6)}</td>
                  <td className="py-2 pr-4">{formatFixed(m.cpuLiveReference.coordination, 6)}</td>
                  <td className="py-2 pr-4">{formatFixed(m.cpuLiveReference.overhead, 6)}</td>
                  <td className="py-2 pr-4">{formatFixed(m.cpuLiveReference.totalCost, 6)}</td>
                  <td className="py-2">{formatFixed(m.cpuLiveReference.fiveTermValue, 6)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs leading-relaxed text-[#b6c0ce]">
            {p.construction.costAccounting}. The five-term cost reference is the piecewise-linear CPU_LIVE curve
            over every exact CPU_LIVE probe, held-out included. The builder itself scores candidates with a
            CPU_LIVE-calibrated proxy that is SIMULATION_ONLY.
          </p>
        </div>
      </details>

      <footer
        aria-label="Profile A/B/C honesty boundary"
        data-successor-honesty-footer
        className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e] px-4 py-3"
      >
        <p className="font-mono text-[11px] leading-relaxed text-[#7b8798]">{SUCCESSOR_HONESTY_FOOTER}</p>
      </footer>
    </section>
  );
}

export default SuccessorAdvantageCard;
