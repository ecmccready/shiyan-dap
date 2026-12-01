import Link from "next/link";
import report from "../../../fixtures/capability/tetrahedral-adaptive-v3.json";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";

const COLUMNS = [
  ["fixed_level_1", "Fixed Level 1"],
  ["fixed_level_2", "Fixed Level 2"],
  ["fixed_level_3", "Fixed Level 3"],
  ["adaptive_v3", "Adaptive v3"],
] as const;

const columns = {
  fixed_level_1: report.fixed_level_1,
  fixed_level_2: report.fixed_level_2,
  fixed_level_3: report.fixed_level_3,
  adaptive_v3: report.adaptive_v3,
};

const REGIMES = [
  ["level1-beneficial", "Level 1-beneficial"],
  ["level2-beneficial", "Level 2-beneficial"],
  ["level3-beneficial", "Level 3-beneficial"],
] as const;

function sampleReason(regime: (typeof REGIMES)[number][0]): string {
  const trace = report.traces.find((item) => item.regime === regime);
  if (!trace) return "";
  return `Initial Level ${trace.initialL}, ${trace.action}, final Level ${trace.finalL}. ${trace.reason}`;
}

export function TetrahedralAdaptiveV3Section() {
  const met = report.success.verdict === "MET";
  const depth = report.distribution;
  return (
    <section id="adaptive-v3-hierarchy" className="min-w-0 scroll-mt-8 space-y-4 rounded-lg border border-zinc-700 p-5" data-adaptive-v3>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-semibold">Adaptive v3 — Making the Hierarchy Earn Its Cost</h2>
        <p
          className={`rounded px-2 py-1 text-sm font-semibold ${met ? "bg-emerald-900 text-emerald-100" : "bg-red-950 text-red-100"}`}
          data-success-verdict={report.success.verdict}
        >
          Success condition {report.success.verdict}
        </p>
      </div>
      <p className="text-sm font-medium text-amber-200">{report.status}</p>
      <p className="text-sm text-zinc-300">{report.success.reason}</p>
      <p className="text-sm text-zinc-400">
        Power: needs real board. Not yet physically validated. No physical FPGA or chip validation is claimed.
        The acquisition gate stays LOCKED, 0 of 5. No automatic charging. No PHI. No clinical claims.
        Experimental software simulation only. Not a physical chip. Not a challenge to or replacement for Google&apos;s TPU.
        This section does not write into Level 4. 4D-SCP stays unwired from production routes.
      </p>

      <div data-v3-suite>
        <h3 className="text-base font-semibold">Multi-regime suite</h3>
        <p className="mt-2 text-sm text-zinc-300">
          Fresh seeds {report.suite.seeds.join(", ")}. {report.suite.tasks} tasks:
          {" "}{report.suite.by_regime["level1-beneficial"]} single-sensor tasks,
          {" "}{report.suite.by_regime["level2-beneficial"]} coupled four-view tasks,
          and {report.suite.by_regime["level3-beneficial"]} hierarchical sixteen-view tasks.
          A single cell commits the sum of its linear scores. Four cells commit a neighbor-verified majority.
          Sixteen cells commit the sum of four subproblem majorities, modulo 3, using Level 3.1 hub-star coordination.
          Weight snapshots that already match are not sent. Unverified probes are rejected.
        </p>
        <p className="mt-2 text-sm text-zinc-300">{report.input_rule}</p>
        <p className="mt-2 text-sm text-zinc-300">{report.adjust_rule}</p>
        <p className="mt-2 break-all font-mono text-xs text-zinc-400">preregistration SHA-256 {report.preregistrationHash}</p>
        <p className="text-sm text-zinc-400">{report.success_condition}</p>
      </div>

      <div className="overflow-x-auto" data-v3-depth>
        <h3 className="text-base font-semibold">Depth selection</h3>
        <p className="mt-2 text-sm text-zinc-400">
          Initial depth comes from the sensor geometry. The intermediate verification then holds, expands, or contracts.
          On this suite the geometry already matched the depth that verification confirmed, so every task held.
          Alignment compares the final depth with the post-hoc beneficial-depth label. The selector does not read that label.
        </p>
        <table className="mt-3 w-full text-left text-sm">
          <caption className="sr-only">Adaptive v3 depth selection</caption>
          <thead className="text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="py-2 pr-3 font-medium">Selection</th>
              <th className="py-2 pr-3 font-medium">Level 1</th>
              <th className="py-2 pr-3 font-medium">Level 2</th>
              <th className="py-2 font-medium">Level 3</th>
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums text-zinc-200">
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Initial L*</td>
              <td className="py-2 pr-3">{depth.initial_depth["1"]}</td>
              <td className="py-2 pr-3">{depth.initial_depth["2"]}</td>
              <td className="py-2">{depth.initial_depth["3"]}</td>
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Final L*</td>
              <td className="py-2 pr-3">{depth.final_depth["1"]}</td>
              <td className="py-2 pr-3">{depth.final_depth["2"]}</td>
              <td className="py-2">{depth.final_depth["3"]}</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-2 text-sm text-zinc-300">
          Actions: hold {depth.actions.hold}, expand {depth.actions.expand}, contract {depth.actions.contract}.
          Final depth matches the post-hoc beneficial depth on {depth.aligned_with_beneficial_depth} of {depth.tasks} tasks.
        </p>
        <ul className="mt-2 space-y-1 text-sm text-zinc-400">
          {REGIMES.map(([key, label]) => (
            <li key={key}>{label}: {sampleReason(key)}</li>
          ))}
        </ul>
      </div>

      <div className="overflow-x-auto" data-v3-comparison>
        <h3 className="text-base font-semibold">Efficiency against fixed depths</h3>
        <p className="mt-2 text-sm text-zinc-400">
          Every runner uses the same reference and the same unverified-probe rejection.
          Fixed Level 3 is the Level 3.1 hub star. Critical-path counts are modeled parallel work across the active cells in software simulation, not hardware wall time.
        </p>
        <table className="mt-3 w-full text-left text-sm">
          <caption className="sr-only">Adaptive v3 software operation comparison</caption>
          <thead className="text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="py-2 pr-3 font-medium">Software operation count</th>
              {COLUMNS.map(([, label]) => (
                <th key={label} className="py-2 pr-3 font-medium">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums text-zinc-200">
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Base ops</td>
              {COLUMNS.map(([key]) => <td key={key} className="py-2 pr-3">{columns[key].base_operations}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Verification ops</td>
              {COLUMNS.map(([key]) => <td key={key} className="py-2 pr-3">{columns[key].verification_operations}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Coordination ops</td>
              {COLUMNS.map(([key]) => <td key={key} className="py-2 pr-3">{columns[key].coordination_operations}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Coordination overhead %</td>
              {COLUMNS.map(([key]) => <td key={key} className="py-2 pr-3">{columns[key].coordination_overhead_percent}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Sequential total</td>
              {COLUMNS.map(([key]) => <td key={key} className="py-2 pr-3">{columns[key].sequential_total_operations}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Modeled parallel critical path</td>
              {COLUMNS.map(([key]) => <td key={key} className="py-2 pr-3">{columns[key].modeled_parallel_critical_path_operations}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Verified useful outcomes</td>
              {COLUMNS.map(([key]) => <td key={key} className="py-2 pr-3">{columns[key].verified_useful_outcomes} / {columns[key].tasks}</td>)}
            </tr>
            {REGIMES.map(([regime, label]) => (
              <tr key={regime} className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">{label}</td>
                {COLUMNS.map(([key]) => (
                  <td key={key} className="py-2 pr-3">
                    {columns[key].by_regime[regime].verified_useful_outcomes} / {columns[key].by_regime[regime].tasks}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Unverified probes rejected</td>
              {COLUMNS.map(([key]) => <td key={key} className="py-2 pr-3">{columns[key].probes_rejected} / {columns[key].tasks}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Verified useful outcomes per 1,000 sequential ops</td>
              {COLUMNS.map(([key]) => <td key={key} className="py-2 pr-3">{columns[key].verified_useful_outcomes_per_1000_sequential_operations}</td>)}
            </tr>
            <tr className="border-t border-emerald-900 bg-emerald-950/40">
              <td className="py-2 pr-3 font-sans text-emerald-100">Sequential ops per verified useful outcome</td>
              {COLUMNS.map(([key]) => <td key={key} className="py-2 pr-3">{columns[key].sequential_operations_per_verified_useful_outcome}</td>)}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Critical-path ops per verified useful outcome</td>
              {COLUMNS.map(([key]) => <td key={key} className="py-2 pr-3">{columns[key].critical_path_operations_per_verified_useful_outcome}</td>)}
            </tr>
          </tbody>
        </table>
      </div>

      <p className="text-sm text-zinc-300">
        Replay <span className="font-mono">{report.replay.command}</span>
        {" · "}
        check <span className="font-mono">{report.replay.check}</span>
      </p>
      <p className="break-all font-mono text-xs text-zinc-400">{report.replay.fixture}</p>
      <p className="break-all font-mono text-xs text-zinc-400">canonical body SHA-256 {report.fixture_sha256}</p>
      <p className="text-sm">
        <Link href="/workbench/compute-proof#level-3-1-adaptive-efficiency" className={linkClass}>Level 3.1 history</Link>
        {" · "}
        <Link href="/workbench/compute-proof#multiscale-aethel-compute" className={linkClass}>Multiscale Aethel Compute</Link>
      </p>
    </section>
  );
}
