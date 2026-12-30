import {
  buildResultsProtocolSnapshot,
  RESULTS_PROTOCOL_CLASS_LABELS,
  type ResultsProtocolEntry,
} from "@/lib/autonomous-heterogeneous-compute/m679-results-protocol";
import { CalmDisclosure } from "@/components/ui/CalmDisclosure";
import { renderIsolatedWorkbenchPanel } from "@/components/commercial/WorkbenchServerPanel";

const RESEARCH_TRACKS_URL =
  "https://github.com/ecmccready/shiyan-dap/blob/main/docs/research-tracks.md";

/**
 * One short, plain sentence per result, shown on the card. The full registry summary and every
 * detail stay in the DOM inside the card's closed <details>. The memory win keeps its caveat
 * (the free hand-tuned setup) in the visible sentence.
 */
const SHORT_SENTENCES: Readonly<Record<string, string>> = {
  "m660-llm-memory-vs-defaults":
    "About 27% less memory than default settings in one small AI model test, at about the same speed; a free hand-tuned setup reached about 22% less.",
  "m488-original-scalar-wins":
    "Earlier runs beat only simple textbook code, and none of those 12 wins survived against strong libraries.",
  "m488-best-baseline-rerun":
    "Rerun against strong libraries with learning cost counted, 0 of 12 earlier wins survived.",
  "m655-m659-cpu-measured-and-memory":
    "0 of 4 wins against strong CPU baselines, and reusing past results did not pay for itself.",
  "m660-llm-speed-and-memory-reuse":
    "No speed gain over defaults, and no win over hand-tuned settings or Optuna.",
  "m668-heldout-kernel-search":
    "0 of 4 wins against the strongest library on small matrix workloads.",
  "m670-fair-llm-tuning":
    "Inconclusive overall: on the 4 reliably timed cases, 0 wins against defaults and 0 against the best free alternative.",
  "m691-v2-heldout":
    "Inconclusive overall on 7 unseen CPU workloads: 0 wins against the best free option, and 3 small AI model workloads failed their noise check.",
  "m595-cross-domain-memory-transfer":
    "The +866% figure came from a cost model, not from a measured run.",
  "m596-autonomous-strategy-discovery":
    "Scores came from an internal cost model, not from measured run time.",
  "m610-l3-l2-meta-learning":
    "Gain curves came from cost assumptions, not from measured runs.",
  "m627-durable-experience-amortization":
    "Figures came from counting operations, not from timing real workloads.",
  "m629-autonomous-agent-runtime-loop":
    "Checked on synthetic workloads, not on timed production workloads.",
  "m631-independent-benchmark-suite":
    "Scores came from counting operations against a weak baseline, not from timing hardware.",
  "m641-full-system-economics":
    "Cost comparisons are model outputs, not live measurements.",
  "m645-m646-m650-m651-core-models":
    "Modeled software checks from before the live CPU measurements.",
  "scp4d-v03-adaptive-selector":
    "A hardware simulation result only; no physical board has been run.",
  "m657-gpu-tpu-hardware": "No GPU or TPU has been measured yet.",
  "customer-savings": "Unknown until a customer runs their own workload.",
  "customer-network-effects":
    "No measured customer network effect yet, and reuse has not yet paid for itself.",
};

function shortSentence(entry: ResultsProtocolEntry): string {
  return SHORT_SENTENCES[entry.id] ?? entry.plainLanguageSummary;
}

/**
 * M681 - Plain visible titles for the measured, no-win cards. Milestone codes and
 * test jargon stay inside the closed Details, where the recorded title is shown.
 */
const PLAIN_NO_WIN_TITLES: Readonly<Record<string, string>> = {
  "m488-original-scalar-wins": "Earlier CPU runs compared only with simple code",
  "m488-best-baseline-rerun": "Rerun of the earlier CPU workloads against strong libraries",
  "m655-m659-cpu-measured-and-memory": "CPU optimization and memory reuse, measured",
  "m660-llm-speed-and-memory-reuse": "Small AI model speed and memory reuse on the CPU",
  "m668-heldout-kernel-search": "Search for faster C kernels on small matrix workloads",
  "m670-fair-llm-tuning": "Fair tuning test on a small AI model",
  "m691-v2-heldout": "Learning from past runs, tested against free tools",
};

function visibleTitle(entry: ResultsProtocolEntry): string {
  if (entry.evidenceClass !== "measured_no_win") return entry.title;
  return PLAIN_NO_WIN_TITLES[entry.id] ?? entry.title;
}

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
      className={`min-w-0 space-y-2 rounded-xl border p-4 sm:p-5 ${toneClass}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="text-base font-medium leading-snug text-[#f3f5f8]">
          {visibleTitle(entry)}
        </h4>
        <span
          className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${pillClass}`}
        >
          {RESULTS_PROTOCOL_CLASS_LABELS[entry.evidenceClass]}
        </span>
      </div>

      <p data-result-short-sentence className="text-sm leading-relaxed text-[#d1d8e3]">
        {shortSentence(entry)}
      </p>

      <details data-result-details className="group border-t border-white/[0.07] pt-2 text-xs text-[#9aa6b8]">
        <summary className="cursor-pointer list-none font-medium text-[#b6c0ce] hover:text-white">
          <span aria-hidden="true" className="mr-1.5 inline-block transition-transform group-open:rotate-90">
            ›
          </span>
          Details: what we compared, customer benefit, full cost, and evidence
        </summary>

        <p className="mt-3 text-sm leading-relaxed text-[#d1d8e3]">
          {entry.plainLanguageSummary}
        </p>

        {visibleTitle(entry) !== entry.title ? (
          <p data-result-recorded-title className="mt-2 text-xs text-[#9aa6b8]">
            Recorded as: {entry.milestone} · {entry.title}
          </p>
        ) : null}

        <dl className="mt-3 grid gap-2 sm:grid-cols-2">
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
            <dt className="font-medium text-[#b6c0ce]">Full cost</dt>
            <dd className="mt-0.5">
              {entry.fullCostIncluded ? "Full cost included" : "Not full hardware cost"} —{" "}
              {entry.fullCostNote}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="font-medium text-[#b6c0ce]">Where&apos;s the evidence</dt>
            <dd className="mt-0.5 break-words font-mono text-[11px] text-[#7b8798]">
              {entry.receiptOrSourcePath}
            </dd>
          </div>
        </dl>
      </details>
    </article>
  );
}

/**
 * M680 - Calm, plain-language "What we've proven" view backed directly by the M679 Results Protocol.
 */
function ProvenResultsContent() {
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
      className="scroll-mt-8 space-y-8 rounded-2xl border border-white/[0.08] bg-[#11151c] p-5 sm:p-8"
    >
      <header className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#2dd4bf]">
          Evidence, sorted by how well it is proven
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

      <div className="space-y-3">
        <div className="space-y-1">
          <h3 className="text-lg font-medium text-[#f3f5f8]">Measured wins</h3>
          <p className="text-xs text-[#9aa6b8]">
            Live CPU runs where Shiyan improved over the named baseline, with baseline strength
            and caveats stated plainly.
          </p>
        </div>
        <div className="grid gap-3">
          {measuredWins.map((entry) => (
            <ResultCard key={entry.id} entry={entry} />
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="space-y-1">
          <h3 className="text-lg font-medium text-[#f3f5f8]">
            Measured, no win ({measuredNoWins.length})
          </h3>
          <p className="text-xs text-[#9aa6b8]">
            Live CPU runs where Shiyan did not beat the strongest native library or where saved
            memory did not pay for itself.
          </p>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {measuredNoWins.map((entry) => (
            <ResultCard key={entry.id} entry={entry} />
          ))}
        </div>
      </div>

      <details
        data-not-measured-group
        className="group rounded-xl border border-white/[0.08] bg-[#0c0f14]"
      >
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-5 py-4 hover:bg-[#161c25]/70">
          <span className="flex items-center gap-3">
            <span aria-hidden="true" className="inline-block text-[#8b96a6] transition-transform group-open:rotate-90">
              ›
            </span>
            <span className="text-sm font-medium text-[#f3f5f8]">Not measured yet</span>
          </span>
          <span className="text-xs text-[#9aa6b8]">
            {notMeasuredYet.length} items · GPUs, customer savings, and customer network effects
          </span>
        </summary>
        <div className="space-y-3 border-t border-white/[0.08] px-5 py-5">
          <p className="text-xs text-[#9aa6b8]">
            Hardware not yet attached, and customer outcomes that remain unmeasured until you run
            your own workload.
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            {notMeasuredYet.map((entry) => (
              <ResultCard key={entry.id} entry={entry} />
            ))}
          </div>
        </div>
      </details>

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
        <div className="grid gap-3 md:grid-cols-2">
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

export function ProvenResultsSection() {
  return renderIsolatedWorkbenchPanel("ProvenResultsSection", ProvenResultsContent, true);
}

export default ProvenResultsSection;
