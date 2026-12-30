import { buildPlaneView } from "@/lib/optimization-intelligence-plane/m690-view";

export function IntelligencePlaneView() {
  const view = buildPlaneView();
  return (
    <section data-intelligence-plane className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
      <p className="text-xs uppercase tracking-widest text-emerald-400">Read-only view</p>
      <h1 className="text-3xl font-semibold text-white">{view.title}</h1>
      <p className="max-w-3xl text-sm text-zinc-300">
        Workspace A chooses engines and budget. Workbench B runs the free tools. A separate verifier rechecks answers and full cost.
        Virtual Silicon is labelled SIMULATION_ONLY.
      </p>
      <ol className="grid gap-3">
        {view.stages.map((stage) => (
          <li key={stage.id} className="rounded-xl border border-zinc-800 p-4">
            <p className="font-medium text-white">{stage.title}</p>
            <p className="mt-1 text-sm text-zinc-400">{stage.detail}</p>
          </li>
        ))}
      </ol>
      <div className="rounded-xl border border-zinc-800 p-4" data-latest-result>
        <p className="text-sm text-zinc-400">Latest real result</p>
        <p className="mt-1 text-lg font-medium text-white">{view.latestLabel}</p>
        <p className="mt-1 text-sm text-zinc-400">{view.latestSummary}</p>
      </div>
      <p className="text-xs text-zinc-500">Customer savings remain {view.customerSavingsStatus}.</p>
      <p className="text-xs text-zinc-500">{view.honestyFooter}</p>
    </section>
  );
}
