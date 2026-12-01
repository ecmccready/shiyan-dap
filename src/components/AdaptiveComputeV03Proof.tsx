import Link from "next/link";
import report from "../../fixtures/capability/adaptive-compute-v03.json";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";

export function AdaptiveComputeV03Proof({ variant = "full" }: { variant?: "full" | "short" }) {
  const full = variant === "full";
  const classes = report.prediction.workload_order.map((id) => {
    const row = report.prediction.classes[id as keyof typeof report.prediction.classes];
    if (!row) throw new Error(`missing workload class ${id}`);
    return row;
  });
  return (
    <section id="adaptive-compute-v03" className="min-w-0 space-y-4 rounded-lg border border-zinc-700 p-5" data-adaptive-compute-v03>
      <h2 className="text-xl font-semibold">4D-SCP v0.3 — Verified Adaptive Advantage</h2>
      <p className="text-sm text-amber-200">
        simulation / place-and-route evidence only. Power: needs real board. not yet physically validated.
      </p>
      <p className="text-sm text-zinc-300">{report.positioning}</p>
      <p className="text-sm text-zinc-400">
        v0.2 stays in <span className="font-mono">{report.v02_history.fixture}</span>. Verdict {report.v02_history.verdict}. {report.v02_history.note}
      </p>
      <p className="text-sm text-zinc-400">
        {report.run_mode}. {report.evidence_label}. Power: {report.power}. {report.physical_validation}.
      </p>

      <div>
        <h3 className="text-base font-semibold">Frozen selector</h3>
        <p className="mt-2 text-sm text-zinc-400">{report.prediction.rule}</p>
        <ul className="mt-3 space-y-1 text-sm text-zinc-200">
          {classes.map((item) => (
            <li key={item.label}>
              <span className="font-mono">{item.label}</span>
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
          <h3 className="text-base font-semibold">Held-out comparison</h3>
          <p className="mt-2 text-xs text-zinc-500">{report.suite.definition}</p>
          <p className="mt-2 text-xs text-zinc-500">{report.provenance.note}</p>
          <table className="mt-3 w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Workload</th>
                <th className="py-2 pr-3 font-medium">Seed</th>
                <th className="py-2 pr-3 font-medium">ADDR_W</th>
                <th className="py-2 pr-3 font-medium">Choice</th>
                <th className="py-2 pr-3 font-medium">Event-driven µs</th>
                <th className="py-2 pr-3 font-medium">N=4 µs</th>
                <th className="py-2 pr-3 font-medium">Hybrid µs</th>
                <th className="py-2 pr-3 font-medium">Bit-exact</th>
                <th className="py-2 font-medium">Measured best</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums text-zinc-200">
              {report.cells.map((cell) => (
                <tr key={`${cell.workload}-${cell.seed}-${cell.addr_w}`} className="border-t border-zinc-800">
                  <td className="py-2 pr-3 font-sans text-zinc-300">{cell.workload_label}</td>
                  <td className="py-2 pr-3">{cell.seed}</td>
                  <td className="py-2 pr-3">{cell.addr_w}</td>
                  <td className="py-2 pr-3">{cell.predicted_strategy}</td>
                  <td className="py-2 pr-3">{cell.strategies["event-driven"].wall_us_6}</td>
                  <td className="py-2 pr-3">{cell.strategies["n4-full-scan"].wall_us_6}</td>
                  <td className="py-2 pr-3">{cell.strategies.hybrid.wall_us_6}</td>
                  <td className="py-2 pr-3">{cell.selected_bit_exact ? "yes" : "no"}</td>
                  <td className="py-2">{cell.measured_best}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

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
                <td className="py-2">{item.wall_us_6}</td>
              </tr>
            ))}
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-100">Selector</td>
              <td className="py-2">{report.suite.adaptive_wall_us_6}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-sm text-zinc-300">
        Best fixed baseline: <span className="font-mono">{report.suite.best_fixed.label}</span> at {report.suite.best_fixed.wall_us_6} µs.
        Improvement {report.suite.improvement_us_6} µs ({report.suite.improvement_percent_6}%).
        Beats the best fixed baseline: {report.suite.beats_best_fixed ? "yes" : "no"}.
      </p>
      <p className="text-sm text-zinc-300">
        Correctness: {report.correctness.pass ? "pass" : "fail"}. {report.correctness.summary}
      </p>
      <p className={`text-lg font-semibold ${report.verdict === "RETAINED" ? "text-emerald-300" : "text-red-300"}`}>
        {report.verdict}
      </p>
      <p className="text-sm text-zinc-200">{report.reason}</p>
      {full ? (
        <ol className="list-none space-y-2 p-0">
          {report.criteria.map((item) => (
            <li key={item.id} className="text-sm text-zinc-300">
              <span className={item.status === "met" ? "text-emerald-300" : "text-amber-200"}>{item.status}.</span>{" "}
              {item.title}. {item.detail}
            </li>
          ))}
        </ol>
      ) : null}
      <p className="text-sm text-zinc-300">
        Replay <span className="font-mono">{report.replay.command}</span>
        {" · "}
        check <span className="font-mono">{report.replay.check}</span>
      </p>
      <p className="break-all font-mono text-xs text-zinc-400">{report.replay.fixture}</p>
      <p className="text-sm">
        {full ? (
          <Link href="/workbench/capability-standard#adaptive-compute-v03" className={linkClass}>Capability standard</Link>
        ) : (
          <Link href="/workbench/compute-proof#adaptive-compute-v03" className={linkClass}>Full comparison on Computational Improvement Proof</Link>
        )}
      </p>
    </section>
  );
}
