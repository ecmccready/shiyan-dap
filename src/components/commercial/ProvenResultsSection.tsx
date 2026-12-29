import {
  buildResultsProtocolSnapshot,
  RESULTS_PROTOCOL_CLASS_LABELS,
  type ResultsProtocolEntry,
} from "@/lib/autonomous-heterogeneous-compute/m679-results-protocol";
import { CalmDisclosure } from "@/components/ui/CalmDisclosure";

const RESEARCH_TRACKS_URL =
  "https://github.com/ecmccready/shiyan-dap/blob/main/docs/research-tracks.md";

function ResultCard({ entry }: { entry: ResultsProtocolEntry }) {
  const toneClass =
    entry.evidenceClass === "measured_win"
      ? "border-emerald-500/25 bg-emerald-950/10"
      : entry.evidenceClass === "measured_no_win"
      ? "border-white/[0.1] bg-[#0c0f14]"
      : entry.evidenceClass === "simulated"
      ? "border-amber-500/25 bg-amber-950/10"
      : "border-white/[0.08] bg-[#0c0f14]";

  const pillClass =
    entry.evidenceClass === "measured_win"
      ? "border-emerald-400/35 bg-emerald-400/10 text-emerald-200"
      : entry.evidenceClass === "measured_no_win"
      ? "border-slate-400/30 bg-slate-400/10 text-slate-200"
      : entry.evidenceClass === "simulated"
      ? "border-amber-400/35 bg-amber-400/10 text-amber-200"
      : "border-white/[0.12] bg-white/[0.04] text-[#b6c0ce]";

  return (
    <article
      data-result-entry={entry.id}
      data-result-class={entry.evidenceClass}
      className={`min-w-0 space-y-3 rounded-xl border p-5 ${toneClass}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="text-base font-medium leading-snug text-[#f3f5f8]">
          {entry.title}
        </h4>
        <span
          className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${pillClass}`}
        >
          {RESULTS_PROTOCOL_CLASS_LABELS[entry.evidenceClass]}
        </span>
      </div>

      <p className="text-sm leading-relaxed text-[#d1d8e3]">
        {entry.plainLanguageSummary}
      </p>

      <dl className="grid gap-2 border-t border-white/[0.07] pt-3 text-xs text-[#9aa6b8] sm:grid-cols-2">
        <div>
          <dt className="font-medium text-[#b6c0ce]">Compared against</dt>
          <dd className="mt-0.5">{entry.comparedWith}</dd>
        </div>
        <div>
          <dt className="font-medium text-[#b6c0ce]">What a customer may conclude</dt>
          <dd className="mt-0.5">{entry.customerConclusion}</dd>
        </div>
        <div>
          <dt className="font-medium text-[#b6c0ce]">Host &amp; sample</dt>
          <dd className="mt-0.5">
            {entry.host} · {entry.sampleBasis}
          </dd>
        </div>
        <div>
          <dt className="font-medium text-[#b6c0ce]">Full cost &amp; source</dt>
          <dd className="mt-0.5">
            {entry.fullCostIncluded ? "Full cost included" : "Not full hardware cost"} —{" "}
            {entry.fullCostNote}{" "}
            <span className="font-mono text-[11px] text-[#7b8798]">
              ({entry.receiptOrSourcePath})
            </span>
          </dd>
        </div>
      </dl>
    </article>
  );
}

/**
 * M680 - Calm, plain-language "What we've proven" view backed directly by the M679 Results Protocol.
 */
export function ProvenResultsSection() {
  const snapshot = buildResultsProtocolSnapshot();
  const measuredWins = snapshot.entries.filter((e) => e.evidenceClass === "measured_win");
  const measuredNoWins = snapshot.entries.filter((e) => e.evidenceClass === "measured_no_win");
  const modeledAndSimulated = snapshot.entries.filter(
    (e) => e.evidenceClass === "modeled" || e.evidenceClass === "simulated"
  );
  const notMeasuredYet = snapshot.entries.filter((e) => e.evidenceClass === "not_measured_yet");

  return (
    <section
      id="proven-results"
      data-proven-results-section
      aria-labelledby="proven-results-heading"
      className="scroll-mt-8 space-y-8 rounded-2xl border border-white/[0.08] bg-[#11151c] p-6 sm:p-8"
    >
      <header className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#2dd4bf]">
          Evidence protocol · Single source of truth
        </p>
        <h2
          id="proven-results-heading"
          className="text-2xl font-semibold tracking-tight text-[#f3f5f8]"
        >
          What we&apos;ve proven
        </h2>
        <p className="max-w-3xl text-sm leading-relaxed text-[#b6c0ce]">
          Every claim below comes from one checked registry tied to committed receipts. Live CPU
          measurements are kept strictly separate from tests that did not beat strong baselines,
          analytical models, hardware simulations, and work that has not been measured yet.
        </p>
      </header>

      <div className="space-y-4">
        <div className="space-y-1">
          <h3 className="text-lg font-medium text-[#f3f5f8]">Measured wins</h3>
          <p className="text-xs text-[#9aa6b8]">
            Live CPU runs where Shiyan improved over the named baseline, with baseline strength
            and caveats stated plainly.
          </p>
        </div>
        <div className="grid gap-4">
          {measuredWins.map((entry) => (
            <ResultCard key={entry.id} entry={entry} />
          ))}
        </div>
      </div>

      <div className="space-y-4">
        <div className="space-y-1">
          <h3 className="text-lg font-medium text-[#f3f5f8]">Measured, no win</h3>
          <p className="text-xs text-[#9aa6b8]">
            Live CPU runs where Shiyan did not beat the strongest native library or where saved
            memory did not pay for itself.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {measuredNoWins.map((entry) => (
            <ResultCard key={entry.id} entry={entry} />
          ))}
        </div>
      </div>

      <div className="space-y-4">
        <div className="space-y-1">
          <h3 className="text-lg font-medium text-[#f3f5f8]">Not measured yet</h3>
          <p className="text-xs text-[#9aa6b8]">
            Tests currently in progress, hardware not yet attached, and customer outcomes that
            remain unmeasured until you run your own workload.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {notMeasuredYet.map((entry) => (
            <ResultCard key={entry.id} entry={entry} />
          ))}
        </div>
      </div>

      <div
        data-verified-experience-card
        className="space-y-2 rounded-xl border border-white/[0.1] bg-[#0c0f14] p-5"
      >
        <h3 className="text-base font-medium text-[#f3f5f8]">
          Verified experience (intended compounding advantage)
        </h3>
        <p className="text-sm leading-relaxed text-[#b6c0ce]">
          Shiyan records verified runs — both what improved a workload and what failed — so future
          runs can reuse proven settings instead of searching from scratch. That reuse is our
          intended compounding advantage. To be clear: there is no measured customer network effect
          yet, and internal memory-reuse tests (M656 and M660) found that saved memory did not yet
          pay for itself in total run cost.
        </p>
      </div>

      <CalmDisclosure
        title="Modeled and simulated evidence"
        meta={`${modeledAndSimulated.length} items · not live hardware wins`}
        badge="Not live CPU"
        tone="simulation"
        defaultOpen={false}
      >
        <div className="grid gap-4 md:grid-cols-2">
          {modeledAndSimulated.map((entry) => (
            <ResultCard key={entry.id} entry={entry} />
          ))}
        </div>
      </CalmDisclosure>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4 text-xs text-[#9aa6b8]">
        <span>
          Open weaknesses and promotion criteria are tracked separately without blocking the core
          product.
        </span>
        <a
          href={RESEARCH_TRACKS_URL}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-[#2dd4bf] underline underline-offset-4 transition-colors hover:text-[#5eead4]"
        >
          Read open research tracks (docs/research-tracks.md) &rarr;
        </a>
      </div>
    </section>
  );
}

export default ProvenResultsSection;
