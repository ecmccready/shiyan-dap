import Link from "next/link";
import v03 from "../../../fixtures/capability/adaptive-compute-v03.json";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";

/** Server-rendered summary of the retained v0.3 selector. Numbers come from the committed fixture. */
export function VerifiedComputeWin() {
  const bitExact = v03.cells.filter((cell) => cell.selected_bit_exact).length;
  const tasks = v03.cells.length;
  const percentDisplay = v03.suite.improvement_percent_6.toFixed(2);
  const iverilog = v03.provenance.iverilog;
  const simulator = iverilog.includes("Icarus Verilog") && iverilog.includes("12.0")
    ? "Icarus Verilog 12.0"
    : iverilog;
  const baseline = v03.suite.best_fixed.strategy === "hybrid" ? "always-hybrid" : v03.suite.best_fixed.label;
  const unseen = v03.held_out.used_to_fit === false;
  const physical = v03.criteria.find((item) => item.id === 7);
  return (
    <section
      id="verified-compute-win"
      className="min-w-0 scroll-mt-8 space-y-3 rounded-lg border border-amber-500/30 bg-amber-950/15 p-5"
      data-verified-compute-win
      data-evidence-class="simulated"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold text-zinc-100">
          Simulated adaptive selector result (Icarus Verilog)
        </h2>
        <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-2.5 py-0.5 text-xs font-medium text-amber-200">
          Simulated · Not physical hardware
        </span>
      </div>
      <p className="text-zinc-100" data-v03-win>
        In {simulator} simulation, the retained 4D-SCP v0.3 adaptive selector is +{percentDisplay}% / {v03.suite.improvement_us_6} µs faster than {baseline} on {unseen ? "unseen" : "held-out"} seeds {v03.held_out.seeds.join(" and ")}, {bitExact}/{tasks} bit-exact. This is a hardware simulation result, not a live CPU or physical chip measurement.
      </p>
      <p className="text-sm text-zinc-400">
        Two-digit percent {percentDisplay}% is the display of the committed six-digit figure {v03.suite.improvement_percent_6}%.
        Improvement {v03.suite.improvement_us_6} µs. Fixed {v03.suite.best_fixed.label} baseline {v03.suite.best_fixed.wall_us_6} µs.
        Selector suite wall {v03.suite.adaptive_wall_us_6} µs. Verdict {v03.verdict}. {v03.evidence_label}. Simulator record: {iverilog}.
      </p>
      <p className="text-sm text-zinc-300">
        Simulated engineering foundation: the software model, the virtual chip, and the v0.1.31 FPGA bitstream.
        Status: routed and simulated, bitstream ready, awaiting a physical board.
        Power: {v03.power}. {v03.physical_validation}. No physical FPGA or chip validation is claimed.
        4D-SCP stays unwired from production routes. The acquisition gate stays LOCKED, 0 of 5.
        {physical ? ` ${physical.status}. ${physical.detail}` : ""}
      </p>
      <p className="text-sm text-zinc-400">{v03.reason}</p>
      <p className="text-sm">
        <Link href="/workbench/compute-proof#multiscale-aethel-compute" className={linkClass}>Multiscale Aethel Compute</Link>
        {" · "}
        <Link href="/workbench/compute-proof#adaptive-compute-v03" className={linkClass}>Full v0.3 comparison</Link>
        {" · "}
        <Link href="/workbench/compute-proof#tetrahedral-cluster-l2" className={linkClass}>Level 2 cluster benchmark</Link>
        {" · "}
        <Link href="/workbench/compute-proof#tetrahedral-cluster-l3" className={linkClass}>Level 3 cluster benchmark</Link>
      </p>
    </section>
  );
}
