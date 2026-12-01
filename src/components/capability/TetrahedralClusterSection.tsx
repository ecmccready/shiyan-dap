import Link from "next/link";
import report from "../../../fixtures/capability/tetrahedral-cluster-l2-v1.json";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";

function rate(rejected: number, offered: number): string {
  return `${rejected}/${offered}`;
}

export function TetrahedralClusterSection({ variant = "full" }: { variant?: "full" | "summary" }) {
  const full = variant === "full";
  const one = report.comparison.one_cell;
  const cluster = report.comparison.level_2_cluster;
  const finalOne = one.final_pass;
  const finalCluster = cluster.final_pass;
  return (
    <section id="tetrahedral-cluster-l2" className="min-w-0 scroll-mt-8 space-y-4 rounded-lg border border-zinc-700 p-5" data-tetrahedral-cluster>
      <h2 className="text-xl font-semibold">Level 2 cluster benchmark</h2>
      <p className="text-sm font-medium text-amber-200" data-tetrahedral-cluster-status>{report.status}</p>
      <p className="text-sm text-zinc-300">
        Four TetrahedralCell nodes, A, B, C, and D, sit in one TetrahedralCluster at v1, v2, v3, and v4.
        The same 20 committed v0.3 held-out tasks are partitioned across the cells. Each pass, cells exchange weights along the tetrahedral edges and a neighbor checks evidence before the cluster records the commit.
        This is a Level 2 software simulation. Level 3 is measured in the next section as software coordination of four of these clusters, not as a physical allocator.
      </p>
      <p className="text-sm text-zinc-300">
        Power: needs real board. Not yet physically validated. No physical FPGA or chip validation is claimed.
        The acquisition gate stays LOCKED, 0 of 5. No automatic charging. No PHI. No clinical claims.
        Clinical validation and privacy safeguards are essential. This section does not write into Level 4.
        4D-SCP stays unwired from production routes. Not a challenge to or replacement for Google&apos;s TPU.
      </p>
      <p className="text-sm text-zinc-400">{report.sample_note}</p>
      <p className="text-sm text-zinc-400">{report.partition_rule}</p>

      <div data-cluster-comparison>
        <h3 className="text-base font-semibold">One cell and the Level 2 cluster</h3>
        <p className="mt-2 text-sm text-zinc-300">
          Hardware-simulation microseconds and counted software operations are not directly comparable as silicon speed.
          No silicon speedup is claimed.
        </p>
        <p className="mt-2 text-sm text-zinc-400">{report.comparability}</p>
        <p className="mt-2 text-sm text-zinc-400">{report.coordination_note}</p>
        <p className="mt-2 text-sm text-zinc-400">{report.parallel_note}</p>
        <p className="mt-3 text-sm text-zinc-300" data-critical-path>
          Critical-path per-cell operations: {report.critical_path_label}
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Counted software operations for one cell and the Level 2 cluster across all learning passes</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Software operation count</th>
                <th className="py-2 pr-3 font-medium">1 cell</th>
                <th className="py-2 font-medium">4-cell Level 2</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums text-zinc-200">
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Base operations</td>
                <td className="py-2 pr-3">{one.base_operations}</td>
                <td className="py-2">{cluster.base_operations}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Verification operations</td>
                <td className="py-2 pr-3">{one.verification_operations}</td>
                <td className="py-2">{cluster.verification_operations}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Coordination operations (coordination overhead)</td>
                <td className="py-2 pr-3">{one.coordination_operations}</td>
                <td className="py-2">{cluster.coordination_operations}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Sequential total operations (includes coordination overhead)</td>
                <td className="py-2 pr-3">{one.sequential_total_operations}</td>
                <td className="py-2">{cluster.sequential_total_operations}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Critical-path per-cell operations</td>
                <td className="py-2 pr-3">{one.critical_path_per_cell_operations}</td>
                <td className="py-2">{cluster.critical_path_per_cell_operations}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Coordination overhead %</td>
                <td className="py-2 pr-3">{one.coordination_overhead_percent}</td>
                <td className="py-2">{cluster.coordination_overhead_percent}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Verification overhead %</td>
                <td className="py-2 pr-3">{one.verification_overhead_percent}</td>
                <td className="py-2">{cluster.verification_overhead_percent}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-sm text-zinc-400">
          Software unit: {report.software_unit}. The rows above are that unit. They are not microseconds.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Final learning pass, counted software operations and agreement</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Final pass</th>
                <th className="py-2 pr-3 font-medium">1 cell</th>
                <th className="py-2 font-medium">4-cell Level 2</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums text-zinc-200">
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">E_prediction</td>
                <td className="py-2 pr-3">{finalOne.E_prediction}</td>
                <td className="py-2">{finalCluster.E_prediction}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">E_verification</td>
                <td className="py-2 pr-3">{finalOne.E_verification}</td>
                <td className="py-2">{finalCluster.E_verification}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">C_computation</td>
                <td className="py-2 pr-3">{finalOne.C_computation}</td>
                <td className="py-2">{finalCluster.C_computation}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Sequential total operations</td>
                <td className="py-2 pr-3">{finalOne.sequential_total_operations}</td>
                <td className="py-2">{finalCluster.sequential_total_operations}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Critical-path per-cell operations</td>
                <td className="py-2 pr-3">{finalOne.critical_path_per_cell_operations}</td>
                <td className="py-2">{finalCluster.critical_path_per_cell_operations}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Selector agreement</td>
                <td className="py-2 pr-3">{rate(finalOne.selector_agreements, finalOne.tasks)}</td>
                <td className="py-2">{rate(finalCluster.selector_agreements, finalCluster.tasks)}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Reference-output agreement</td>
                <td className="py-2 pr-3">{rate(finalOne.reference_output_agreements, finalOne.tasks)}</td>
                <td className="py-2">{rate(finalCluster.reference_output_agreements, finalCluster.tasks)}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Unverified probes rejected</td>
                <td className="py-2 pr-3">{rate(finalOne.probes_rejected, finalOne.tasks)}</td>
                <td className="py-2">{rate(finalCluster.probes_rejected, finalCluster.tasks)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-sm text-zinc-400">
          Operation-count ratio, sequential total, cluster over one cell: {report.comparison.operation_count_ratios.sequential_total_cluster_over_one_cell}.
          Operation-count ratio, critical path over the one-cell sequential total: {report.comparison.operation_count_ratios.critical_path_cluster_over_one_cell_sequential}.
          {" "}{report.comparison.operation_count_ratios.note}
        </p>
        <p className="mt-2 text-sm text-zinc-300">
          Hardware-simulation microseconds, separate from the tables above.
          Virtual-chip held-out suite wall for these {report.virtual_chip.tasks} tasks: {report.virtual_chip.suite_wall_us_6} µs.
          Unit: {report.hardware_unit}. {report.virtual_chip.note}
        </p>
      </div>

      <div>
        <h3 className="text-base font-semibold">Per cell, all passes</h3>
        <p className="mt-2 text-sm text-zinc-400">
          Each total is that cell&apos;s base operations plus its verification operations plus its coordination operations.
          The critical path uses the busiest cell inside each pass, then adds those pass depths. The busiest cell across the whole run is {report.experiment.busiest_cell} at {report.experiment.busiest_cell_operations} operations.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Cell</th>
                <th className="py-2 pr-3 font-medium">Vector</th>
                <th className="py-2 pr-3 font-medium">Base</th>
                <th className="py-2 pr-3 font-medium">Verification</th>
                <th className="py-2 pr-3 font-medium">Coordination</th>
                <th className="py-2 font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums text-zinc-200">
              {report.per_cell.map((cell) => (
                <tr key={cell.id} className="border-t border-zinc-800">
                  <td className="py-2 pr-3 font-sans text-zinc-300">Cell {cell.id}</td>
                  <td className="py-2 pr-3">{cell.vector}</td>
                  <td className="py-2 pr-3">{cell.base_operations}</td>
                  <td className="py-2 pr-3">{cell.verification_operations}</td>
                  <td className="py-2 pr-3">{cell.coordination_operations}</td>
                  <td className="py-2">{cell.total_operations}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-sm text-zinc-300">
        Convergence on this sample: E_prediction {report.convergence.first_E_prediction} on the first pass, {report.convergence.final_E_prediction} on the final pass.
        Improved steps {report.convergence.improved_steps} of {report.convergence.steps}.
        Reached the frozen selector: {report.convergence.reached_frozen_selector ? "yes" : "no"}.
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
                    <td className="py-2 pr-3">{pass.critical_path_per_cell_operations}</td>
                    <td className="py-2">{pass.reference_output_agreements}/{pass.probes_offered}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="overflow-x-auto">
            <h3 className="text-base font-semibold">Final pass, task rows</h3>
            <p className="mt-2 text-sm text-zinc-400">
              Step base and step verification are the owning cell&apos;s task-step counts. They are not the pass total, not the coordination overhead, and not hardware-simulation microseconds.
            </p>
            <table className="mt-3 w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="py-2 pr-3 font-medium">Cell</th>
                  <th className="py-2 pr-3 font-medium">Workload</th>
                  <th className="py-2 pr-3 font-medium">Seed</th>
                  <th className="py-2 pr-3 font-medium">ADDR_W</th>
                  <th className="py-2 pr-3 font-medium">Frozen selector</th>
                  <th className="py-2 pr-3 font-medium">Cluster choice</th>
                  <th className="py-2 pr-3 font-medium">Probe rejected</th>
                  <th className="py-2 pr-3 font-medium">Agrees</th>
                  <th className="py-2 pr-3 font-medium">Step base</th>
                  <th className="py-2 font-medium">Step verify</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums text-zinc-200">
                {report.tasks.map((task) => (
                  <tr key={`${task.cell}-${task.workload}-${task.seed}-${task.addr_w}`} className="border-t border-zinc-800">
                    <td className="py-2 pr-3">{task.cell}</td>
                    <td className="py-2 pr-3 font-sans text-zinc-300">{task.workload}</td>
                    <td className="py-2 pr-3">{task.seed}</td>
                    <td className="py-2 pr-3">{task.addr_w}</td>
                    <td className="py-2 pr-3">{task.predicted_strategy}</td>
                    <td className="py-2 pr-3">{task.committed_strategy ?? "blocked"}</td>
                    <td className="py-2 pr-3">{task.probe_rejected ? "yes" : "no"}</td>
                    <td className="py-2 pr-3">{task.reference_output_agreement ? "yes" : "no"}</td>
                    <td className="py-2 pr-3">{task.step_base_operations}</td>
                    <td className="py-2">{task.step_verification_operations}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="text-sm text-zinc-400">
          Final-pass reference-output agreement {report.correctness.reference_output_agreements}/{report.correctness.tasks}.
          Unverified probe rejection over the run {report.correctness.probes_rejected}/{report.correctness.probes_offered}.
          The pass table and the task rows are on Computational Improvement Proof.
        </p>
      )}

      <p className="text-sm text-zinc-300">
        Evidence gate blocks an unverified action: {report.evidence_gate.unverified_blocked ? "yes" : "no"}.
        A verified matching action commits: {report.evidence_gate.verified_committed ? "yes" : "no"}.
        A strategy mismatch is blocked: {report.evidence_gate.strategy_mismatch_blocked ? "yes" : "no"}.
        Cluster messages delivered: {report.cluster.delivered}/{report.cluster.messages}.
      </p>
      <p className="text-sm text-zinc-300">
        Replay <span className="font-mono">{report.replay.command}</span>
        {" · "}
        check <span className="font-mono">{report.replay.check}</span>
      </p>
      <p className="break-all font-mono text-xs text-zinc-400">{report.replay.fixture}</p>
      <p className="break-all font-mono text-xs text-zinc-400">fixture SHA-256 {report.fixture_sha256}</p>
      <p className="break-all font-mono text-xs text-zinc-400">
        one-cell fixture {report.one_cell_fixture.fixture} · SHA-256 {report.one_cell_fixture.fixture_sha256}
      </p>
      <p className="text-sm">
        <Link href="/workbench/compute-proof#multiscale-aethel-compute" className={linkClass}>Multiscale Aethel Compute</Link>
        {" · "}
        <Link href="/workbench/compute-proof#tetrahedral-cluster-l2" className={linkClass}>Full Level 2 table</Link>
        {" · "}
        <Link href="/workbench/universal-improvement#tetrahedral-cluster-l2" className={linkClass}>Universal Improvement Engine</Link>
      </p>
    </section>
  );
}
