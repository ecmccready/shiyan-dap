import Link from "next/link";
import report from "../../fixtures/capability/tetrahedral-cell-v1.json";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";

const STATUS_LABEL =
  "experimental, software simulation only, not a physical chip, not a challenge to or replacement for Google's TPU";

function vec(value: readonly number[]): string {
  return `(${value.join(", ")})`;
}

function yesNo(value: boolean): string {
  return value ? "yes" : "no";
}

export function TetrahedralCellSection() {
  const passes = report.tetrahedral_cell.passes;
  const finalPass = report.tetrahedral_cell.final_pass;
  const example = report.tasks[0];
  const scalarRises = passes.some((pass, index) => index > 0 && pass.objective > passes[index - 1]!.objective);
  return (
    <section id="tetrahedral-cell" className="min-w-0 scroll-mt-8 space-y-4 rounded-lg border border-zinc-700 p-5" data-tetrahedral-cell>
      <h2 className="text-xl font-semibold">Tetrahedral cell</h2>
      <p className="text-sm font-medium text-amber-200" data-tetrahedral-status>{STATUS_LABEL}</p>
      <p className="text-sm text-zinc-300">
        An experimental Tetrahedral Processing Unit primitive. Four channels, Know · Know How · Show · Do, share one central state: State · Compute · Evidence.
        A cluster holds four cells, or four child clusters, at v1, v2, v3, and v4.
      </p>
      <p className="text-sm text-zinc-300">
        Power: needs real board. Not yet physically validated. No physical FPGA or chip validation is claimed.
        The acquisition gate stays LOCKED, 0 of 5. No automatic charging. No PHI. No clinical claims.
        Clinical validation and privacy safeguards are essential. This section does not write into Level 4.
        The existing virtual chip is unchanged. 4D-SCP stays unwired from production routes.
        4D-SCP v0.2, 4D-SCP v0.3, and adaptive model discovery stay in place as history.
      </p>
      <p className="text-sm text-zinc-400">{report.sample_note}</p>

      <div>
        <h3 className="text-base font-semibold">Architecture</h3>
        <ul className="mt-2 space-y-1 text-sm text-zinc-200">
          {report.channels.map((channel) => (
            <li key={channel.id}>
              <span className="font-medium">{channel.label}</span>
              {" · "}
              <span className="font-mono">{channel.vector}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-zinc-300">
          Central state: {report.central_state.join(" · ")}.
        </p>
        <p className="mt-2 text-sm text-zinc-400">{report.cluster_interface}</p>
        <p className="mt-2 text-sm text-zinc-300">
          Cluster check: {report.cluster.cells} cells, {report.cluster.messages} directed messages, {report.cluster.delivered} delivered.
          Edge dot target {report.cluster.edge_dot_target}. Nested assembly {yesNo(report.cluster.nested_interface)}.
          Pass {yesNo(report.cluster.pass)}. The benchmark exercises {report.tetrahedral_cell.cells_exercised} cell.
          The cluster is not the throughput measurement.
        </p>
      </div>

      <div>
        <h3 className="text-base font-semibold">Geometry</h3>
        <p className="mt-2 text-sm text-zinc-400">
          Tolerance {report.geometry.tolerance}. Normalization: {report.geometry.normalization}.
          Norms are 1: {yesNo(report.geometry.norms_are_one)}. Sum is zero: {yesNo(report.geometry.zero_sum)}.
          Pairwise dots match -1/3: {yesNo(report.geometry.pairwise_dots_match_target)}.
        </p>
        <ul className="mt-2 space-y-1 font-mono text-xs text-zinc-200">
          {(["v1", "v2", "v3", "v4"] as const).map((id) => (
            <li key={id}>
              raw {id} {vec(report.geometry.raw[id])} · normalized {vec(report.geometry.normalized[id])}
            </li>
          ))}
        </ul>
        <ul className="mt-2 space-y-1 text-sm text-zinc-200">
          {report.geometry.pairwise_dots.map((pair) => (
            <li key={`${pair.a}${pair.b}`}>
              <span className="font-mono">{pair.a} · {pair.b} = {pair.dot}</span>
              {" · "}
              {pair.angle_degrees}°
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-zinc-300">
          Equal pairwise angle {report.geometry.angle_degrees}°. Sum {vec(report.geometry.normalized_sum)}.
        </p>
        <p className="mt-2 break-all font-mono text-xs text-zinc-400">vector SHA-256 {report.geometry.vector_sha256}</p>
      </div>

      <div>
        <h3 className="text-base font-semibold">Optimization objective</h3>
        <p className="mt-2 break-words font-mono text-sm text-emerald-300">{report.objective_formula}</p>
        <p className="mt-2 text-sm text-zinc-300">
          λ = {report.lambda}. μ = {report.mu}. Declared before the run. Not fit to the measurements.
        </p>
        <p className="mt-2 text-sm text-zinc-400">{report.objective_unit_note}</p>
        <p className="mt-2 text-sm text-zinc-300">
          These terms stay separate and are not combined into a single score.
          {scalarRises
            ? " The declared scalar is not monotone across passes, because the operation count can rise while the error rate falls."
            : " The declared scalar did not rise from one pass to the next on this run."}
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Pass</th>
                <th className="py-2 pr-3 font-medium">E_prediction</th>
                <th className="py-2 pr-3 font-medium">E_verification</th>
                <th className="py-2 pr-3 font-medium">C_computation</th>
                <th className="py-2 pr-3 font-medium">Verification ops</th>
                <th className="py-2 pr-3 font-medium">Overhead %</th>
                <th className="py-2 pr-3 font-medium">Scalar</th>
                <th className="py-2 pr-3 font-medium">Agreements</th>
                <th className="py-2 font-medium">Updates</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums text-zinc-200">
              {passes.map((pass) => (
                <tr key={pass.pass} className="border-t border-zinc-800">
                  <td className="py-2 pr-3">{pass.pass}</td>
                  <td className="py-2 pr-3">{pass.E_prediction}</td>
                  <td className="py-2 pr-3">{pass.E_verification}</td>
                  <td className="py-2 pr-3">{pass.C_computation}</td>
                  <td className="py-2 pr-3">{pass.verification_operations}</td>
                  <td className="py-2 pr-3">{pass.verification_overhead_percent}</td>
                  <td className="py-2 pr-3">{pass.objective}</td>
                  <td className="py-2 pr-3">{pass.selector_agreements}/{pass.tasks}</td>
                  <td className="py-2">{pass.updates}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-sm text-zinc-300">
          Lowest scalar on this curve: pass {report.tetrahedral_cell.minimizing_pass.pass}, scalar {report.tetrahedral_cell.minimizing_pass.objective}.
          Tie break: {report.tetrahedral_cell.minimizing_pass.tie_break}.
          Final pass E_prediction {finalPass.E_prediction}, E_verification {finalPass.E_verification}, C_computation {finalPass.C_computation}, verification operations {finalPass.verification_operations}, overhead {finalPass.verification_overhead_percent}%.
        </p>
      </div>

      <div>
        <h3 className="text-base font-semibold">Benchmark against the committed virtual chip</h3>
        <p className="mt-2 text-sm text-zinc-300">
          Hardware-simulation microseconds and counted software operations are not directly comparable as silicon speed.
        </p>
        <p className="mt-2 text-sm text-zinc-400">{report.comparability}</p>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-zinc-500">Virtual chip suite</dt>
            <dd className="font-mono text-zinc-200" title={`${report.virtual_chip.suite_wall_us} hardware-simulation microseconds`}>
              {report.virtual_chip.suite_wall_us_6} µs · {report.virtual_chip.tasks} tasks · {report.virtual_chip.throughput_tasks_per_microsecond} tasks/µs
            </dd>
          </div>
          <div>
            <dt className="text-zinc-500">Tetrahedral cell, all {report.tetrahedral_cell.learning_passes} passes</dt>
            <dd className="font-mono text-zinc-200">
              {report.tetrahedral_cell.experiment.base_operations} base ops · {report.tetrahedral_cell.experiment.verification_operations} verification ops · {report.tetrahedral_cell.experiment.verification_overhead_percent}% overhead
            </dd>
          </div>
          <div>
            <dt className="text-zinc-500">Virtual chip selected cycles</dt>
            <dd className="font-mono text-zinc-200">{report.virtual_chip.selected_cycles_sum} host cycles · {report.virtual_chip.microseconds_per_task} µs/task</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Correctness on the final pass</dt>
            <dd className="font-mono text-zinc-200">
              selector {report.correctness.selector_agreements}/{report.correctness.tasks}
              {" · "}
              measured best {report.correctness.measured_best_agreements}/{report.correctness.tasks}
              {" · "}
              reference output {report.correctness.reference_output_agreements}/{report.correctness.tasks}
              {" · "}
              unverified probes rejected {report.correctness.probes_rejected}/{report.correctness.tasks}
            </dd>
          </div>
        </dl>
        <p className="mt-2 text-sm text-zinc-400">{report.correctness.note}</p>
        <p className="mt-2 text-sm text-zinc-400">
          Source fixture {report.source.fixture} · SHA-256 {report.source.fixture_sha256}. Seeds {report.source.seeds.join(", ")}. {report.source.note}
        </p>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Workload</th>
                <th className="py-2 pr-3 font-medium">Tasks</th>
                <th className="py-2 pr-3 font-medium">Virtual chip µs</th>
                <th className="py-2 pr-3 font-medium">Virtual chip cycles</th>
                <th className="py-2 pr-3 font-medium">Cell base ops</th>
                <th className="py-2 pr-3 font-medium">Cell verification ops</th>
                <th className="py-2 font-medium">Agreements</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums text-zinc-200">
              {report.by_workload.map((row) => (
                <tr key={row.workload} className="border-t border-zinc-800">
                  <td className="py-2 pr-3 font-sans text-zinc-300">{row.label}</td>
                  <td className="py-2 pr-3">{row.tasks}</td>
                  <td className="py-2 pr-3">{row.virtual_chip_wall_us}</td>
                  <td className="py-2 pr-3">{row.virtual_chip_cycles}</td>
                  <td className="py-2 pr-3">{row.base_operations}</td>
                  <td className="py-2 pr-3">{row.verification_operations}</td>
                  <td className="py-2">{row.reference_output_agreements}/{row.tasks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Workload</th>
                <th className="py-2 pr-3 font-medium">Seed</th>
                <th className="py-2 pr-3 font-medium">ADDR_W</th>
                <th className="py-2 pr-3 font-medium">Virtual chip</th>
                <th className="py-2 pr-3 font-medium">µs</th>
                <th className="py-2 pr-3 font-medium">Cycles</th>
                <th className="py-2 pr-3 font-medium">Bit-exact</th>
                <th className="py-2 pr-3 font-medium">Cell choice</th>
                <th className="py-2 pr-3 font-medium">Base ops</th>
                <th className="py-2 pr-3 font-medium">Verify ops</th>
                <th className="py-2 font-medium">Agrees</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums text-zinc-200">
              {report.tasks.map((task) => (
                <tr key={`${task.workload}-${task.seed}-${task.addr_w}`} className="border-t border-zinc-800">
                  <td className="py-2 pr-3 font-sans text-zinc-300">{task.workload}</td>
                  <td className="py-2 pr-3">{task.seed}</td>
                  <td className="py-2 pr-3">{task.addr_w}</td>
                  <td className="py-2 pr-3">{task.predicted_strategy}</td>
                  <td className="py-2 pr-3" title={`${task.selected_wall_us} hardware-simulation microseconds`}>{task.selected_wall_us_6}</td>
                  <td className="py-2 pr-3">{task.selected_cycles}</td>
                  <td className="py-2 pr-3">{yesNo(task.selected_bit_exact)}</td>
                  <td className="py-2 pr-3">{task.committed_strategy ?? "blocked"}</td>
                  <td className="py-2 pr-3">{task.base_operations}</td>
                  <td className="py-2 pr-3">{task.verification_operations}</td>
                  <td className="py-2">{yesNo(task.reference_output_agreement)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-sm text-zinc-400">
          The µs column is the virtual chip&apos;s committed hardware-simulation wall time. The ops columns are the tetrahedral cell&apos;s final-pass software counts for that task step. They do not share a unit.
        </p>
      </div>

      {example ? (
        <div>
          <h3 className="text-base font-semibold">One task, channel geometry</h3>
          <p className="mt-2 text-sm text-zinc-400">
            Final pass, first held-out cell: {example.workload_label}, seed {example.seed}, ADDR_W {example.addr_w}.
            Balance norm {example.balance_norm}. The other tasks keep the same fields in the fixture.
          </p>
          <ul className="mt-2 space-y-1 text-sm text-zinc-200">
            {example.pairwise_dots.map((pair) => (
              <li key={`${pair.a}-${pair.b}`} className="font-mono">{pair.a} · {pair.b} = {pair.dot}</li>
            ))}
          </ul>
          <ul className="mt-2 space-y-1 text-sm text-zinc-300">
            {example.alignments.map((item) => (
              <li key={item.channel}>Directional alignment {item.channel}: {item.cosine === null ? "null" : item.cosine}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="text-sm text-zinc-300">
        Evidence gate blocks an unverified action: {yesNo(report.evidence_gate.unverified_blocked)}.
        A verified matching action commits: {yesNo(report.evidence_gate.verified_committed)}.
        A strategy mismatch is blocked: {yesNo(report.evidence_gate.strategy_mismatch_blocked)}.
      </p>
      <p className="text-sm text-zinc-300">
        Replay <span className="font-mono">{report.replay.command}</span>
        {" · "}
        check <span className="font-mono">{report.replay.check}</span>
      </p>
      <p className="break-all font-mono text-xs text-zinc-400">{report.replay.fixture}</p>
      <p className="break-all font-mono text-xs text-zinc-400">fixture SHA-256 {report.fixture_sha256}</p>
      <p className="text-sm">
        <Link href="/workbench/compute-proof#tetrahedral-cell" className={linkClass}>Computational Improvement Proof</Link>
        {" · "}
        <Link href="/workbench/universal-improvement#tetrahedral-cell" className={linkClass}>Universal Improvement Engine</Link>
      </p>
    </section>
  );
}
