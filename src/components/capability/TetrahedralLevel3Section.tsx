import Link from "next/link";
import report from "../../../fixtures/capability/tetrahedral-cluster-l3-v1.json";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";

function rate(count: number, total: number): string {
  return `${count}/${total}`;
}

export function TetrahedralLevel3Section({ variant = "full" }: { variant?: "full" | "summary" }) {
  const full = variant === "full";
  const level1 = report.comparison.level_1;
  const level2 = report.comparison.level_2;
  const level3 = report.comparison.level_3;
  const final1 = level1.final_pass;
  const final2 = level2.final_pass;
  const final3 = level3.final_pass;
  const ratios = report.comparison.operation_count_ratios;
  const firstZero = report.convergence.E_prediction_by_pass.findIndex((value) => value === 0);
  return (
    <section id="tetrahedral-cluster-l3" className="min-w-0 scroll-mt-8 space-y-4 rounded-lg border border-zinc-700 p-5" data-tetrahedral-level3>
      <h2 className="text-xl font-semibold">Level 3 cluster benchmark</h2>
      <p className="text-sm font-medium text-amber-200" data-tetrahedral-level3-status>{report.status}</p>
      <p className="text-sm text-zinc-300">
        Level 3 is a measured software coordination result, not a physical allocator.
        Four Level 2 clusters, W, X, Y, and Z, sit at v1, v2, v3, and v4. Each cluster holds four cells, A, B, C, and D, at those same directions.
        The rule is {report.recursive_rule}. Sixteen cells coordinate the same 20 committed v0.3 held-out tasks.
        Each pass updates the cells, exchanges evidence inside each Level 2 cluster, then exchanges evidence across the four clusters.
        A neighbor cluster re-checks the evidence before Level 3 records the commit. An unverified probe is rejected by that gate.
        Experimental software simulation only. Not a physical chip. Not a challenge to or replacement for Google&apos;s TPU.
      </p>
      <p className="text-sm text-zinc-300">
        Power: needs real board. Not yet physically validated. No physical FPGA or chip validation is claimed.
        The acquisition gate stays LOCKED, 0 of 5. No automatic charging. No PHI. No clinical claims.
        Clinical validation and privacy safeguards are essential. This section does not write into Level 4.
        4D-SCP stays unwired from production routes.
      </p>
      <p className="text-sm text-zinc-400">{report.sample_note}</p>
      <p className="text-sm text-zinc-400">{report.partition_rule}</p>
      <p className="text-sm text-zinc-400">{report.load_imbalance.note}</p>
      <p className="text-sm text-zinc-400">{report.load_imbalance.critical_path_observation}</p>

      <div data-level3-comparison>
        <h3 className="text-base font-semibold">Level 1, Level 2, and Level 3</h3>
        <p className="mt-2 text-sm text-zinc-300">
          Hardware-simulation microseconds and counted software operations are not directly comparable as silicon speed.
          No silicon speedup is claimed.
        </p>
        <p className="mt-2 text-sm text-zinc-400">{report.comparability}</p>
        <p className="mt-2 text-sm text-zinc-400">{report.coordination_note}</p>
        <p className="mt-2 text-sm text-zinc-400">{report.parallel_note}</p>
        <p className="mt-3 text-sm text-zinc-300" data-level3-critical-path>
          Critical path: {report.critical_path_label}. {report.critical_path_formula}.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Counted software operations for Level 1, Level 2, and Level 3 across all learning passes</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Software operation count</th>
                <th className="py-2 pr-3 font-medium">Level 1</th>
                <th className="py-2 pr-3 font-medium">Level 2</th>
                <th className="py-2 font-medium">Level 3</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums text-zinc-200">
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Base operations</td>
                <td className="py-2 pr-3">{level1.base_operations}</td>
                <td className="py-2 pr-3">{level2.base_operations}</td>
                <td className="py-2">{level3.base_operations}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Verification operations</td>
                <td className="py-2 pr-3">{level1.verification_operations}</td>
                <td className="py-2 pr-3">{level2.verification_operations}</td>
                <td className="py-2">{level3.verification_operations}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Coordination operations (coordination overhead)</td>
                <td className="py-2 pr-3">{level1.coordination_operations}</td>
                <td className="py-2 pr-3">{level2.coordination_operations}</td>
                <td className="py-2">{level3.coordination_operations}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Level 2 intra-cluster coordination</td>
                <td className="py-2 pr-3">{level1.coordination_operations}</td>
                <td className="py-2 pr-3">{level2.coordination_operations}</td>
                <td className="py-2">{level3.level2_intra_cluster_coordination_operations}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Level 3 inter-cluster coordination</td>
                <td className="py-2 pr-3">0</td>
                <td className="py-2 pr-3">0</td>
                <td className="py-2">{level3.level3_inter_cluster_coordination_operations}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Sequential total operations (includes coordination overhead)</td>
                <td className="py-2 pr-3">{level1.sequential_total_operations}</td>
                <td className="py-2 pr-3">{level2.sequential_total_operations}</td>
                <td className="py-2">{level3.sequential_total_operations}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Modeled parallel critical path</td>
                <td className="py-2 pr-3">{level1.critical_path_operations}</td>
                <td className="py-2 pr-3">{level2.critical_path_operations}</td>
                <td className="py-2">{level3.modeled_parallel_critical_path_operations}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Coordination overhead %</td>
                <td className="py-2 pr-3">{level1.coordination_overhead_percent}</td>
                <td className="py-2 pr-3">{level2.coordination_overhead_percent}</td>
                <td className="py-2">{level3.coordination_overhead_percent}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-sm text-zinc-400">
          Software unit: {report.software_unit}. The rows above are that unit. They are not microseconds.
          Level 3 verification splits into local {level3.local_verification_operations}, intra-cluster {level3.intra_cluster_verification_operations}, and inter-cluster {level3.inter_cluster_verification_operations}.
          Level 2 coordination is {level3.level2_coordination_overhead_percent}% of the Level 3 sequential total.
          Level 3 coordination is {level3.level3_coordination_overhead_percent}% of that same total.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Final learning pass for Level 1, Level 2, and Level 3</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Final pass</th>
                <th className="py-2 pr-3 font-medium">Level 1</th>
                <th className="py-2 pr-3 font-medium">Level 2</th>
                <th className="py-2 font-medium">Level 3</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums text-zinc-200">
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">E_prediction</td>
                <td className="py-2 pr-3">{final1.E_prediction}</td>
                <td className="py-2 pr-3">{final2.E_prediction}</td>
                <td className="py-2">{final3.E_prediction}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">E_verification</td>
                <td className="py-2 pr-3">{final1.E_verification}</td>
                <td className="py-2 pr-3">{final2.E_verification}</td>
                <td className="py-2">{final3.E_verification}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">C_computation</td>
                <td className="py-2 pr-3">{final1.C_computation}</td>
                <td className="py-2 pr-3">{final2.C_computation}</td>
                <td className="py-2">{final3.C_computation}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Sequential total operations</td>
                <td className="py-2 pr-3">{final1.sequential_total_operations}</td>
                <td className="py-2 pr-3">{final2.sequential_total_operations}</td>
                <td className="py-2">{final3.sequential_total_operations}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Modeled parallel critical path</td>
                <td className="py-2 pr-3">{final1.critical_path_operations}</td>
                <td className="py-2 pr-3">{final2.critical_path_operations}</td>
                <td className="py-2">{final3.modeled_parallel_critical_path_operations}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Selector agreement</td>
                <td className="py-2 pr-3">{rate(final1.selector_agreements, final1.tasks)}</td>
                <td className="py-2 pr-3">{rate(final2.selector_agreements, final2.tasks)}</td>
                <td className="py-2">{rate(final3.selector_agreements, final3.tasks)}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Reference-output agreement</td>
                <td className="py-2 pr-3">{rate(final1.reference_output_agreements, final1.tasks)}</td>
                <td className="py-2 pr-3">{rate(final2.reference_output_agreements, final2.tasks)}</td>
                <td className="py-2">{rate(final3.reference_output_agreements, final3.tasks)}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Unverified probes rejected</td>
                <td className="py-2 pr-3">{rate(final1.probes_rejected, final1.tasks)}</td>
                <td className="py-2 pr-3">{rate(final2.probes_rejected, final2.tasks)}</td>
                <td className="py-2">{rate(final3.probes_rejected, final3.tasks)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-sm text-zinc-400">
          Sequential ratio, Level 2 over Level 1: {ratios.sequential_level_2_over_level_1}.
          Level 3 over Level 1: {ratios.sequential_level_3_over_level_1}.
          Level 3 over Level 2: {ratios.sequential_level_3_over_level_2}.
          Critical-path ratio, Level 2 over Level 1: {ratios.critical_path_level_2_over_level_1}.
          Level 3 over Level 1: {ratios.critical_path_level_3_over_level_1}.
          Level 3 over Level 2: {ratios.critical_path_level_3_over_level_2}.
          {" "}{ratios.note}
        </p>
      </div>

      <div data-level3-virtual-chip>
        <h3 className="text-base font-semibold">Corrected virtual chip baseline</h3>
        <p className="mt-2 text-sm text-zinc-300">
          These figures are {report.virtual_chip.simulator_label} at the pre-fix baseline Fmax.
          They are not software operation counts.
        </p>
        <p className="mt-2 text-sm text-zinc-400">{report.virtual_chip.fmax_label}</p>
        <p className="mt-2 text-sm text-zinc-300">
          20-task v0.3 held-out suite wall {report.virtual_chip.held_out_suite.adaptive_wall_us_6} µs versus always-hybrid {report.virtual_chip.held_out_suite.always_hybrid_wall_us_6} µs, {report.virtual_chip.held_out_suite.bit_exact_tasks}/{report.virtual_chip.held_out_suite.tasks} bit-exact.
          Unit: {report.hardware_unit}.
        </p>
        <p className="mt-2 text-sm text-zinc-400">{report.virtual_chip.held_out_suite.unchanged_confirmation.note}</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Recovered ADDR_W 12 full-replacement cells for seeds 53 and 59</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Workload</th>
                <th className="py-2 pr-3 font-medium">Seed</th>
                <th className="py-2 pr-3 font-medium">Cycles</th>
                <th className="py-2 pr-3 font-medium">Wall µs</th>
                <th className="py-2 font-medium">Bit-exact</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums text-zinc-200">
              {report.virtual_chip.addrw12_full_replacement.cells.map((cell) => (
                <tr key={`${cell.workload}-${cell.seed}`} className="border-t border-zinc-800">
                  <td className="py-2 pr-3 font-sans text-zinc-300">{cell.workload}</td>
                  <td className="py-2 pr-3">{cell.seed}</td>
                  <td className="py-2 pr-3">{cell.cycles}</td>
                  <td className="py-2 pr-3">{cell.wall_us_6}</td>
                  <td className="py-2">{cell.bit_exact ? "yes" : "no"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-sm text-zinc-400">{report.virtual_chip.addrw12_full_replacement.note}</p>
      </div>

      <p className="text-sm text-zinc-300">
        Convergence on this sample: E_prediction {report.convergence.first_E_prediction} on the first pass, {report.convergence.final_E_prediction} on the final pass.
        The series is {report.convergence.E_prediction_by_pass.join(", ")}.
        Improved steps {report.convergence.improved_steps} of {report.convergence.steps}.
        Reached the frozen selector: {report.convergence.reached_frozen_selector ? "yes" : "no"}.
        {firstZero >= 0 ? ` First zero is pass ${firstZero + 1}.` : ""}
        {" "}{report.convergence.definition}
      </p>
      <p className="text-sm text-zinc-300">
        Lowest scalar on this curve: pass {report.minimizing_pass.pass}, scalar {report.minimizing_pass.objective}.
        Tie break: {report.minimizing_pass.tie_break}.
        Objective {report.objective_formula}. λ = {report.lambda}. μ = {report.mu}.
        The three terms stay separate and are not combined into a single score.
      </p>
      <p className="text-sm text-zinc-400">{report.objective_unit_note}</p>
      <p className="text-sm text-zinc-400">{report.correctness.note}</p>

      {full ? (
        <>
          <div className="overflow-x-auto">
            <h3 className="text-base font-semibold">Passes</h3>
            <table className="mt-3 w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="py-2 pr-3 font-medium">Pass</th>
                  <th className="py-2 pr-3 font-medium">E_prediction</th>
                  <th className="py-2 pr-3 font-medium">E_verification</th>
                  <th className="py-2 pr-3 font-medium">C_computation</th>
                  <th className="py-2 pr-3 font-medium">Coordination</th>
                  <th className="py-2 pr-3 font-medium">Sequential total</th>
                  <th className="py-2 pr-3 font-medium">Critical path</th>
                  <th className="py-2 font-medium">Agreements</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums text-zinc-200">
                {report.passes.map((pass) => (
                  <tr key={pass.pass} className="border-t border-zinc-800">
                    <td className="py-2 pr-3">{pass.pass}</td>
                    <td className="py-2 pr-3">{pass.E_prediction}</td>
                    <td className="py-2 pr-3">{pass.E_verification}</td>
                    <td className="py-2 pr-3">{pass.C_computation}</td>
                    <td className="py-2 pr-3">{pass.coordination_operations}</td>
                    <td className="py-2 pr-3">{pass.sequential_total_operations}</td>
                    <td className="py-2 pr-3">{pass.modeled_parallel_critical_path_operations}</td>
                    <td className="py-2">{pass.reference_output_agreements}/{pass.probes_offered}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="overflow-x-auto">
            <h3 className="text-base font-semibold">Per cell, all passes</h3>
            <p className="mt-2 text-sm text-zinc-400">
              Four cells hold 2 tasks and twelve hold 1. The critical path follows the tied two-task cells {report.load_imbalance.two_task_cells.join(", ")}.
            </p>
            <table className="mt-3 w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="py-2 pr-3 font-medium">Cell</th>
                  <th className="py-2 pr-3 font-medium">Tasks</th>
                  <th className="py-2 pr-3 font-medium">Base</th>
                  <th className="py-2 pr-3 font-medium">Verification</th>
                  <th className="py-2 pr-3 font-medium">Level 2 coord</th>
                  <th className="py-2 pr-3 font-medium">Level 3 coord</th>
                  <th className="py-2 font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums text-zinc-200">
                {report.per_cell.map((cell) => (
                  <tr key={cell.cell_id} className="border-t border-zinc-800">
                    <td className="py-2 pr-3 font-sans text-zinc-300">{cell.cell_id}</td>
                    <td className="py-2 pr-3">{cell.tasks}</td>
                    <td className="py-2 pr-3">{cell.base_operations}</td>
                    <td className="py-2 pr-3">{cell.verification_operations}</td>
                    <td className="py-2 pr-3">{cell.level2_coordination_operations}</td>
                    <td className="py-2 pr-3">{cell.level3_coordination_operations}</td>
                    <td className="py-2">{cell.total_operations}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="text-sm text-zinc-400">
          Final-pass reference-output agreement {report.correctness.reference_output_agreements}/{report.correctness.tasks}.
          Unverified probe rejection on the final pass {report.final_pass.probes_rejected}/{report.final_pass.probes_offered}.
          The pass table and the cell rows are on Computational Improvement Proof.
        </p>
      )}

      <p className="text-sm text-zinc-300">
        Evidence gate blocks an unverified action: {report.evidence_gate.unverified_blocked ? "yes" : "no"}.
        A verified matching action commits: {report.evidence_gate.verified_committed ? "yes" : "no"}.
        A strategy mismatch is blocked: {report.evidence_gate.strategy_mismatch_blocked ? "yes" : "no"}.
        Messages delivered: {report.cluster.delivered}/{report.cluster.messages}.
      </p>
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
        <Link href="/workbench/compute-proof#tetrahedral-cluster-l3" className={linkClass}>Full Level 3 table</Link>
        {" · "}
        <Link href="/workbench/universal-improvement#tetrahedral-cluster-l3" className={linkClass}>Universal Improvement Engine</Link>
      </p>
    </section>
  );
}
