import { canonicalSha256, deepFreeze, round12 } from "@/lib/successor-machine-proof/m547-workload-and-m0-generator";
import { runM434ThreeWayAccuracyBenchmark } from "@/lib/equivalent-linear-material/m434-three-way-accuracy-benchmark";
import { runM435SecantModulusRankBenchmark } from "@/lib/equivalent-linear-material/m435-secant-modulus-rank-benchmark";
import { runM436TangentStepVerifier } from "@/lib/equivalent-linear-material/m436-tangent-step-cpu-live-verifier";
import {
  buildM513ComputationalBoundaryManifest,
  verifyM513ComputationalBoundaryManifest,
} from "@/lib/virtual-silicon-foundry/m513-computational-boundary";
import {
  buildM522BottleneckMatrixManifest,
  verifyM522BottleneckMatrixManifest,
} from "@/lib/virtual-silicon-foundry/m522-bottleneck-matrix";
import {
  buildMultiGenConvergenceProof,
  type ArmSummary,
  type PromotionVerdict,
} from "@/components/multigen-successor/MultiGenConvergenceCard";

/**
 * M588 - Computational Material Z Constitutive Card.
 * Pass 3, PR 1 of 5 in the M578-M592 Computational Material Z sequence.
 *
 * "Material Z" is strictly computational material: the measurable, persistent
 * constitutive behavior of the recursive, cost-accounted, cryptographically sealed
 * plane between the workload surface (X) and the architecture/hardware envelope (Y).
 * It is never a physical material, semiconductor process, or fabricated chip.
 *
 * Self-contained against origin/main. Every figure is recomputed from merged modules:
 *   - constitutive stiffness (CPU_LIVE Profile A): M434 held-out accuracy, M435 held-out
 *     rank concordance, M436 tangent-step verification;
 *   - durable structural memory (CPU_LIVE Profile A): the M573 multi-generation proof,
 *     where sealed motifs and non-win priors lower C_construct on disjoint unseen inputs;
 *   - endogenous black-energy conservation floor (SIMULATION_ONLY Profile B): M513;
 *   - multiscale virtual-silicon medium (SIMULATION_ONLY Profile B): M522 bottleneck
 *     matrix against dimensionless B200-class and GB300 NVL72-class reference envelopes.
 *
 * It imports no M578-M587 module (Passes 1 and 2 run in parallel).
 */

export const M588_MILESTONE = "M588" as const;
export const M588_CONTRACT = "aethel.material-z.m588-constitutive-card/1" as const;

export const MATERIAL_Z_DEFINITION =
  "Material Z = constitutive behavior of the sealed plane between workload X and architecture envelope Y" as const;
export const MATERIAL_Z_STIFFNESS_EQUATION =
  "constitutive stiffness = local tangent modulus of the CPU_LIVE cost surface (M430 / M436)" as const;
export const MATERIAL_Z_CONSERVATION_EQUATION =
  "etaBound = reducibleCost / (reducibleCost + blackEnergyResidual), with blackEnergyResidual > 0" as const;
export const MATERIAL_Z_MEMORY_EQUATION =
  "structural memory = 1 - C_construct(guided by sealed priors) / C_construct(cold start), lookup cost charged" as const;

export const MATERIAL_Z_HONESTY_FOOTER =
  `Profile A CPU_LIVE is the sole live customer execution substrate · Profile B Virtual Silicon SIMULATION_ONLY (evidenceOnly: true, canOverrideCpuGate: false) · Profile C physical silicon NOT_ESTABLISHED · Material Z is computational material, never a physical material · GPU/TPU NOT_AVAILABLE · 4D-SCP STUB_ONLY · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".` as const;

export type MaterialZScale = "CELL" | "CLUSTER" | "GLOBAL";

export interface MaterialZAxis {
  readonly axis: "X" | "Y" | "Z";
  readonly name: string;
  readonly description: string;
  readonly profile: "PROFILE_A_CPU_LIVE" | "PROFILE_B_SIMULATION_ONLY" | "SEALED_PLANE";
}

export interface ConstitutiveStiffness {
  readonly substrate: "CPU_LIVE";
  readonly heldOutProbeCount: number;
  readonly heldOutRmse: number;
  readonly pureLinearHeldOutRmse: number;
  readonly heldOutKendallTauB: number;
  readonly pureLinearHeldOutKendallTauB: number;
  readonly tangentStepsProposed: number;
  readonly tangentStepsAccepted: number;
  readonly tangentStepsRolledBack: number;
  readonly boundaryPointsWithNoStep: number;
  readonly allExactnessVerified: boolean;
  readonly sourceM434Sha256: string;
  readonly sourceM435Sha256: string;
  readonly sourceM436Sha256: string;
}

export interface StructuralMemory {
  readonly substrate: "CPU_LIVE";
  readonly coldCConstruct: number;
  readonly gen1GuidedCConstruct: number;
  readonly gen2GuidedCConstruct: number;
  readonly coldToGen1GuidedReduction: number;
  readonly coldToGen2GuidedReduction: number;
  readonly coldNStar: number | null;
  readonly gen2GuidedNStar: number | null;
  readonly singleRunFullCostAdvantage: number;
  readonly singleRunVerdict: PromotionVerdict;
  readonly n10FullCostAdvantage: number;
  readonly oodColdCConstruct: number;
  readonly oodGuidedCConstruct: number;
  readonly oodSingleRunAdvantage: number;
  readonly oodVerdict: PromotionVerdict;
  readonly oodNonWinPreserved: boolean;
  readonly sealedMotifCount: number;
  readonly unseenInputsDisjoint: boolean;
  readonly allOracleExact: boolean;
  readonly constructionCostIncluded: true;
  readonly lookupCostIncluded: true;
  readonly sourceProofSha256: string;
}

export interface BlackEnergyScaleRow {
  readonly scale: MaterialZScale;
  readonly meanEtaBound: number;
  readonly meanBlackEnergyResidualShare: number;
}

export interface BlackEnergyFloor {
  readonly profile: "PROFILE_B_SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly scales: readonly BlackEnergyScaleRow[];
  readonly allResidualsStrictlyPositive: boolean;
  readonly residualShareNonDecreasingWithScale: boolean;
  readonly allEtaWithinOpenClosedUnitInterval: boolean;
  readonly manifestVerified: boolean;
  readonly sourceM513Sha256: string;
}

export interface MultiscaleMedium {
  readonly profile: "PROFILE_B_SIMULATION_ONLY";
  readonly liveHardwareMeasured: false;
  readonly referenceEnvelopeIds: readonly string[];
  readonly classCount: number;
  readonly allSharesNormalized: boolean;
  readonly allShiftsDimensionless: boolean;
  readonly manifestVerified: boolean;
  readonly sourceM522Sha256: string;
}

export interface MaterialZConstitutiveProof {
  readonly contract: typeof M588_CONTRACT;
  readonly milestone: typeof M588_MILESTONE;
  readonly materialScope: "COMPUTATIONAL_MATERIAL_ONLY";
  readonly physicalMaterialClaim: false;
  readonly axes: readonly MaterialZAxis[];
  readonly stiffness: ConstitutiveStiffness;
  readonly structuralMemory: StructuralMemory;
  readonly blackEnergy: BlackEnergyFloor;
  readonly multiscaleMedium: MultiscaleMedium;
  readonly honestyFooter: typeof MATERIAL_Z_HONESTY_FOOTER;
  readonly proofSha256: string;
}

const AXES: readonly MaterialZAxis[] = Object.freeze([
  Object.freeze({
    axis: "X" as const,
    name: "Workload surface",
    description: "Live CPU_LIVE execution, outputs, and independent SHA-256 oracle checks.",
    profile: "PROFILE_A_CPU_LIVE" as const,
  }),
  Object.freeze({
    axis: "Y" as const,
    name: "Architecture envelope",
    description: "Five cost terms (Compute, Memory, Network, Coordination, Overhead) across CELL, CLUSTER, and GLOBAL reference envelopes.",
    profile: "PROFILE_B_SIMULATION_ONLY" as const,
  }),
  Object.freeze({
    axis: "Z" as const,
    name: "Computational material (missing middle)",
    description: "Constitutive stiffness, black-energy conservation bound, and durable sealed structural memory between X and Y.",
    profile: "SEALED_PLANE" as const,
  }),
]);

function n10(s: ArmSummary): number {
  const row = s.horizons.find((h) => h.runs === 10);
  return row === undefined ? 0 : row.fullCostSuccessorAdvantage;
}

export function buildMaterialZConstitutiveProofUncached(): MaterialZConstitutiveProof {
  const m434 = runM434ThreeWayAccuracyBenchmark();
  const m435 = runM435SecantModulusRankBenchmark();
  const m436 = runM436TangentStepVerifier();
  const stiffness: ConstitutiveStiffness = deepFreeze({
    substrate: "CPU_LIVE" as const,
    heldOutProbeCount: m434.overall.heldOutCount,
    heldOutRmse: m434.overall.equivalentLinearRmse,
    pureLinearHeldOutRmse: m434.overall.pureLinearRmse,
    heldOutKendallTauB: m435.comparison.secantKendallTau,
    pureLinearHeldOutKendallTauB: m435.comparison.pureLinearKendallTau,
    tangentStepsProposed: m436.proposedStepCount,
    tangentStepsAccepted: m436.acceptedStepCount,
    tangentStepsRolledBack: m436.rolledBackStepCount,
    boundaryPointsWithNoStep: m436.boundaryOperatingPointsWithNoStep.length,
    allExactnessVerified:
      m434.allExactnessVerified && m435.allExactnessVerified && m436.allStepExecutionsExactnessVerified,
    sourceM434Sha256: m434.m434BenchmarkManifestSha256,
    sourceM435Sha256: m435.m435RankManifestSha256,
    sourceM436Sha256: m436.m436VerifierManifestSha256,
  });

  const p = buildMultiGenConvergenceProof();
  const structuralMemory: StructuralMemory = deepFreeze({
    substrate: "CPU_LIVE" as const,
    coldCConstruct: p.gen3Cold.cConstruct,
    gen1GuidedCConstruct: p.gen3Gen1Guided.cConstruct,
    gen2GuidedCConstruct: p.gen3Gen2Guided.cConstruct,
    coldToGen1GuidedReduction: round12(1 - p.gen3Gen1Guided.cConstruct / p.gen3Cold.cConstruct),
    coldToGen2GuidedReduction: round12(1 - p.gen3Gen2Guided.cConstruct / p.gen3Cold.cConstruct),
    coldNStar: p.gen3BreakEvenCompression.coldNStar,
    gen2GuidedNStar: p.gen3BreakEvenCompression.gen2GuidedNStar,
    singleRunFullCostAdvantage: p.gen3Gen2Guided.singleRunFullCostSuccessorAdvantage,
    singleRunVerdict: p.gen3Gen2Guided.singleRunVerdict,
    n10FullCostAdvantage: n10(p.gen3Gen2Guided),
    oodColdCConstruct: p.oodCold.cConstruct,
    oodGuidedCConstruct: p.oodGuided.cConstruct,
    oodSingleRunAdvantage: p.oodGuided.singleRunFullCostSuccessorAdvantage,
    oodVerdict: p.oodGuided.singleRunVerdict,
    oodNonWinPreserved: p.oodNonWinPreserved,
    sealedMotifCount: p.priorsAfterGen2.length,
    unseenInputsDisjoint: p.disjointness.allInputsDisjoint,
    allOracleExact: [p.gen3Cold, p.gen3Gen1Guided, p.gen3Gen2Guided, p.oodCold, p.oodGuided].every((s) => s.allOracleExact),
    constructionCostIncluded: true as const,
    lookupCostIncluded: true as const,
    sourceProofSha256: p.proofSha256,
  });

  const b = buildM513ComputationalBoundaryManifest();
  const blackEnergy: BlackEnergyFloor = deepFreeze({
    profile: "PROFILE_B_SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    scales: b.scaleAggregates.map((a) =>
      deepFreeze({ scale: a.scale as MaterialZScale, meanEtaBound: a.meanEtaBound, meanBlackEnergyResidualShare: a.meanBlackEnergyResidualShare }),
    ),
    allResidualsStrictlyPositive: b.allResidualsStrictlyPositive,
    residualShareNonDecreasingWithScale: b.residualShareNonDecreasingWithScale,
    allEtaWithinOpenClosedUnitInterval: b.allEtaWithinOpenClosedUnitInterval,
    manifestVerified: verifyM513ComputationalBoundaryManifest(b).accepted,
    sourceM513Sha256: b.m513ComputationalBoundaryManifestSha256,
  });

  const m522 = buildM522BottleneckMatrixManifest();
  const multiscaleMedium: MultiscaleMedium = deepFreeze({
    profile: "PROFILE_B_SIMULATION_ONLY" as const,
    liveHardwareMeasured: false as const,
    referenceEnvelopeIds: m522.envelopes.map((e) => e.envelopeId),
    classCount: m522.rows.length,
    allSharesNormalized: m522.allSharesNormalized,
    allShiftsDimensionless: m522.allShiftsDimensionless,
    manifestVerified: verifyM522BottleneckMatrixManifest(m522).accepted,
    sourceM522Sha256: m522.m522BottleneckMatrixManifestSha256,
  });

  const body = {
    contract: M588_CONTRACT,
    milestone: M588_MILESTONE,
    materialScope: "COMPUTATIONAL_MATERIAL_ONLY" as const,
    physicalMaterialClaim: false as const,
    axes: AXES,
    stiffness,
    structuralMemory,
    blackEnergy,
    multiscaleMedium,
    honestyFooter: MATERIAL_Z_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, proofSha256: canonicalSha256(body) });
}

let cachedProof: MaterialZConstitutiveProof | null = null;

export function buildMaterialZConstitutiveProof(): MaterialZConstitutiveProof {
  if (cachedProof === null) cachedProof = buildMaterialZConstitutiveProofUncached();
  return cachedProof;
}

export function formatSignedPercent(x: number): string {
  const pct = x * 100;
  return (pct > 0 ? "+" : "") + pct.toFixed(2) + "%";
}

export function formatReduction(x: number): string {
  return "-" + (x * 100).toFixed(2) + "%";
}

export function formatInt(x: number): string {
  return Math.round(x).toLocaleString("en-US");
}

export function formatNStar(n: number | null): string {
  return n === null ? "never" : String(n) + (n === 1 ? " run" : " runs");
}

export function formatFixed(x: number, digits: number): string {
  return x.toFixed(digits);
}

export function shortHash(hash: string): string {
  return hash.slice(0, 12) + "…" + hash.slice(-6);
}

export interface MaterialZConstitutiveCardProps {
  readonly proof?: MaterialZConstitutiveProof;
}

export function MaterialZConstitutiveCard({ proof }: MaterialZConstitutiveCardProps) {
  const p = proof ?? buildMaterialZConstitutiveProof();
  const k = p.stiffness;
  const m = p.structuralMemory;
  const be = p.blackEnergy;
  const vs = p.multiscaleMedium;
  return (
    <section
      aria-label="Computational Material Z constitutive card"
      data-material-z-constitutive-card={M588_MILESTONE}
      data-material-z-proof-sha256={p.proofSha256}
      className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
            Computational Material Z · Compute / Silicon
          </p>
          <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8] sm:text-2xl">
            What does the sealed plane between workload and architecture actually do?
          </h2>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            Material Z is computational material: the measurable constitutive behavior of the recursive,
            cost-accounted, cryptographically sealed plane between the workload surface (X) and the
            architecture envelope (Y). It is not a physical material. Every figure below is recomputed from
            sealed evidence already on main.
          </p>
        </div>
        <span
          data-material-z-single-run-verdict={m.singleRunVerdict}
          className="rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 font-mono text-[10px] tracking-[0.06em] text-amber-300"
        >
          {m.singleRunVerdict === "PROMOTED" ? "PROMOTED · SINGLE RUN" : "NOT PROMOTED · SINGLE RUN"}
        </span>
      </div>

      <ol className="mt-6 grid gap-3 md:grid-cols-3" data-material-z-axes>
        {p.axes.map((a) => (
          <li key={a.axis} className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-4" data-material-z-axis={a.axis}>
            <span className="font-mono text-lg text-[#2dd4bf]">{a.axis}</span>
            <h3 className="mt-1 text-sm font-medium text-[#f3f5f8]">{a.name}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#b6c0ce]">{a.description}</p>
            <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#7b8798]">{a.profile.replace(/_/g, " ")}</p>
          </li>
        ))}
      </ol>

      <div className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-5 py-4">
        <p className="font-mono text-sm text-[#f3f5f8]" data-material-z-definition>
          {MATERIAL_Z_DEFINITION}
        </p>
        <p className="mt-1 font-mono text-[11px] text-[#7b8798]">{MATERIAL_Z_STIFFNESS_EQUATION}</p>
        <p className="mt-1 font-mono text-[11px] text-[#7b8798]">{MATERIAL_Z_CONSERVATION_EQUATION}</p>
        <p className="mt-1 font-mono text-[11px] text-[#7b8798]">{MATERIAL_Z_MEMORY_EQUATION}</p>
      </div>

      <dl className="mt-6 grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5" data-material-z-metric="constitutive-stiffness">
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Constitutive stiffness · CPU_LIVE</dt>
          <dd className="mt-2 text-3xl font-semibold tracking-tight text-[#f3f5f8]">{formatFixed(k.heldOutRmse, 4)}</dd>
          <dd className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
            Held-out RMSE of the equivalent-linear tangent-modulus surface over {k.heldOutProbeCount} probes, versus{" "}
            {formatFixed(k.pureLinearHeldOutRmse, 4)} for pure linear. Held-out Kendall tau-b{" "}
            {formatFixed(k.heldOutKendallTauB, 4)}. Tangent steps accepted {k.tangentStepsAccepted} of {k.tangentStepsProposed};
            {" "}{k.tangentStepsRolledBack} rolled back and kept as learning evidence.
          </dd>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5" data-material-z-metric="structural-memory">
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Structural memory · C_construct</dt>
          <dd className="mt-2 text-3xl font-semibold tracking-tight text-[#f3f5f8]">{formatReduction(m.coldToGen2GuidedReduction)}</dd>
          <dd className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
            Gen-3 unseen construction cost {formatInt(m.coldCConstruct)} cold start → {formatInt(m.gen1GuidedCConstruct)} Gen-1
            guided ({formatReduction(m.coldToGen1GuidedReduction)}) → {formatInt(m.gen2GuidedCConstruct)} Gen-2 guided.
            Break-even N* {formatNStar(m.coldNStar)} → {formatNStar(m.gen2GuidedNStar)}. Build and lookup cost charged in full.
          </dd>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5" data-material-z-metric="single-run">
          <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Single run, full cost (N = 1)</dt>
          <dd className="mt-2 text-3xl font-semibold tracking-tight text-amber-300">{formatSignedPercent(m.singleRunFullCostAdvantage)}</dd>
          <dd className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
            One run cannot repay construction, so the single-run verdict stays {m.singleRunVerdict}. At N = 10 the
            full-cost advantage is {formatSignedPercent(m.n10FullCostAdvantage)}.
          </dd>
        </div>
      </dl>

      <div className="mt-6 overflow-x-auto rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <p className="font-mono text-xs text-[#b6c0ce]">
          Endogenous black-energy conservation floor · SIMULATION_ONLY · etaBound across CELL → CLUSTER → GLOBAL
        </p>
        <table className="mt-3 w-full text-left text-xs" data-material-z-black-energy-table>
          <thead className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7b8798]">
            <tr>
              <th className="py-2 pr-4">Scale</th>
              <th className="py-2 pr-4">Mean etaBound</th>
              <th className="py-2 pr-4">Mean black-energy residual share</th>
            </tr>
          </thead>
          <tbody className="font-mono text-[#b6c0ce]">
            {be.scales.map((s) => (
              <tr key={s.scale} className="border-t border-white/[0.06]" data-material-z-scale={s.scale}>
                <td className="py-2 pr-4 text-[#f3f5f8]">{s.scale}</td>
                <td className="py-2 pr-4">{formatFixed(s.meanEtaBound, 4)}</td>
                <td className="py-2 pr-4">{formatFixed(s.meanBlackEnergyResidualShare, 4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
          The residual stays strictly positive at every scale
          {be.allResidualsStrictlyPositive ? "" : " (violation detected)"}, so no virtual architecture can claim the
          non-compute drag away. Reference envelopes: {vs.referenceEnvelopeIds.join(", ")} across {vs.classCount} classes,
          dimensionless, liveHardwareMeasured: {String(vs.liveHardwareMeasured)}.
        </p>
      </div>

      <div
        className="mt-6 rounded-xl border border-amber-400/20 bg-amber-400/[0.04] px-5 py-4"
        data-material-z-ood-control
        data-material-z-ood-verdict={m.oodVerdict}
      >
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-amber-300">Out-of-distribution control · preserved non-win</p>
        <p className="mt-2 text-sm leading-relaxed text-[#b6c0ce]">
          On already-optimal OOD controls, guided construction costs {formatInt(m.oodGuidedCConstruct)} against{" "}
          {formatInt(m.oodColdCConstruct)} cold, and the full-cost single-run advantage is{" "}
          {formatSignedPercent(m.oodSingleRunAdvantage)}. The control stays {m.oodVerdict}
          {m.oodNonWinPreserved ? " and is preserved in the record" : ""}; it is never dropped.
        </p>
      </div>

      <details className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          Sealed sources behind these figures
        </summary>
        <ul className="mt-3 space-y-1 border-t border-white/[0.06] pt-3 font-mono text-[11px] text-[#b6c0ce]">
          <li>M434 held-out accuracy {shortHash(k.sourceM434Sha256)}</li>
          <li>M435 held-out rank concordance {shortHash(k.sourceM435Sha256)}</li>
          <li>M436 tangent-step verification {shortHash(k.sourceM436Sha256)}</li>
          <li>Multi-generation structural memory {shortHash(m.sourceProofSha256)}</li>
          <li>M513 black-energy boundary {shortHash(be.sourceM513Sha256)} · verified {be.manifestVerified ? "yes" : "no"}</li>
          <li>M522 multiscale bottleneck matrix {shortHash(vs.sourceM522Sha256)} · verified {vs.manifestVerified ? "yes" : "no"}</li>
          <li>Material Z proof {shortHash(p.proofSha256)}</li>
        </ul>
      </details>

      <details className="mt-3 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3">
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          How to read Material Z without overclaiming it
        </summary>
        <div className="mt-3 space-y-2 border-t border-white/[0.06] pt-3 text-xs leading-relaxed text-[#b6c0ce]">
          <p>
            Stiffness and structural memory are measured on CPU_LIVE with independent oracle checks. The black-energy
            floor and the multiscale medium are SIMULATION_ONLY reference models and cannot override the CPU gate.
          </p>
          <p>
            Nothing here is a physical material property, a fabricated chip, or a GPU measurement on real hardware. Customer savings
            stay unmeasured until an outside customer run.
          </p>
        </div>
      </details>

      <footer
        aria-label="Profile A/B/C honesty boundary"
        data-material-z-honesty-footer
        className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e] px-4 py-3"
      >
        <p className="font-mono text-[11px] leading-relaxed text-[#7b8798]">{MATERIAL_Z_HONESTY_FOOTER}</p>
      </footer>
    </section>
  );
}

export default MaterialZConstitutiveCard;
