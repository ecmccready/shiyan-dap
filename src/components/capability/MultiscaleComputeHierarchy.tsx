const CELLS = ["CELL A", "CELL B", "CELL C", "CELL D"] as const;

/**
 * Server-rendered conceptual hierarchy.
 * The caption is the boundary: this is not a measured processor topology.
 */
export function MultiscaleComputeHierarchy() {
  return (
    <section
      id="multiscale-aethel-compute"
      className="min-w-0 scroll-mt-8 space-y-4 rounded-lg border border-zinc-700 p-5"
      data-multiscale-aethel-compute
    >
      <h2 className="text-xl font-semibold">Multiscale Aethel Compute</h2>
      <p className="text-sm text-zinc-400">
        Levels of the Aethel compute discussion, from global allocation down to four tetrahedral cells.
        The Level 2 benchmark on this page measures one cluster of four cells. Level 3 is not a measured allocator.
      </p>
      <figure className="space-y-3" data-multiscale-diagram>
        <div className="rounded-xl border border-emerald-800/70 bg-emerald-950/30 px-4 py-4 text-center">
          <p className="font-mono text-xs tracking-[0.16em] text-emerald-300">LEVEL 3 — GLOBAL</p>
          <p className="mt-2 text-sm text-zinc-100">Autonomous optimization and resource allocation</p>
        </div>
        <p className="text-center text-lg leading-none text-zinc-500" aria-hidden="true">⇅</p>
        <div className="rounded-xl border border-zinc-600 px-4 py-4 text-center">
          <p className="font-mono text-xs tracking-[0.16em] text-emerald-300">LEVEL 2 — CLUSTERS</p>
          <p className="mt-2 text-sm text-zinc-100">Coordinated compute cells</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-zinc-500 px-3 py-3 text-sm text-zinc-200" data-cluster-block>
              Cluster
            </div>
            <div className="rounded-lg border border-zinc-500 px-3 py-3 text-sm text-zinc-200" data-cluster-block>
              Cluster
            </div>
          </div>
        </div>
        <p className="text-center text-lg leading-none text-zinc-500" aria-hidden="true">⇅</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {CELLS.map((cell) => (
            <div key={cell} className="rounded-xl border border-zinc-600 px-3 py-3 text-center" data-tetrahedral-unit={cell}>
              <p className="font-mono text-sm font-semibold text-zinc-100">{cell}</p>
              <p className="mt-2 text-xs text-zinc-400">Tetrahedral processing unit</p>
              <p className="mt-3 inline-block rounded-full border border-emerald-700 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
                4 channels
              </p>
            </div>
          ))}
        </div>
        <figcaption className="text-center text-sm text-zinc-400">
          Conceptual hierarchy, not a demonstrated processor topology.
        </figcaption>
      </figure>
    </section>
  );
}
