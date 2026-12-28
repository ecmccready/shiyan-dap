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
 * post-L_2 frontiers from the live M619 payload builder:
 *   1. Recursive meta-learning L_2 -> L_3 (M612);
 *   2. Open-ended primitive induction and transfer across unseen environments (M616/M617);
 *   3. Independent external validation protocol (M618).
 *
 * Honest economics stay visible: N = 1 full cost is NOT_PROMOTED, N = 10 is PROMOTED, L_3 versus
 * the stronger chain L_2 stays NOT_PROMOTED at N = 10, OOD controls abstain, and the internal
 * reference benchmark is kept separate from customer runs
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
    readonly l3GateSha256: string;
    readonly cL3Construct: number;
    readonly n1Verdict: string;
    readonly n1NetGainPct: number;
    readonly n10Verdict: string;
    readonly n10NetGainPct: number;
    readonly nStarL3: number | null;
    readonly recursionStopVerdict: string;
    readonly l3VsChainL2AtHorizon: string;
    readonly nStarL3VsChainL2: number | null;
    readonly scopeBoundary: string;
    readonly snapshots: readonly { readonly snapshotId: string; readonly recordCount: number; readonly negativePriorCount: number }[];
  };
  readonly openEnded: {
    readonly question: string;
    readonly status: string;
    readonly landedDiscoveryBoundary: string;
    readonly primitiveInductionInUnseenEnvironments: string;
    readonly frontiersMerkleRoot: string;
    readonly openEndedGateSha256: string;
    readonly sourcePromotedCount: number;
    readonly sourcePromotedFamilies: readonly string[];
    readonly inductionPlusConstructReduction: number;
    readonly breakEvenNStarTransfer: number | null;
    readonly singleRunTransferVerdict: string;
    readonly atN10TransferVerdict: string;
    readonly oodVerdict: string;
    readonly oodAbstained: boolean;
    readonly inductiveBiasNote: string;
    readonly scopeBoundary: string;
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
    readonly frontiersMerkleRoot: string;
    readonly frontiersLedgerRootSha256: string;
    readonly l3GateSha256: string;
    readonly openEndedGateSha256: string;
    readonly m616ManifestSha256: string;
    readonly m618ManifestSha256: string;
    readonly materialZHashChainVerified: boolean;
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
function numOrNull(value: unknown): number | null {
  if (value === null) return null;
  return num(value);
}
function str(value: unknown): string {
  if (typeof value !== "string") throw new Error("M620: expected string");
  return value;
}
function list(value: unknown): readonly unknown[] {
  if (!Array.isArray(value)) throw new Error("M620: expected array");
  return value;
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
  cachedView = {
    payloadSha256: str(buildM619FrontiersResponse("full").payloadSha256),
    l3: {
      question: str(l3.question),
      landedLearnerProgression: str(l3.landedLearnerProgression),
      status: str(l3.statusOnThisSurface),
      l3ConstructedByL2: str(l3.l3ConstructedByL2),
      l3ImprovesL2ConstructionProcess: str(l3.l3ImprovesL2ConstructionProcess),
      l3GateSha256: str(l3.l3GateSha256),
      cL3Construct: num(l3.cL3Construct),
      n1Verdict: str(l3.n1Verdict),
      n1NetGainPct: num(l3.n1NetGainPct),
      n10Verdict: str(l3.n10Verdict),
      n10NetGainPct: num(l3.n10NetGainPct),
      nStarL3: numOrNull(l3.nStarL3),
      recursionStopVerdict: str(l3.recursionStopVerdict),
      l3VsChainL2AtHorizon: str(l3.l3VsChainL2AtHorizon),
      nStarL3VsChainL2: numOrNull(l3.nStarL3VsChainL2),
      scopeBoundary: str(l3.scopeBoundary),
      snapshots: list(l3.sealedMemorySnapshots).map((s) => {
        const r = rec(s);
        return { snapshotId: str(r.snapshotId), recordCount: num(r.recordCount), negativePriorCount: num(r.negativePriorCount) };
      }),
    },
    openEnded: {
      question: str(oe.question),
      status: str(oe.statusOnThisSurface),
      landedDiscoveryBoundary: str(oe.landedDiscoveryBoundary),
      primitiveInductionInUnseenEnvironments: str(oe.primitiveInductionInUnseenEnvironments),
      frontiersMerkleRoot: str(oe.frontiersMerkleRoot),
      openEndedGateSha256: str(oe.openEndedGateSha256),
      sourcePromotedCount: num(oe.sourcePromotedCount),
      sourcePromotedFamilies: list(oe.sourcePromotedFamilies).map((f) => str(f)),
      inductionPlusConstructReduction: num(oe.inductionPlusConstructReduction),
      breakEvenNStarTransfer: numOrNull(oe.breakEvenNStarTransfer),
      singleRunTransferVerdict: str(oe.singleRunTransferVerdict),
      atN10TransferVerdict: str(oe.atN10TransferVerdict),
      oodVerdict: str(oe.oodVerdict),
      oodAbstained: oe.oodAbstained === true,
      inductiveBiasNote: str(oe.inductiveBiasNote),
      scopeBoundary: str(oe.scopeBoundary),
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
      frontiersMerkleRoot: str(ledger.frontiersMerkleRoot),
      frontiersLedgerRootSha256: str(ledger.frontiersLedgerRootSha256),
      l3GateSha256: str(ledger.l3GateSha256),
      openEndedGateSha256: str(ledger.openEndedGateSha256),
      m616ManifestSha256: str(ledger.m616ManifestSha256),
      m618ManifestSha256: str(ledger.m618ManifestSha256),
      materialZHashChainVerified: ledger.materialZHashChainVerified === true,
    },
  };
  return cachedView;
}

function pct(x: number): string {
  const v = x * 100;
  return (v > 0 ? "+" : "") + v.toFixed(2) + "%";
}
function pctPoints(x: number): string {
  return (x > 0 ? "+" : "") + x.toFixed(2) + "%";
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
            Three frontiers after the endogenous learner L2, shown with what is measured and what is not.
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
        <li className={PANEL} data-frontier="l3" data-frontiers-l3-status={v.l3.status} data-frontiers-l3-gate={v.l3.l3GateSha256}>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">Frontier 1 · M612</p>
          <h3 className="mt-2 text-base font-semibold text-[#f3f5f8]">Recursive meta-learning</h3>
          <p className="mt-2 text-sm leading-relaxed text-[#b6c0ce]">{v.l3.question}</p>
          <dl className="mt-4 space-y-1 font-mono text-[11px] text-[#b6c0ce]">
            <div>Landed learner {v.l3.landedLearnerProgression}</div>
            <div>L2 constructs L3: {label(v.l3.l3ConstructedByL2)}</div>
            <div>L3 improves L2 construction: {label(v.l3.l3ImprovesL2ConstructionProcess)}</div>
            <div>C_L3_construct {int(v.l3.cL3Construct)}</div>
            <div>
              N = 1 {pctPoints(v.l3.n1NetGainPct)} · {label(v.l3.n1Verdict)}
            </div>
            <div>
              N = 10 {pctPoints(v.l3.n10NetGainPct)} · {label(v.l3.n10Verdict)} · N* {nstar(v.l3.nStarL3)}
            </div>
            <div>{label(v.l3.recursionStopVerdict)}</div>
            <div>
              Vs stronger chain L2 at N = 10: {label(v.l3.l3VsChainL2AtHorizon)} · N* {nstar(v.l3.nStarL3VsChainL2)}
            </div>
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

        <li
          className={PANEL}
          data-frontier="open-ended"
          data-frontiers-open-ended-status={v.openEnded.status}
          data-frontiers-merkle-root={v.openEnded.frontiersMerkleRoot}
          data-frontiers-open-ended-gate={v.openEnded.openEndedGateSha256}
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">Frontier 2 · M617</p>
          <h3 className="mt-2 text-base font-semibold text-[#f3f5f8]">Open-ended primitive induction</h3>
          <p className="mt-2 text-sm leading-relaxed text-[#b6c0ce]">{v.openEnded.question}</p>
          <p className="mt-4 text-xs leading-relaxed text-[#b6c0ce]">{v.openEnded.landedDiscoveryBoundary}</p>
          <dl className="mt-4 space-y-1 font-mono text-[11px] text-[#b6c0ce]">
            <div>Induction {label(v.openEnded.primitiveInductionInUnseenEnvironments)}</div>
            <div>
              {v.openEnded.sourcePromotedCount} induced families · {v.openEnded.sourcePromotedFamilies.map(label).join(" · ")}
            </div>
            <div>Induction + construct reduction {reduction(v.openEnded.inductionPlusConstructReduction)}</div>
            <div>
              Transfer N = 1 {label(v.openEnded.singleRunTransferVerdict)} · N = 10 {label(v.openEnded.atN10TransferVerdict)} · N*{" "}
              {nstar(v.openEnded.breakEvenNStarTransfer)}
            </div>
            <div>
              OOD induction {label(v.openEnded.oodVerdict)} · transfer abstained {v.openEnded.oodAbstained ? "yes" : "no"}
            </div>
            <div>M616 Merkle root {shortHash(v.openEnded.frontiersMerkleRoot)}</div>
            <div>M617 gate {shortHash(v.openEnded.openEndedGateSha256)}</div>
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-[#7b8798]">{v.openEnded.inductiveBiasNote}</p>
          <p className="mt-3 font-mono text-[11px] text-[#2dd4bf]">{label(v.openEnded.status)}</p>
        </li>

        <li className={PANEL} data-frontier="validation" data-frontiers-validation-status={val.externalStatus}>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7b8798]">Frontier 3 · M618</p>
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
          <li>M612 L3 gate {shortHash(v.ledger.l3GateSha256)}</li>
          <li>M616 frontiers Merkle root {shortHash(v.ledger.frontiersMerkleRoot)} · M616 manifest {shortHash(v.ledger.m616ManifestSha256)}</li>
          <li>M617 open-ended gate {shortHash(v.ledger.openEndedGateSha256)}</li>
          <li>M618 manifest {shortHash(v.ledger.m618ManifestSha256)}</li>
          <li>Frontiers ledger root {shortHash(v.ledger.frontiersLedgerRootSha256)}</li>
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
