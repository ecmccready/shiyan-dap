/**
 * Visual separation: live CPU customer execution vs simulation-only chip work.
 * Labels stay fail-closed. No figures.
 */
export default function ExecutionSplit() {
  return (
    <section data-execution-split className="grid gap-3 sm:grid-cols-2">
      <article className="rounded-xl border border-emerald-900/60 bg-emerald-950/20 p-4">
        <p className="font-mono text-[11px] uppercase tracking-widest text-emerald-400">Live CPU execution</p>
        <h3 className="mt-2 text-base font-semibold text-zinc-50">Customer records on the server CPU</h3>
        <p className="mt-2 text-sm text-zinc-300">
          CPU is the sole live customer execution substrate. Verified runs, measured CPU time, and cost stay on Workbench B and Proof.
        </p>
      </article>
      <article className="rounded-xl border border-amber-900/50 bg-amber-950/15 p-4">
        <p className="font-mono text-[11px] uppercase tracking-widest text-amber-300">Simulation only</p>
        <h3 className="mt-2 text-base font-semibold text-zinc-50">Chip topologies and stub work</h3>
        <p className="mt-2 text-sm text-zinc-300">
          Virtual Silicon SIMULATION_ONLY. 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. These results are not live customer execution.
        </p>
      </article>
    </section>
  );
}
