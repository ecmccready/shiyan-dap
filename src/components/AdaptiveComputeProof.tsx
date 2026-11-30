import Link from "next/link";
import report from "../../fixtures/capability/adaptive-compute-v02.json";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";

export function AdaptiveComputeProof({ variant = "full" }: { variant?: "full" | "short" }) {
  const full = variant === "full";
  return (
    <section id="adaptive-compute" className="min-w-0 space-y-4 rounded-lg border border-zinc-700 p-5" data-adaptive-compute>
      <h2 className="text-xl font-semibold">4D-SCP v0.2 — Adaptive Compute Intelligence</h2>
      <p className="text-sm text-amber-200">
        simulation / place-and-route evidence only. Power: needs real board. not yet physically validated.
      </p>
      <p className="text-sm text-zinc-300">{report.positioning}</p>
      <p className="text-sm text-zinc-400">{report.separate_criteria_note}</p>
      <p className="text-sm text-zinc-400">
        {report.run_mode}. {report.evidence_label}. Power: {report.power}. {report.physical_validation}.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        {report.tiers.map((tier) => (
          <article key={tier.name} className="min-w-0 rounded-lg border border-zinc-800 p-3">
            <h3 className="font-semibold text-zinc-100">{tier.name}</h3>
            <p className="mt-1 text-xs uppercase tracking-wide text-amber-300">{tier.status}</p>
            {full ? <p className="mt-2 text-sm text-zinc-400">{tier.detail}</p> : null}
          </article>
        ))}
      </div>

      {full ? (
        <ol className="list-none space-y-2 p-0">
          {report.loop.map((step) => (
            <li key={step.step} className="text-sm text-zinc-300">
              <span className="font-semibold text-zinc-100">{step.step}.</span> {step.status}. {step.detail}
            </li>
          ))}
        </ol>
      ) : null}

      <div>
        <h3 className="text-base font-semibold">Frozen prediction</h3>
        <p className="mt-2 text-sm text-zinc-400">{report.prediction.rule}</p>
        <p className="mt-2 text-sm text-zinc-400">{report.prediction.event_driven_prior_note}</p>
        <ul className="mt-3 space-y-1 text-sm text-zinc-200">
          {report.prediction.workloads.map((item) => (
            <li key={item.id}>
              <span className="font-mono">{item.id}</span>
              {item.synthetic ? " (synthetic)" : ""}
              {" · class "}
              <span className="font-mono">{item.class_id}</span>
              {" · "}
              <span className="font-mono">{item.strategy}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 break-all font-mono text-xs text-zinc-300">{report.prediction_sha256}</p>
        <p className="mt-1 text-xs text-zinc-500">{report.prediction_hash_basis}</p>
      </div>

      {full ? (
        <div className="overflow-x-auto">
          <h3 className="text-base font-semibold">Prior evidence used to predict</h3>
          <p className="mt-2 text-xs text-zinc-500">
            Seeds 31 and 35 only. N=4 full-scan has no committed cycle count on these seeds. Prior wall time uses the hybrid loop median Fmax {report.prediction.fmax_mhz_used_for_prior_wall} MHz.
          </p>
          <table className="mt-3 w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Seed</th>
                <th className="py-2 pr-3 font-medium">Class</th>
                <th className="py-2 pr-3 font-medium">ADDR_W</th>
                <th className="py-2 pr-3 font-medium">Event-driven cycles</th>
                <th className="py-2 pr-3 font-medium">Event-driven µs</th>
                <th className="py-2 pr-3 font-medium">Hybrid cycles</th>
                <th className="py-2 font-medium">Hybrid µs</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums text-zinc-200">
              {report.prediction.prior_cells.map((cell) => (
                <tr key={`${cell.seed}-${cell.addr_w}`} className="border-t border-zinc-800">
                  <td className="py-2 pr-3">{cell.seed}</td>
                  <td className="py-2 pr-3 font-sans text-zinc-300">{cell.class_id}</td>
                  <td className="py-2 pr-3">{cell.addr_w}</td>
                  <td className="py-2 pr-3">{cell.event_driven.cycles}</td>
                  <td className="py-2 pr-3">{cell.event_driven.wall_us_6}</td>
                  <td className="py-2 pr-3">{cell.hybrid.cycles}</td>
                  <td className="py-2">{cell.hybrid.wall_us_6}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <div className="overflow-x-auto">
        <h3 className="text-base font-semibold">Measured comparison</h3>
        <p className="mt-2 text-xs text-zinc-500">{report.suite.definition}</p>
        <table className="mt-3 w-full text-left text-sm">
          <thead className="text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="py-2 pr-3 font-medium">Workload</th>
              <th className="py-2 pr-3 font-medium">ADDR_W</th>
              <th className="py-2 pr-3 font-medium">Predicted</th>
              <th className="py-2 pr-3 font-medium">Event-driven µs</th>
              <th className="py-2 pr-3 font-medium">N=4 µs</th>
              <th className="py-2 pr-3 font-medium">Hybrid µs</th>
              <th className="py-2 pr-3 font-medium">Bit-exact</th>
              <th className="py-2 font-medium">Measured best</th>
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums text-zinc-200">
            {report.cells.map((cell) => (
              <tr key={`${cell.workload}-${cell.addr_w}`} className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">
                  {cell.workload_label}
                  {cell.synthetic ? " · synthetic" : ""}
                </td>
                <td className="py-2 pr-3">{cell.addr_w}</td>
                <td className="py-2 pr-3">{cell.predicted_strategy}</td>
                <td className="py-2 pr-3" title={`${cell.strategies["event-driven"].wall_us} µs`}>{cell.strategies["event-driven"].wall_us_6}</td>
                <td className="py-2 pr-3" title={`${cell.strategies["n4-full-scan"].wall_us} µs`}>{cell.strategies["n4-full-scan"].wall_us_6}</td>
                <td className="py-2 pr-3" title={`${cell.strategies.hybrid.wall_us} µs`}>{cell.strategies.hybrid.wall_us_6}</td>
                <td className="py-2 pr-3">{cell.selected_bit_exact ? "yes" : "no"}</td>
                <td className="py-2">{cell.measured_best}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="py-2 pr-3 font-medium">Fixed strategy</th>
              <th className="py-2 font-medium">Suite µs</th>
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums text-zinc-200">
            {report.suite.by_strategy.map((item) => (
              <tr key={item.strategy} className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">{item.label}</td>
                <td className="py-2" title={`${item.wall_us} µs`}>{item.wall_us_6}</td>
              </tr>
            ))}
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-100">Adaptive prediction</td>
              <td className="py-2" title={`${report.suite.adaptive_wall_us} µs`}>{report.suite.adaptive_wall_us_6}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-sm text-zinc-300">
        Best fixed baseline: <span className="font-mono">{report.suite.best_fixed.label}</span> at {report.suite.best_fixed.wall_us_6} µs.
        Improvement {report.suite.improvement_us_6} µs.
        Beats the best fixed baseline: {report.suite.beats_best_fixed ? "yes" : "no"}.
      </p>
      <p className="text-sm text-zinc-400">
        Unseen workload {report.unseen.label}: predicted {report.unseen.predicted_strategy}, measured best {report.unseen.measured_best}.
        Selection reproduces: {report.unseen.reproduced ? "yes" : "no"}. {report.unseen.note}
      </p>
      <p className="text-sm text-zinc-300">
        Correctness: {report.correctness.pass ? "pass" : "fail"}. {report.correctness.summary}
      </p>
      <p className={`text-lg font-semibold ${report.verdict === "RETAINED" ? "text-emerald-300" : "text-red-300"}`}>
        {report.verdict}
      </p>
      <p className="text-sm text-zinc-200">{report.reason}</p>
      <p className="text-sm text-zinc-400">Gate retain: {report.gate.retain ? "yes" : "no"}. {report.gate.rule}</p>

      <ol className="list-none space-y-2 p-0">
        {report.criteria.map((item) => (
          <li key={item.id} className="text-sm text-zinc-300">
            <span className={item.status === "met" ? "text-emerald-300" : "text-amber-200"}>{item.status}.</span>{" "}
            {item.title}. {item.detail}
          </li>
        ))}
      </ol>

      {full ? (
        <div className="space-y-2 text-sm text-zinc-400">
          <p>{report.resources.note}</p>
          <ul className="space-y-1">
            {report.resources.designs.map((item) => (
              <li key={item.design} className="font-mono text-xs text-zinc-300">
                {item.strategy} {item.design}: LUT {item.lut}, FF {item.ff}, BRAM {item.bram}, routed {item.routed}/{item.seeds}
              </li>
            ))}
          </ul>
          <p>
            Versa median Fmax {report.not_used_for_wall_time.fmax_mhz_median} MHz is not the wall-time denominator. {report.not_used_for_wall_time.reason}
          </p>
          <p>{report.run_mode_reason}</p>
          <p>Processor rewritten: {report.processor_rewritten ? "yes" : "no"}.</p>
        </div>
      ) : null}

      <p className="text-sm text-zinc-300">
        Replay <span className="font-mono">{report.replay.command}</span>
        {" · "}
        check <span className="font-mono">{report.replay.check}</span>
      </p>
      <p className="break-all font-mono text-xs text-zinc-400">{report.replay.fixture}</p>
      <p className="text-sm">
        {full ? (
          <Link href="/workbench/capability-standard#adaptive-compute" className={linkClass}>Capability standard</Link>
        ) : (
          <Link href="/workbench/compute-proof#adaptive-compute" className={linkClass}>Full comparison on Computational Improvement Proof</Link>
        )}
      </p>
    </section>
  );
}
