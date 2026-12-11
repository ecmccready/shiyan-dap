/**
 * TRC-1 Protocol Clarification — added evidence on the existing Workspace control plane, rendered after Amendment I's
 * section. It records a pre-registered, prospective reporting split (88-workload economic verdict; 440-workload
 * prediction-refinement confirmation). #121's sealed verdict is shown unchanged. Nothing of the route's existing content is
 * removed or moved; links lead back into the pipeline. Every number comes from src/lib/trc1-protocol-clarification/spec.ts,
 * which npm run check:trc1-protocol-clarification asserts against #121's generated report data.
 */
import Link from "next/link";
import { ACCEPTED_NC2_88, EVIDENCE_BOUNDARY, LIMITS, LOCKED_ECONOMIC as L, MULTI_TRY_HISTORY, NC2_FAILED_ON_88, PROTOCOL_NAME, PROTOCOL_RULES, PROTOCOL_SHA256, REPLICATION_440, RNC2_RECORD_440, SEALED_AT_PT, SECTION_ID } from "@/lib/trc1-protocol-clarification/spec";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";
const badge = (v: string) => (v === "MET" ? "border-emerald-600 bg-emerald-950 text-emerald-100" : v === "NOT MET" ? "border-rose-600 bg-rose-950 text-rose-100" : "border-zinc-600 bg-zinc-900 text-zinc-300");
const Pill = ({ v }: { v: string }) => <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${badge(v)}`}>{v}</span>;
const ci = (x: readonly [string, string] | readonly [number, number]) => `[${x[0]}, ${x[1]}]`;

export default function TetrahedralProtocolClarificationSection() {
  return (
    <section id={SECTION_ID} data-protocol-clarification className="mt-10 space-y-5 rounded-3xl border border-sky-800 bg-zinc-950/60 p-5 text-sm text-zinc-300">
      <header className="space-y-2">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-sky-300">TRC-1 · Protocol clarification · Workspace control plane · no new run</p>
        <h2 className="text-2xl font-semibold tracking-tight text-white">{PROTOCOL_NAME}: economic verdict on 88 workloads, refinement confirmation on 440</h2>
        <p className="text-xs text-zinc-500" data-protocol-labels>
          Earlier sections (above) stay unchanged. 4D-SCP STUB · Power: needs real board · Acquisition gate: LOCKED (0 of 5) · CPU only, one virtual machine, no GPU, FPGA or ASIC · Prices are declared proxies · Not a customer-facing product
        </p>
        <p className="text-xs text-zinc-500">Sealed {SEALED_AT_PT} before any future run. SHA-256 <span className="break-all font-mono">{PROTOCOL_SHA256}</span>. No gate definition, threshold, margin or historical result is changed.</p>
      </header>

      <section className="space-y-2 rounded-2xl border border-rose-800 bg-rose-950/30 p-4 text-xs" data-protocol-accepted>
        <h3 className="text-lg font-semibold text-white">#121 accepted exactly as sealed: carried verdict <Pill v="NOT MET" /> ({ACCEPTED_NC2_88.carriedGatesMet} carried gates MET)</h3>
        <p>NC2 on the 88 primary workloads <Pill v={ACCEPTED_NC2_88.status} />: median |log error| refined {ACCEPTED_NC2_88.medianAbsLogErrorRefined} vs frozen {ACCEPTED_NC2_88.medianAbsLogErrorFrozen}; paired mean gain +{ACCEPTED_NC2_88.pairedMeanGain}; 95% CI {ci(ACCEPTED_NC2_88.ci)} crosses zero. Closure row 19 stays {ACCEPTED_NC2_88.closureRow19}. No overall MET is claimed.</p>
      </section>

      <section className="space-y-2 rounded-2xl border border-emerald-800 bg-emerald-950/20 p-4 text-xs" data-protocol-economic>
        <h3 className="text-lg font-semibold text-white">Primary economic verdict: the 88-workload sequence (locked commercial claim)</h3>
        <p>Verdict-bearing gates: {PROTOCOL_RULES.primaryEconomicVerdict.verdictBearingGates.join(", ")}. Reported alongside: {PROTOCOL_RULES.primaryEconomicVerdict.reportedAlongside.join(", ")}. {PROTOCOL_RULES.primaryEconomicVerdict.unchanged}</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>A4 <Pill v="MET" /> C {L.A4VsDevSelectedBaselineB.Cprimary} vs B {L.A4VsDevSelectedBaselineB.Cbaseline}, ΔC +{L.A4VsDevSelectedBaselineB.dC} (+{L.A4VsDevSelectedBaselineB.relativePct}%, {L.marginRelativeMin} margin met); CI vs the development-selected baseline {ci(L.A4VsDevSelectedBaselineB.ci)}, vs the strongest {ci(L.A4VsStrongestBaselineB.ci)}, both entirely above zero</li>
          <li>A3 <Pill v="MET" /> break-even n = {L.A3.breakEvenN}, sustained; bootstrap CI {ci(L.A3.bootstrapCi)}</li>
          <li>A5 <Pill v="MET" /> after learning +{L.A5AfterLearning.relativePct}%, CI {ci(L.A5AfterLearning.ci)}</li>
          <li>A6 <Pill v="MET" /> unseen families ({L.primarySequence.unseen} workloads) +{L.A6UnseenFamilies.relativePct}%, CI {ci(L.A6UnseenFamilies.ci)}</li>
          <li>A9 <Pill v="MET" /> regret {L.A9.regretPct}% at τ = {L.A9.tau} (limit {L.A9.limitPct}%)</li>
          <li>EW1-EW3 <Pill v="MET" /> EW2 +{L.EW2.relativePct}% over {L.EW2.packets} packets, CI {ci(L.EW2.ci)}; EW4 (reported) <Pill v="MET" /> +{L.EW4Reported.relativePct}% over {L.EW4Reported.packets} packets, CI {ci(L.EW4Reported.ci)}</li>
          <li>DP1 <Pill v="MET" /> +{L.DP1Reported.relativePct}%; EP1 <Pill v="MET" /> +{L.EP1Reported.relativePct}%; EP2 <Pill v="MET" /> regret {L.EP2Reported.regretPct}% (all reported)</li>
        </ul>
        <p>Learning charged in full (priced s): CREATE {L.learningChargedInFull.createPricedS} ({L.learningChargedInFull.createEntries} entries), LOAD {L.learningChargedInFull.loadPricedS} ({L.learningChargedInFull.loadEntries} entries), COORDINATION {L.learningChargedInFull.coordinationPricedS} ({L.learningChargedInFull.coordinationEntries} entries). Margin {L.marginRelativeMin} unchanged.</p>
      </section>

      <section className="space-y-2 rounded-2xl border border-violet-700 p-4 text-xs" data-protocol-confirmation>
        <h3 className="text-lg font-semibold text-white">Prediction-refinement confirmation: the pre-registered 440-workload replication (RNC2)</h3>
        <p>{PROTOCOL_RULES.predictionRefinementConfirmation.decidingGate}. Reported alongside: {PROTOCOL_RULES.predictionRefinementConfirmation.reportedAlongside.join(", ")}. {PROTOCOL_RULES.predictionRefinementConfirmation.unchanged}</p>
        <p>#121&apos;s replication (pre-registered then as supporting evidence only) already recorded RNC2 <Pill v={REPLICATION_440.RNC2.status} />: refined {REPLICATION_440.RNC2.medianAbsLogErrorRefined} vs frozen {REPLICATION_440.RNC2.medianAbsLogErrorFrozen}, paired CI {ci(REPLICATION_440.RNC2.ci)}; R3 <Pill v={REPLICATION_440.R3.status} /> break-even {REPLICATION_440.R3.breakEvenN}; R4 <Pill v={REPLICATION_440.R4.status} /> +{REPLICATION_440.R4.relativePct}%; R6 <Pill v={REPLICATION_440.R6.status} /> +{REPLICATION_440.R6.relativePct}%; R9 <Pill v={REPLICATION_440.R9.status} /> regret {REPLICATION_440.R9.regretPct}%.</p>
        <ul className="list-disc space-y-1 pl-5">{LIMITS.map((t) => <li key={t}>{t}</li>)}</ul>
      </section>

      <section className="space-y-2 rounded-2xl border border-amber-800 bg-amber-950/20 p-4 text-xs" data-protocol-history>
        <h3 className="text-base font-semibold text-white">Multi-try history (permanent): ten sealed runs, all NOT MET on the carried verdict</h3>
        <p>NC2 on the 88-workload primary was NOT MET in {NC2_FAILED_ON_88.join(", ")}. RNC2 on the 440 replication: {RNC2_RECORD_440.map((r) => `${r.pr} ${r.status}`).join(", ")}. {PROTOCOL_RULES.noFurtherTuning}</p>
        <table className="w-full text-left text-xs">
          <thead><tr>{["PR", "run", "carried verdict", "NC2 (88)", "note"].map((h) => <th key={h} className="border-b border-zinc-800 px-2 py-1 align-top">{h}</th>)}</tr></thead>
          <tbody>{MULTI_TRY_HISTORY.map((r) => <tr key={r.pr}><td className="border-b border-zinc-800 px-2 py-1 align-top">{r.pr}</td><td className="border-b border-zinc-800 px-2 py-1 align-top">{r.name}</td><td className="border-b border-zinc-800 px-2 py-1 align-top"><Pill v={r.carriedVerdict} /></td><td className="border-b border-zinc-800 px-2 py-1 align-top">{r.nc2}</td><td className="border-b border-zinc-800 px-2 py-1 align-top">{r.note}</td></tr>)}</tbody>
        </table>
      </section>

      <p className="text-xs text-zinc-500">{EVIDENCE_BOUNDARY}</p>
      <p className="text-xs text-zinc-500">
        Back into the pipeline: <Link href="/" className={linkClass}>Commercial Entry</Link>{" · "}<Link href="/workspace" className={linkClass}>Workspace A</Link>{" · "}<Link href="/workbench" className={linkClass}>Workbench B</Link>{" · "}<Link href="/workbench/proof" className={linkClass}>Proof</Link>{" · "}<Link href="/workbench/acceptance" className={linkClass}>Acceptance</Link>{" · "}<Link href="/workbench/convert" className={linkClass}>Paid conversion</Link>
      </p>
    </section>
  );
}
