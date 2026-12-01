import adaptive from "../../../fixtures/capability/tetrahedral-adaptive-v1.json";
import level3 from "../../../fixtures/capability/tetrahedral-cluster-l3-v1.json";

const CELLS = ["CELL A", "CELL B", "CELL C", "CELL D"] as const;

/**
 * Server-rendered conceptual hierarchy.
 * Scale 4 is a proposal. It is not the Level 4 plant and it is not a measured processor.
 */
export function MultiscaleComputeHierarchy() {
  const adaptiveCost = adaptive.comparison.cost_per_verified_outcome;
  return (
    <section
      id="multiscale-aethel-compute"
      className="min-w-0 scroll-mt-8 space-y-4 rounded-lg border border-zinc-700 p-5"
      data-multiscale-aethel-compute
    >
      <h2 className="text-xl font-semibold">Multiscale Aethel Compute</h2>
      <p className="text-sm text-zinc-400">
        The tetrahedron is the elementary block. Recursion creates scale. Coordination creates collective capability.
        Verification controls what the system accepts. Adaptive scaling chooses a depth instead of always running the full hierarchy.
        Scale 3 on this page is a measured software coordination result, not a physical allocator.
        Scale 4 is proposed. It is not completed, not performance-validated, and it is not the Level 4 plant.
      </p>
      <figure className="space-y-3" data-multiscale-diagram>
        <div className="rounded-xl border border-zinc-600 bg-zinc-950 px-4 py-4 text-center" data-scale="4">
          <p className="font-mono text-xs tracking-[0.16em] text-zinc-300">SCALE 4 — PROPOSED</p>
          <p className="mt-2 text-sm text-zinc-100">Proposed Global / Extended Hierarchy</p>
          <p className="mt-2 text-xs text-zinc-400">Not completed. Not performance-validated. Not the Level 4 plant.</p>
        </div>
        <p className="text-center text-lg leading-none text-zinc-500" aria-hidden="true">⇅</p>
        <div className="rounded-xl border border-emerald-800/70 bg-emerald-950/30 px-4 py-4 text-center" data-scale="3">
          <p className="font-mono text-xs tracking-[0.16em] text-emerald-300">SCALE 3 — RECURSIVE</p>
          <p className="mt-2 text-sm text-zinc-100">16-Cell Recursive Cluster + Adaptive Scaling</p>
          <p className="mt-2 text-xs text-zinc-400">Measured software coordination. Not a physical allocator.</p>
        </div>
        <p className="text-center text-lg leading-none text-zinc-500" aria-hidden="true">⇅</p>
        <div className="rounded-xl border border-zinc-600 px-4 py-4 text-center" data-scale="2">
          <p className="font-mono text-xs tracking-[0.16em] text-emerald-300">SCALE 2 — CLUSTER</p>
          <p className="mt-2 text-sm text-zinc-100">4-Cell Cluster</p>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {CELLS.map((cell) => (
              <div key={cell} className="rounded-lg border border-zinc-500 px-3 py-3 text-sm text-zinc-200" data-cluster-cell={cell}>
                {cell}
              </div>
            ))}
          </div>
        </div>
        <p className="text-center text-lg leading-none text-zinc-500" aria-hidden="true">⇅</p>
        <div className="rounded-xl border border-zinc-600 px-4 py-4 text-center" data-scale="1">
          <p className="font-mono text-xs tracking-[0.16em] text-emerald-300">SCALE 1 — CELL</p>
          <p className="mt-2 text-sm text-zinc-100">Tetrahedral Cell</p>
          <p className="mt-2 text-xs text-zinc-400">Tetrahedral processing unit</p>
          <p className="mt-3 inline-block rounded-full border border-emerald-700 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
            4 channels
          </p>
        </div>
        <figcaption className="text-center text-sm text-zinc-400">
          Conceptual hierarchy. The higher levels are proposed extensions, not all completed or performance-validated.
        </figcaption>
      </figure>
      <div data-multiscale-measured className="space-y-2">
        <h3 className="text-base font-semibold">Measured software coordination</h3>
        <p className="text-sm text-zinc-300">
          Experimental software simulation only. Not a physical chip. Not a challenge to or replacement for Google&apos;s TPU.
          Counted operations are not hardware-simulation microseconds, and no silicon speedup is claimed.
        </p>
        <p className="text-sm text-zinc-400">{level3.critical_path_label}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Fixed Level 1, Level 2, Level 3, and adaptive depth counted software operations</caption>
            <thead className="text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Software operation count</th>
                <th className="py-2 pr-3 font-medium">Level 1</th>
                <th className="py-2 pr-3 font-medium">Level 2</th>
                <th className="py-2 pr-3 font-medium">Level 3</th>
                <th className="py-2 font-medium">Adaptive</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums text-zinc-200">
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Sequential total</td>
                <td className="py-2 pr-3">{level3.comparison.level_1.sequential_total_operations}</td>
                <td className="py-2 pr-3">{level3.comparison.level_2.sequential_total_operations}</td>
                <td className="py-2 pr-3">{level3.comparison.level_3.sequential_total_operations}</td>
                <td className="py-2">{adaptive.experiment.sequential_total_operations}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Modeled parallel critical path</td>
                <td className="py-2 pr-3">{level3.comparison.level_1.critical_path_operations}</td>
                <td className="py-2 pr-3">{level3.comparison.level_2.critical_path_operations}</td>
                <td className="py-2 pr-3">{level3.comparison.level_3.modeled_parallel_critical_path_operations}</td>
                <td className="py-2">{adaptive.experiment.modeled_parallel_critical_path_operations}</td>
              </tr>
              <tr className="border-t border-zinc-800">
                <td className="py-2 pr-3 font-sans text-zinc-300">Sequential cost per verified result</td>
                <td className="py-2 pr-3">{adaptiveCost.fixed_level_1.sequential_cost_per_verified_outcome}</td>
                <td className="py-2 pr-3">{adaptiveCost.fixed_level_2.sequential_cost_per_verified_outcome}</td>
                <td className="py-2 pr-3">{adaptiveCost.fixed_level_3.sequential_cost_per_verified_outcome}</td>
                <td className="py-2">{adaptiveCost.adaptive.sequential_cost_per_verified_outcome}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-sm text-zinc-400">
          Corrected virtual chip baseline, separate units, Icarus Verilog 12.0 simulation.
          The 20-task v0.3 held-out suite wall is {level3.virtual_chip.held_out_suite.adaptive_wall_us_6} µs versus always-hybrid {level3.virtual_chip.held_out_suite.always_hybrid_wall_us_6} µs, {level3.virtual_chip.held_out_suite.bit_exact_tasks}/{level3.virtual_chip.held_out_suite.tasks} bit-exact.
          The hybrid Fmax used for ADDR_W 12 wall times is the pre-fix baseline {level3.virtual_chip.fmax_mhz} MHz. Place-and-route was not re-run.
        </p>
      </div>
    </section>
  );
}
