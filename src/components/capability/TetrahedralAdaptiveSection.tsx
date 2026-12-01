import Link from "next/link";
import report from "../../../fixtures/capability/tetrahedral-adaptive-v1.json";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";

const COLUMNS = [
  ["fixed_level_1", "Fixed Level 1"],
  ["fixed_level_2", "Fixed Level 2"],
  ["fixed_level_3", "Fixed Level 3"],
  ["adaptive", "Adaptive L*"],
] as const;

export function TetrahedralAdaptiveSection({ variant = "full" }: { variant?: "full" | "summary" }) {
  const full = variant === "full";
  const cost = report.comparison.cost_per_verified_outcome;
  const fixed = {
    fixed_level_1: report.comparison.fixed_level_1,
    fixed_level_2: report.comparison.fixed_level_2,
    fixed_level_3: report.comparison.fixed_level_3,
    adaptive: report.comparison.adaptive,
  };
  const misses = report.traces.filter((trace) => !trace.final.verified_useful);
  return (
    <section id="tetrahedral-adaptive" className="min-w-0 scroll-mt-8 space-y-4 rounded-lg border border-zinc-700 p-5" data-tetrahedral-adaptive>
      <h2 className="text-xl font-semibold">Fixed depth and adaptive depth</h2>
      <p className="text-sm font-medium text-amber-200" data-tetrahedral-adaptive-status>{report.status}</p>
      <p className="text-sm text-zinc-300">
        Adaptive scaling chooses a depth L* in {"{1, 2, 3}"} from complexity, uncertainty, expected value, and available resources.
        After one intermediate pass it can expand, contract, or hold. An unverified probe is rejected and is not a successful result.
        This is a measured software coordination result, not a physical allocator.
        Experimental software simulation only. Not a physical chip. Not a challenge to or replacement for Google&apos;s TPU.
      </p>
      <p className="text-sm text-zinc-300">
        Power: needs real board. Not yet physically validated. No physical FPGA or chip validation is claimed.
        The acquisition gate stays LOCKED, 0 of 5. No automatic charging. No PHI. No clinical claims.
        Clinical validation and privacy safeguards are essential. This section does not write into Level 4.
        4D-SCP stays unwired from production routes.
      </p>
      <p className="text-sm text-zinc-400">{report.sample_note}</p>
      <p className="text-sm text-zinc-400">{report.input_rule}</p>
      <p className="text-sm text-zinc-400">{report.adjust_rule}</p>
      <p className="text-sm text-zinc-300" data-adaptive-critical-path>
        Critical path: {report.critical_path_label}. {report.critical_path_formula}
      </p>

      <div data-adaptive-distribution>
        <h3 className="text-base font-semibold">Depth distribution on the 20 held-out tasks</h3>
        <p className="mt-2 text-sm text-zinc-300">
          Initial depth: Level 1 {report.distribution.initial_depth["1"]}, Level 2 {report.distribution.initial_depth["2"]}, Level 3 {report.distribution.initial_depth["3"]}.
          Actions: hold {report.distribution.actions.hold}, expand {report.distribution.actions.expand}, contract {report.distribution.actions.contract}.
          Final depth: Level 1 {report.distribution.final_depth["1"]}, Level 2 {report.distribution.final_depth["2"]}, Level 3 {report.distribution.final_depth["3"]}.
        </p>
        <p className="mt-2 text-sm text-zinc-400">
          Final-pass selector agreement {report.final_pass.selector_agreements}/{report.final_pass.tasks}.
          Reference-output agreement {report.final_pass.reference_output_agreements}/{report.final_pass.tasks}.
          Unverified probes rejected {report.final_pass.probes_rejected}/{report.final_pass.tasks}.
          Independently verified successful results {report.final_pass.verified_useful_outcomes}/{report.final_pass.tasks}.
          E_prediction {report.final_pass.E_prediction}. E_verification {report.final_pass.E_verification}. C_computation {report.final_pass.C_computation}.
        </p>
        {misses.length > 0 ? (
          <p className="mt-2 text-sm text-zinc-400">
            Tasks that did not become independently verified successes:
            {" "}
            {misses.map((trace) => `${trace.workload} seed ${trace.seed} ADDR_W ${trace.addr_w} (depth ${trace.initialL} ${trace.action} to ${trace.finalL})`).join("; ")}.
            Their probes were still rejected. This is in-sample. It is not a second held-out trial.
          </p>
        ) : null}
      </div>

      <div className="overflow-x-auto" data-adaptive-cost>
        <h3 className="text-base font-semibold">Cost per independently verified successful result</h3>
        <p className="mt-2 text-sm text-zinc-400">{cost.adaptive.definition}</p>
        <p className="mt-2 text-sm text-zinc-400">{report.comparison.note}</p>
        <table className="mt-3 w-full text-left text-sm">
          <caption className="sr-only">Fixed depth and adaptive depth software operation costs</caption>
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
              <td className="py-2 pr-3 font-sans text-zinc-300">C_compute</td>
              {COLUMNS.map(([key]) => (
                <td key={key} className="py-2 pr-3">{fixed[key].base_operations}</td>
              ))}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">C_communication</td>
              {COLUMNS.map(([key]) => (
                <td key={key} className="py-2 pr-3">{fixed[key].coordination_operations}</td>
              ))}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">C_verification</td>
              {COLUMNS.map(([key]) => (
                <td key={key} className="py-2 pr-3">{fixed[key].verification_operations}</td>
              ))}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Sequential total</td>
              {COLUMNS.map(([key]) => (
                <td key={key} className="py-2 pr-3">{fixed[key].sequential_total_operations}</td>
              ))}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Modeled parallel critical path</td>
              {COLUMNS.map(([key]) => (
                <td key={key} className="py-2 pr-3">{fixed[key].modeled_parallel_critical_path_operations}</td>
              ))}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Verified useful outcomes</td>
              {COLUMNS.map(([key]) => (
                <td key={key} className="py-2 pr-3">{cost[key].verified_useful_outcomes}</td>
              ))}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Sequential cost per verified result</td>
              {COLUMNS.map(([key]) => (
                <td key={key} className="py-2 pr-3">{cost[key].sequential_cost_per_verified_outcome}</td>
              ))}
            </tr>
            <tr className="border-t border-zinc-800">
              <td className="py-2 pr-3 font-sans text-zinc-300">Critical-path cost per verified result</td>
              {COLUMNS.map(([key]) => (
                <td key={key} className="py-2 pr-3">{cost[key].critical_path_cost_per_verified_outcome}</td>
              ))}
            </tr>
          </tbody>
        </table>
        <p className="mt-2 text-sm text-zinc-400">
          Software unit: {report.software_unit}. These rows are not microseconds.
          Adaptive sequential cost per verified result is {cost.adaptive.sequential_cost_per_verified_outcome}.
          Fixed Level 1 is {cost.fixed_level_1.sequential_cost_per_verified_outcome}.
          Fixed Level 3 critical-path cost per verified result is {cost.fixed_level_3.critical_path_cost_per_verified_outcome}.
          Adaptive critical-path cost per verified result is {cost.adaptive.critical_path_cost_per_verified_outcome}.{" "}
          {misses.length} tasks stay outside the verified-success denominator.
        </p>
      </div>

      <p className="text-sm text-zinc-300">
        Virtual-chip held-out suite wall, separate units: {report.virtual_chip.suite_wall_us_6} µs for {report.virtual_chip.tasks} tasks.{" "}
        {report.virtual_chip.note}
      </p>

      {full ? (
        <div className="overflow-x-auto">
          <h3 className="text-base font-semibold">Decision trace</h3>
          <table className="mt-3 w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Workload</th>
                <th className="py-2 pr-3 font-medium">Seed</th>
                <th className="py-2 pr-3 font-medium">Score</th>
                <th className="py-2 pr-3 font-medium">Initial</th>
                <th className="py-2 pr-3 font-medium">Action</th>
                <th className="py-2 pr-3 font-medium">Final</th>
                <th className="py-2 font-medium">Verified</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums text-zinc-200">
              {report.traces.map((trace) => (
                <tr key={`${trace.workload}-${trace.seed}-${trace.addr_w}`} className="border-t border-zinc-800">
                  <td className="py-2 pr-3 font-sans text-zinc-300">{trace.workload}</td>
                  <td className="py-2 pr-3">{trace.seed}</td>
                  <td className="py-2 pr-3">{trace.score}</td>
                  <td className="py-2 pr-3">{trace.initialL}</td>
                  <td className="py-2 pr-3">{trace.action}</td>
                  <td className="py-2 pr-3">{trace.finalL}</td>
                  <td className="py-2">{trace.final.verified_useful ? "yes" : "no"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-zinc-400">
          The decision trace and the full cost table are on Computational Improvement Proof.
        </p>
      )}

      <p className="text-sm text-zinc-300">
        Replay <span className="font-mono">{report.replay.command}</span>
        {" · "}
        check <span className="font-mono">{report.replay.check}</span>
      </p>
      <p className="break-all font-mono text-xs text-zinc-400">{report.replay.fixture}</p>
      <p className="break-all font-mono text-xs text-zinc-400">canonical body SHA-256 {report.fixture_sha256}</p>
      <p className="text-sm">
        <Link href="/workbench/compute-proof#multiscale-aethel-compute" className={linkClass}>Multiscale Aethel Compute</Link>
        {" · "}
        <Link href="/workbench/compute-proof#tetrahedral-adaptive" className={linkClass}>Full adaptive table</Link>
        {" · "}
        <Link href="/workbench/universal-improvement#tetrahedral-adaptive" className={linkClass}>Universal Improvement Engine</Link>
      </p>
    </section>
  );
}
