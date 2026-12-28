import {
  buildM619FrontiersPayload,
  buildM619FrontiersResponse,
} from "@/lib/material-z-frontiers/m619-frontiers-payload";
import { FRONTIERS_HONESTY_FOOTER } from "@/lib/material-z-frontiers/m618-independent-external-validation-kit";

/**
 * M620 - Post-L_2 Frontiers Studio card and static /frontiers route.
 * Pass 3, PR 3 of 5 in the M608-M622 Post-L_2 Frontiers sequence.
 *
 * Calm, premium dark-studio card in the Material Z and E3 visual language. It presents the three
 * post-L_2 frontiers from the M619 payload builder, wired live (M623) to the landed M612 and M617 gates:
 *   1. Recursive meta-learning L_2 -> L_3;
 *   2. Open-ended primitive induction across unseen environments;
 *   3. Independent external validation protocol (M618).
 *
 * Honest economics stay visible: N = 1 full cost is NOT_PROMOTED, N = 10 is PROMOTED, and the
 * internal reference benchmark is kept separate from customer runs
 * (customerSavingsStatus: UNMEASURED_UNTIL_CUSTOMER_RUN). Server-rendered, no client state.
 */

export const M620_MILESTONE = "M620" as const;
export const M620_CONTRACT = "aethel.material-z-frontiers.m620-frontiers-studio/1" as const;

interface ArmView {
  readonly cConstruct: number;
  readonly breakEvenNStar: number | null;
  readonly n1FullCostAdvantage: number;
  readonly n1Verdict: string;
  readonly n10FullCostAdvantage: number;
  readonly n10Verdict: string;
  readonly n1FullCostUsd: number;
  readonly n10FullCostUsd: number;
}

export interface MaterialZFrontiersCardView {
  readonly payloadSha256: string;
  readonly l3: {
    readonly question: string;
    readonly landedLearnerProgression: string;
    readonly status: string;
    readonly l3ConstructedByL2: string;
    readonly l3ImprovesL2ConstructionProcess: string;
    readonly scopeBoundary: string;
    readonly snapshots: readonly { readonly snapshotId: string; readonly recordCount: number; readonly negativePriorCount: number }[];
    readonly selectedMetaConstructorId: string;
    readonly cL3Construct: number;
    readonly baselineEpisodeTotalCost: number;
    readonly fromL3EpisodeTotalCost: number;
    readonly heldOutCostReductionPct: number;
    readonly n1NetGainPct: number;
    readonly n1Verdict: string;
    readonly n10NetGainPct: number;
    readonly n10Verdict: string;
    readonly nStarL3: number | null;
    readonly chainL2EpisodeCost: number;
    readonly n10VerdictVsStrongerChainL2: string;
    readonly breakEvenNVsStrongerChainL2: number | null;
    readonly rollbacksFailClosed: boolean;
    readonly rollbackCount: number;
    readonly recursionStopVerdict: string;
    readonly l3GateSha256: string;
  };
  readonly openEnded: {
    readonly question: string;
    readonly status: string;
    readonly landedDiscoveryBoundary: string;
    readonly scopeBoundary: string;
    readonly corePairsDisjoint: string;
    readonly zeroManualPrimitivesVerified: boolean;
    readonly inducedPrimitiveFamilies: readonly string[];
    readonly coreOracleExact: string;
    readonly oodRejectedSpuriousCount: number;
    readonly coldAggregateInductionPlusConstruct: number;
    readonly transferAggregateInductionPlusConstruct: number;
    readonly inductionPlusConstructReduction: number;
    readonly breakEvenNStarCold: number | null;
    readonly breakEvenNStarTransfer: number | null;
    readonly singleRunAdvantage: number;
    readonly singleRunTransferVerdict: string;
    readonly atN10Advantage: number;
    readonly atN10TransferVerdict: string;
    readonly oodAbstained: boolean;
    readonly oodWastedExplorationReduction: number;
    readonly adversarialProbesRejected: string;
  };
  readonly validation: {
    readonly question: string;
    readonly protocolVerdict: string;
    readonly receiptSha256: string;
    readonly evidenceClass: string;
    readonly externalEvidenceClass: string;
    readonly workloadCount: number;
    readonly allOracleExact: boolean;
    readonly usdPerMillionOps: number;
    readonly constructReduction: number;
    readonly cold: ArmView;
    readonly aethel: ArmView;
    readonly n10EconomicDeltaUsd: number;
    readonly tamperProbesRejected: number;
    readonly tamperProbeCount: number;
    readonly externalStatus: string;
    readonly scopeBoundary: string;
  };
  readonly ledger: {
    readonly lineage: string;
    readonly e3MerkleRoot: string;
    readonly frontiersLedgerRootSha256: string;
    readonly materialZHashChainVerified: boolean;
    readonly frontiersMerkleRoot: string;
    readonly verifiedInclusionProofCount: number;
    readonly leafCount: number;
    readonly allInclusionProofsVerified: boolean;
  };
}

function rec(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null) throw new Error("M620: expected object");
  return value as Record<string, unknown>;
}
function num(value: unknown): number {
  if (typeof value !== "number") throw new Error("M620: expected number");
  return value;
}
function str(value: unknown): string {
  if (typeof value !== "string") throw new Error("M620: expected string");
  return value;
}
function list(value: unknown): readonly unknown[] {
  if (!Array.isArray(value)) throw new Error("M620: expected array");
  return value;
}
function nullableNum(value: unknown): number | null {
  return value === null ? null : num(value);
}
function arm(value: unknown): ArmView {
  const a = rec(value);
  return {
    cConstruct: num(a.cConstruct),
    breakEvenNStar: a.breakEvenNStar === null ? null : num(a.breakEvenNStar),
    n1FullCostAdvantage: num(a.n1FullCostAdvantage),
    n1Verdict: str(a.n1Verdict),
    n10FullCostAdvantage: num(a.n10FullCostAdvantage),
    n10Verdict: str(a.n10Verdict),
    n1FullCostUsd: num(a.n1FullCostUsd),
    n10FullCostUsd: num(a.n10FullCostUsd),
  };
}

let cachedView: MaterialZFrontiersCardView | null = null;

export function buildMaterialZFrontiersCardView(): MaterialZFrontiersCardView {
  if (cachedView !== null) return cachedView;
  const p = buildM619FrontiersPayload();
  const l3 = rec(p.l3);
  const oe = rec(p.openEnded);
  const v = rec(p.validation);
  const internal = rec(v.internalReferenceBenchmark);
  const external = rec(v.externalEvaluatorDeclaredBundle);
  const ledger = rec(p.ledger);
  const l3Held = rec(l3.heldOutComparison);
  const l3Full = rec(l3.fullCostAccounting);
  const l3Caveat = rec(l3.strongerBaselineCaveat);
  const oeFull = rec(oe.fullCostAccounting);
  const sealedFrontiers = rec(ledger.frontiersSealedLedger);
  cachedView = {
    payloadSha256: str(buildM619FrontiersResponse("full").payloadSha256),
    l3: {
      question: str(l3.question),
      landedLearnerProgression: str(l3.landedLearnerProgression),
      status: str(l3.statusOnThisSurface),
      l3ConstructedByL2: str(l3.l3ConstructedByL2),
      l3ImprovesL2ConstructionProcess: str(l3.l3ImprovesL2ConstructionProcess),
      scopeBoundary: str(l3.scopeBoundary),
      snapshots: list(l3.sealedMemorySnapshots).map((s) => {
        const r = rec(s);
        return { snapshotId: str(r.snapshotId), recordCount: num(r.recordCount), negativePriorCount: num(r.negativePriorCount) };
      }),
      selectedMetaConstructorId: str(l3.selectedMetaConstructorId),
      cL3Construct: num(l3.cL3Construct),
      baselineEpisodeTotalCost: num(l3Held.baselineEpisodeTotalCost),
      fromL3EpisodeTotalCost: num(l3Held.fromL3EpisodeTotalCost),
      heldOutCostReductionPct: num(l3Held.heldOutCostReductionPct),
      n1NetGainPct: num(l3Full.n1NetGainPct),
      n1Verdict: str(l3Full.n1Verdict),
      n10NetGainPct: num(l3Full.n10NetGainPct),
      n10Verdict: str(l3Full.n10Verdict),
      nStarL3: nullableNum(l3Full.nStarL3),
      chainL2EpisodeCost: num(l3Caveat.chainL2EpisodeCost),
      n10VerdictVsStrongerChainL2: str(l3Caveat.n10Verdict),
      breakEvenNVsStrongerChainL2: nullableNum(l3Caveat.breakEvenN),
      rollbacksFailClosed: l3.rollbacksFailClosed === true,
      rollbackCount: list(l3.rollbacks).length,
      recursionStopVerdict: str(l3.recursionStopVerdict),
      l3GateSha256: str(l3.l3GateSha256),
    },
    openEnded: {
      question: str(oe.question),
      status: str(oe.statusOnThisSurface),
      landedDiscoveryBoundary: str(oe.landedDiscoveryBoundary),
      scopeBoundary: str(oe.scopeBoundary),
      corePairsDisjoint: str(oe.corePairsDisjoint),
      zeroManualPrimitivesVerified: oe.zeroManualPrimitivesVerified === true,
      inducedPrimitiveFamilies: list(oe.inducedPrimitiveFamilies).map(str),
      coreOracleExact: str(oe.coreOracleExact),
      oodRejectedSpuriousCount: num(oe.oodRejectedSpuriousCount),
      coldAggregateInductionPlusConstruct: num(oeFull.coldAggregateInductionPlusConstruct),
      transferAggregateInductionPlusConstruct: num(oeFull.transferAggregateInductionPlusConstruct),
      inductionPlusConstructReduction: num(oeFull.inductionPlusConstructReduction),
      breakEvenNStarCold: nullableNum(oeFull.breakEvenNStarCold),
      breakEvenNStarTransfer: nullableNum(oeFull.breakEvenNStarTransfer),
      singleRunAdvantage: num(oeFull.singleRunAdvantage),
      singleRunTransferVerdict: str(oeFull.singleRunTransferVerdict),
      atN10Advantage: num(oeFull.atN10Advantage),
      atN10TransferVerdict: str(oeFull.atN10TransferVerdict),
      oodAbstained: oe.oodAbstained === true,
      oodWastedExplorationReduction: num(oe.oodWastedExplorationReduction),
      adversarialProbesRejected: str(oe.adversarialProbesRejected),
    },
    validation: {
      question: str(v.question),
      protocolVerdict: str(v.protocolVerdict),
      receiptSha256: str(internal.externalValidationReceiptSha256),
      evidenceClass: str(internal.evidenceClass),
      externalEvidenceClass: str(external.evidenceClass),
      workloadCount: num(internal.workloadCount),
      allOracleExact: internal.allOutputsMatchEvaluatorOracle === true,
      usdPerMillionOps: num(rec(internal.economicUnitCostModel).usdPerMillionOps),
      constructReduction: num(internal.constructReductionAethelVsCold),
      cold: arm(internal.coldArm),
      aethel: arm(internal.aethelArm),
      n10EconomicDeltaUsd: num(internal.n10EconomicDeltaUsd),
      tamperProbesRejected: num(v.tamperProbesRejected),
      tamperProbeCount: num(v.tamperProbeCount),
      externalStatus: str(v.externalRealWorldValidationStatus),
      scopeBoundary: str(v.scopeBoundary),
    },
    ledger: {
      lineage: str(ledger.lineage),
      e3MerkleRoot: str(ledger.e3MerkleRoot),
      frontiersLedgerRootSha256: str(ledger.frontiersLedgerRootSha256),
      materialZHashChainVerified: ledger.materialZHashChainVerified === true,
      frontiersMerkleRoot: str(sealedFrontiers.frontiersMerkleRoot),
      verifiedInclusionProofCount: num(sealedFrontiers.verifiedInclusionProofCount),
      leafCount: num(sealedFrontiers.leafCount),
      allInclusionProofsVerified: sealedFrontiers.allInclusionProofsVerified === true,
    },
  };
  return cachedView;
}

function signedPct(x: number): string {
  return (x > 0 ? "+" : x < 0 ? "-" : "") + Math.abs(x).toFixed(2) + "%";
}
function pct(x: number): string {
  const v = x * 100;
  return (v > 0 ? "+" : "") + v.toFixed(2) + "%";
}
function reduction(x: number): string {
  return (x >= 0 ? "-" : "+") + Math.abs(x * 100).toFixed(2) + "%";
}
function int(x: number): string {
  return Math.round(x).toLocaleString("en-US");
}
function usd(x: number): string {
  return "$" + x.toFixed(2);
}
function nstar(n: number | null): string {
  return n === null ? "never" : String(n);
}
function shortHash(hash: string): string {
  return hash.slice(0, 12) + "…" + hash.slice(-6);
}
function label(s: string): string {
  return s.replace(/_/g, " ");
}

const PILL = "rounded-full border px-2.5 py-0.5 font-mono text-[10px] tracking-[0.06em]";
const PILL_LIVE = PILL + " border-[#2dd4bf]/35 bg-[#2dd4bf]/10 text-[#2dd4bf]";
const PILL_SIM = PILL + " border-sky-400/30 bg-sky-400/10 text-sky-300";
const PILL_NOT = PILL + " border-white/[0.14] bg-white/[0.03] text-[#b6c0ce]";
const PANEL = "rounded-xl border border-white/[0.08] bg-[#090b0e]/60 p-5";

export interface MaterialZFrontiersCardProps {
  readonly view?: MaterialZFrontiersCardView;
}

export function MaterialZFrontiersCard({ view }: MaterialZFrontiersCardProps) {
  const v = view ?? buildMaterialZFrontiersCardView();
  const val = v.validation;
  return (
    <section
      aria-label="Post-L2 frontiers card"
      data-frontiers-card={M620_MILESTONE}
      data-frontiers-payload-sha256={v.payloadSha256}
      className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">Material Z · Post-L2 Frontiers</p>
          <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8] sm:text-2xl">
            Three frontiers after the endogenous learner L2, each shown with its live evidence and its honest boundary.
          </h2>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            Recursive meta-learning, open-ended transfer without manually defined primitives, and independent
            real-world validation. Each frontier is stated with its landed evidence and its honest boundary.
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <span className={PILL + " border-emerald-400/30 bg-emerald-400/10 text-emerald-300"} data-frontiers-acv2-preserved>
            SEALED ACV-2 PRESERVED · AC-2 NOT_MET
          </span>
          <span className={PILL + " border-amber-400/30 bg-amber-400/10 text-amber-300"} data-frontiers-single-run-verdict={val.aethel.n1Verdict}>
            N = 1 {label(val.aethel.n1Verdict)}
          </span>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2" data-frontiers-profile-pills>
        <span className={PILL_LIVE}>CPU_LIVE · sole live substrate</span>
        <span className={PILL_SIM}>Virtual Silicon · SIMULATION_ONLY</span>
        <span className={PILL_NOT}>Physical chip · NOT_ESTABLISHED</span>
      </div>

      <ol className="mt-6 grid gap-4 lg:grid-cols-3" data-frontiers-pillars>
        <li className={PANEL} data-frontier="l3">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">Frontier 1</p>
          <h3 className="mt-2 text-base font-semibold text-[#f3f5f8]">Recursive meta-learning</h3>
          <p className="mt-2 text-sm leading-relaxed text-[#b6c0ce]">{v.l3.question}</p>
          <dl className="mt-4 space-y-1 font-mono text-[11px] text-[#b6c0ce]" data-frontier-l3-metrics>
            <div>Landed learner {v.l3.landedLearnerProgression}</div>
            <div>L2 constructs L3: {label(v.l3.l3ConstructedByL2)}</div>
            <div>L3 improves L2 construction: {label(v.l3.l3ImprovesL2ConstructionProcess)}</div>
            <div>Selected meta-constructor {v.l3.selectedMetaConstructorId}</div>
            <div>C_L3_construct {int(v.l3.cL3Construct)} (fully charged)</div>
            <div>
              Held-out episode cost {int(v.l3.baselineEpisodeTotalCost)} → {int(v.l3.fromL3EpisodeTotalCost)} (-
              {v.l3.heldOutCostReductionPct.toFixed(2)}%)
            </div>
            <div>
              N = 1 {signedPct(v.l3.n1NetGainPct)} · {label(v.l3.n1Verdict)}
            </div>
            <div>
              N = 10 {signedPct(v.l3.n10NetGainPct)} · {label(v.l3.n10Verdict)} · N* = {nstar(v.l3.nStarL3)}
            </div>
            <div data-frontier-l3-stronger-baseline-caveat>
              Vs stronger telemetry-frequency L2 ({int(v.l3.chainL2EpisodeCost)}/episode): N = 10{" "}
              {label(v.l3.n10VerdictVsStrongerChainL2)} · break-even N = {nstar(v.l3.breakEvenNVsStrongerChainL2)}
            </div>
            <div>
              Fail-closed rollback {v.l3.rollbacksFailClosed ? "verified" : "not verified"} ({v.l3.rollbackCount} bad L3
              candidates)
            </div>
            <div>Recursion stop: {label(v.l3.recursionStopVerdict)}</div>
            <div>M612 gate {shortHash(v.l3.l3GateSha256)}</div>
          </dl>
          <p className="mt-3 font-mono text-[11px] text-[#2dd4bf]">{label(v.l3.status)}</p>
          <ul className="mt-3 space-y-1 text-xs text-[#7b8798]">
            {v.l3.snapshots.map((s) => (
              <li key={s.snapshotId}>
                {s.snapshotId}: {s.recordCount} sealed records · {s.negativePriorCount} negative priors
              </li>
            ))}
          </ul>
        </li>

        <li className={PANEL} data-frontier="open-ended">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">Frontier 2</p>
          <h3 className="mt-2 text-base font-semibold text-[#f3f5f8]">Open-ended primitive induction</h3>
          <p className="mt-2 text-sm leading-relaxed text-[#b6c0ce]">{v.openEnded.question}</p>
          <p className="mt-4 text-xs leading-relaxed text-[#b6c0ce]">{v.openEnded.landedDiscoveryBoundary}</p>
          <dl className="mt-4 space-y-1 font-mono text-[11px] text-[#b6c0ce]" data-frontier-open-ended-metrics>
            <div>
              New disjoint environments {v.openEnded.corePairsDisjoint} pairs · manually authored primitives{" "}
              {v.openEnded.zeroManualPrimitivesVerified ? "0" : "present"}
            </div>
            <div>Induced from raw traces: {v.openEnded.inducedPrimitiveFamilies.join(", ")}</div>
            <div>
              Core oracle exact {v.openEnded.coreOracleExact} · spurious noise primitives rejected{" "}
              {v.openEnded.oodRejectedSpuriousCount}
            </div>
            <div>
              C_induction + C_construct {int(v.openEnded.coldAggregateInductionPlusConstruct)} →{" "}
              {int(v.openEnded.transferAggregateInductionPlusConstruct)} ({""}
              {reduction(v.openEnded.inductionPlusConstructReduction)})
            </div>
            <div>
              N* {nstar(v.openEnded.breakEvenNStarCold)} → {nstar(v.openEnded.breakEvenNStarTransfer)}
            </div>
            <div>
              N = 1 {pct(v.openEnded.singleRunAdvantage)} · {label(v.openEnded.singleRunTransferVerdict)}
            </div>
            <div>
              N = 10 {pct(v.openEnded.atN10Advantage)} · {label(v.openEnded.atN10TransferVerdict)}
            </div>
            <div>
              Noise control abstained {v.openEnded.oodAbstained ? "yes" : "no"} · wasted exploration{" "}
              {reduction(v.openEnded.oodWastedExplorationReduction)}
            </div>
            <div>Adversarial probes rejected {v.openEnded.adversarialProbesRejected}</div>
          </dl>
          <p className="mt-3 font-mono text-[11px] text-[#2dd4bf]">{label(v.openEnded.status)}</p>
        </li>

        <li className={PANEL} data-frontier="validation">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">Frontier 3</p>
          <h3 className="mt-2 text-base font-semibold text-[#f3f5f8]">Independent external validation</h3>
          <p className="mt-2 text-sm leading-relaxed text-[#b6c0ce]">{val.question}</p>
          <dl className="mt-4 space-y-1 font-mono text-[11px] text-[#b6c0ce]">
            <div>Protocol {label(val.protocolVerdict)}</div>
            <div>{val.workloadCount} workloads · evaluator oracle exact {val.allOracleExact ? "yes" : "no"}</div>
            <div>Tamper probes rejected {val.tamperProbesRejected}/{val.tamperProbeCount}</div>
            <div>Receipt {shortHash(val.receiptSha256)}</div>
          </dl>
          <p className="mt-3 font-mono text-[11px] text-[#2dd4bf]">{label(val.externalStatus)}</p>
        </li>
      </ol>

      <div className="mt-6 overflow-x-auto rounded-xl border border-white/[0.08]" data-frontiers-economics>
        <table className="w-full text-left text-xs text-[#b6c0ce]">
          <caption className="px-4 py-3 text-left font-mono text-[11px] uppercase tracking-[0.14em] text-[#7b8798]">
            Blind CPU_LIVE comparison · full construction cost · internal reference benchmark
          </caption>
          <thead className="border-y border-white/[0.06] font-mono text-[10px] uppercase tracking-[0.12em] text-[#7b8798]">
            <tr>
              <th className="px-4 py-2">Arm</th>
              <th className="px-4 py-2">C_construct</th>
              <th className="px-4 py-2">N*</th>
              <th className="px-4 py-2">N = 1</th>
              <th className="px-4 py-2">N = 10</th>
              <th className="px-4 py-2">N = 10 USD</th>
            </tr>
          </thead>
          <tbody>
            {[
              { name: "Cold start", a: val.cold },
              { name: "Aethel Node sealed memory", a: val.aethel },
            ].map((row) => (
              <tr key={row.name} className="border-b border-white/[0.04]">
                <td className="px-4 py-2 text-[#f3f5f8]">{row.name}</td>
                <td className="px-4 py-2 font-mono">{int(row.a.cConstruct)}</td>
                <td className="px-4 py-2 font-mono">{nstar(row.a.breakEvenNStar)}</td>
                <td className="px-4 py-2 font-mono">
                  {pct(row.a.n1FullCostAdvantage)} · {label(row.a.n1Verdict)}
                </td>
                <td className="px-4 py-2 font-mono">
                  {pct(row.a.n10FullCostAdvantage)} · {label(row.a.n10Verdict)}
                </td>
                <td className="px-4 py-2 font-mono">{usd(row.a.n10FullCostUsd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="px-4 py-3 text-xs leading-relaxed text-[#b6c0ce]">
          Construction cost fell {reduction(val.constructReduction)} versus cold start. The evaluator unit-cost model is{" "}
          {usd(val.usdPerMillionOps)} per million cost units, a protocol projection of {usd(val.n10EconomicDeltaUsd)} at
          N = 10, not customer billing.
        </p>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2" data-frontiers-evidence-separation>
        <div className={PANEL}>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">Internal reference benchmark</p>
          <p className="mt-2 font-mono text-xs text-[#f3f5f8]">{val.evidenceClass}</p>
        </div>
        <div className={PANEL}>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">Customer savings</p>
          <p className="mt-2 font-mono text-xs text-[#f3f5f8]">UNMEASURED_UNTIL_CUSTOMER_RUN</p>
          <p className="mt-1 font-mono text-[11px] text-[#7b8798]">{val.externalEvidenceClass}</p>
        </div>
      </div>

      <details className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3" data-frontiers-scope-disclosure>
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          Scope boundaries for each frontier
        </summary>
        <div className="mt-3 space-y-2 border-t border-white/[0.06] pt-3 text-xs leading-relaxed text-[#b6c0ce]">
          <p>{v.l3.scopeBoundary}</p>
          <p>{v.openEnded.scopeBoundary}</p>
          <p>{val.scopeBoundary}</p>
        </div>
      </details>

      <details className="mt-3 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3" data-frontiers-ledger-disclosure>
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          Sealed ledger behind these figures
        </summary>
        <ul className="mt-3 space-y-1 border-t border-white/[0.06] pt-3 font-mono text-[11px] text-[#b6c0ce]">
          <li>{v.ledger.lineage}</li>
          <li>E3 Merkle root {shortHash(v.ledger.e3MerkleRoot)} · Material Z chain verified {v.ledger.materialZHashChainVerified ? "yes" : "no"}</li>
          <li>Frontiers ledger root {shortHash(v.ledger.frontiersLedgerRootSha256)}</li>
          <li>
            Sealed Frontiers Merkle root (M616) {shortHash(v.ledger.frontiersMerkleRoot)} · inclusion proofs{" "}
            {v.ledger.verifiedInclusionProofCount}/{v.ledger.leafCount}{" "}
            {v.ledger.allInclusionProofsVerified ? "verified" : "not verified"}
          </li>
          <li>Frontiers API payload {shortHash(v.payloadSha256)} · GET /api/v1/orchestrator/material-z-frontiers</li>
        </ul>
      </details>

      <footer aria-label="Evidence boundaries" data-frontiers-honesty-footer className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e] px-4 py-3">
        <p className="font-mono text-[11px] leading-relaxed text-[#7b8798]">{FRONTIERS_HONESTY_FOOTER}</p>
      </footer>
    </section>
  );
}

export default MaterialZFrontiersCard;
