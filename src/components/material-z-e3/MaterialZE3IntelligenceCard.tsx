import { buildM603E3Payload, buildM603E3Response, E3_HONESTY_FOOTER } from "@/lib/material-z-e3/m603-e3-intelligence-payload";

/**
 * M604 - Material Z E3 Generalized Autonomous Intelligence Card.
 * Pass 3, PR 2 of 5 in the M593-M607 Material Z E3 Generalized Autonomous Intelligence sequence.
 *
 * Calm, premium dark-studio card in the Material Z visual language. It presents the three E3
 * pillars recomputed by the self-contained M603 payload builder (merged origin/main modules only):
 *   1. Cross-domain transfer of sealed structural memory (CPU_LIVE);
 *   2. Autonomous strategy discovery (CPU_LIVE);
 *   3. Endogenous learner L_0 -> L_1 -> L_2 (CPU_LIVE).
 *
 * Honest economics stay visible: N = 1 full cost is NOT_PROMOTED, N = 10 is PROMOTED, and the
 * out-of-distribution controls abstain and retain the baseline. The sealed AC-2 verdict stays
 * NOT_MET; sealed ACV-2 is preserved. Server-rendered, no client state, no data fetching.
 */

export const M604_MILESTONE = "M604" as const;
export const M604_CONTRACT = "aethel.material-z-e3.m604-e3-intelligence-card/1" as const;

type Verdict = "PROMOTED" | "NOT_PROMOTED";

interface EconomicsView {
  readonly cConstruct: number;
  readonly breakEvenNStar: number | null;
  readonly n1FullCostAdvantage: number;
  readonly n1Verdict: Verdict;
  readonly n10FullCostAdvantage: number;
  readonly n10Verdict: Verdict;
}

interface DiscoveryRowView {
  readonly familyId: string;
  readonly kernelComposition: readonly string[];
  readonly incumbentStrategy: string;
  readonly selectedStrategy: string;
  readonly verifiedHit: boolean;
  readonly baselineRetained: boolean;
  readonly selectedStrategyAbsentFromSeedCatalogs: boolean;
}

interface LearnerStageView {
  readonly learner: string;
  readonly sealedSnapshot: string;
  readonly sealedRecordCount: number;
  readonly negativePriorCount: number;
  readonly nonWinCount: number;
  readonly sealedStoreVerified: boolean;
}

export interface MaterialZE3CardView {
  readonly payloadSha256: string;
  readonly transfer: {
    readonly verdict: string;
    readonly sourceKernels: readonly string[];
    readonly heldOutKernels: readonly string[];
    readonly deepUnseenKernels: readonly string[];
    readonly taxonomyDisjoint: boolean;
    readonly heldOutReduction: number;
    readonly deepUnseenReductionS1: number;
    readonly deepUnseenReductionS2: number;
    readonly deepCold: EconomicsView;
    readonly deepS2: EconomicsView;
    readonly exploredCold: number;
    readonly exploredGuided: number;
    readonly scopeBoundary: string;
  };
  readonly discovery: {
    readonly rows: readonly DiscoveryRowView[];
    readonly verifiedDiscoveredStrategyCount: number;
    readonly novelCount: number;
    readonly retainedNonWins: readonly string[];
    readonly scopeBoundary: string;
  };
  readonly endogenous: {
    readonly stages: readonly LearnerStageView[];
    readonly explorationReduction: number;
    readonly exploredCold: number;
    readonly exploredGuided: number;
    readonly oodExploredCold: number;
    readonly oodExploredGuided: number;
    readonly negativePriorsLearnedByL2: number;
    readonly scopeBoundary: string;
  };
  readonly ood: {
    readonly cold: EconomicsView;
    readonly guided: EconomicsView;
    readonly abstention: string;
    readonly nonWinsPreserved: boolean;
  };
  readonly ledger: {
    readonly headSha256: string;
    readonly merkleRootSha256: string;
    readonly entryCount: number;
    readonly hashChainVerified: boolean;
    readonly allInclusionProofsVerified: boolean;
  };
}

function rec(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null) throw new Error("M604: expected object");
  return value as Record<string, unknown>;
}
function num(value: unknown): number {
  if (typeof value !== "number") throw new Error("M604: expected number");
  return value;
}
function str(value: unknown): string {
  if (typeof value !== "string") throw new Error("M604: expected string");
  return value;
}
function bool(value: unknown): boolean {
  return value === true;
}
function strs(value: unknown): readonly string[] {
  if (!Array.isArray(value)) throw new Error("M604: expected array");
  return value.map((v) => str(v));
}
function list(value: unknown): readonly unknown[] {
  if (!Array.isArray(value)) throw new Error("M604: expected array");
  return value;
}
function econ(value: unknown): EconomicsView {
  const e = rec(value);
  return {
    cConstruct: num(e.cConstruct),
    breakEvenNStar: e.breakEvenNStar === null ? null : num(e.breakEvenNStar),
    n1FullCostAdvantage: num(e.n1FullCostAdvantage),
    n1Verdict: e.n1Verdict === "PROMOTED" ? "PROMOTED" : "NOT_PROMOTED",
    n10FullCostAdvantage: num(e.n10FullCostAdvantage),
    n10Verdict: e.n10Verdict === "PROMOTED" ? "PROMOTED" : "NOT_PROMOTED",
  };
}

let cachedView: MaterialZE3CardView | null = null;

export function buildMaterialZE3CardView(): MaterialZE3CardView {
  if (cachedView !== null) return cachedView;
  const p = buildM603E3Payload();
  const t = rec(p.transfer);
  const held = rec(t.heldOutTransfer);
  const deep = rec(t.deepUnseenTransfer);
  const d = rec(p.discovery);
  const en = rec(p.endogenous);
  const shift = rec(en.explorationPolicyShift);
  const ec = rec(p.economics);
  const ood = rec(ec.oodControl);
  const l = rec(p.ledger);
  cachedView = {
    payloadSha256: str(buildM603E3Response("full").payloadSha256),
    transfer: {
      verdict: str(t.verdict),
      sourceKernels: strs(rec(t.sourceDomain).kernelFamilies),
      heldOutKernels: strs(rec(t.heldOutTargetDomain).kernelFamiliesAbsentFromSource),
      deepUnseenKernels: strs(rec(t.deepUnseenTargetDomain).kernelFamilies),
      taxonomyDisjoint: bool(t.taxonomyDisjoint),
      heldOutReduction: num(held.constructReductionS1VsCold),
      deepUnseenReductionS1: num(deep.constructReductionS1VsCold),
      deepUnseenReductionS2: num(deep.constructReductionS2VsCold),
      deepCold: econ(deep.cold),
      deepS2: econ(deep.s2Guided),
      exploredCold: num(deep.exploredCold),
      exploredGuided: num(deep.exploredS2Guided),
      scopeBoundary: str(t.scopeBoundary),
    },
    discovery: {
      rows: list(d.rows).map((row) => {
        const r = rec(row);
        return {
          familyId: str(r.familyId),
          kernelComposition: strs(r.kernelComposition),
          incumbentStrategy: str(r.incumbentStrategy),
          selectedStrategy: str(r.selectedStrategy),
          verifiedHit: bool(r.verifiedHit),
          baselineRetained: bool(r.baselineRetained),
          selectedStrategyAbsentFromSeedCatalogs: bool(r.selectedStrategyAbsentFromSeedCatalogs),
        };
      }),
      verifiedDiscoveredStrategyCount: num(d.verifiedDiscoveredStrategyCount),
      novelCount: num(d.verifiedDiscoveredStrategiesAbsentFromSeedCatalogs),
      retainedNonWins: strs(d.retainedNonWins),
      scopeBoundary: str(d.scopeBoundary),
    },
    endogenous: {
      stages: list(en.learnerStages).map((s) => {
        const r = rec(s);
        return {
          learner: str(r.learner),
          sealedSnapshot: str(r.sealedSnapshot),
          sealedRecordCount: num(r.sealedRecordCount),
          negativePriorCount: num(r.negativePriorCount),
          nonWinCount: num(r.nonWinCount),
          sealedStoreVerified: bool(r.sealedStoreVerified),
        };
      }),
      explorationReduction: num(shift.deepUnseenExplorationReduction),
      exploredCold: num(shift.deepUnseenExploredL0Cold),
      exploredGuided: num(shift.deepUnseenExploredL2Guided),
      oodExploredCold: num(shift.oodExploredL0Cold),
      oodExploredGuided: num(shift.oodExploredL2Guided),
      negativePriorsLearnedByL2: num(en.negativePriorsLearnedByL2),
      scopeBoundary: str(en.scopeBoundary),
    },
    ood: {
      cold: econ(ood.cold),
      guided: econ(ood.s2Guided),
      abstention: str(ood.abstention),
      nonWinsPreserved: bool(ood.nonWinsPreserved),
    },
    ledger: {
      headSha256: str(l.ledgerHeadSha256),
      merkleRootSha256: str(l.merkleRootSha256),
      entryCount: num(l.entryCount),
      hashChainVerified: bool(l.hashChainVerified),
      allInclusionProofsVerified: bool(l.allInclusionProofsVerified),
    },
  };
  return cachedView;
}

function formatSignedPercent(x: number): string {
  const pct = x * 100;
  return (pct > 0 ? "+" : "") + pct.toFixed(2) + "%";
}
function formatReduction(x: number): string {
  return (x >= 0 ? "-" : "+") + Math.abs(x * 100).toFixed(2) + "%";
}
function formatInt(x: number): string {
  return Math.round(x).toLocaleString("en-US");
}
function formatNStar(n: number | null): string {
  return n === null ? "never" : String(n) + (n === 1 ? " run" : " runs");
}
function shortHash(hash: string): string {
  return hash.slice(0, 12) + "…" + hash.slice(-6);
}
function learnerLabel(id: string): string {
  return id.replace("_", "");
}

const PILL =
  "rounded-full border px-2.5 py-0.5 font-mono text-[10px] tracking-[0.06em]";
const PILL_LIVE = PILL + " border-[#2dd4bf]/35 bg-[#2dd4bf]/10 text-[#2dd4bf]";
const PILL_SIM = PILL + " border-sky-400/30 bg-sky-400/10 text-sky-300";
const PILL_NOT = PILL + " border-white/[0.14] bg-white/[0.03] text-[#b6c0ce]";

export interface MaterialZE3IntelligenceCardProps {
  readonly view?: MaterialZE3CardView;
}

export function MaterialZE3IntelligenceCard({ view }: MaterialZE3IntelligenceCardProps) {
  const v = view ?? buildMaterialZE3CardView();
  const t = v.transfer;
  const d = v.discovery;
  const en = v.endogenous;
  const guided = t.deepS2;
  return (
    <section
      aria-label="Material Z E3 generalized autonomous intelligence card"
      data-e3-intelligence-card={M604_MILESTONE}
      data-e3-payload-sha256={v.payloadSha256}
      className="rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#2dd4bf]">
            Material Z · E3 Generalized Autonomous Intelligence
          </p>
          <h2 className="text-xl font-semibold tracking-tight text-[#f3f5f8] sm:text-2xl">
            Can sealed learning carry across domains, find new strategies, and improve the learner itself?
          </h2>
          <p className="text-sm leading-relaxed text-[#b6c0ce]">
            Three E3 pillars, each recomputed from sealed CPU_LIVE evidence already on main and charged with full
            construction and sealed-memory lookup cost. This is bounded evidence inside Compute / Silicon. It does not
            change the sealed AC-2 verdict, which stays NOT_MET.
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <span
            data-e3-acv2-preserved
            className={PILL + " border-emerald-400/30 bg-emerald-400/10 text-emerald-300"}
          >
            SEALED ACV-2 PRESERVED · AC-2 NOT_MET
          </span>
          <span
            data-e3-single-run-verdict={guided.n1Verdict}
            className={PILL + " border-amber-400/30 bg-amber-400/10 text-amber-300"}
          >
            N = 1 {guided.n1Verdict.replace("_", " ")}
          </span>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2" data-e3-profile-pills>
        <span className={PILL_LIVE} data-e3-pill="CPU_LIVE">CPU_LIVE · sole live substrate</span>
        <span className={PILL_SIM} data-e3-pill="SIMULATION_ONLY">Virtual Silicon · SIMULATION_ONLY</span>
        <span className={PILL_NOT} data-e3-pill="NOT_ESTABLISHED">Physical chip · NOT_ESTABLISHED</span>
      </div>

      <ol className="mt-6 grid gap-4 lg:grid-cols-3" data-e3-pillars>
        <li className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5" data-e3-pillar="transfer">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Pillar 1 · Cross-domain transfer</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-[#f3f5f8]" data-e3-transfer-reduction>
            {formatReduction(t.deepUnseenReductionS2)}
          </p>
          <p className="mt-1 text-xs text-[#b6c0ce]">deep-unseen construction cost, sealed memory vs cold start</p>
          <p className="mt-3 text-xs leading-relaxed text-[#b6c0ce]">
            Memory sealed on seed kernels ({t.sourceKernels.join(", ")}) is reused on deep-unseen compositions of{" "}
            {t.deepUnseenKernels.join(", ")}: C_construct {formatInt(t.deepCold.cConstruct)} → {formatInt(guided.cConstruct)},
            candidates explored {t.exploredCold} → {t.exploredGuided}. On held-out kernels new to the seed set (
            {t.heldOutKernels.join(", ")}) the change is {formatReduction(t.heldOutReduction)}, which is reported as measured.
          </p>
          <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.1em] text-[#2dd4bf]" data-e3-transfer-verdict={t.verdict}>
            {t.verdict.replace(/_/g, " ")}
          </p>
        </li>

        <li className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5" data-e3-pillar="discovery">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Pillar 2 · Autonomous strategy discovery</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-[#f3f5f8]" data-e3-discovery-count>
            {d.verifiedDiscoveredStrategyCount} verified
          </p>
          <p className="mt-1 text-xs text-[#b6c0ce]">
            strategy changes on unseen families, {d.novelCount} absent from every seed catalog
          </p>
          <ul className="mt-3 space-y-1.5 font-mono text-[11px] text-[#b6c0ce]">
            {d.rows.map((r) => (
              <li key={r.familyId} data-e3-discovery-row={r.familyId} className="flex flex-wrap gap-x-2">
                <span className="text-[#f3f5f8]">{r.familyId}</span>
                <span>
                  {r.verifiedHit ? r.incumbentStrategy + " → " + r.selectedStrategy : "baseline retained"}
                </span>
              </li>
            ))}
          </ul>
        </li>

        <li className="rounded-xl border border-white/[0.08] bg-[#161c25]/70 p-5" data-e3-pillar="endogenous">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Pillar 3 · Endogenous learner</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-[#f3f5f8]" data-e3-learner-progression>
            L0 → L1 → L2
          </p>
          <p className="mt-1 text-xs text-[#b6c0ce]">
            deep-unseen exploration {formatReduction(en.explorationReduction)} once the learner carries sealed priors
          </p>
          <ol className="mt-3 space-y-1.5 text-[11px] text-[#b6c0ce]" data-e3-learner-stages>
            {en.stages.map((s) => (
              <li key={s.learner} data-e3-learner-stage={s.learner} className="flex flex-wrap justify-between gap-x-2">
                <span className="font-mono text-[#f3f5f8]">{learnerLabel(s.learner)}</span>
                <span>
                  {s.sealedRecordCount} sealed records · {s.negativePriorCount} negative priors ·{" "}
                  {s.sealedStoreVerified ? "verified" : "unverified"}
                </span>
              </li>
            ))}
          </ol>
        </li>
      </ol>

      <div className="mt-6 grid gap-4 md:grid-cols-2" data-e3-economics>
        <div className="rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-5 py-4" data-e3-economics-n1={guided.n1Verdict}>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Full-cost economics · N = 1</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-amber-300">{formatSignedPercent(guided.n1FullCostAdvantage)}</p>
          <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
            With construction charged once, a single run stays {guided.n1Verdict.replace("_", " ")}. Break-even is{" "}
            {formatNStar(guided.breakEvenNStar)} (cold start {formatNStar(t.deepCold.breakEvenNStar)}).
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-5 py-4" data-e3-economics-n10={guided.n10Verdict}>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7b8798]">Full-cost economics · N = 10</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-[#f3f5f8]">{formatSignedPercent(guided.n10FullCostAdvantage)}</p>
          <p className="mt-2 text-xs leading-relaxed text-[#b6c0ce]">
            Amortized over ten runs the same successor is {guided.n10Verdict.replace("_", " ")}, against{" "}
            {formatSignedPercent(t.deepCold.n10FullCostAdvantage)} for the cold-start successor. Construction and lookup cost
            are charged in full.
          </p>
        </div>
      </div>

      <div
        className="mt-6 rounded-xl border border-amber-400/20 bg-amber-400/[0.04] px-5 py-4"
        data-e3-ood-abstention
        data-e3-ood-verdict={v.ood.guided.n10Verdict}
      >
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-amber-300">Out-of-distribution abstention control</p>
        <p className="mt-2 text-sm leading-relaxed text-[#b6c0ce]">
          On already-optimal and incompressible controls the learner abstains and keeps the baseline. Exploration falls from{" "}
          {en.oodExploredCold} to {en.oodExploredGuided} candidates, yet the full-cost result stays{" "}
          {v.ood.guided.n1Verdict.replace("_", " ")} at N = 1 ({formatSignedPercent(v.ood.guided.n1FullCostAdvantage)}) and{" "}
          {v.ood.guided.n10Verdict.replace("_", " ")} at N = 10 ({formatSignedPercent(v.ood.guided.n10FullCostAdvantage)}).
          {v.ood.nonWinsPreserved ? " These non-wins are preserved in the sealed record." : ""}
        </p>
      </div>

      <details className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3" data-e3-scope-disclosure>
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          Scope boundaries for each pillar
        </summary>
        <div className="mt-3 space-y-2 border-t border-white/[0.06] pt-3 text-xs leading-relaxed text-[#b6c0ce]">
          <p>{t.scopeBoundary}</p>
          <p>{d.scopeBoundary}</p>
          <p>{en.scopeBoundary}</p>
        </div>
      </details>

      <details className="mt-3 rounded-xl border border-white/[0.08] bg-[#090b0e]/60 px-4 py-3" data-e3-ledger-disclosure>
        <summary className="cursor-pointer select-none font-mono text-xs text-[#b6c0ce] transition-colors hover:text-[#f3f5f8]">
          Sealed ledger behind these figures
        </summary>
        <ul className="mt-3 space-y-1 border-t border-white/[0.06] pt-3 font-mono text-[11px] text-[#b6c0ce]">
          <li>Material Z ledger head {shortHash(v.ledger.headSha256)} · {v.ledger.entryCount} entries · chain verified {v.ledger.hashChainVerified ? "yes" : "no"}</li>
          <li>Merkle root {shortHash(v.ledger.merkleRootSha256)} · inclusion proofs verified {v.ledger.allInclusionProofsVerified ? "yes" : "no"}</li>
          <li>E3 API payload {shortHash(v.payloadSha256)} · GET /api/v1/orchestrator/material-z-e3</li>
        </ul>
      </details>

      <footer
        aria-label="Evidence boundaries"
        data-e3-honesty-footer
        className="mt-6 rounded-xl border border-white/[0.08] bg-[#090b0e] px-4 py-3"
      >
        <p className="font-mono text-[11px] leading-relaxed text-[#7b8798]">{E3_HONESTY_FOOTER}</p>
      </footer>
    </section>
  );
}

export default MaterialZE3IntelligenceCard;
